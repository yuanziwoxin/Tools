/* ---- 导出面板 ---- */
const exportEl = document.getElementById('export');
/* ---------- A6：导出范围 —— 整张 / 仅选中分支 ----------
   没有给十几个导出函数各加一个「根」参数（PPT 整图内部还会自己重新 render，那样改到处是坑），
   而是导出期间临时把全局 root 换成「选中分支的一份深拷贝」：
   bounds / pptMeasure / buildStandaloneHtml / 文件名 全都自动跟着收窄，导出结束再换回来。
   副本是独立的，导出过程里怎么折腾都碰不到原树。 */
/* 以面板上那个复选框的「当前状态」为准，不另存一份可能过期的是/否：
   没选中节点时它是禁用的，就算上次勾过，这一回也只会导出整张，和界面上看到的一致。 */
function exportScopeNode(){
  const cb = document.getElementById('e-scope');
  if(!cb || !cb.checked || cb.disabled) return null;
  return (selected && selected !== root) ? selected : null;
}
function exportRoot(){ return exportScopeNode() || root; }
async function withExportScope(fn){
  const r = exportScopeNode();
  if(!r) return fn();                        // 整张导出：完全走老路，一行都不多跑
  const savedRoot = root, savedSel = selected, savedView = viewDepth;
  const savedQ = findQuery, savedF = findFilter;
  const copy = build(JSON.parse(JSON.stringify(serialize(r))), 0);
  copy.parent = null; copy.collapsed = false;
  root = copy; selected = copy; viewDepth = 0;
  /* 「只看命中」开着时必须临时关掉：副本上的节点没算过 __hasHit，
     否则整棵副本会被当成「没命中」而折叠得只剩一个根。 */
  findQuery = ''; findFilter = false;
  exportScoping = true;
  clearTimeout(bkTimer);                     // 备份定时器别在这个窗口里写文件
  try{
    render();                                // 让 flat / bounds / 连线都按子树重算
    return await fn();                       // 必须 await：finally 要等「另存为」对话框走完
  }finally{
    root = savedRoot; selected = savedSel; viewDepth = savedView;
    findQuery = savedQ; findFilter = savedF;
    exportScoping = false;
    render();
    if(bkState === 'on') bkSchedule();
  }
}
function exportScopeSyncUI(){
  const cb = document.getElementById('e-scope');
  const note = document.getElementById('e-scope-note');
  const n = selected && selected !== root ? selected : null;
  if(cb){
    cb.checked = exportScopeSel && !!n;
    cb.disabled = !n;
  }
  if(note){
    note.innerHTML = n
      ? (trf('当前选中：<b>{n}</b>', { n: escapeHtml(clip(n.text, 20)) }) +
         trf('（含下级共 {c} 个节点）。勾选后，本次导出只出这一支，文件名也会用它。', { c: totalNodes(n) }))
      : tr('先在画布上选中一个节点（根节点不算），才能只导出这一支。');
  }
}
/* ---------- O4：导出面板的编号角标与「上次用到」标记 ----------
   11 种格式平铺会让人逐行读，所以按用途分了三组（HTML 里）；
   再给前 9 个按钮挂上 1–9 的编号角标（面板开着时按数字直接导出），
   并把上次用过的那个格式描边标记出来。 */
