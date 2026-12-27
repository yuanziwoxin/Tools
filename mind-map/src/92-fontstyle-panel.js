/* ================= v56 P1：文字样式面板 =================
   L1 全局 / L2 按类型写 fontPref（偏好，不进 serialize）；L3 当前对象写 obj.font（内容，进 serialize）。
   所有输出都经 tsNorm() 白名单，外部数据带不进任意 hex / 字体族 / 绝对 px。 */
const fontstyleEl = document.getElementById('fontstyle');
let fsScope = 'global', fsKind = 'node';
const FS_SCOPES = /^(global|kind|object)$/, FS_KINDS = /^(node|bd|gb)$/;

function fsResolve(){
  if(fsScope === 'global') return { kind: 'node', pref: fontPref.global, obj: null, persist: 'pref' };
  if(fsScope === 'kind')   return { kind: fsKind, pref: fontPref[fsKind], obj: null, persist: 'pref' };
  const n = selected || root, k = fsKind;
  if(k === 'node') return { kind: 'node', pref: null, obj: n, persist: 'obj' };
  /* v65：外框统一 —— 单节点 bd 与多节点 gb 都从「外框标题」这一档进入 */
  if(k === 'bd'){
    const g = ((root && root.groups) || []).find(x => x.id === (n && n.gb));
    return { kind: 'bd', pref: null, obj: (n && n.bd) || g || null, persist: 'obj' };
  }
  const g = ((root && root.groups) || []).find(x => x.id === (n && n.gb));
  return { kind: 'gb', pref: null, obj: g || null, persist: 'obj' };
}
function fsCurrent(){
  const r = fsResolve();
  if(r.persist === 'pref') return tsNorm(r.pref);
  return tsNorm(r.obj && r.obj.font);
}
function tsSyncUI(){
  if(!fontstyleEl) return;
  Array.from(document.querySelectorAll('[data-fs-scope]')).forEach(b => b.classList.toggle('on', b.dataset.fsScope === fsScope));
  const kr = document.getElementById('fst-kind-row');
  if(kr) kr.style.display = (fsScope === 'global') ? 'none' : '';
  const kindSel = document.getElementById('fst-kind');
  if(kindSel) kindSel.value = fsKind;
  const cur = fsCurrent(), sizeSel = document.getElementById('fst-fs');
  if(sizeSel) sizeSel.value = cur.fs ? String(cur.fs) : '';
  Array.from(document.querySelectorAll('[data-fs-toggle]')).forEach(b => b.classList.toggle('on', !!cur[b.dataset.fsToggle]));
  Array.from(document.querySelectorAll('[data-fs-color]')).forEach(b => b.classList.toggle('on', (cur.c || 'ink') === b.dataset.fsColor));
  const pv = document.getElementById('fst-preview');
  if(pv){ pv.textContent = tr('示例文字 Aa 项目里程碑'); pv.setAttribute('style', runStyle(cur)); }
  const note = document.getElementById('fst-note');
  if(note) note.textContent = (fsScope === 'object' && !fsResolve().obj)
    ? tr('当前对象：还没有这个对象，先选中带外框或分组框的节点') : '';
}
function fsApply(mut){
  const r = fsResolve();
  if(r.persist === 'obj' && !r.obj){ toast(tr('当前对象：还没有这个对象，先选中带外框或分组框的节点')); return; }
  const cur = Object.assign({}, fsCurrent());
  mut(cur);
  const next = tsNorm(cur);
  if(r.persist === 'pref'){
    if(r.pref === fontPref.global) fontPref.global = next; else fontPref[r.kind] = next;
    applyPrefs(); savePrefs();
  }else{
    pushUndo(tr('改文字样式'));
    if(tsHas(next)) r.obj.font = next; else delete r.obj.font;
    save();
  }
  render(); tsSyncUI();
}
function openFontStyle(){ tsSyncUI(); tsInlineSync(); fontstyleEl.classList.add('show'); dlgOpenEl(fontstyleEl); }
function closeFontStyle(){ fontstyleEl.classList.remove('show'); dlgCloseEl(fontstyleEl); }

/* ---------- 自动备份：面板开关 ---------- */
const bpanelEl = document.getElementById('bpanel');
function openBk(){ bkUpdateUI(); bpanelEl.classList.add('show'); dlgOpenEl(bpanelEl); }
function closeBk(){ bpanelEl.classList.remove('show'); dlgCloseEl(bpanelEl); }

document.getElementById('btn-fontstyle').onclick = openFontStyle;
document.getElementById('fst-close').onclick     = closeFontStyle;
document.getElementById('fst-done').onclick      = closeFontStyle;
fontstyleEl.addEventListener('mousedown', e => { if(e.target === fontstyleEl) closeFontStyle(); });
Array.from(document.querySelectorAll('[data-fs-scope]')).forEach(b => b.addEventListener('click', () => {
  fsScope = FS_SCOPES.test(b.dataset.fsScope) ? b.dataset.fsScope : 'global'; tsSyncUI();
}));
document.getElementById('fst-kind').onchange = e => {
  fsKind = FS_KINDS.test(e.target.value) ? e.target.value : 'node'; tsSyncUI();
};
document.getElementById('fst-fs').onchange = e => {
  const v = parseInt(e.target.value, 10) || 0;
  fsApply(c => { if(v) c.fs = v; else delete c.fs; });
};
Array.from(document.querySelectorAll('[data-fs-toggle]')).forEach(b => b.addEventListener('click', () => {
  const k = b.dataset.fsToggle; fsApply(c => { if(c[k]) delete c[k]; else c[k] = 1; });
}));
Array.from(document.querySelectorAll('[data-fs-color]')).forEach(b => b.addEventListener('click', () => {
  const v = b.dataset.fsColor; fsApply(c => { if(v === 'ink') delete c.c; else c.c = v; });
}));
document.getElementById('fst-reset').onclick = () => fsApply(c => Object.keys(c).forEach(k => delete c[k]));

