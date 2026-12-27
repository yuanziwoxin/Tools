/* =====================================================================
   文件：导入文档 / 打开 / 保存 / 导出
   ===================================================================== */
const welcomeEl = document.getElementById('welcome');
const modalEl   = document.getElementById('modal');
const dropEl    = document.getElementById('drop');
const pasteEl   = document.getElementById('paste');
const fileEl    = document.getElementById('file');
const rootNameEl= document.getElementById('rootname');
const maxDepthEl= document.getElementById('maxdepth');
const keepNumEl = document.getElementById('keepnum');
const incListEl = document.getElementById('inclist');
const arrowChainEl = document.getElementById('arrowchain');   // 第 37 轮：↓ 串成流程链
const previewEl = document.getElementById('preview');
const summaryEl = document.getElementById('summary');
const okBtn     = document.getElementById('m-ok');

let pendingTree = null, pendingName = '';
/* B7：预览里被划掉的节点，按「0.1.2」这样的索引路径记（每次重新解析都会清空） */
let pendingExcluded = new Set();

function openModal(){ modalEl.classList.add('show'); arrowChainEl.checked = arrowChainPref; updatePreview(); dlgOpenEl(modalEl); }
function closeModal(){ modalEl.classList.remove('show'); dlgCloseEl(modalEl); }
function openWelcome(){ welcomeEl.classList.add('show'); dlgOpenEl(welcomeEl); }
function closeWelcome(){ welcomeEl.classList.remove('show'); dlgCloseEl(welcomeEl); }

/* ---------- B7：预览即编辑 ----------
   解析出来的每一个条目都带一个勾选框：不想进导图的直接取消勾选（整棵子树一起划掉），
   生成前就能看清「会得到什么」，省去生成后再大扫除。 */
