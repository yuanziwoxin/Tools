/* =====================================================================
   O6：浮层可访问性 —— 语义 + 焦点管理
   ① 打开时记下「是谁打开的」，把焦点送进卡片里最合适的那个控件；
   ② 关闭时把焦点还给那个控件（不是还给 body —— 那样键盘用户会被甩回页面开头，
      接着按 Tab 只能从头一个个摸过去）；
   ③ 打开期间 Tab / Shift+Tab 在卡片里循环，不跑到背后被遮住的工具栏上。
   ===================================================================== */
let dlgOpen = null;      // 当前打开的浮层（同一时刻只认一个）
let dlgReturn = null;    // 打开它之前，焦点在哪个元素上
const DLG_FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),' +
                      'select:not([disabled]),[tabindex]:not([tabindex="-1"])';
/* 只按「行内 display:none / hidden」判可见 —— 不引 offsetParent。
   jsdom 里 offsetParent 不可靠，而真实浏览器里这几张卡片的显示其实都由 .show 控制，
   我们在弹层已经显示之后才调用，所以这一层过滤够用。 */
function elHidden(el){
  for(let p = el; p && p.nodeType === 1; p = p.parentElement){
    if(p.hidden) return true;
    if(p.style && p.style.display === 'none') return true;
  }
  return false;
}
function focusablesIn(el){
  if(!el || !el.querySelectorAll) return [];
  return Array.prototype.slice.call(el.querySelectorAll(DLG_FOCUSABLE)).filter(x => !elHidden(x));
}
/* prefer 是这个弹层「一进来该停在哪」的选择器（确认框停「取消」、导出面板停第一个格式…） */
function dlgOpenEl(el, prefer){
  if(!el) return;
  const card = el.querySelector ? el.querySelector('.card') : null;
  if(card) card.setAttribute('tabindex', '-1');          // 兜底：卡片里一个控件都没有时也能拿到焦点
  dlgReturn = (document.activeElement && document.activeElement !== document.body) ? document.activeElement : null;
  dlgOpen = el;
  let t = null;
  if(card && prefer){
    t = card.querySelector(prefer);
    if(t && (t.disabled || elHidden(t))) t = null;
  }
  if(!t && card){
    /* 优先停在正文里的第一个控件，但跳过勾选框 / 单选框 ——
       一进来焦点就压在复选框上，随手一个空格就把「仅导出选中分支」给勾了。 */
    const bd = card.querySelector('.bd');
    const cand = focusablesIn(bd).filter(x => x.type !== 'checkbox' && x.type !== 'radio');
    t = cand[0] || focusablesIn(card.querySelector('.ft'))[0] || focusablesIn(card)[0] || null;
  }
  if(!t) t = card;
  if(t && t.focus) t.focus();
}
function dlgCloseEl(el){
  if(dlgOpen !== el) return;      // 不是当前这一个（比如已被别的浮层顶掉），别乱还焦点
  dlgOpen = null;
  const back = dlgReturn;
  dlgReturn = null;
  /* 触发者可能已经不在文档里了（比如它所在的浮层已经关掉）—— 那就无处可还，别硬来 */
  if(back && back.focus && document.contains(back)){ try{ back.focus(); }catch(e){} }
}
/* Tab 焦点陷阱。返回 true = 这次 Tab 已被接管，主 keydown 直接 return */
function dlgTrapTab(e){
  if(!dlgOpen) return false;
  const card = dlgOpen.querySelector('.card');
  if(!card) return false;
  const list = focusablesIn(card);
  if(!list.length){ e.preventDefault(); card.focus(); return true; }
  const first = list[0], last = list[list.length - 1], cur = document.activeElement;
  e.preventDefault();
  if(e.shiftKey){
    if(cur === first || !card.contains(cur)) last.focus(); else list[Math.max(0, list.indexOf(cur) - 1)].focus();
  }else{
    if(cur === last || !card.contains(cur)) first.focus(); else list[Math.min(list.length - 1, list.indexOf(cur) + 1)].focus();
  }
  return true;
}

