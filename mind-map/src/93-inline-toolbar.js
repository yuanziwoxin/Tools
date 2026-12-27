/* ================= v57 P2：选中文字的浮选工具栏 =================
   选区只从编辑态 textarea 的 selectionStart/End 读（画布上 user-select:none，
   放开拖选会和节点拖动 / 框选抢手势）。选区是纯数字，render() 重建 DOM 之后
   captureEditing / restoreEditing 会把它接回去，不需要存 DOM Range。
   应用样式的顺序固定：pushUndo -> tsApplyRange -> render -> save。 */
function tsBarHide(){ const b = document.getElementById('tsbar'); if(b) b.classList.remove('show'); }
function tsSyncBar(){
  const bar = document.getElementById('tsbar');
  if(!bar) return;
  const n = editing;
  const ta = n && n.el && n.el.querySelector('.editor');
  const a = ta ? ta.selectionStart : 0, b = ta ? ta.selectionEnd : 0;
  if(!ta || !(b > a)){ bar.classList.remove('show'); return; }
  const st = tsStyleAt(n, 'text', 'node', a, b);
  Array.from(bar.querySelectorAll('[data-ts]')).forEach(btn => {
    const k = btn.dataset.ts;
    let on = false;
    if(k === 'b' || k === 'i' || k === 'u' || k === 's') on = !!st[k];
    else if(k === 'fs-') on = (st.fs || 0) < 0;
    else if(k === 'fs+') on = (st.fs || 0) > 0;
    else if(k.indexOf('c:') === 0) on = (st.c || 'ink') === k.slice(2);
    btn.classList.toggle('on', on);
  });
  const pv = document.getElementById('ts-preview');
  if(pv){
    pv.textContent = '';
    const lab = document.createElement('span');
    lab.textContent = ta.value.slice(a, b);
    const css = runStyle(st); if(css) lab.setAttribute('style', css);
    pv.appendChild(document.createTextNode(trf('选中 {n} 个字 · ', { n: b - a })));
    pv.appendChild(lab);
  }
  bar.classList.add('show');
  const r = ta.getBoundingClientRect(), vw = window.innerWidth || 1280;
  bar.style.left = Math.max(8, Math.min(vw - (bar.offsetWidth || 320) - 8, r.left)) + 'px';
  const h = bar.offsetHeight || 70;
  bar.style.top = (r.top - h - 8 >= 8 ? r.top - h - 8 : r.bottom + 8) + 'px';
}
function tsApplyFromEditor(mut){
  const n = editing;
  const ta = n && n.el && n.el.querySelector('.editor');
  if(!n || !ta){ toast(tr('先双击节点，选中要调整的几个字')); return; }
  const a = ta.selectionStart, b = ta.selectionEnd;
  if(!(b > a)){ toast(tr('先选中要调整的几个字')); return; }
  /* 编辑框里还有没落盘的字：先规整保存，让用户重选一次。
     绝不拿旧 text 的偏移去套新文字 —— 那样会把样式加到错误的几个字上。 */
  if(ta.value !== n.text){
    commitEdit(); startEdit(n);
    toast(tr('文字已保存，请重新选中要调整的部分'));
    return;
  }
  pushUndo(tr('改选中文字样式'));
  tsApplyRange(n, 'text', a, b, mut);
  render(); save(); refreshBar();
  toast(trf('已对选中的 {n} 个字调整样式', { n: b - a }));
}
const TS_MUTS = {
  b: c => { if(c.b) delete c.b; else c.b = 1; },
  i: c => { if(c.i) delete c.i; else c.i = 1; },
  u: c => { if(c.u) delete c.u; else c.u = 1; },
  s: c => { if(c.s) delete c.s; else c.s = 1; },
  'fs-': c => { const v = Math.max(-2, (c.fs || 0) - 1); if(v) c.fs = v; else delete c.fs; },
  'fs+': c => { const v = Math.min(3, (c.fs || 0) + 1); if(v) c.fs = v; else delete c.fs; },
  clear: c => Object.keys(c).forEach(k => delete c[k])
};
Array.from(document.querySelectorAll('#tsbar [data-ts]')).forEach(btn => {
  /* 关键：不让按钮抢焦点。textarea 一 blur 就会 commitEdit，选区也就没了。 */
  btn.addEventListener('mousedown', e => e.preventDefault());
  btn.addEventListener('click', () => {
    const k = btn.dataset.ts;
    const mut = TS_MUTS[k] || (k.indexOf('c:') === 0
      ? (c => { const v = k.slice(2); if(v === 'ink') delete c.c; else c.c = v; }) : null);
    if(mut) tsApplyFromEditor(mut);
  });
});

/* ---- v58 P3：文字样式面板里的「行内片段」----
   P2 的浮选工具栏只服务节点编辑态；外框标题 / 分组框标题用 contenteditable，
   联系说明是浮层里的 input，选区形态都不一样。这里统一用面板自己的 textarea：
   选区是纯数字，render() 全量重建 DOM 之后照样接得回来，不必存 DOM Range。
   四类对象共用 tsApplyRange()，数据契约与 P1/P2 完全一致。 */