function isPathOff(path){
  if(!path) return false;
  if(pendingExcluded.has(path)) return true;
  let p = path;
  while(p){
    const i = p.lastIndexOf('.');
    p = i < 0 ? '' : p.slice(0, i);
    if(p && pendingExcluded.has(p)) return true;
  }
  return false;
}
function walkPaths(tree, fn){
  (function w(n, path){
    fn(n, path);
    n.children.forEach((c, i) => w(c, path + (path ? '.' : '') + i));
  })(tree, '');
}
/* 被划掉的节点数（含各自下级） */
function countExcludedNodes(tree){
  let cnt = 0;
  walkPaths(tree, (n, path) => { if(path && pendingExcluded.has(path)) cnt += 1 + totalNodes(n); });
  return cnt;
}
/* 把被划掉的整棵摘掉，返回摘掉的数量 */
function pruneExcluded(tree){
  if(!pendingExcluded.size) return 0;
  const dead = new Set();
  walkPaths(tree, (n, path) => { if(path && pendingExcluded.has(path)) dead.add(n); });
  if(!dead.size) return 0;
  (function w(n){ n.children = n.children.filter(c => !dead.has(c)); n.children.forEach(w); })(tree);
  let cnt = 0;
  dead.forEach(n => { cnt += 1 + totalNodes(n); });
  return cnt;
}
/* 这次会生成多少个节点（已扣掉划掉的） */
function pendingCount(){
  if(!pendingTree) return 0;
  return Math.max(0, pendingTree.created - countExcludedNodes(pendingTree.tree));
}
function renderPendingPreview(){
  const r = pendingTree;
  if(!r) return;
  const excl = countExcludedNodes(r.tree);
  okBtn.disabled = pendingCount() <= 0;
  summaryEl.textContent = trf('识别为「{mode}」，共 {c} 个节点，{d} 层', { mode: r.mode, c: r.created, d: r.maxDepth }) +
    (r.cutDepth ? trf('（超出层数上限已忽略 {c} 项）', { c: r.cutDepth }) : '') +
    (r.cutCount ? trf('（已达 {max} 个节点上限）', { max: MAX_IMPORT_NODES }) : '') +
    (excl ? trf('；已划掉 {c} 个', { c: excl }) : '');
  previewEl.classList.add('ptree');
  const rows = ['<div class="pvbar"><span>' + tr('不要的条目可以取消勾选') + '</span><span class="spacer"></span>' +
                '<a href="#" data-pv="all">' + tr('全选') + '</a><a href="#" data-pv="none">' + tr('全不选') + '</a></div>'];
  walkPaths(r.tree, (n, path) => {
    if(rows.length > 400) return;
    const off = isPathOff(path);
    rows.push('<label class="pvrow' + (off ? ' off' : '') + '" data-pv-row="' + path + '" style="padding-left:' + (path.split('.').length - 1) * 14 + 'px">' +
      '<input type="checkbox" data-pv-path="' + path + '"' + (off ? '' : ' checked') +
      (path === '' ? ' disabled title="' + tr('中心主题，不能取消') + '"' : '') + '>' +
      '<span class="t">' + escapeHtml(n.text) + '</span></label>');
  });
  previewEl.innerHTML = rows.join('');
}
/* 预览：解析当前输入，生成可勾选的条目树 */
let previewTimer = null;
function updatePreview(){
  const src = pasteEl.value;
  if(!src.trim()){
    pendingTree = null; pendingExcluded = new Set(); okBtn.disabled = true;
    previewEl.classList.remove('ptree');
    previewEl.textContent = tr('（还没有内容）'); summaryEl.textContent = '';
    return;
  }
  const explicitRoot = rootNameEl.value.trim() || pendingName;
  const r = parseDoc(src, {
    rootName: (explicitRoot || tr('文档大纲')),
    maxDepth: parseInt(maxDepthEl.value, 10),
    keepNum: keepNumEl.checked,
    includeList: incListEl.checked,
    arrowChain: arrowChainEl.checked                 // 第 37 轮
  });
  // 既没指定根节点名、文档又只有一个顶层标题时，直接让那个标题当中心主题（更接近直觉）
  if(!explicitRoot && r.tree.children.length === 1){
    const only = r.tree.children[0];
    /* v68：换根时把整图级的 groups / links 一起带走，否则联系线和分组框定义会留在被丢掉的壳上 */
    if(r.tree.groups && !only.groups) only.groups = r.tree.groups;
    if(r.tree.links && !only.links) only.links = r.tree.links;
    r.tree = only;
  }
  pendingTree = r;
  pendingExcluded = new Set();
  renderPendingPreview();
}
/* 勾选 / 取消 / 全选 / 全不选 */
previewEl.addEventListener('change', e => {
  const cb = e.target.closest ? e.target.closest('input[data-pv-path]') : null;
  if(!cb) return;
  const p = cb.getAttribute('data-pv-path');
  if(p === '' || p === null) return;                 // 中心主题不给动
  if(cb.checked) pendingExcluded.delete(p); else pendingExcluded.add(p);
  renderPendingPreview();
});
previewEl.addEventListener('click', e => {
  const a = e.target.closest ? e.target.closest('[data-pv]') : null;
  if(!a || !pendingTree) return;
  e.preventDefault();
  const all = a.getAttribute('data-pv') === 'all';
  pendingExcluded = new Set();
  if(!all) walkPaths(pendingTree.tree, (n, path) => { if(path) pendingExcluded.add(path); });
  renderPendingPreview();
});
pasteEl.addEventListener('input', () => { clearTimeout(previewTimer); previewTimer = setTimeout(updatePreview, 180); });
/* 第 37 轮修正：箭头复选框是粘性偏好 —— 切换时写进 arrowChainPref 并存盘，粘贴路径也读它 */
arrowChainEl.addEventListener('change', () => { arrowChainPref = arrowChainEl.checked; savePrefs(); });
[rootNameEl, maxDepthEl, keepNumEl, incListEl, arrowChainEl].forEach(el => el.addEventListener('change', updatePreview));

