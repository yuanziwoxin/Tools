/* ---------- 工具栏 ---------- */
document.getElementById('btn-expand').onclick = () => {
  if(editing) commitEdit();
  (function w(n){ n.collapsed = false; n.children.forEach(w); })(root);
  clearCutOpen();
  if(viewDepth){ viewDepth = 0; applyPrefs(); savePrefs(); syncPrefsUI(); }   // 「展开全部」先把层级限制放开
  render(); fitWidth();
};
/* 「仅看主干」＝ 层级选 1 层：走的是同一套层级状态，不再把节点折叠写进数据，
   所以之后把层级选回「全部」就能真的看到全部（以前两套机制各管各的，切回去也不展开）。 */
document.getElementById('btn-collapse').onclick = () => {
  if(editing) commitEdit();
  setViewDepth(1);
};
document.getElementById('btn-fit').onclick       = () => fitWidth();
document.getElementById('btn-100').onclick       = () => { scale = 1; fitWidth(true); };
document.getElementById('btn-zoom-in').onclick   = () => zoomAt(stage.clientWidth / 2, stage.clientHeight / 2, 1.15);
document.getElementById('btn-zoom-out').onclick  = () => zoomAt(stage.clientWidth / 2, stage.clientHeight / 2, 1 / 1.15);
document.getElementById('btn-add').onclick       = () => addChild(selected);
/* ---------- 移动导航抽屉（≤760px） ----------
   抽屉是 fixed overlay，打开/关闭都不改变 header 高度（header 高度由 syncHeader() 按实测值写 stage.top）；
   这是头号约束 —— 否则抽屉把 header 撑高，画布又被压没，退回"手机打不开"的现状。 */
const navEl = document.getElementById('navdrawer');
const navToggle = document.getElementById('btn-nav');
const navScrim = document.getElementById('navscrim');
function openNav(){
  if(!navEl) return;
  closeFabSheet();
  document.body.classList.add('mnav');
  navEl.classList.add('open');
  navToggle.setAttribute('aria-expanded', 'true');
  /* 不调 syncHeader()：抽屉脱离文档流，header 高度不变 */
}
function closeNav(skipFocus){
  if(!navEl) return;
  document.body.classList.remove('mnav');
  navEl.classList.remove('open');
  navToggle.setAttribute('aria-expanded', 'false');
  /* 仅当用户主动收起（Esc / 点遮罩 / 再点 ☰）才把焦点还回 ☰；
     点抽屉内按钮时该按钮自己 / 它打开的弹层会接焦点，这里不能抢（否则 jsdom 里会暴露成焦点异常）。 */
  if(!skipFocus) navToggle.focus();
}
function toggleNav(){ document.body.classList.contains('mnav') ? closeNav() : openNav(); }
/* 抽屉内的 Tab 焦点陷阱（复用既有 focusablesIn） */
function navTrapTab(e){
  const list = focusablesIn(navEl);
  if(!list.length){ navEl.focus(); return; }
  const first = list[0], last = list[list.length - 1], cur = document.activeElement;
  e.preventDefault();
  if(e.shiftKey){
    if(cur === first || !navEl.contains(cur)) last.focus();
    else list[Math.max(0, list.indexOf(cur) - 1)].focus();
  }else{
    if(cur === last || !navEl.contains(cur)) first.focus();
    else list[Math.min(list.length - 1, list.indexOf(cur) + 1)].focus();
  }
}
if(navToggle) navToggle.onclick = toggleNav;
if(navScrim)  navScrim.onclick  = closeNav;
/* 点抽屉里的按钮后自动收起，方便看到结果（select 不收，免得一次设不完）。
   注意：桌面下抽屉从不"开"（mnav 不置位），这一层拦截必须加上 mnav 判断，
   否则点 header 里任意一个功能按钮都会冒泡到 navdrawer 触发 closeNav，
   把焦点抢到 ☰ 上（jsdom 里会变成焦点异常，真浏览器里 ☰ 是 display:none 才没暴露）。
   只有窄屏抽屉真打开时，点功能按钮才顺手收起抽屉，且不抢焦点。 */
if(navEl) navEl.addEventListener('click', e => {
  if(!document.body.classList.contains('mnav')) return;
  if(e.target.closest('.btn')) closeNav(true);
});
/* 右下 FAB：展开/收起「常用操作」面板（手机没有物理键盘的 Tab/Enter，主操作入口） */
const fabAdd = document.getElementById('fab-add');
const fabSheet = document.getElementById('fab-sheet');
const fabScrim = document.getElementById('fab-scrim');
function syncFabSheet(){
  if(!fabSheet) return;
  const has = !!selected;
  const onlyRoot = selectedSet.size > 1
    ? selectionRoots().filter(n => n !== root).length === 0
    : (!selected || selected === root);
  const dk = fabSheet.querySelector('[data-act="delkids"]');
  const dl = fabSheet.querySelector('[data-act="del"]');
  const sb = fabSheet.querySelector('[data-act="sib"]');
  const ed = fabSheet.querySelector('[data-act="edit"]');
  if(dk) dk.disabled = !has || !selected.children.length;
  if(dl) dl.disabled = onlyRoot;
  if(sb) sb.disabled = !has;
  if(ed) ed.disabled = !has;
}
function openFabSheet(){
  if(!fabSheet) return;
  syncFabSheet();
  document.body.classList.add('fab-open');
  fabAdd.setAttribute('aria-expanded', 'true');
}
function closeFabSheet(){
  if(!fabSheet) return;
  document.body.classList.remove('fab-open');
  fabAdd.setAttribute('aria-expanded', 'false');
}
function toggleFabSheet(){
  document.body.classList.contains('fab-open') ? closeFabSheet() : openFabSheet();
}
if(fabAdd) fabAdd.onclick = toggleFabSheet;
if(fabScrim) fabScrim.onclick = closeFabSheet;
if(fabSheet) fabSheet.addEventListener('click', e => {
  const b = e.target.closest('.fab-act');
  if(!b || b.disabled) return;
  const a = b.getAttribute('data-act');
  closeFabSheet();
  if(a === 'add')      addChild(selected || root);
  else if(a === 'sib') addSibling(selected || root);
  else if(a === 'edit') startEdit(selected);
  else if(a === 'delkids') deleteChildren(selected);
  else if(a === 'del') (selectedSet.size > 1 ? deleteSelection() : deleteNode(selected));
});
document.getElementById('btn-sib').onclick       = () => addSibling(selected);
document.getElementById('btn-edit').onclick      = () => startEdit(selected);
document.getElementById('btn-up').onclick        = () => moveNode(selected, -1);
document.getElementById('btn-down').onclick      = () => moveNode(selected, 1);
document.getElementById('btn-delkids').onclick   = () => deleteChildren(selected);
document.getElementById('btn-del').onclick       = () => (selectedSet.size > 1 ? deleteSelection() : deleteNode(selected));
document.getElementById('btn-undo').onclick      = () => undo();
document.getElementById('btn-redo').onclick      = () => redo();
document.getElementById('btn-steps').onclick     = openSteps;
document.getElementById('btn-find').onclick      = () => openFind();
document.getElementById('btn-print').onclick = () => printView();
document.getElementById('btn-clear').onclick = () => clearCanvas();