const helpEl = document.getElementById('help');
/* 把 SHORTCUTS 渲成速查表。内容是静态的，只建一次 DOM */
function renderHelp(){
  const box = document.getElementById('hp-body');
  if(!box || box.getAttribute('data-built') === '1') return;
  const kbd = k => '<kbd>' + escapeHtml(tr(k)) + '</kbd>';     // '空格' / '滚轮' / '拖拽空白' 这些键名也要翻
  box.innerHTML = SHORTCUTS.map(g => {
    const rows = g.items.map(it => {
      const warn = it.risk ? '<span class="hp-warn" title="' + escapeHtml(tr('浏览器自己也可能响应这个键，请注意后面的备用键')) + '">⚠</span>' : '';
      const alias = it.alias ? '<span class="hp-alias">' + tr('或 ') + it.alias.map(kbd).join('') + '</span>' : '';
      const note = it.note ? '<span class="hp-alias">　' + escapeHtml(tr(it.note)) + '</span>' : '';
      return '<div class="hp-row">' +
               '<span class="hp-keys">' + it.k.map(kbd).join('') + warn + alias + '</span>' +
               '<span class="hp-dd">' + escapeHtml(tr(it.d)) + note + '</span>' +
             '</div>';
    }).join('');
    return '<div class="hp-grp"><div class="hp-ghd">' + escapeHtml(tr(g.g)) + '</div>' + rows + '</div>';
  }).join('');
  box.setAttribute('data-built', '1');
  const tip = document.getElementById('hp-tip');
  if(tip){
    let n = 0;
    const risk = [];
    SHORTCUTS.forEach(g => g.items.forEach(it => {
      n++;
      if(it.risk) risk.push(it.k.join(' + '));
    }));
    tip.innerHTML = trf('共 <b>{n}</b> 个快捷键。前提是<b>焦点在画布上</b> —— 先用鼠标点一下空白处（或选中任一节点）', { n: n }) +
      tr('再按键，否则按键会先落进搜索框、面板输入框里。') +
      (risk.length
        ? trf('其中 <b>{n}</b> 个（', { n: risk.length }) + risk.map(k => '<b>' + escapeHtml(k) + '</b>').join(tr('、')) +
          tr('）可能与浏览器默认行为冲突，已在每行后面给出备用键。')
        : '');
  }
}
function openHelp(){
  if(editing) commitEdit();
  renderHelp();
  helpEl.classList.add('show');
  dlgOpenEl(helpEl, '#hp-ok');
}
function closeHelp(){
  helpEl.classList.remove('show');
  dlgCloseEl(helpEl);
}
document.getElementById('hp-ok').onclick    = closeHelp;
document.getElementById('hp-close').onclick = closeHelp;
helpEl.addEventListener('mousedown', e => { if(e.target === helpEl) closeHelp(); });

/* role=button 的 <span>/<div> 不会自己响应回车 / 空格，这里统一补上。
   stopPropagation 是必须的：不然按空格会一路冒泡到 window，
   撞上画布那套「空格＝折叠展开」的快捷键，一次按键干两件事。 */
document.addEventListener('keydown', e => {
  if(e.key !== 'Enter' && e.key !== ' ') return;
  const t = e.target;
  if(!t || !t.getAttribute) return;
  /* N2：大纲行首那颗勾选框是 role=checkbox，同样得能按回车 / 空格激活 */
  const role = t.getAttribute('role');
  if(role !== 'button' && role !== 'checkbox') return;
  if(['BUTTON', 'A', 'INPUT', 'TEXTAREA', 'SELECT'].indexOf(t.tagName) >= 0) return;
  e.preventDefault();
  e.stopPropagation();
  if(t.click) t.click();
});

/* O6：右键菜单补 menuitem 语义（role=menuitem 的 div 同样不会自己响应回车，
   激活交给上面那条统一委托） */
(function syncCtxRoles(){
  const ctx = document.getElementById('ctx');
  if(!ctx) return;
  Array.prototype.forEach.call(ctx.children, d => {
    if(d.nodeType === 1 && d.getAttribute('data-act')){
      d.setAttribute('role', 'menuitem');
      d.tabIndex = -1;
    }
  });
})();

/* O6：#welcome 的四个大卡片是 div，键盘够不着 —— 补上 button 语义与焦点 */
welcomeEl.querySelectorAll('.choice').forEach(c => {
  c.setAttribute('role', 'button');
  c.tabIndex = 0;
});