/* 统一入口：把一棵树装进画布（会留撤销点） */
function applyImportedTree(tree, name){
  /* v50：.json 里内联的原图在**建树之前**灌回本源，之后放大 / 导出立刻就能命中。
     树本身只带 oid，build() 不认识 images，会自动忽略这个字段。 */
  if(tree && tree.images && typeof tree.images === 'object') imgBootInline(tree.images);
  if(root && root.children.length) pushUndo(trf('导入「{n}」', { n: name || tr('导图') }));
  root = build(tree, 0);
  selected = null;
  setDocName(name || '');
  render(); fitWidth(); save(); refreshBar();
}
/* 读文件：.xmind 走解压、.opml 走 XML 解析、.json 直接载入，其余按文本解析 */
function readFile(f){
  if(/\.xmind$/i.test(f.name)){ readXmindFile(f); return; }
  if(/\.opml$/i.test(f.name)){ readOpmlFile(f); return; }      // N1：OPML 走专用解析，不进「文本预览」
  const reader = new FileReader();
  const name = f.name.replace(/\.[^.]+$/, '');
  reader.onload = () => {
    const txt = String(reader.result || '');
    if(/\.json$/i.test(f.name)){
      try{
        const obj = JSON.parse(txt);
        /* C5：工作区包也是 .json —— 先认 kind，别当成单张导图把画布替换掉。
           v50：内联原图的回灌收口在 applyImportedTree / wsImportObject 两个函数里，这里不重复调。 */
        if(obj && obj.kind === WS_KIND && Array.isArray(obj.slots)){
          const n = wsImportObject(obj);
          closeModal(); closeWelcome();
          if(n) openWs();
          return;
        }
        if(obj && typeof obj.text === 'string'){
          applyImportedTree(obj, f.name);
          closeModal(); closeWelcome();
          toast(trf('已载入导图：{f}', { f: f.name }));
          return;
        }
      }catch(e){ toast(tr('这个文件不是有效的导图 JSON')); return; }
    }
    pendingName = name;
    if(!rootNameEl.value.trim()) rootNameEl.placeholder = name;
    pasteEl.value = txt;
    setDocName(f.name);
    updatePreview();
    toast(trf('已读取 {f}，确认后生成', { f: f.name }));
  };
  reader.onerror = () => toastErr(tr('文件读取失败'), tr('文件可能已被移动、改名或删除，请重新选择一次'));
  reader.readAsText(f, 'utf-8');
}

fileEl.addEventListener('change', e => { if(e.target.files && e.target.files[0]) readFile(e.target.files[0]); fileEl.value = ''; });
document.getElementById('pick').addEventListener('click', e => { e.stopPropagation(); fileEl.click(); });
dropEl.addEventListener('click', () => fileEl.click());
['dragenter','dragover'].forEach(t => dropEl.addEventListener(t, e => { e.preventDefault(); dropEl.classList.add('over'); }));
['dragleave','drop'].forEach(t => dropEl.addEventListener(t, e => { e.preventDefault(); dropEl.classList.remove('over'); }));
dropEl.addEventListener('drop', e => { if(e.dataTransfer.files && e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]); });

/* 画布上直接拖文件进来也能导入 */
['dragover'].forEach(t => stage.addEventListener(t, e => { e.preventDefault(); stage.classList.add('dropping'); }));
['dragleave','drop'].forEach(t => stage.addEventListener(t, e => { e.preventDefault(); stage.classList.remove('dropping'); }));
stage.addEventListener('drop', e => {
  if(e.dataTransfer.files && e.dataTransfer.files[0]){
    const f = e.dataTransfer.files[0];
    if(/\.(json|xmind)$/i.test(f.name)){
      confirmReplace(trf('打开「{f}」', { f: f.name }),
        tr('若这是一张<b>单张导图</b>，会替换当前画布') +
        (root && root.children.length ? trf('（现有 <b>{c}</b> 个节点）', { c: totalNodes(root) }) : '') + '；' +
        tr('若这是<b>工作区包</b>，则会把里面的页签合入本机工作区、<b>不动</b>当前画布。<br>') +
        tr('想留个底？直接点下面的备份按钮：'),
        () => readFile(f));
      return;
    }
    openModal();
    readFile(f);
  }
});

