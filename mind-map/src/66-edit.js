/* =====================================================================
   编辑
   ===================================================================== */
/* ---------- B6：多选 ----------
   Ctrl/⌘+点击 = 把某个节点加进 / 移出选择；Shift+点击 = 追加；
   Shift + 空白处拖拽 = 框选；选中的一批可以一起删、一起上色、一起折叠。 */
function selectionList(){ return Array.from(selectedSet); }
/* 去掉「祖先也在选里」的节点：删 / 折叠时只处理最外层，免得重复操作同一棵子树 */
function selectionRoots(){
  return selectionList().filter(n => {
    let p = n.parent;
    while(p){ if(selectedSet.has(p)) return false; p = p.parent; }
    return true;
  });
}
function syncSelectionUI(){
  document.querySelectorAll('.node.selected, .node.multi').forEach(x => {
    x.classList.remove('selected'); x.classList.remove('multi');
  });
  selectedSet.forEach(n => {
    if(n.el) n.el.classList.add(n === selected ? 'selected' : 'multi');
  });
}
function selectNode(n){
  selected = n;
  selectedSet = n ? new Set([n]) : new Set();
  clearFrameSel();                 // v65：点别处就撤掉外框选中环
  syncSelectionUI();
  refreshBar();
}
function selectOnly(nodes, primary){
  const arr = (nodes || []).filter(Boolean);
  selectedSet = new Set(arr);
  selected = (primary && selectedSet.has(primary)) ? primary : (arr[0] || null);
  syncSelectionUI();
  refreshBar();
}
function toggleInSelection(n){
  if(!n) return;
  if(selectedSet.has(n)){
    selectedSet.delete(n);
    if(selected === n) selected = selectionList()[0] || null;
  }else{
    selectedSet.add(n); selected = n;
  }
  syncSelectionUI();
  refreshBar();
}
function addToSelection(n){
  if(!n) return;
  selectedSet.add(n); selected = n;
  syncSelectionUI();
  refreshBar();
}
/* 批量删除：只删「最外层」的那些（子树跟着一起走），根节点留着 */
function deleteSelection(){
  const roots = selectionRoots().filter(n => n !== root);
  if(!roots.length){ toast(tr('根节点不能删')); return; }
  pushUndo(trf('删除 {c} 个节点（连同子树）', { c: roots.length }));
  roots.forEach(n => {
    const p = n.parent; if(!p) return;
    const at = realKids(p).indexOf(n);       // P2：每次现算 —— 前一个删除已经反映在数组里
    const i = p.children.indexOf(n); if(i >= 0) p.children.splice(i, 1);
    if(at >= 0) sumShiftRemove(p, at);
  });
  fixDepth(root, 0);
  selectNode(null);
  render(); save();
  toast(trf('已删除 {c} 个节点（含各自下级），Ctrl+Z 可撤回', { c: roots.length }));
}
/* 批量折叠 / 展开 */
function collapseSelection(collapse){
  const list = selectionRoots().filter(n => n.children.length);
  if(!list.length){ toast(tr('选中的节点都没有下级')); return; }
  pushUndo(collapse ? trf('折叠 {c} 个节点', { c: list.length }) : trf('展开 {c} 个节点', { c: list.length }));
  list.forEach(n => { n.collapsed = !!collapse; });
  render(); save();
  toast(collapse ? trf('已折叠 {c} 个节点', { c: list.length }) : trf('已展开 {c} 个节点', { c: list.length }));
}
function refreshBar(){
  const has = !!selected;
  document.getElementById('btn-add').disabled    = !has;
  document.getElementById('btn-sib').disabled    = !has;
  document.getElementById('btn-edit').disabled   = !has;
  document.getElementById('btn-del').disabled    = !has || selectionRoots().filter(n => n !== root).length === 0;
  document.getElementById('btn-up').disabled     = !has || selectedSet.size > 1 || !selected.parent || selected.parent.children[0] === selected;
  document.getElementById('btn-down').disabled   = !has || selectedSet.size > 1 || !selected.parent || selected.parent.children[selected.parent.children.length - 1] === selected;
  document.getElementById('btn-delkids').disabled = !has || !selected.children.length;
  document.getElementById('btn-undo').disabled   = !undoStack.length;
  document.getElementById('btn-redo').disabled   = !redoStack.length;
  if(has){
    selInfo.style.display = 'block';
    if(selectedSet.size > 1){
      const uniq = new Set();
      selectedSet.forEach(x => { uniq.add(x); (function w(y){ y.children.forEach(k => { uniq.add(k); w(k); }); })(x); });
      selInfo.innerHTML = trf('已选中 <b>{n}</b> 个节点（含下级共 {c} 个）· Shift 拖拽框选，Ctrl 点击加减',
        { n: selectedSet.size, c: uniq.size });
    }else{
      selInfo.innerHTML = trf('已选中：<b>{n}</b>', { n: escapeHtml(clip(selected.text, 30)) }) +
        (selected.children.length ? trf('（下级共 {c} 个节点）', { c: totalNodes(selected) }) : '');
    }
  }else{
    selInfo.style.display = 'none'; selInfo.innerHTML = '';
  }
}
function setDocName(s){ sourceName = s || ''; docNameEl.textContent = s ? '· ' + s : ''; docNameEl.title = s || ''; syncTitle(); }
/* 把导图名写进浏览器标签页标题 —— 同时开好几张导图时靠它分辨。
   v40：前缀是产品名，跟着语言走（中文「思维导图工具」/ 英文「MindMap」） */
