
/* 打印 / 另存为 PDF */
/* C2：备注不是节点 DOM 的一部分，打印时得单独铺一块（只在 @media print 里可见） */
function renderPrintNotes(){
  const el = document.getElementById('print-notes');
  if(!el) return;
  const list = notedNodes(root);
  /* N3：打印出来的纸上不能点角标，所以链接得把**地址本身**印出来才有意义 ——
     跟备注同一块、同一套排版，放在备注后面。 */
  const lks = linkedNodes(root).filter(n => linkKind(linkOf(n)) !== 'bad');
  let h = list.length
    ? '<h3>备注</h3>' + list.map((n, i) =>
        '<div><b>' + (i + 1) + '. ' + escapeHtml(notePath(n)) + '：</b>' +
        escapeHtml(String(n.note).replace(/\s*\n\s*/g, '　')) + '</div>').join('')
    : '';
  if(lks.length){
    h += '<h3>链接</h3>' + lks.map(n =>
      '<div><b>' + escapeHtml(notePath(n)) + '：</b>' + escapeHtml(linkOf(n)) + '</div>').join('');
  }
  el.innerHTML = h;
}
function printView(){
  if(editing) commitEdit();
  renderPrintNotes();
  const b = bounds();
  const prevT = viewport.style.transform, prevH = stage.style.height, prevW = stage.style.width;
  viewport.style.transform = 'translate(20px,' + (20 - b.minY) + 'px) scale(1)';
  stage.style.height = (b.maxY - b.minY + 80) + 'px';
  stage.style.width  = (b.maxX + 60) + 'px';
  svg.setAttribute('width', b.maxX + 60);
  svg.setAttribute('height', (b.maxY - b.minY) + 80);
  window.print();
  setTimeout(() => {
    viewport.style.transform = prevT; stage.style.height = prevH; stage.style.width = prevW;
    render();
  }, 400);
}

/* 把当前导图写回页面源码，生成一份新的独立 HTML（含全部编辑能力）。
   用克隆节点而不是实时 DOM：自动备份会频繁调用它，不能顺手把弹层关掉、也不能带上粘贴框里的原文。 */
function buildStandaloneHtml(inline, doc){
  const clone = document.documentElement.cloneNode(true);
  /* v71：把当前勾选的常用按钮写进导出件的 <html> 属性，跟 fontstyle / layout 一样换机器打开也保留。
     直接读运行时的 hdrPrimaryPref —— 自定义面板刚改完就能导出，不依赖 applyPrefs 的调用时机；
     encodeURIComponent 避开属性里的引号，空名单也能原样带出去。
     v72：再带一份完整的偏好快照。老属性留着兼容旧版本读法，新快照负责把语言 / 层级 /
     导出方式 / 粘贴箭头这类此前漏掉的偏好也一并带走；自动备份走同一路径。 */
  clone.setAttribute('data-hdrprimary', encodeURIComponent(JSON.stringify(hdrPrimaryPref)));
  clone.setAttribute('data-prefs', encodeURIComponent(JSON.stringify(prefsSnapshot())));
  clone.querySelectorAll('.overlay').forEach(o => o.classList.remove('show'));
  /* 只清状态、不删元素：脚本启动时会对这些元素绑定事件，删掉会让生成的文件直接报错 */
  const toastEl = clone.querySelector('#toast'); if(toastEl) toastEl.textContent = '';
  const gh = clone.querySelector('#dragghost'); if(gh){ gh.textContent = ''; gh.className = ''; }
  ['#paste', '#rootname', '#nt-text'].forEach(sel => {     // 不要把粘贴的原文 / 正在编辑的备注塞进备份文件
    const el = clone.querySelector(sel);
    if(el){ if(el.tagName === 'TEXTAREA') el.textContent = ''; else el.removeAttribute('value'); }
  });
  const pn = clone.querySelector('#print-notes'); if(pn) pn.textContent = '';
  /* v50：大图浮层 / 悬停预览此刻可能正显示**原图** data URL。不清掉的话，
     导出件会把原图再内联一份（一张几十 MB 的图白白翻一倍）；说明行里也还是
     上一位用户的运行时文本。只清内容、不删元素 —— 启动时要给它们绑事件。 */
  ['#iv-img', '#ih-img'].forEach(sel => {
    const el = clone.querySelector(sel);
    if(el){ el.removeAttribute('src'); el.setAttribute('alt', ''); }
  });
  ['#iv-info', '#ih-cap'].forEach(sel => {
    const el = clone.querySelector(sel);
    if(el) el.textContent = '';
  });
  let html = '<!DOCTYPE html>\n' + clone.outerHTML;
  const start = html.indexOf('const DATA = ');
  if(start < 0) throw new Error('未找到数据块');
  const end = html.indexOf('\n};', start);
  if(end < 0) throw new Error('未找到数据块结尾');
  // end 指向 “};” 前面那个换行；end+3 正好跳过 “\n};”，兼容 LF / CRLF
  /* doc 是调用方在任何 await 之前同步取好的快照；不传才现取（保持老调用点可用） */
  let out = html.slice(0, start) + 'const DATA = ' + JSON.stringify(doc || serialize(root), null, 2) + ';' + html.slice(end + 3);
  /* v50：把当前导图引用的原图整块内联。换台机器 / 换浏览器 / 换源打开，图依然是原始字节，
     而且仍然是**一个 HTML 文件** —— 单文件流转的体验一点不丢。 */
  const s2 = out.indexOf('const IMG_DATA = ');
  const e2 = s2 >= 0 ? out.indexOf('/*<<IMG_DATA_END>>*/', s2) : -1;
  if(e2 >= 0){
    /* 用标记而不是 `\n};` 收尾：替换后的 IMG_DATA 是**单行**，导出件再次导出时
       按换行找结尾会扑空，新插的图就悄悄留在了旧文件里。标记留在输出里，可反复替换。 */
    out = out.slice(0, s2) + 'const IMG_DATA = ' + JSON.stringify(inline || {}) + ';\n' + out.slice(e2);
  }
  // 换一个存储钥匙，导出件不会因为本机缓存而串味（**原图库 IMG_DB 不能跟着换**）
  const key = 'mm-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  out = out.replace(/const STORE_KEY = '[^']*';/, "const STORE_KEY = '" + key + "';");
  return out;
}
async function exportHtml(){
  if(editing){ const ta = document.querySelector('.node .editor'); if(ta) ta.blur(); }
  hideCtx(); closeModal(); closeWelcome(); closeExport();
  document.querySelectorAll('.overlay').forEach(o => o.classList.remove('show'));
  try{
    const doc = serialize(root);                       // 快照先取，再 await 原图
    const out = buildStandaloneHtml(await imgInlineFor(imgCollectOids(doc, new Set())), doc);
    const r = await saveOut((sourceName || suggestName()) + tr('-思维导图.html'), out, 'text/html;charset=utf-8',
      { description: '网页', accept: { 'text/html': ['.html', '.htm'] } });
    if(r !== 'cancel') toast(tr('已导出独立 HTML（含全部内容与编辑能力）'));
  }catch(err){ toastErr(tr('生成独立网页失败'), (err.message || tr('未知错误')) + tr('；可改用「导出 → 导图数据 .json」分享给对方')); }
}