document.getElementById('m-close').onclick  = closeModal;
document.getElementById('m-cancel').onclick = closeModal;
modalEl.addEventListener('mousedown', e => { if(e.target === modalEl) closeModal(); });
function generateFromPending(){
  if(!pendingTree || !pendingTree.created){ toast(tr('没有识别到可用内容')); return; }
  if(pendingCount() <= 0){ toast(tr('全都被划掉了，至少留一个节点')); return; }
  const pruned = pruneExcluded(pendingTree.tree);        // B7：先摘掉预览里被划掉的
  pushUndo(trf('按识别结果生成 {c} 个节点', { c: totalNodes(pendingTree.tree) }));
  root = build(pendingTree.tree, 0);
  selected = null;
  closeModal(); closeWelcome();
  render(); fitWidth(); save(); refreshBar();
  const built = 1 + totalNodes(root);
  const hidden = built - (function count(n){
    let c = 0; (function w(x){ if(x.collapsed) return; x.children.forEach(k => { c++; w(k); }); })(n); return c;
  })(root);
  toast(trf('已生成思维导图：{c} 个节点', { c: built }) +
        (pruned ? trf('（按预览划掉了 {c} 个）', { c: pruned }) : '') +
        tr('（Ctrl+Z 可撤回）') +
        (hidden > 0 ? tr('；第 3 层起默认折叠，点节点右侧 + 逐层展开或点「展开全部」') : ''));
}
okBtn.onclick = () => {
  if(!pendingTree || !pendingTree.created){ toast(tr('没有识别到可用内容')); return; }
  const n = pendingCount();
  if(n <= 0){ toast(tr('全都被划掉了，至少留一个节点')); return; }
  if(root && root.children.length){
    confirmReplace(tr('导入会替换当前导图'),
      trf('即将生成 <b>{n}</b> 个节点，替换掉画布上现有的 <b>{c}</b> 个节点（可用 Ctrl+Z 撤回）。<br>',
          { n: n, c: totalNodes(root) }) +
      tr('想留个底？直接点下面的备份按钮：'),
      generateFromPending);
    return;
  }
  generateFromPending();
};

document.getElementById('w-close').onclick = closeWelcome;
welcomeEl.addEventListener('mousedown', e => { if(e.target === welcomeEl) closeWelcome(); });
welcomeEl.querySelectorAll('.choice').forEach(c => {
  c.addEventListener('click', () => {
    const a = c.getAttribute('data-act');
    if(a === 'import'){ closeWelcome(); openModal(); }
    else if(a === 'blank'){ closeWelcome(); newBlank(true); if(!selected) selectNode(root); if(root && !root.children.length) startEdit(root); }
    else if(a === 'tpl'){ closeWelcome(); openTpl(); }
    else { closeWelcome(); document.getElementById('btn-open').click(); }
  });
});

/* ---------- 通用确认框：替换画布内容前提醒，并直接给出「一键备份」入口 ---------- */
const confirmEl = document.getElementById('confirm');
let confirmAction = null;
function confirmReplace(title, body, cb){
  document.getElementById('c-title').textContent = title || tr('确认');
  document.getElementById('c-body').innerHTML = body || '';
  confirmAction = cb;
  confirmEl.classList.add('show');
  /* O6：确认框一进来把焦点停在「取消」上 —— 别让用户顺手一个回车就把画布清了 */
  dlgOpenEl(confirmEl, '#c-cancel');
}
function closeConfirm(){ confirmEl.classList.remove('show'); confirmAction = null; dlgCloseEl(confirmEl); }
/* after = 备份动作（可为空）；act = 真正要执行的操作。先备份，再执行 */
function runConfirm(after){
  const act = confirmAction;
  confirmAction = null;
  confirmEl.classList.remove('show');
  dlgCloseEl(confirmEl);
  if(after) after();
  /* C4-3：凡是要「替换整张图」的动作，动手之前先留一份快照 ——
     Ctrl+Z 只能撑到关页面，快照能撑到第二天。挂在这一处，六个入口一个都不会漏。 */
  if(typeof act === 'function'){ histSnapshotNow(); act(); }
}
document.getElementById('c-close').onclick    = closeConfirm;
document.getElementById('c-cancel').onclick   = closeConfirm;
confirmEl.addEventListener('mousedown', e => { if(e.target === confirmEl) closeConfirm(); });
document.getElementById('c-bk-json').onclick  = () => runConfirm(() => exportJson());
document.getElementById('c-bk-html').onclick  = () => runConfirm(() => exportHtml());
document.getElementById('c-go').onclick       = () => runConfirm(null);

function newBlank(silent){
  if(root && root.children.length && !silent){
    confirmReplace(tr('新建空白会替换当前导图'),
      trf('当前画布上一共有 <b>{c}</b> 个节点，新建空白后它们会被清空（仍可用 Ctrl+Z 撤回）。<br>', { c: totalNodes(root) }) +
      tr('想留个底？直接点下面的备份按钮：'),
      () => newBlank(true));
    return;
  }
  if(root && root.children.length) pushUndo(tr('新建空白导图'));
  root = build({ text: tr('中心主题'), children: [] }, 0);
  selected = null;
  setDocName('');
  render(); fitWidth(); save(); refreshBar();
  if(!silent) toast(tr('已新建空白导图'));
}