function syncTitle(){
  const n = String((root && root.text) || '').trim();
  document.title = n ? (appName() + ' · ' + n) : appName();
}

function addChild(n){
  if(!n){ toast(tr('请先选中一个节点')); return; }
  if(editing) commitEdit();
  pushUndo(trf('在「{n}」下新增子节点', { n: clip(n.text, 14) }));
  const c = build({ text: tr('新节点') }, n.depth + 1);
  c.parent = n; c.__new = true;
  n.children.push(c); n.collapsed = false;
  selected = c;
  revealDepth(c);                      // 若开了层级限制，新建的层要自动放开，否则「点了没反应」
  render(); save(); refreshBar();
  ensureVisible(c);
  startEdit(c);
}
/* 层级限制开着时，保证这个节点一定在可见范围内 */
function revealDepth(n){
  if(viewDepth > 0 && n.depth > viewDepth){
    viewDepth = n.depth;
    applyPrefs(); savePrefs();
    if(typeof syncPrefsUI === 'function') syncPrefsUI();
  }
}
function addSibling(n){
  if(!n){ toast(tr('请先选中一个节点')); return; }
  if(n.sum){ toast(tr('概要主题不能再加同级（删了重挂概要即可）')); return; }
  if(!n.parent){ addChild(n); return; }
  if(editing) commitEdit();
  pushUndo(trf('新增同级（{n} 之后）', { n: clip(n.text, 14) }));
  const s = build({ text: tr('新节点') }, n.depth);
  const p = n.parent, i = p.children.indexOf(n);
  s.parent = p; s.__new = true;
  p.children.splice(i + 1, 0, s); p.collapsed = false;
  sumShiftInsert(p, realKids(p).indexOf(s));   // P2：插在区间中间就把它撑大
  selected = s;
  revealDepth(s);
  render(); save(); refreshBar();
  ensureVisible(s);
  startEdit(s);
}
function deleteNode(n){
  if(!n){ toast(tr('请先选中一个节点')); return; }
  if(n === root){ toast(tr('根节点不能删除，可以「编辑」改名字或「删子节点」清空')); return; }
  const cnt = totalNodes(n);
  if(cnt && !window.confirm(trf('将删除「{n}」及其全部 {c} 个下级节点，确定吗？\n（可用 Ctrl+Z 撤销）', { n: n.text, c: cnt }))) return;
  if(editing) commitEdit();
  pushUndo(trf('删除「{n}」及其 {c} 个下级', { n: clip(n.text, 14), c: cnt }));
  const p = n.parent;
  const at = realKids(p).indexOf(n);         // P2：摘之前取下标，删的是概要时是 -1
  p.children.splice(p.children.indexOf(n), 1);
  if(at >= 0) sumShiftRemove(p, at);
  selected = null;
  render(); save(); refreshBar();
  toast(tr('已删除') + (cnt ? trf('（含 {c} 个下级）', { c: cnt }) : ''));
}
/* 删除选中节点的全部下级，保留该节点本身 */
function deleteChildren(n){
  if(!n){ toast(tr('请先选中一个节点')); return; }
  const cnt = totalNodes(n);
  if(!cnt){ toast(tr('这个节点没有子节点')); return; }
  if(!window.confirm(trf('将删除「{n}」下的全部 {c} 个子节点（该节点本身保留），确定吗？\n（可用 Ctrl+Z 撤销）', { n: n.text, c: cnt }))) return;
  if(editing) commitEdit();   // 收尾必须是「保存」而不是「放弃」，否则刚新建、正在打字的节点会被连带丢掉
  pushUndo(trf('删掉「{n}」的 {c} 个子节点', { n: clip(n.text, 14), c: cnt }));
  n.children = [];
  n.collapsed = false;
  render(); save(); refreshBar();
  toast(trf('已删除 {c} 个子节点', { c: cnt }));
}
/* 一键清空画布：整棵树换成空白，可撤销 */
function doClearCanvas(){
  if(editing) commitEdit();
  pushUndo(tr('清空画布'));
  root = build({ text: tr('中心主题'), children: [] }, 0);
  selected = null; sourceName = ''; docNameEl.textContent = '';
  applyPrefs(); render(); fitWidth(); save(); refreshBar();
  toast(tr('画布已清空（Ctrl+Z 可恢复）'));
}
function clearCanvas(){
  const cnt = totalNodes(root);
  confirmReplace(tr('清空整张画布'),
    cnt ? (trf('画布上一共有 <b>{c}</b> 个节点，清空后中心主题也会重置（仍可用 Ctrl+Z 找回）。<br>', { c: cnt }) +
           tr('想留个底？直接点下面的备份按钮：'))
    : tr('画布上只有中心主题，确定要重置吗？'),
    doClearCanvas);
}

