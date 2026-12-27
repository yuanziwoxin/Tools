const bulkEl = document.getElementById('bulk');
function bulkScope(){ const el = document.getElementById('bk-sc-sel'); return (el && el.checked) ? 'sel' : 'find'; }
function bulkTargets(){
  if(bulkScope() === 'sel') return selectionList();
  return findHits.slice();
}
function bulkScopeName(){ return bulkScope() === 'sel' ? tr('画布选中') : tr('搜索命中'); }
function syncBulkCounts(){
  const a = document.getElementById('bk-n-find'), b = document.getElementById('bk-n-sel');
  if(a) a.textContent = findHits.length;
  if(b) b.textContent = selectionList().length;
  const tip = document.getElementById('bk-tip');
  if(!tip) return;
  const n = bulkTargets().length;
  tip.textContent = n
    ? trf('将对「{s}」的 {n} 个节点生效。整批只压一个撤销点，Ctrl+Z 可一次撤回。', { s: bulkScopeName(), n })
    : (bulkScope() === 'sel'
        ? tr('画布上还没选中节点：Ctrl / Shift + 点击可以多选，Shift + 空白处拖拽可以框选。')
        : tr('搜索还没有命中：先按 Ctrl+F 搜一段文字，再回到这里。'));
}
function openBulk(){
  if(editing) commitEdit();
  if(findQuery) findCompute();
  syncBulkCounts();
  bulkEl.classList.add('show');
  dlgOpenEl(bulkEl);
  const inp = document.getElementById('bk-pre');
  if(inp) setTimeout(() => { try{ inp.focus(); }catch(err){} }, 30);
}
function closeBulk(){ bulkEl.classList.remove('show'); dlgCloseEl(bulkEl); }
/* 把 f(text) 应用到范围里的每个节点。先算清谁真的会变，一个都不用改就不去动撤销栈 */
function bulkApply(f, what){
  if(editing) commitEdit();
  const targets = bulkTargets();
  if(!targets.length){
    /* 用 warn 而不是 info：「范围是空的、这一下什么也没做」属于要提醒一下的情况，
       和「先填前缀」「至少选中 2 个才能合并」是同一档，别让同一类事有两种配色。 */
    toastWarn(trf('{s}里还没有节点', { s: bulkScopeName() }),
      bulkScope() === 'sel' ? tr('在画布上 Ctrl / Shift + 点击可以先多选几个') : tr('先按 Ctrl+F 搜一段文字，再回到这里'));
    return 0;
  }
  const plan = [];
  targets.forEach(n => {
    const after = f(String(n.text == null ? '' : n.text));
    if(after !== n.text) plan.push([n, after]);
  });
  if(!plan.length){ toast(trf('这 {n} 个节点里，没有可{what}的', { n: targets.length, what: tr(what) })); return 0; }
  pushUndo(trf('批量{what} · {n} 个节点', { what: clip(tr(what), 20), n: plan.length }));
  let drop2 = 0;
  plan.forEach(p => { if(tsTextChanged(p[0], p[1])) drop2++; });
  if(drop2) toast(trf('有 {n} 个节点的行内样式随文字改动被清除', { n: drop2 }));
  save();
  /* 命中集不用在这里手动重算 —— render() 开头就会 if(findQuery) findCompute()，一处口径 */
  render();
  syncBulkCounts();
  toast(trf('已{what}：{n} 个节点，Ctrl+Z 可整批撤回', { what: tr(what), n: plan.length }));
  return plan.length;
}
function bulkAddPrefix(){
  const v = document.getElementById('bk-pre').value;
  if(!v){ toastWarn(tr('先填前缀'), tr('比如「第 1 章 」或「【必读】」')); return; }
  bulkApply(s => v + s, trf('加前缀「{v}」', { v: clip(v, 12) }));
}
function bulkAddSuffix(){
  const v = document.getElementById('bk-suf').value;
  if(!v){ toastWarn(tr('先填后缀'), tr('比如「（待核）」或「 - 已评审」')); return; }
  bulkApply(s => s + v, trf('加后缀「{v}」', { v: clip(v, 12) }));
}
/* 行首编号：项目符号、1. / 1.1 / 1.1.1、(1)、一、、第一、/ 第一章。
   「数字后面必须跟分隔符」这条很关键 —— 否则「2024 年会」会被削成「年会」。
   多级编号 1.1 与小数 3.14 形状上无法区分，这里按「编号」处理（这正是本功能的主用途），
   削掉了 Ctrl+Z 就能回来。 */