/* ---------- B9：轻量模板库 ----------
   几套常用骨架，纯内置 JSON、零依赖、断网可用。
   生成走和「新建 / 导入」完全相同的落盘和撤销链路：先压一个 undo，再整体换树。 */
const TEMPLATES = [
  { id:'blank', k:'⬜', name:'空白白板', docName:'',
    desc:'只留一个中心主题，完全自己搭。',
    build(){ return { text:'中心主题', children:[] }; } },
  { id:'reading', k:'📖', name:'读书笔记', docName:'读书笔记',
    desc:'一本书读完后的结构化梳理。',
    build(){ return { text:'《书名》读书笔记', children:[
      { text:'基本信息', children:[{ text:'作者 / 出版社' },{ text:'阅读时间' },{ text:'推荐指数' }] },
      { text:'核心观点', children:[{ text:'观点一' },{ text:'观点二' }] },
      { text:'章节脉络', children:[{ text:'第一章' },{ text:'第二章' }] },
      { text:'精彩摘录', children:[{ text:'原文 + 页码' }] },
      { text:'我的思考', children:[{ text:'共鸣' },{ text:'质疑' }] },
      { text:'行动清单', children:[{ text:'可立刻做的事' }] }
    ]}; } },
  { id:'meeting', k:'🗒️', name:'会议纪要', docName:'会议纪要',
    desc:'议题、结论、待办一眼看清。',
    build(){ return { text:'会议主题', children:[
      { text:'会议信息', children:[{ text:'时间' },{ text:'地点 / 线上' },{ text:'参会人' },{ text:'主持 / 记录' }] },
      { text:'议题', children:[{ text:'议题一' },{ text:'议题二' }] },
      { text:'结论与决议', children:[{ text:'决议一' }] },
      { text:'待办事项', children:[{ text:'做什么 · 谁负责 · 何时完成' }] },
      { text:'待确认问题', children:[{ text:'问题一' }] }
    ]}; } },
  { id:'project', k:'🚀', name:'项目计划', docName:'项目计划',
    desc:'目标、里程碑、分工、风险一次铺开。',
    build(){ return { text:'项目名称', children:[
      { text:'背景与目标', children:[{ text:'要解决的问题' },{ text:'成功标准' }] },
      { text:'范围', children:[{ text:'做什么' },{ text:'不做什么' }] },
      { text:'里程碑', children:[{ text:'M1 · 日期 · 交付物' },{ text:'M2 · 日期 · 交付物' }] },
      { text:'分工', children:[{ text:'角色 A · 负责模块' },{ text:'角色 B · 负责模块' }] },
      { text:'风险与对策', children:[{ text:'风险一 → 对策' }] },
      { text:'交付物', children:[{ text:'文档' },{ text:'代码 / 产物' }] }
    ]}; } }
];

const tplEl = document.getElementById('tpl');
const tplGridEl = document.getElementById('tpl-grid');

function openTpl(){
  if(editing) commitEdit();
  renderTplGrid();
  tplEl.classList.add('show');
  dlgOpenEl(tplEl);
}
function closeTpl(){ tplEl.classList.remove('show'); dlgCloseEl(tplEl); }
/* 卡片里顺带画出骨架的前两层，选之前就知道会长成什么样 */
function tplOutline(tree, depth, out){
  out = out || [];
  tree.children.forEach(c => {
    out.push('　'.repeat(depth) + (depth ? '· ' : '▪ ') + c.text);
    if(depth < 1 && c.children.length) tplOutline(c, depth + 1, out);
  });
  const lines = out.slice(0, 9);
  return lines.length ? lines.join('\n') : tr('（不预置任何节点）');
}
function renderTplGrid(){
  tplGridEl.innerHTML = TEMPLATES.map(t => {
    const tree = localizeTree(t.build());          // 卡片里的骨架预览也要跟着语言走
    return '<button class="tpl-card" type="button" data-tpl="' + t.id + '">' +
             '<div class="k">' + t.k + '</div>' +
             '<div class="t">' + escapeHtml(tr(t.name)) + '</div>' +
             '<div class="d">' + escapeHtml(tr(t.desc)) + '</div>' +
             '<div class="outline">' + escapeHtml(tplOutline(tree, 0)) + '</div>' +
           '</button>';
  }).join('');
}
function doApplyTemplate(t){
  if(root && root.children.length) pushUndo(trf('套用模板「{t}」', { t: tr(t.name) }));
  root = build(localizeTree(t.build()), 0);     // 骨架内容是内置的，按当前语言落地
  selected = null; selectedSet = new Set();
  setDocName(t.docName ? tr(t.docName) : '');
  findRun('');                                   // 清掉残留的搜索命中 / 只看命中筛选
  setViewDepth(0); syncPrefsUI();
  render(); fitWidth(); save(); refreshBar();
  toast(trf('已套用模板：{t}（Ctrl+Z 可撤回）', { t: tr(t.name) }));
}
function applyTemplate(id){
  const t = TEMPLATES.find(x => x.id === id);
  if(!t) return;
  closeTpl();
  if(t.id === 'blank'){ newBlank(false); return; }   // 空白沿用「新建空白」自己的确认文案
  if(root && root.children.length){
    confirmReplace(tr('套用模板会替换当前导图'),
      trf('当前画布上一共有 <b>{c}</b> 个节点，套用「{t}」后会被替换（仍可用 Ctrl+Z 撤回）。<br>',
          { c: totalNodes(root), t: escapeHtml(tr(t.name)) }) +
      tr('想留个底？直接点下面的备份按钮：'),
      () => doApplyTemplate(t));
    return;
  }
  doApplyTemplate(t);
}