/* 主题 / 底纹 / 配色切换 */
function setTheme(v){ theme = v; applyPrefs(); savePrefs(); render(); }
function setBg(v){ bgStyle = v; applyPrefs(); savePrefs(); }
function setPalette(v){ paletteKey = v; applyPrefs(); savePrefs(); render(); }
/* 一键恢复默认外观：主题 / 配色 / 底纹回到出厂值，根节点与顶栏立刻变回原来的蓝色。
   只管外观，不动层级限制、字号粗细这些内容和排版设置。 */
function restoreDefaultLook(){
  theme = 'light'; paletteKey = 'vivid'; bgStyle = 'dots';
  applyPrefs(); syncPrefsUI(); savePrefs(); render(); applyTransform();
  toast(tr('已恢复默认外观：蓝色主题 + 多彩活力配色 + 点阵底纹'));
}
/* 换字体要重排：字宽变了，节点的换行和高度都会变 */
/* 三个都会改变节点排版（字宽一变，换行和节点高度就跟着变），所以要 render() 重排 */
function setFont(v){ fontKey = v; applyPrefs(); savePrefs(); syncPrefsUI(); render(); applyTransform(); }
function setNodeFs(v){ nodeFsKey = v; applyPrefs(); savePrefs(); syncPrefsUI(); render(); applyTransform(); }
function setNodeWeight(v){ nodeWeightKey = v; applyPrefs(); savePrefs(); syncPrefsUI(); render(); applyTransform(); }
function setNodeW(v){ nodeWKey = v; applyPrefs(); savePrefs(); syncPrefsUI(); render(); applyTransform(); }
/* C3：切换布局。方向一换，整张图的长宽比就完全不同了 —— 沿用旧的缩放/平移毫无意义，
   所以重排之后直接 fitWidth() 把新图摆进窗口，用户不用自己再点一次「适应窗口」。 */
function setLayout(v){
  const next = LAYOUT_KEYS.test(v || '') ? v : 'mind';
  if(editing) commitEdit();
  if(next === layoutMode){ syncPrefsUI(); return; }
  layoutMode = next;
  applyPrefs(); savePrefs(); syncPrefsUI();
  render();
  fitWidth();
  refreshBar();
  toast(next === 'org'
    ? tr('已切到组织结构图：上→下汇报关系，折叠圆点在节点底部')
    : tr('已切回思维导图：左→右展开'));
}

function moveNode(n, dir){
  if(!n || !n.parent){ toast(tr('根节点不能移动')); return; }
  if(n.sum){ toast(tr('概要主题的位置由它概括的节点决定，不能上下移')); return; }
  const p = n.parent, i = p.children.indexOf(n), j = i + dir;
  if(j < 0 || j >= p.children.length){ toast(dir < 0 ? tr('已经在最前面了') : tr('已经在最后面了')); return; }
  if(p.children[j] && p.children[j].sum){ toast(tr('再往下就是概要主题了')); return; }
  if(editing) commitEdit();
  pushUndo(dir < 0 ? trf('上移「{n}」', { n: clip(n.text, 14) }) : trf('下移「{n}」', { n: clip(n.text, 14) }));
  p.children[i] = p.children[j];
  p.children[j] = n;
  render(); save(); refreshBar();
}