const inlineObjEl  = document.getElementById('fst-inline-obj');
const inlineTextEl = document.getElementById('fst-inline-text');
function tsInlineTarget(){
  const k = inlineObjEl ? inlineObjEl.value : 'node';
  const n = selected || root;
  if(k === 'bd'){
    let t = (n && n.bd) ? n : null;
    if(!t && root) t = (root.children || []).filter(c => c.bd)[0] || null;
    return (t && t.bd) ? { obj: t.bd, key: 't', kind: 'bd' } : null;
  }
  if(k === 'gb'){
    const g = (root && root.groups || [])[0];
    return g ? { obj: g, key: 't', kind: 'gb' } : null;
  }
  if(k === 'rlk'){
    const lk = (root && root.links || [])[0];
    return lk ? { obj: lk, key: 't', kind: 'node' } : null;
  }
  return n ? { obj: n, key: 'text', kind: 'node' } : null;
}
function tsInlineSync(){
  if(!inlineTextEl) return;
  const t = tsInlineTarget();
  const pv = document.getElementById('fst-inline-preview');
  if(!t){
    inlineTextEl.value = ''; inlineTextEl.disabled = true;
    inlineTextEl.placeholder = tr('画布上还没有这个对象');
    if(pv) pv.textContent = '';
    return;
  }
  inlineTextEl.disabled = false;
  /* 重画 textarea 的 value 会把光标推到末尾 —— 先记下纯数字选区，写完接回来。
     这样 render() 末尾同步面板时，用户正在选的字不会被冲掉。 */
  const _a = inlineTextEl.selectionStart || 0, _b = inlineTextEl.selectionEnd || 0;
  inlineTextEl.value = plainText(t.obj, t.key);
  try{
    inlineTextEl.setSelectionRange(Math.min(_a, inlineTextEl.value.length),
                                   Math.min(_b, inlineTextEl.value.length));
  }catch(e){}
  if(pv){ renderRuns(pv, t.obj, t.key, t.kind); if(!pv.textContent) pv.textContent = tr('（空文字）'); }
  const a = inlineTextEl.selectionStart || 0, b = inlineTextEl.selectionEnd || 0;
  const st = (b > a) ? tsStyleAt(t.obj, t.key, t.kind, a, b) : {};
  Array.from(document.querySelectorAll('[data-ts-inline]')).forEach(btn => {
    const k = btn.dataset.tsInline;
    let on = false;
    if(['b','i','u','s'].indexOf(k) >= 0) on = !!st[k];
    else if(k === 'fs-') on = (st.fs || 0) < 0;
    else if(k === 'fs+') on = (st.fs || 0) > 0;
    else if(k.indexOf('c:') === 0) on = (st.c || 'ink') === k.slice(2);
    btn.classList.toggle('on', on);
  });
}
function tsInlineApply(mut){
  const t = tsInlineTarget();
  if(!t || !inlineTextEl || inlineTextEl.disabled){
    toast(tr('先选中一个节点 / 外框 / 分组框 / 联系')); return;
  }
  const a = inlineTextEl.selectionStart, b = inlineTextEl.selectionEnd;
  if(!(b > a)){ toast(tr('先在文字里选中要调整的几个字')); return; }
  /* 与 P2 同一条防错：框里改过字就先同步，绝不拿旧 text 的偏移套新文字 */
  if(inlineTextEl.value !== plainText(t.obj, t.key)){
    tsInlineSync(); toast(tr('文字已同步，请重新选中要调整的部分')); return;
  }
  pushUndo(tr('改选中文字样式'));
  tsApplyRange(t.obj, t.key, a, b, mut);
  render(); save(); refreshBar();
  tsInlineSync();
  try{ inlineTextEl.setSelectionRange(a, b); }catch(e){}
  tsInlineSync();
}
if(inlineObjEl) inlineObjEl.addEventListener('change', tsInlineSync);
if(inlineTextEl) ['select','mouseup','keyup'].forEach(t => inlineTextEl.addEventListener(t, tsInlineSync));
Array.from(document.querySelectorAll('[data-ts-inline]')).forEach(btn => {
  btn.addEventListener('click', () => {
    const k = btn.dataset.tsInline;
    const mut = TS_MUTS[k] || (k.indexOf('c:') === 0
      ? (c => { const v = k.slice(2); if(v === 'ink') delete c.c; else c.c = v; }) : null);
    if(mut) tsInlineApply(mut);
  });
});

document.getElementById('btn-bak').onclick  = openBk;
document.getElementById('bk-x').onclick      = closeBk;
/* O6 顺手修掉一个既有 bug：这个按钮原来的 id 是 bk-close，而「批量文本工具」的 ✕ 也叫
   bk-close（id 重复）。getElementById 只认第一个，于是两处赋值全落在批量面板那颗 ✕ 上 ——
   结果①批量面板的 ✕ 点了会去关「自动备份」（关不掉自己），②这里这颗「关闭」按钮压根没绑上。
   现在改成唯一 id，各回各家。 */
document.getElementById('bkp-close').onclick = closeBk;
bpanelEl.addEventListener('mousedown', e => { if(e.target === bpanelEl) closeBk(); });
document.getElementById('bk-pick').onclick  = () => { closeBk(); bkPick(); };
document.getElementById('bk-now').onclick   = () => { if(bkState === 'on') bkWriteNow(true); else { toast(tr('请先选择备份目录')); openBk(); } };
document.getElementById('bk-resume').onclick = () => bkResume();
document.getElementById('bk-off').onclick   = () => { closeBk(); if(bkState === 'off') toast(tr('还没有开启')); else bkStop(); };