/* ---------- C2：节点备注 ----------
   只加一个 note 字段：画布右上角挂个小角标，悬停能看到全文，右键进编辑。
   价值在于「导图能当文档用」——所以备注必须跟着 11 种导出一起走，否则一导出就丢。 */
const noteEl = document.getElementById('note');
let noteNode = null;
function openNote(n){
  if(editing) commitEdit();
  if(!n) return;
  noteNode = n;
  document.getElementById('nt-who').textContent = clip(n.text, 40) || tr('（空节点）');
  const ta = document.getElementById('nt-text');
  ta.value = n.note || '';
  noteEl.classList.add('show');
  dlgOpenEl(noteEl, '#nt-text');
  setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 30);
}
function closeNote(){ noteEl.classList.remove('show'); dlgCloseEl(noteEl); noteNode = null; }
function saveNote(){
  const n = noteNode;
  if(!n){ closeNote(); return; }
  const v = document.getElementById('nt-text').value.trim();
  if(v === (n.note || '')){ closeNote(); return; }
  pushUndo(trf('改备注「{n}」', { n: clip(n.text, 14) }));
  n.note = v;
  closeNote();
  render(); save();
  toast(v ? tr('已保存备注（导出时会带上）') : tr('已删除备注'));
}
document.getElementById('nt-ok').onclick     = saveNote;
document.getElementById('nt-cancel').onclick = closeNote;
document.getElementById('nt-close').onclick  = closeNote;
noteEl.addEventListener('mousedown', e => { if(e.target === noteEl) closeNote(); });
document.getElementById('nt-text').addEventListener('keydown', e => {
  if(e.key === 'Enter' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); saveNote(); }
  else if(e.key === 'Escape'){ e.preventDefault(); closeNote(); }
});
/* 所有带备注的节点（导图顺序），导出时各格式都从这里取 */
function notedNodes(tree){
  const out = [];
  (function w(n){ if(n.note) out.push(n); n.children.forEach(w); })(tree || root);
  return out;
}
/* 「中心 / 分支 / 子项」这样一条路径，导出里用来指明备注属于谁 */
function notePath(n){
  const parts = [];
  for(let x = n; x; x = x.parent) parts.unshift(x.text);
  return parts.join(' / ');
}

/* ---------- N3：节点链接的「打开」与「挂链接」 ----------
   打开分三种结果，每一种都明确告诉用户发生了什么 —— 最忌讳的是「点了没反应」：
     url  → 新标签页；
     path → 复制（浏览器不允许网页跳本地文件，这点必须直说，否则用户以为功能坏了）；
     bad  → 拒绝并说明为什么（只认 http(s) / 邮件 / 电话 / 本机路径）。 */