function startEdit(n){
  if(!n) return;
  if(editing) commitEdit();
  let changed = false;
  for(let p = n.parent; p; p = p.parent){ if(p.collapsed){ p.collapsed = false; changed = true; } }
  if(changed) render();
  selectNode(n);
  ensureVisible(n);
  /* 拿不到节点元素时（例如被层级限制挡住了）先重画一次；仍失败就把编辑态复位，
     绝不能留下「editing 非空但没有输入框」这种半死状态 —— 它会吞掉后续所有快捷键 */
  if(!n.el || !document.body.contains(n.el) || !n.el.querySelector('.txt')) render();
  const el = n.el, txt = el && el.querySelector('.txt');
  editing = n;
  if(!el || !txt){ editing = null; render(); toast(tr('这个节点当前没有显示出来')); return; }
  syncEmptyTip();                     // O7：一进编辑态就把空画布引导收掉，别压在输入框上
  attachEditor(n, n.text, { selectAll: true });
  tsSyncBar();                        // 全选进编辑态时工具栏立刻就位
}
function autoGrow(ta){ ta.style.height = 'auto'; ta.style.height = Math.min(240, ta.scrollHeight + 2) + 'px'; }
/* 建编辑框并接上事件。startEdit（初次进入）和 restoreEditing（重画后接回）共用这一份，
   免得两边逻辑慢慢走偏 —— 之前就是这类重复埋的雷。 */
function attachEditor(n, value, opts){
  const el = n.el;
  if(!el) return null;
  const txt = el.querySelector('.txt');
  if(!txt) return null;
  txt.style.display = 'none';
  const ta = document.createElement('textarea');
  ta.className = 'editor'; ta.rows = 1; ta.spellcheck = false; ta.value = value;
  el.appendChild(ta);
  el.classList.add('editing');
  autoGrow(ta);
  if(!opts || opts.focus !== false) ta.focus();   // 注意：之后绝不能 ta.blur()，那会触发 commitEdit
  if(opts && opts.selectAll) ta.select();
  ta.addEventListener('input', () => { autoGrow(ta); tsSyncBar(); });
  ['select', 'mouseup', 'keyup'].forEach(t => ta.addEventListener(t, () => tsSyncBar()));
  ta.addEventListener('mousedown', e => e.stopPropagation());
  ta.addEventListener('click', e => e.stopPropagation());
  ta.addEventListener('dblclick', e => e.stopPropagation());
  ta.addEventListener('contextmenu', e => e.stopPropagation());
  ta.addEventListener('keydown', e => {
    e.stopPropagation();
    /* v57 P2：编辑态的 Ctrl+B/I/U 走行内片段，浏览器在 textarea 里本来就没这些功能 */
    if((e.ctrlKey || e.metaKey) && !e.altKey){
      const k = String(e.key || '').toLowerCase();
      if(k === 'b' || k === 'i' || k === 'u'){
        e.preventDefault();
        tsApplyFromEditor(c => { if(c[k]) delete c[k]; else c[k] = 1; });
        return;
      }
    }
    if(e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); commitEdit(); }
    /* Tab 与画布保持一致：先把当前这个收尾，再往下开一层，连着敲就行 */
    else if(e.key === 'Tab' && !e.shiftKey){
      e.preventDefault();                 // 不拦的话浏览器会把焦点挪出输入框（等于误触提交）
      const cur = editing;                // commitEdit 会把 editing 置空，先记住节点
      commitEdit();
      if(cur && cur.parent) addChild(cur);
    }
    else if(e.key === 'Escape'){ e.preventDefault(); cancelEdit(); }
  });
  /* 换 DOM 的时候（rebuildingDOM）不提交 —— 那一刻的失焦是我们自己把元素摘走造成的，
     不是用户想结束编辑。真 Chrome 会给被移除的聚焦元素派发一次 blur，jsdom 不会。 */
  ta.addEventListener('blur', () => { if(rebuildingDOM) return; commitEdit(); });
  return ta;
}
/* 后台任务（自动备份、本地存档）要用「此刻正在输入的内容」，但绝不能结束编辑。
   做法：临时把编辑框里的原文写进节点，取完快照立刻还原 —— 编辑框和光标全程不动。 */