const RE_LEAD_NUM = /^\s*(?:[-*+•·▪◦]\s+|[（(]\s*\d+\s*[)）]\s*|第\s*[\d一二三四五六七八九十百零]+\s*(?:[章节篇部条]|[、.．)）])\s*|[一二三四五六七八九十]+\s*[、.．)）]\s*|\d+(?:\.\d+)+\s*[.、)）．:：]?\s*(?![0-9])|\d+\s*[.、)）．:：]\s*(?![0-9]))/;
function bulkStripNum(){ bulkApply(s => s.replace(RE_LEAD_NUM, ''), '去掉行首编号'); }
function bulkTrim(){ bulkApply(s => s.replace(/^[\s\u3000]+|[\s\u3000]+$/g, ''), '去掉首尾空白'); }
/* 全角 / 半角统一：只在 ASCII 那一区间平移 0xFEE0，汉字不受影响（不会把「一」变成「1」） */
function bulkFw2Hw(){
  bulkApply(s => s.replace(/[\uFF01-\uFF5E]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
                   .replace(/\u3000/g, ' '), '把全角转成半角');
}
function bulkHw2Fw(){
  bulkApply(s => s.replace(/[!-~]/g, c => String.fromCharCode(c.charCodeAt(0) + 0xFEE0)), '把半角转成全角');
}
/* 拆分：把「选中那个节点」的标题按分隔符切开，每段变一个子节点（父节点自己那行字不动，非破坏性） */
function bulkSplit(){
  if(editing) commitEdit();
  const sep = String(document.getElementById('bk-sep').value || '');
  if(!sep){ toastWarn(tr('先填分隔符'), tr('常用的是「、」「；」「,」「|」')); return; }
  const n = selected;
  if(!n){ toastWarn(tr('先选中一个节点'), tr('「拆分」针对某一个节点：把它的标题按分隔符拆成几个子节点')); return; }
  const parts = String(n.text == null ? '' : n.text).split(sep).map(s => s.trim()).filter(s => s.length);
  if(parts.length < 2){ toast(trf('「{a}」里没有「{b}」，拆不开', { a: clip(n.text, 16), b: clip(sep, 8) })); return; }
  if(flat.length + parts.length > MAX_IMPORT_NODES){
    toastWarn(trf('节点数会超过 {n} 上限', { n: MAX_IMPORT_NODES }), tr('先折叠或删掉一些分支，再回来拆分'));
    return;
  }
  pushUndo(trf('把「{a}」拆成 {n} 个子节点', { a: clip(n.text, 12), n: parts.length }));
  parts.forEach(t => {
    const c = build({ text: t }, n.depth + 1);
    c.parent = n;
    n.children.push(c);
  });
  n.collapsed = false;
  fixDepth(root, 0);
  render(); save();
  toast(trf('已把「{a}」拆成 {n} 个子节点，Ctrl+Z 可撤回', { a: clip(n.text, 12), n: parts.length }));
}
/* 合并：多选里按画布先后顺序拼成一条，各家的子节点都接过来 */
function bulkMerge(){
  if(editing) commitEdit();
  const joiner = String(document.getElementById('bk-join').value || ' / ');
  const roots = selectionRoots().filter(n => n !== root);          // 中心主题不参与合并，别把根的名字拼掉
  if(roots.length < 2){ toastWarn(tr('至少选中 2 个节点才能合并'), tr('在画布上 Ctrl / Shift + 点击可以多选；合并按画布上的先后顺序拼接')); return; }
  const idx = new Map();
  let k = 0;
  (function w(n){ idx.set(n, k++); n.children.forEach(w); })(root);
  const list = roots.slice().sort((a, b) => idx.get(a) - idx.get(b));
  const keep = list[0];
  pushUndo(trf('合并 {n} 个节点', { n: list.length }));
  const merged = list.map(n => n.text).join(joiner);
  if(tsTextChanged(keep, merged)) toast(tr('合并后原节点的行内样式已清除'));
  list.slice(1).forEach(n => {
    n.children.forEach(c => { c.parent = keep; keep.children.push(c); });
    n.children = [];
    const p = n.parent;
    if(p){ const i = p.children.indexOf(n); if(i >= 0) p.children.splice(i, 1); }
  });
  keep.collapsed = false;
  fixDepth(root, 0);
  selectNode(keep);
  render(); save();
  toast(trf('已把选中的 {n} 个节点合并为一个（子节点都接过来了），Ctrl+Z 可撤回', { n: list.length }));
}
/* 入口与按钮。面板内的按键统一在 bulkEl 上收口：Escape 关面板，回车＝执行同一个输入框旁边的动作 */
document.getElementById('find-bulk').onclick = openBulk;
document.getElementById('bk-close').onclick  = closeBulk;
document.getElementById('bk-cancel').onclick = closeBulk;
document.getElementById('bk-ok').onclick     = closeBulk;
document.getElementById('bk-pre-do').onclick = bulkAddPrefix;
document.getElementById('bk-suf-do').onclick = bulkAddSuffix;
document.getElementById('bk-num').onclick    = bulkStripNum;
document.getElementById('bk-trim').onclick   = bulkTrim;
document.getElementById('bk-fw2hw').onclick  = bulkFw2Hw;
document.getElementById('bk-hw2fw').onclick  = bulkHw2Fw;
document.getElementById('bk-split').onclick  = bulkSplit;
document.getElementById('bk-merge').onclick  = bulkMerge;
['bk-sc-find', 'bk-sc-sel'].forEach(id => {
  const el = document.getElementById(id);
  if(el) el.addEventListener('change', syncBulkCounts);
});
bulkEl.addEventListener('keydown', e => {
  e.stopPropagation();                       // 面板里的按键别漏到画布快捷键
  if(e.key === 'Escape'){ e.preventDefault(); closeBulk(); return; }
  if(e.key === 'Enter'){
    const map = { 'bk-pre': bulkAddPrefix, 'bk-suf': bulkAddSuffix, 'bk-sep': bulkSplit, 'bk-join': bulkMerge };
    const f = map[e.target && e.target.id];
    if(f){ e.preventDefault(); f(); }
  }
});

/* ---------- B4：大纲侧边栏 ----------
   把整棵树摊成一列缩进行：点一行就在画布上定位到那个节点，双击文字就地改名。
   折叠三角直接改节点的 collapsed —— 和画布共用同一份数据，两边永远同步，
   所以在这里整理大纲，等于直接在改导图。 */