function openLink(n){
  n = n || selected;
  if(!n) return false;
  const v = linkOf(n), k = linkKind(v);
  if(!v){ toast(tr('这个节点没有挂链接'), tr('右键 →「编辑链接」，或按 Ctrl+Shift+L')); return false; }
  if(k === 'url'){
    const w = window.open(linkHref(v), '_blank', 'noopener,noreferrer');
    if(w){ toast(trf('已在新标签页打开：{v}', { v: clip(v, 40) })); return true; }
    /* 被拦截时不能装作成功：把地址复制出来，用户至少还有路可走 */
    writeTextClipboard(v);
    toastWarn(tr('浏览器拦下了弹出窗口'), tr('链接已复制，粘到地址栏就能打开'));
    return true;
  }
  if(k === 'path'){
    const ok = writeTextClipboard(v);
    toast(ok ? tr('本机路径已复制') : trf('本机路径：{v}', { v: clip(v, 56) }),
          ok ? trf('{v} —— 浏览器不让网页直接打开本地文件，粘到资源管理器 / Finder 地址栏即可到达', { v: clip(v, 44) })
             : tr('（这个浏览器不让网页写剪贴板，请手动选中复制）'));
    return true;
  }
  toastErr(tr('这个链接打不开'),
    trf('只认 http(s) / 邮件 / 电话 链接和本机路径；「{v}」这类地址出于安全考虑不处理（它可能被用来执行脚本）',
        { v: clip(v, 30) }));
  return false;
}

const linkEl = document.getElementById('link');
let linkNode = null;
function linkKindHint(){
  const box = document.getElementById('lk-kind');
  if(!box) return '';
  const v = document.getElementById('lk-url').value.trim();
  if(!v){ box.innerHTML = tr('留空并保存 = 清除这个节点的链接。'); return ''; }
  const k = linkKind(v);
  if(k === 'url'){
    box.innerHTML = tr('<b>网页链接</b> —— 点节点右上角的链环或 Alt+单击就能打开。') +
      (/^[a-z][a-z0-9+.-]*:/i.test(v) ? '' : trf('（会按 <b>{h}</b> 打开）', { h: linkHref(v) }));
  }else if(k === 'path'){
    box.innerHTML = tr('<b>本机路径</b> —— 点链环会把它<b>复制</b>下来（网页无权直接打开本地文件）。');
  }else{
    box.innerHTML = tr('<span class="lk-bad">这个地址不会被保存</span> —— 只认 http(s) / 邮件 / 电话 链接和本机路径，') +
      tr('其它协议（比如 javascript:）可能被执行，一律挡掉。');
  }
  return k;
}
function openLinkDlg(n){
  if(editing) commitEdit();
  n = n || selected;
  if(!n){ toast(tr('请先选中一个节点')); return; }
  linkNode = n;
  document.getElementById('lk-who').textContent = clip(n.text, 40) || tr('（空节点）');
  const inp = document.getElementById('lk-url');
  inp.value = linkOf(n);
  linkKindHint();
  linkEl.classList.add('show');
  dlgOpenEl(linkEl, '#lk-url');
  setTimeout(() => { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }, 30);
}
function closeLinkDlg(){ linkEl.classList.remove('show'); dlgCloseEl(linkEl); linkNode = null; }
function saveLink(){
  const n = linkNode;
  if(!n){ closeLinkDlg(); return; }
  const raw = document.getElementById('lk-url').value;
  const v = linkNorm(raw), k = linkKind(v);
  /* 危险协议当场拒绝（不静默丢、也不存进去）—— 用户得知道为什么保存不了 */
  if(v && k === 'bad'){
    toastErr(tr('这个地址不能保存'),
      tr('只认 http(s) / 邮件 / 电话 链接和本机路径；其它协议可能被执行，一律挡掉'));
    return;
  }
  if(v === linkOf(n)){ closeLinkDlg(); return; }
  pushUndo(v ? trf('挂链接「{n}」', { n: clip(n.text, 14) }) : trf('清除链接「{n}」', { n: clip(n.text, 14) }));
  if(v) n.link = v; else delete n.link;
  closeLinkDlg();
  render(); save();
  toast(v ? (tr('已挂链接') + (k === 'path' ? tr('（本机路径：点链环会复制）') : tr('（点链环或 Alt+单击打开）'))) : tr('已清除链接'));
}
/* 「打开」按钮：先把输入框里的内容当成要试的地址（还没保存也能验证），没有再退回已存的那份 */
function tryLinkFromDlg(){
  const n = linkNode;
  if(!n) return;
  const v = linkNorm(document.getElementById('lk-url').value) || linkOf(n);
  if(!v){ toast(tr('先填一个地址')); return; }
  openLink({ link: v });
}
document.getElementById('lk-ok').onclick     = saveLink;
document.getElementById('lk-cancel').onclick = closeLinkDlg;
document.getElementById('lk-close').onclick  = closeLinkDlg;
document.getElementById('lk-open').onclick   = tryLinkFromDlg;
document.getElementById('lk-clear').onclick  = () => {
  const inp = document.getElementById('lk-url');
  inp.value = ''; linkKindHint(); inp.focus();
};
document.getElementById('lk-url').addEventListener('input', linkKindHint);
document.getElementById('lk-url').addEventListener('keydown', e => {
  if(e.key === 'Enter' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); saveLink(); }
  else if(e.key === 'Enter'){ e.preventDefault(); saveLink(); }
  else if(e.key === 'Escape'){ e.preventDefault(); closeLinkDlg(); }
});
linkEl.addEventListener('mousedown', e => { if(e.target === linkEl) closeLinkDlg(); });