function withLiveEdit(fn){
  const n = editing;
  const ta = n && n.el && n.el.querySelector('.editor');
  if(!n || !ta) return fn();
  const old = n.text;
  n.text = ta.value;
  try{ return fn(); }
  finally{ n.text = old; }
}
function commitEdit(){
  if(!editing) return;
  tsBarHide();
  const n = editing;
  const ta = n.el && n.el.querySelector('.editor');
  const raw = ta ? ta.value : n.text;
  editing = null;
  const t = String(raw).replace(/\s+/g, ' ').trim();
  if(t && t !== n.text){
    if(!n.__new) pushUndo('改文字：' + clip(t, 14));
    n.text = t;
    delete n.rich;                 // v56：文字变了，旧片段索引不再匹配，宁可丢样式不可丢字
  }
  n.__new = false;
  render(); save(); refreshBar();
}
function cancelEdit(){
  if(!editing) return;
  tsBarHide();
  const n = editing;
  editing = null;
  if(n.__new){
    const p = n.parent;
    if(p) p.children.splice(p.children.indexOf(n), 1);
    if(undoStack.length) undoStack.pop();
    selected = null;
    render(); refreshBar();
    return;
  }
  render(); refreshBar();
}

/* ---------- 右键菜单 ---------- */
function showCtx(x, y){
  if(!selected) return;
  /* 关掉任何残留的文字选区，避免安卓长按后系统「复制/搜索/翻译」选择条压在我们的菜单上 */
  if(window.getSelection){ try{ window.getSelection().removeAllRanges(); }catch(_){} }
  const items = ctxMenu.querySelectorAll('[data-act]');
  items.forEach(d => d.removeAttribute('disabled'));
  if(selected === root){
    ctxMenu.querySelector('[data-act="del"]').setAttribute('disabled', '1');
    ctxMenu.querySelector('[data-act="up"]').setAttribute('disabled', '1');
    ctxMenu.querySelector('[data-act="down"]').setAttribute('disabled', '1');
  }
  if(selected.parent && selected.parent.children[0] === selected) ctxMenu.querySelector('[data-act="up"]').setAttribute('disabled', '1');
  if(selected.parent && selected.parent.children[selected.parent.children.length - 1] === selected) ctxMenu.querySelector('[data-act="down"]').setAttribute('disabled', '1');
  if(!selected.children.length) ctxMenu.querySelector('[data-act="delkids"]').setAttribute('disabled', '1');
  /* 根节点没有「同级」概念，复制 / 克隆它也没意义；剪贴板空时粘贴不可用 */
  if(selected === root){
    ['copy','clone'].forEach(a => ctxMenu.querySelector('[data-act="' + a + '"]').setAttribute('disabled', '1'));
  }
  if(!clipTree) ctxMenu.querySelector('[data-act="paste"]').setAttribute('disabled', '1');
  /* N3：没挂链接就别让「打开链接」能点（灰掉比点了弹一句「没有链接」更省事） */
  if(!linkOf(selected)) ctxMenu.querySelector('[data-act="openlink"]').setAttribute('disabled', '1');
  /* N12：没图时「查看大图 / 移除图片」无事可做；有图时「插入图片」变成「更换图片」 */
  ['imgview', 'imgdel'].forEach(a => {
    const el = ctxMenu.querySelector('[data-act="' + a + '"]');
    if(!el) return;
    if(selected && selected.img) el.removeAttribute('disabled'); else el.setAttribute('disabled', '1');
  });
  const imgAddAct = ctxMenu.querySelector('[data-act="imgadd"]');
  if(imgAddAct && imgAddAct.firstChild && imgAddAct.firstChild.nodeType === 3)
    imgAddAct.firstChild.nodeValue = tr((selected && selected.img) ? '更换图片…' : '插入图片…');
  /* v65：统一外框 —— 单节点 bd 与多节点 gb 都算「当前有外框」 */
  const curFrame = frameOf();
  ['bdedit', 'bddel', 'bdclr'].forEach(a => {
    const el = ctxMenu.querySelector('[data-act="' + a + '"]');
    if(!el) return;
    if(curFrame) el.removeAttribute('disabled'); else el.setAttribute('disabled', '1');
  });
  /* N11：联系至少要两个能当端点的对象，否则点了也是白点 */
  const rlkBtn = ctxMenu.querySelector('[data-act="rlkadd"]');
  if(rlkBtn){ if(rlkOptions().length >= 2) rlkBtn.removeAttribute('disabled'); else rlkBtn.setAttribute('disabled', '1'); }
  /* P2：「添加概要」要求选中的是同一父节点下的 2 个以上**真实**子节点；
     「编辑 / 删除概要」只在选中的本身就是概要主题时可用 */
  const sAdd = ctxMenu.querySelector('[data-act="sumadd"]');
  if(sAdd){ if(sumTargets()) sAdd.removeAttribute('disabled'); else sAdd.setAttribute('disabled', '1'); }
  ['sumedit', 'sumdel'].forEach(a => {
    const el = ctxMenu.querySelector('[data-act="' + a + '"]');
    if(!el) return;
    if(selected && selected.sum) el.removeAttribute('disabled'); else el.setAttribute('disabled', '1');
  });
  /* v65：只有一套外框色板，当前框是 bd 还是 gb 都能高亮出正在用的那一档 */
  const curFrameCol = frameColor();
  ctxMenu.querySelectorAll('#ctx-bd .sw[data-color]').forEach(d => {
    d.classList.toggle('on', !!curFrameCol && d.getAttribute('data-color') === curFrameCol);
  });
  /* N5：把当前节点已有的标记高亮出来，用户一眼知道它是哪一档 */
  const curMark = selected.mark || '';
  ctxMenu.querySelectorAll('.mk[data-mark]').forEach(d => {
    d.classList.toggle('on', !!curMark && d.getAttribute('data-mark') === curMark);
  });
  /* N2：菜单文案跟着状态走（整批都完成了就写「取消完成」）。
     只改第一个文本节点，别碰后面那个 <kbd>。 */
  const doneAct = ctxMenu.querySelector('[data-act="done"]');
  if(doneAct && doneAct.firstChild && doneAct.firstChild.nodeType === 3){
    const list = (selectedSet.size > 1 && selectedSet.has(selected)) ? selectionRoots() : [selected];
    const allDone = list.length > 0 && list.every(t => t.done === true);
    doneAct.firstChild.nodeValue = allDone ? tr('取消完成') : tr('标记完成');
  }
  ctxMenu.classList.add('show');
  /* 先按「当前可视高度」把上限写死，再量高。
     CSS 里的 100dvh 只是兜底：真机地址栏弹出时 innerHeight 才是准数，
     而如果 h 量出来 > innerHeight，下面那句 Math.max(8, innerHeight-h-8) 会退化成 8，
     菜单从 8px 往下铺，底部就永远有几十像素留在屏幕外 —— 「删除所有子节点 / 删除该节点」正是这样丢的。 */
  const maxH = Math.max(160, window.innerHeight - 16);
  ctxMenu.style.maxHeight = maxH + 'px';
  const w = ctxMenu.offsetWidth, h = ctxMenu.offsetHeight;
  ctxMenu.style.left = Math.max(8, Math.min(x, window.innerWidth  - w - 8)) + 'px';
  ctxMenu.style.top  = Math.max(8, Math.min(y, window.innerHeight - h - 8)) + 'px';
}
function hideCtx(){ ctxMenu.classList.remove('show'); }
ctxMenu.addEventListener('click', e => {
  const d = e.target.closest('[data-act]');
  if(!d) return;
  hideCtx();
  const a = d.getAttribute('data-act');
  if(a === 'add') addChild(selected);
  else if(a === 'sib') addSibling(selected);
  else if(a === 'edit') startEdit(selected);
  else if(a === 'note') openNote(selected);
  else if(a === 'link') openLinkDlg(selected);        // N3
  else if(a === 'openlink') openLink(selected);       // N3
  else if(a === 'imgadd')  imgPick(selected);         // N12：插入 / 更换图片
  else if(a === 'imgview') openImgView(selected);
  else if(a === 'imgdel')  imgDel(selected);
  else if(a === 'done') setNodeDone(selected);
  else if(a === 'bdadd')  frameAdd();                 // v65：统一外框（单选 / 多选自动分流）
  else if(a === 'bdedit') frameEdit();
  else if(a === 'bddel')  frameDel();
  else if(a === 'bdcolor') frameSetColor(d.getAttribute('data-color'));
  else if(a === 'bdclr')   frameSetColor(null);
  else if(a === 'rlkadd')  openRlinkDlg();             // N11：联系
  else if(a === 'sumadd')  sumAdd();                  // P2：概要
  else if(a === 'sumedit') sumEdit(selected);
  else if(a === 'sumdel')  sumDel(selected);
  else if(a === 'up') moveNode(selected, -1);
  else if(a === 'down') moveNode(selected, 1);
  else if(a === 'delkids') deleteChildren(selected);
  else if(a === 'del') deleteNode(selected);
  else if(a === 'copy')  copySubtree(selected);
  else if(a === 'paste') pasteSubtree(selected);
  else if(a === 'clone') cloneNode(selected);
  else if(a === 'copytext') copyAsText(selected, 'text');
  else if(a === 'copymd')   copyAsText(selected, 'md');
  else if(a === 'foldsel')   collapseSelection(true);
  else if(a === 'unfoldsel') collapseSelection(false);
  else if(a === 'color') setNodeColor(selected, d.getAttribute('data-color'));
  else if(a === 'clrcolor') setNodeColor(selected, null);
  else if(a === 'mark') setNodeMark(selected, d.getAttribute('data-mark') || null);
});
/* 高亮色块：右键菜单里那排小圆点（color 字段早就支持，这里只是把入口补上） */
(function buildSwatches(){
  const row = document.getElementById('ctx-sw');
  if(!row) return;
  NODE_COLORS.forEach(c => {
    const s = document.createElement('span');
    s.className = 'sw';
    s.style.background = c;
    s.setAttribute('data-act', 'color');
    s.setAttribute('data-color', c);
    s.title = '把这条分支高亮成这个颜色';
    row.appendChild(s);
  });
})();
/* v65：分组框色板已并入下面统一的外框色板（只保留一个功能点）。 */
/* N8：外框色板（与「高亮」同一套 .sw 视觉，但走独立的 data-act='bdcolor'，
   点下去 = 定色；没框的时候顺手就把框加上，省一次往返） */
