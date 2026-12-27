/* =====================================================================
   拖拽改期
   统一用 Pointer Events 实现（桌面与触屏同一套），分两类：
     · data-drag="date"     —— 拖到日历某一天即改期（保持原有跨度）；
     · data-drag="gmove|gl|gr" —— 甘特图上整条平移 / 拉头 / 拉尾。
   位移不足 4px 视为点击，不做任何改动，因此不影响原有的「点一下打开编辑」。
   ===================================================================== */
var DRAG=null,DGHOST=null;
function dragHost(){
  if(!DGHOST)DGHOST=document.getElementById('dragghost');
  return DGHOST;
}
function addDaysStr(s,n){return ds(addD(pd(s),n));}
function dragDown(e){
  if(!e)return;
  if(typeof e.button==='number'&&e.button!==0)return;
  var tgt=e.target||e.srcElement;
  var el=(tgt&&tgt.closest)?tgt.closest('[data-drag]'):null;
  if(!el)return;
  var mode=el.getAttribute('data-drag'),id=el.getAttribute('data-id');
  var t=taskById(id);
  if(!t)return;
  el=(typeof el.classList!=='undefined'&&el.classList.contains('gbar'))?el:((el.closest?el.closest('.gbar'):null)||el);
  var d={el:el,id:id,mode:mode,t:t,x0:e.clientX||0,y0:e.clientY||0,moved:false,delta:0,target:null};
  if(mode.charAt(0)==='g'){
    var track=(el.parentNode&&el.parentNode.closest)?el.parentNode.closest('.gtrack'):document.getElementById('gtrack');
    if(!track)return;
    d.track=track;
    d.days=Math.max(1,+track.getAttribute('data-days')||1);
    d.col=(track.getBoundingClientRect().width||track.offsetWidth||1)/d.days;
    if(!d.col||!isFinite(d.col))return;
    d.l0=el.offsetLeft;d.w0=el.offsetWidth;
    d.date=ymd(t.date);d.due=ymd(t.due||t.date);
  }
  DRAG=d;
  window.addEventListener('pointermove',dragMove);
  window.addEventListener('pointerup',dragUp);
  window.addEventListener('pointercancel',dragUp);
}
function dragMove(e){
  var d=DRAG;if(!d)return;
  var x=e.clientX||0,y=e.clientY||0;
  if(!d.moved){
    if(Math.abs(x-d.x0)<4&&Math.abs(y-d.y0)<4)return;
    d.moved=true;
    d.el.classList.add('dragging');
    var gh=dragHost();
    if(gh){
      gh.textContent=(d.mode.charAt(0)==='g'?'调整日期 · ':'改期到日历某天 · ')+d.t.title;
      gh.style.display='block';
    }
  }
  if(d.mode==='date'){
    var gh2=dragHost();
    if(gh2){gh2.style.left=Math.max(4,x+12)+'px';gh2.style.top=Math.max(4,y+14)+'px';}
    var under=document.elementFromPoint(x,y);
    var cell=(under&&under.closest)?under.closest('[data-dropday]'):null;
    if(cell!==d.target){
      if(d.target)d.target.classList.remove('dragover');
      d.target=cell;
      if(cell)cell.classList.add('dragover');
    }
    return;
  }
  var dd=Math.round((x-d.x0)/d.col);
  if(d.mode==='gl'){
    /* 左侧拉伸：起点不能越过终点 */
    var span=dayDiff(d.date,d.due);
    if(dd>span-1)dd=span>=1?span-1:0;
  }
  d.delta=dd;
  if(d.mode==='gmove')d.el.style.left=(d.l0+dd*d.col)+'px';
  else if(d.mode==='gl'){d.el.style.left=(d.l0+dd*d.col)+'px';d.el.style.width=Math.max(8,d.w0-dd*d.col)+'px';}
  else d.el.style.width=Math.max(8,d.w0+dd*d.col)+'px';
}
function dragUp(){
  var d=DRAG;DRAG=null;
  window.removeEventListener('pointermove',dragMove);
  window.removeEventListener('pointerup',dragUp);
  window.removeEventListener('pointercancel',dragUp);
  var gh=dragHost();if(gh)gh.style.display='none';
  if(!d)return;
  d.el.classList.remove('dragging');
  if(d.target)d.target.classList.remove('dragover');
  if(!d.moved)return;                      /* 没拖动 → 当作点击，交给原来的 click 处理 */
  var t=d.t,msg='';
  try{
    if(d.mode==='date'){
      if(!d.target){toast('没有落在某一天上，已取消');return;}
      var nd=d.target.getAttribute('data-dropday');
      if(!nd)return;
      var span=Math.max(0,dayDiff(ymd(t.date),ymd(t.due||t.date)));
      t.date=nd;
      t.due=addDaysStr(nd,span);
      msg='已把「'+t.title+'」改期到 '+nd+'（截止 '+t.due+'）';
    }else if(d.mode==='gmove'){
      var ddv=d.delta;
      if(!ddv){render();return;}
      t.date=addDaysStr(d.date,ddv);
      t.due=addDaysStr(d.due,ddv);
      msg='「'+t.title+'」整体顺延 '+ddv+' 天';
    }else if(d.mode==='gl'){
      var ndv=addDaysStr(d.date,d.delta);
      if(ndv>ymd(t.due||t.date))ndv=ymd(t.due||t.date);
      t.date=ndv;
      msg='「'+t.title+'」计划日改为 '+ndv;
    }else{
      var ndu=addDaysStr(d.due,d.delta);
      if(ndu<ymd(t.date))ndu=ymd(t.date);
      t.due=ndu;
      msg='「'+t.title+'」截止日改为 '+ndu;
    }
    /* 拖的是重复日程的某一次发生 → 实际改的是整条系列，说清楚免得误以为只挪了这一天 */
    if(String(d.id).indexOf('@')>=0&&recurOn(t))msg+='（整条重复系列同步调整）';
    save();render();toast(msg);
  }catch(err){
    toast('改期失败：'+(err&&err.message||err));
    render();
  }
}
window.addEventListener('pointerdown',dragDown,true);