/* 保存 / 打开 / 导出 */
/* 注意：content 可能是 string / Blob / Uint8Array（Office、XMind 是手搓的字节数组）。
   必须先统一成 Blob —— 直接把 TypedArray 交给 URL.createObjectURL 会抛 TypeError，
   浏览器表现为「点了没反应、也不报错」（真实踩过的坑）。 */
/* 保存开关：true = 走系统的「另存为」对话框把文件直接写到磁盘。
   这样写出的文件不会被浏览器打上「来自互联网」的标记（Zone.Identifier），
   Windows 也就不会用 Internet 安全策略把它锁起来（照片查看器会报「安全设置阻止打开」）。 */
let saveViaDialog = true;

function blobify(content, mime){
  if(content instanceof Blob)                 return content;
  if(typeof content === 'string')             return new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
  if(ArrayBuffer.isView(content) || content instanceof ArrayBuffer)
                                              return new Blob([content], { type: mime || 'application/octet-stream' });
  return new Blob([String(content)], { type: mime || 'text/plain;charset=utf-8' });
}
function fsPickerOk(){ return saveViaDialog && typeof window.showSaveFilePicker === 'function'; }
/* 第一步：弹出系统「另存为」拿到句柄。必须在点击的同步阶段调用，
   否则浏览器会判定「没有用户手势」而拒绝（PNG 是先画再异步编码的，尤其要注意）。
   返回 FileHandle ｜ 'cancel'（用户取消）｜ null（不支持 / 被拒，需退回下载） */
async function savePick(name, mime, accept){
  if(!fsPickerOk()) return null;
  try{
    const ext = (/\.([a-z0-9]+)$/i.exec(name) || [])[1] || 'bin';
    return await window.showSaveFilePicker({
      suggestedName: name,
      types: [accept || { description: '思维导图导出文件', accept: { [mime || 'application/octet-stream']: ['.' + ext] } }]
    });
  }catch(e){
    if(e && e.name === 'AbortError') return 'cancel';
    return null;                                   // 其它错误：退回下载，别让用户导出不了
  }
}
async function writeToHandle(handle, content, mime){
  const w = await handle.createWritable();
  try{ await w.write(blobify(content, mime)); } finally { try{ await w.close(); }catch(e){} }
}
/* 统一出口：优先「另存为」直写磁盘（不会被打上"来自互联网"标记），退回浏览器下载。
   返回 'fs' | 'download' | 'cancel'；pre 为提前取好的句柄（PNG 用） */
async function saveOut(name, content, mime, accept, pre){
  if(pre === 'cancel') return 'cancel';
  if(pre && typeof pre.createWritable === 'function'){
    try{ await writeToHandle(pre, content, mime); return 'fs'; }catch(e){}
  }else if(fsPickerOk()){
    const h = await savePick(name, mime, accept);
    if(h === 'cancel') return 'cancel';
    if(h){ try{ await writeToHandle(h, content, mime); return 'fs'; }catch(e){} }
  }
  saveAs(name, content, mime);
  return 'download';
}
/* 落到下载目录（会被浏览器标记为「来自互联网」；仅在不支持直写时用） */
function saveAs(name, content, mime){
  try{
    const blob = blobify(content, mime);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
  }catch(err){
    console.error(err);
    toastErr(tr('导出失败'), (err && err.message ? err.message : tr('未知错误')) + tr('；可先用「导出 → 导图数据 .json」保住内容，再重试或换个格式'));
  }
}
function suggestName(){
  return (root.text || tr('思维导图')).replace(/[\\/:*?"<>|]/g, '').slice(0, 24);
}