(function buildBdSwatches(){
  const row = document.getElementById('ctx-bd');
  if(!row) return;
  BD_COLORS.forEach(c => {
    const s = document.createElement('span');
    s.className = 'sw';
    s.style.background = c;
    s.setAttribute('data-act', 'bdcolor');
    s.setAttribute('data-color', c);
    s.title = '把外框改成这个颜色';
    row.appendChild(s);
  });
})();
/* N5：语义标记按钮（按 MARKS 顺序生成，「清除」那一颗已经在 HTML 里了） */
(function buildMarkRow(){
  const row = document.getElementById('ctx-mk');
  if(!row) return;
  const clear = row.querySelector('.mk.clear');
  MARKS.forEach(m => {
    const s = document.createElement('span');
    s.className = 'mk';
    s.setAttribute('data-act', 'mark');
    s.setAttribute('data-mark', m.key);
    s.textContent = m.ic;
    s.title = trf('标记为「{m}」（再点一次取消）', { m: tr(m.label) });
    row.insertBefore(s, clear);
  });
})();

/* ---------- 提示 ---------- */
let toastTimer = null;
/* O7：统一的提示入口。
   以前失败提示只有一句「导出失败」—— 用户知道错了，却不知道下一步能做什么。
   notify(kind, title, hint)：kind ∈ info / ok / warn / err；hint 是可选的第二行「怎么办」。 */
function notify(kind, title, hint){
  if(!toastEl) return;
  toastEl.className = (kind && kind !== 'info') ? ('t-' + kind) : '';
  toastEl.innerHTML = escapeHtml(String(title == null ? '' : title)) +
                      (hint ? '<span class="th">' + escapeHtml(String(hint)) + '</span>' : '');
  void toastEl.offsetWidth;                  // 强制回流：连续两次不同颜色的提示也能重放过渡
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), hint ? 4600 : 2400);
}
/* N7：以前这一版把第二个参数吞了 —— 调用点写了 hint（比如「不对就按 Ctrl+Z 撤回来」）
   却从来没显示过。现在原样透传，老的调用点一个字都不用改。 */
function toast(msg, hint){ notify('info', msg, hint); }
function toastOk(msg, hint){ notify('ok', msg, hint); }
function toastWarn(msg, hint){ notify('warn', msg, hint); }
function toastErr(msg, hint){ notify('err', msg, hint); }

