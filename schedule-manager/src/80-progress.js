/* =====================================================================
   行内调整完成度（v2.41）
   在日程清单 / 首页清单 / 提醒清单里直接点击或拖动进度条即可改完成度，
   不必打开编辑弹框；键盘（← → Home End）同样可用。

   与拖拽改期（78-drag.js）同一套 Pointer Events：桌面与触屏一份代码，
   且 pointerdown / pointerup 落在同一位置时就是"点击"，不必额外再绑 click。

   拖动过程中只改 DOM（不 render），抬手才落盘一次 —— 每移动 1px 就重排整页
   既卡顿，也会让整行重绘导致指针丢失目标。值没变就不写数据（不污染撤销栈）。

   写法上刻意与渲染层解耦：动画只碰 bar 本身与同行的 [data-pct] 文本，
   真实写入统一走 setProgress()（完成度 / 完成时间的唯一写入点）。
   ===================================================================== */
var PRG=null;
function prgTarget(e){
  var t=e&&e.target;
  return (t&&t.closest)?t.closest('[data-act="ltprg"]'):null;
}
/* 换算点击位置 → 百分比。取不到布局（未挂载 / 极端情况）时返回 null，
   调用方据此**放弃写入**而不是猜一个值出来。 */
function prgPct(el,x){
  var r=el.getBoundingClientRect();
  if(!r||!(r.width>0))return null;
  return clamp(Math.round((x-r.left)/r.width*100),0,100);
}
/* 只做视觉预览：条宽、颜色、无障碍属性、同行百分比文本 */
function prgPaint(el,p){
  var i=el.querySelector('i');
  if(i){i.style.width=p+'%';i.className=(p>=100?'ok':'');}
  el.setAttribute('aria-valuenow',p);
  el.setAttribute('aria-valuetext',p+'%');
  var id=el.getAttribute('data-id');
  var row=el.parentNode,ps=row?row.querySelector('[data-pct="'+id+'"]'):null;
  if(ps)ps.textContent=p+'%';
}
function prgDown(e){
  if(!e)return;
  if(typeof e.button==='number'&&e.button!==0)return;
  var el=prgTarget(e);if(!el)return;
  var id=el.getAttribute('data-id'),t=taskById(id);
  if(!t)return;
  var why=progLockReason(t,id);
  if(why){toast(why);return;}
  var p=prgPct(el,e.clientX);
  PRG={el:el,t:t,id:id,p0:clamp(+t.progress||0,0,100),p:p};
  el.classList.add('dragging');
  if(p!=null)prgPaint(el,p);
  if(e.preventDefault)e.preventDefault();
  window.addEventListener('pointermove',prgMove);
  window.addEventListener('pointerup',prgUp);
  window.addEventListener('pointercancel',prgUp);
}
function prgMove(e){
  var d=PRG;if(!d)return;
  var p=prgPct(d.el,e.clientX);
  if(p==null||p===d.p)return;
  d.p=p;prgPaint(d.el,p);
}
function prgUp(){
  var d=PRG;PRG=null;
  window.removeEventListener('pointermove',prgMove);
  window.removeEventListener('pointerup',prgUp);
  window.removeEventListener('pointercancel',prgUp);
  if(!d)return;
  d.el.classList.remove('dragging');
  if(d.p==null||d.p===d.p0)return;      /* 没算出位置、或值没变 → 不碰数据 */
  setProgress(d.t,d.p);
  save();render();
  toast('「'+d.t.title+'」完成度 '+d.p+'%'
    +(d.p>=100?'，已标记为完成':(d.p===0?'，已回到未开始':'')));
}
/* 键盘可调：进度条是 role=slider，就必须真的能用方向键操作，
   否则读屏用户被告知"这是一个滑杆"却推不动它。 */
document.addEventListener('keydown',function(e){
  var el=prgTarget(e);if(!el)return;
  var id=el.getAttribute('data-id'),t=taskById(id);
  if(!t)return;
  var p=clamp(+t.progress||0,0,100),np=null;
  if(e.key==='ArrowRight'||e.key==='ArrowUp')np=clamp(p+5,0,100);
  else if(e.key==='ArrowLeft'||e.key==='ArrowDown')np=clamp(p-5,0,100);
  else if(e.key==='Home')np=0;
  else if(e.key==='End')np=100;
  else return;
  e.preventDefault();
  var why=progLockReason(t,id);
  if(why){toast(why);return;}
  if(np===p)return;
  setProgress(t,np);save();render();
  /* render 会重建整行，焦点随之丢失；还回同一行的新进度条，方便连续微调 */
  var back=document.querySelector('[data-act="ltprg"][data-id="'+id+'"]');
  if(back&&back.focus)back.focus();
});
window.addEventListener('pointerdown',prgDown);