function exportFmtButtons(){
  return Array.prototype.slice.call(exportEl.querySelectorAll('.fmt'));
}
function initExportChips(){
  exportFmtButtons().forEach((b, i) => {
    if(i >= 9 || b.querySelector('.kbdnum')) return;      // 只有前 9 个有数字快捷键，角标也只在有快捷键时出现
    const s = document.createElement('span');
    s.className = 'kbdnum';
    s.textContent = String(i + 1);
    b.appendChild(s);
    b.title = '快捷键 ' + (i + 1);
  });
}
function markLastFmt(){
  exportFmtButtons().forEach(b => {
    const on = !!expFmt && b.getAttribute('data-fmt') === expFmt;
    b.classList.toggle('last', on);
    const old = b.querySelector('.lasttag');
    if(old) old.remove();
    if(on){
      const t = document.createElement('span');
      t.className = 'lasttag';
      t.textContent = '上次用到';
      b.appendChild(t);
    }
  });
}
function openExport(){
  document.getElementById('e-note').textContent =
    trf('当前共 {n} 个节点（屏幕上显示了 {v} 个）。文件名取自根节点名称。',
        { n: totalNodes(root), v: flat.length }) +
    (viewDepth ? trf('注意：现在只显示到第 {d} 层，PPT·整图一页 / 图片 / PDF 会按这个样子导出。', { d: viewDepth }) : '');
  /* 浏览器不支持直写磁盘（比如老版本）时，藏掉这个开关，省得勾了没用。
     注意要精确定位到「另存为」那一个 —— 上面还有一个长得一样的「导出范围」框。 */
  const box = document.getElementById('e-saveas');
  const way = box && box.closest('.save-way');
  if(way) way.style.display = (typeof window.showSaveFilePicker === 'function') ? '' : 'none';
  exportScopeSyncUI();
  markLastFmt();
  exportEl.classList.add('show');
  /* O6：焦点不停在那个「仅导出选中分支」复选框上（一进来就空格会误勾），
       改停在第一个格式按钮 */
  dlgOpenEl(exportEl, '.fmts .fmt');
}
function closeExport(){ exportEl.classList.remove('show'); dlgCloseEl(exportEl); }
function runExport(fmt){
  if(editing) commitEdit();
  tsLossyWarn(fmt);
  hideCtx();
  closeExport();
  /* O4：记住这次用的格式，下次打开面板把它标出来 */
  if(fmt){ expFmt = fmt; savePrefs(); }
  let p = null;
  try{
    p = withExportScope(() => {
      if(fmt === 'json') return exportJson();
      else if(fmt === 'md') return exportMarkdown();
      else if(fmt === 'opml') return exportOpml();
      else if(fmt === 'docx') return exportWord();
      else if(fmt === 'xlsx') return exportExcel();
      else if(fmt === 'pptx') return exportPptMap();
      else if(fmt === 'pptx2') return exportPptOutline();
      else if(fmt === 'xmind') return exportXmind();
      else if(fmt === 'png') return exportPng();
      else if(fmt === 'svg') return exportSvg();
      else if(fmt === 'pdf'){ toast(tr('在弹出的打印窗口里选择「另存为 PDF」')); printView(); return null; }
      else if(fmt === 'html') return exportHtml();
      return null;
    });
  }catch(e){ toastErr(tr('导出失败'), (e && e.message || tr('未知错误')) + tr('；可先用「导图数据 .json」保住内容再重试')); return; }
  if(p && typeof p.catch === 'function') p.catch(e => toastErr(tr('导出失败'), (e && e.message || tr('未知错误')) + tr('；可先用「导图数据 .json」保住内容再重试')));
}
(() => {
  const cb = document.getElementById('e-scope');
  if(!cb) return;
  cb.addEventListener('change', () => {
    exportScopeSel = cb.checked;
    exportScopeSyncUI();
    toast(exportScopeSel ? tr('本次只导出选中分支（关掉面板不会自动取消）') : tr('已恢复为导出整张导图'));
  });
})();
exportEl.querySelectorAll('.fmt').forEach(b => b.addEventListener('click', () => runExport(b.getAttribute('data-fmt'))));
initExportChips();
(() => {
  const cb = document.getElementById('e-saveas');
  if(!cb) return;
  cb.addEventListener('change', () => {
    saveViaDialog = cb.checked;
    savePrefs();
    toast(saveViaDialog ? tr('已改为「另存为」保存（文件不会被锁）') : tr('已改为直接下载（可能被 Windows 标记为来自互联网）'));
  });
})();
document.getElementById('e-close').onclick  = closeExport;
document.getElementById('e-cancel').onclick = closeExport;
exportEl.addEventListener('mousedown', e => { if(e.target === exportEl) closeExport(); });

document.getElementById('btn-export').onclick = () => { if(editing) commitEdit(); openExport(); };
function pickFileAndOpen(){
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,.xmind,.opml,application/json';
  inp.onchange = () => { if(inp.files && inp.files[0]) readFile(inp.files[0]); };
  inp.click();
}
document.getElementById('btn-open').onclick = () => {
  if(editing) commitEdit();
  if(root && root.children.length){
    confirmReplace(tr('打开新导图会替换当前内容'),
      trf('当前画布上有 <b>{c}</b> 个节点。支持本工具导出的 <b>.json</b>、XMind 导出的 <b>.xmind</b>，以及通用大纲 <b>.opml</b>。<br>',
          { c: totalNodes(root) }) +
      tr('想留个底？直接点下面的备份按钮：'),
      pickFileAndOpen);
    return;
  }
  pickFileAndOpen();
};
document.getElementById('btn-import').onclick = () => { if(editing) commitEdit(); openModal(); };
document.getElementById('btn-new').onclick = () => { if(editing) commitEdit(); newBlank(false); };

