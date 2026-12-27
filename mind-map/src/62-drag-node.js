/* =====================================================================
   拖拽节点改挂：按住左键把 A 拖到 B 上松手，A 及其子孙整棵挂到 B 下面
   ===================================================================== */
const DRAG_THRESHOLD = 5;                 // 超过这个位移才算「拖」，否则只是点一下
let ndDrag = null;                        // { node, el, sx, sy, active, target, th }
const draghost = document.getElementById('dragghost');

/* n 是否是 a 的后代（含 a 自己）—— 防止把父节点拖进自己的子树造成环 */
function isSelfOrDescendant(a, n){
  let cur = n;
  while(cur){ if(cur === a) return true; cur = cur.parent; }
  return false;
}
function nodeDragStart(e, n){
  if(n === root) return;                  // 根节点没有父节点可换，不允许拖
  /* C1：手指比鼠标抖 —— 阈值按输入来源分档，免得「想点一下」被判成拖拽 */
  const th = (e.pointerType && e.pointerType !== 'mouse') ? TOUCH_TH : DRAG_THRESHOLD;
  ndDrag = { node: n, el: n.el, sx: e.clientX, sy: e.clientY, active: false, target: null, th: th };
}
function nodeDragMove(e){
  const d = ndDrag;
  if(!d) return;
  const TH = d.th || DRAG_THRESHOLD;
  if(!d.active){
    if(Math.abs(e.clientX - d.sx) < TH && Math.abs(e.clientY - d.sy) < TH) return;
    d.active = true;
    if(editing) commitEdit();
    document.body.classList.add('dragging-node');
    if(d.el) d.el.classList.add('dragging');
    selectNode(d.node);
  }
  /* 命中检测：鼠标底下是哪个节点（ghost 设了 pointer-events:none，不会挡住） */
  const under = document.elementFromPoint(e.clientX, e.clientY);
  const el = under && under.closest ? under.closest('.node') : null;
  const t = el && el.__node ? el.__node : null;
  const bad = !t || t === d.node || isSelfOrDescendant(d.node, t);
  if(d.target && d.target !== t){ const p = d.target.el; if(p){ p.classList.remove('drop-into'); p.classList.remove('drop-bad'); } }
  d.target = t;
  let label = nodeLabel(d.node), okDrop = false;   // N12：只有图的节点也有名字
  if(t && !bad){
    t.el.classList.add('drop-into');
    label = trf('挂到「{n}」下', { n: clip(t.text, 16) });
    okDrop = true;
  }else if(t && bad && t !== d.node){
    t.el.classList.add('drop-into'); t.el.classList.add('drop-bad');
    label = t === d.node ? nodeLabel(d.node) : tr('不能挂到自己的下级');
  }else{
    label = d.node.text;
  }
  draghost.className = 'show' + (t && !okDrop && t !== d.node ? ' bad' : '');
  draghost.textContent = label;
  draghost.style.left = (e.clientX + 14) + 'px';
  draghost.style.top  = (e.clientY + 14) + 'px';
}
/* 半路放弃这次拖拽（长按出手势菜单、双指缩放、pointercancel 都会用到）：
   把拖拽期间挂上去的样式与 ghost 全部收干净，状态也清空 —— 否则会留下
   「body 上还挂着 dragging-node、节点还是半透明、ghost 浮在那儿」这种脏状态。 */
function cancelNodeDrag(){
  const d = ndDrag;
  ndDrag = null;
  if(!d) return;
  document.body.classList.remove('dragging-node');
  if(d.el) d.el.classList.remove('dragging');
  if(draghost) draghost.className = '';
  if(d.target && d.target.el){
    d.target.el.classList.remove('drop-into');
    d.target.el.classList.remove('drop-bad');
  }
}
function nodeDragEnd(e){
  const d = ndDrag;
  ndDrag = null;
  if(!d) return;
  if(!d.active) return;                   // 没超过阈值，就是普通点击
  document.body.classList.remove('dragging-node');
  if(d.el) d.el.classList.remove('dragging');
  draghost.className = '';
  if(d.target && d.target.el){
    d.target.el.classList.remove('drop-into');
    d.target.el.classList.remove('drop-bad');
  }
  const t = d.target;
  if(!t) return;
  if(t === d.node) return;
  if(isSelfOrDescendant(d.node, t)){ toast(trf('不能把「{n}」挂到它自己的下级里', { n: clip(d.node.text, 14) })); return; }
  attachNode(d.node, t);
}
/* 把 n（连同整棵子树）从原来的父节点摘下来，挂到 target 下面 */
function attachNode(n, target){
  if(!n || !target || n === root || n === target) return;
  if(n.sum){ toast(tr('概要主题不能整个拖走（它属于那个父节点）')); return; }
  if(isSelfOrDescendant(n, target)){ toast(tr('不能把节点挂到它自己的下级里')); return; }
  if(editing) commitEdit();
  pushUndo(trf('移动节点「{n}」', { n: clip(n.text, 14) }));
  const old = n.parent;
  if(old){
    const at = realKids(old).indexOf(n);       // 摘之前取，摘完就不在数组里了
    old.children.splice(old.children.indexOf(n), 1);
    if(at >= 0) sumShiftRemove(old, at);       // P2：区间跟着收缩
  }
  target.children.push(n);                // 挂在末尾；若本来就在它下面，等于挪到最后一位
  n.parent = target;
  target.collapsed = false;
  fixDepth(root, 0);                      // 换位置后整棵子树的层级要重算
  selected = n;
  revealDepth(n);                         // 层级限制开着的话，保证新位置看得见
  render(); save(); refreshBar();
  toast(old === target
    ? trf('已把「{a}」挪到「{b}」的末尾', { a: clip(n.text, 14), b: clip(target.text, 14) })
    : trf('已把「{a}」挂到「{b}」下（Ctrl+Z 可撤销）', { a: clip(n.text, 14), b: clip(target.text, 14) }));
}
/* 重算 depth（节点换父之后必须重算，配色、缩进都依赖它） */
function fixDepth(n, d){
  n.depth = d;
  n.children.forEach(c => fixDepth(c, d + 1));
}

/* ---------- 复制 / 粘贴 / 克隆（A4）----------
   内部剪贴板，不碰系统剪贴板（浏览器对页面内复制有权限限制，且没必要） */
let clipTree = null;                       // 存的是序列化后的纯数据，粘贴时重新 build
let clipFallback = false;                  // 系统剪贴板写不进去（权限 / 环境限制）时，只能靠上面这个变量兜底
const CLIP_TAG = '__mmap';                 // 自家剪贴板数据的标记，用来和「普通文字」区分
/* 复制时顺手写进系统剪贴板 —— 这样 Ctrl+V 能凭内容判断：是自家的子树，还是一段要解析的文字 */
function writeClipboard(o){
  try{
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(JSON.stringify(o))
        .then(() => { clipFallback = false; }, () => { clipFallback = true; });
      return;
    }
  }catch(e){}
  clipFallback = true;
}
function readMine(txt){
  try{
    const o = JSON.parse(String(txt));
    if(o && o[CLIP_TAG] === 1 && o.tree && typeof o.tree.text === 'string') return o.tree;
  }catch(e){}
  return null;
}
function copySubtree(n){
  n = n || selected;
  if(!n){ toast(tr('请先选中一个节点')); return; }
  if(n === root){ toast(tr('根节点是整张导图的标题，不需要复制')); return; }
  if(editing) commitEdit();
  clipTree = serialize(n);
  clipFallback = false;
  try{
    const payload = {}; payload[CLIP_TAG] = 1; payload.tree = clipTree;
    writeClipboard(payload);
  }catch(e){ clipFallback = true; }
  const cnt = totalNodes(n);
  toast(trf('已复制「{n}」（含下级共 {c} 个节点），Ctrl+V 粘贴', { n: clip(n.text, 14), c: cnt }));
}

/* ---------- A8：把一棵子树复制成纯文本 / Markdown ----------
   Ctrl+C 复制的是本工具的私有格式（粘回来还是节点）；这里补一个「贴到别处去」的出口：
   缩进文本适合聊天框 / 记事本，Markdown 适合贴回笔记、语雀、Notion。 */
function subtreeToText(n){
  const out = [];
  (function w(x, d){
    out.push('  '.repeat(d) + (nodeLabel(x) || ''));   // N12：只有图的节点给一句「（图片）」，不然这行是空的
    /* C2：备注跟着走（缩进一级，加个「备注：」前缀，粘到别处也不会和节点文字混在一起） */
    if(x.note) String(x.note).split('\n').forEach(ln => out.push('  '.repeat(d + 1) + tr('备注：') + ln));
    x.children.forEach(c => w(c, d + 1));
  })(n, 0);
  return out.join('\n');
}
function subtreeToMd(n){
  const out = [];
  (function w(x, d){
    /* N3：与「导出 Markdown」同一个 mdLinkText，复制出去的也是真链接 */
    const href = (linkKind(linkOf(x)) === 'url') ? linkHref(linkOf(x)) : '';
    const lb = nodeLabel(x) || '';                     // N12：同上，标题不能空
    out.push('#'.repeat(Math.max(1, Math.min(6, d + 1))) + ' ' + (href ? mdLinkText(lb, href) : lb));
    if(x.note) out.push('> ' + tr('备注：') + String(x.note).replace(/\r?\n/g, '\n> '));
    if(!href && linkOut(x)) out.push('> ' + tr('链接：') + linkOut(x));
    x.children.forEach(c => w(c, d + 1));
  })(n, 0);
  return out.join('\n\n');
}
function writeTextClipboard(s){
  try{
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(s).then(() => {}, () => {});
      return true;
    }
  }catch(e){}
  return false;
}
function copyAsText(n, mode){
  n = n || selected;
  if(!n){ toast(tr('请先选中一个节点')); return ''; }
  if(editing) commitEdit();
  tsLossyWarn(mode === 'md' ? 'md' : 'copytext');
  const s = (mode === 'md') ? subtreeToMd(n) : subtreeToText(n);
  const ok = writeTextClipboard(s);
  const what = (mode === 'md') ? 'Markdown' : tr('缩进文本');
  toast(ok
    ? trf('已把「{n}」复制为 {what}（{c} 个节点），可直接粘贴',
          { n: clip(n.text, 12), what: what, c: totalNodes(n) })
    : tr('这个浏览器不让网页直接写剪贴板，请改用「导出 ▾ → Markdown」'));
  return s;
}
function pasteSubtree(n){
  n = n || selected;
  if(!clipTree){ toast(tr('剪贴板是空的，先 Ctrl+C 复制一个节点')); return; }
  if(!n){ toast(tr('请先选中要粘贴到哪个节点下面')); return; }
  if(editing) commitEdit();
  pushUndo(trf('粘贴「{n}」', { n: clip(clipTree.text, 14) }));
  const c = build(JSON.parse(JSON.stringify(clipTree)), n.depth + 1);
  stripUid(c);                                   // N11：粘出来的副本不能再顶着原来的 uid
  c.parent = n;
  n.children.push(c); n.collapsed = false;
  fixDepth(root, 0);
  selected = c;
  revealDepth(c);
  render(); save(); refreshBar();
  ensureVisible(c);
  toast(trf('已粘贴到「{n}」下（含下级共 {c} 个节点）', { n: clip(n.text, 14), c: totalNodes(c) }));
}

/* ---------- 粘贴一段文字 → 在选中节点下长出子树 ----------
   和「导入文档」同一套解析（Markdown 标题 / 有序无序列表 / 表格 / 「名称：说明」段落），
   区别只是落点：导入是替换整张画布，这里是挂到选中的那个节点下面。 */
function pasteTextAsSubtree(n, txt){
  n = n || selected;
  if(!n){ toast(tr('请先选中一个节点，再把文字贴上去')); return null; }
  if(editing) commitEdit();
  const src = String(txt == null ? '' : txt).replace(/\r\n?/g, '\n');
  if(!src.trim()){ toast(tr('剪贴板里没有文字')); return null; }
  const r = parseDoc(src, {
    rootName: tr('粘贴内容'), keepNum: false,
    includeList: true,          // 粘贴的内容就是要它全进来，不像整篇文档那样怕被正文撑爆
    colonSplit: true,
    arrowChain: arrowChainPref,  // 第 37 轮修正：粘贴没有面板可选，改读粘性偏好 —— 默认平级、勾过「串成链」才链
    maxDepth: 99
  });
  if(!r.tree.children.length){ toast(tr('这段文字里没解析出可生成的内容')); return null; }
  pushUndo(trf('把文字解析成 {c} 个节点', { c: totalNodes(r.tree) }));
  const built = [];
  let cnt = 0;
  r.tree.children.forEach(k => {
    const c = build(k, n.depth + 1);
    /* 第 37 轮：build 默认把第 3 层以下折起来 —— 那是给「导入整篇文档」防画布被撑爆用的。
       但**粘贴**是用户主动把一段内容要进来：箭头流程一折就等于把流程藏了，
       贴完只看得见第一小节（真 Chrome 量到链上节点的 x 全是 undefined 才暴露这一点）。
       所以这里把刚贴进来的这一棵整棵展开；导入路径不受影响，仍按原规则折叠。 */
    (function w(x){ x.collapsed = false; x.children.forEach(w); })(c);
    c.parent = n; n.children.push(c);
    /* totalNodes 数的是**后代**，不含自己 —— 顶层那一节得补上，
       否则贴 7 步流程会提示「生成 6 个节点」（真 Chrome 里看到的正是这个数） */
    built.push(c); cnt += totalNodes(c) + 1;
  });
  n.collapsed = false;
  fixDepth(root, 0);
  selected = built[0];
  revealDepth(built[0]);                    // 层级挡住了就自动放开，免得贴完看不见
  render(); save(); refreshBar();
  ensureVisible(built[0]);
  toast(trf('已在「{n}」下生成 {c} 个节点（{mode}）', { n: clip(n.text, 12), c: cnt, mode: r.mode }) +
        (r.cutCount ? trf('，已达 {max} 个上限', { max: MAX_IMPORT_NODES }) : '') + tr('，Ctrl+Z 可撤销'));
  return built;
}
/* 原地克隆：在自己后面复制一份（含整棵子树） */
function cloneNode(n){
  n = n || selected;
  if(!n){ toast(tr('请先选中一个节点')); return; }
  if(n === root){ toast(tr('根节点不能克隆')); return; }
  if(editing) commitEdit();
  pushUndo(trf('克隆「{n}」', { n: clip(n.text, 14) }));
  const p = n.parent, i = p.children.indexOf(n);
  const c = build(JSON.parse(JSON.stringify(serialize(n))), n.depth);
  stripUid(c);                                   // N11：克隆体另发新 id（联系不会指到两个节点上）
  c.parent = p;
  p.children.splice(i + 1, 0, c);
  sumShiftInsert(p, realKids(p).indexOf(c));   // P2：克隆进区间就跟着扩张
  fixDepth(root, 0);
  selected = c;
  revealDepth(c);
  render(); save(); refreshBar();
  ensureVisible(c);
  toast(trf('已克隆「{n}」', { n: clip(n.text, 14) }));
}

/* ---------- 单节点高亮配色（A2）----------
   color 字段 build / serialize / 渲染三条链路早就支持了，这里补上唯一缺的「赋值入口」 */
const NODE_COLORS = ['#2f6fed','#12b886','#f08c00','#e8590c','#d6336c','#7048e8','#0ca678','#8894a6'];
function setNodeColor(n, c){
  if(!n) return;
  /* B6：在多选状态下上色，就作用于整批（只取最外层那些，避免同一子树被重复染两遍） */
  const targets = (selectedSet.size > 1 && selectedSet.has(n)) ? selectionRoots() : [n];
  if(!targets.length) return;
  pushUndo(trf('上色 {c} 个节点', { c: targets.length }));
  targets.forEach(t => {
    const prev = t.color || null;
    if(c){
      /* 整条分支一起上色（已有自己颜色的子节点保留），视觉上才是一整条彩色分支 */
      (function w(x){ if(!x.color) x.color = c; x.children.forEach(w); })(t);
    }else{
      (function w(x){ if(x.color && x.color === prev) x.color = null; x.children.forEach(w); })(t);
      t.color = null;
    }
  });
  render(); save(); refreshBar();
  const what = targets.length > 1
    ? trf('{c} 处分支', { c: targets.length })
    : trf('「{n}」及其分支', { n: clip(n.text, 14) });
  toast(c ? trf('已高亮 {what}', { what: what }) : trf('已恢复 {what} 的主题配色', { what: what }));
}

/* ---------- N2：打勾 / 取消勾 ----------
   与上色、贴图标同一套规则：多选时整批生效（只取最外层，免得同一子树处理两遍）。
   「整批已经是完成」时再点一次＝全部取消，和「再按一下关掉」的直觉一致。
   原地不动（本来就全是这个状态）**不压撤销栈** —— 反复点不会把撤销栈刷满。 */
function setNodeDone(n, v){
  if(!n) return;
  const targets = (selectedSet.size > 1 && selectedSet.has(n)) ? selectionRoots() : [n];
  if(!targets.length) return;
  /* 不给 v 就是「切换」：整批都已完成 → 取消；否则 → 全部置完成 */
  const next = (v === undefined) ? !targets.every(t => t.done === true) : !!v;
  if(targets.every(t => (t.done === true) === next)){
    toast(next ? tr('这些节点本来就都是「已完成」') : tr('这些节点本来就没勾完成'));
    return;
  }
  pushUndo(next ? trf('勾完成 {c} 个节点', { c: targets.length }) : trf('取消完成 {c} 个节点', { c: targets.length }));
  targets.forEach(t => { if(next) t.done = true; else delete t.done; });
  render(); save(); refreshBar();
  if(targets.length > 1){
    toast(next ? trf('已把 {c} 个节点标记为完成', { c: targets.length }) : trf('已取消 {c} 个节点的完成标记', { c: targets.length }));
    return;
  }
  /* 单点：顺手把「上级分支的进度」报出来 —— 「完成」这件事的价值一半在于看到进度在走 */
  let tail = '';
  const p = n.parent;
  if(p){
    const ds = doneStat(p);
    if(ds.total) tail = trf('（上级「{p}」{a}/{b}）', { p: clip(p.text, 10), a: ds.done, b: ds.total });
  }
  toast(next ? (trf('✓ 已完成「{n}」', { n: clip(n.text, 14) }) + tail) : trf('已取消完成「{n}」', { n: clip(n.text, 14) }));
}

/* ---------- N5：给节点贴 / 摘语义图标 ----------
   和上色同一套规则：多选时整批生效（只取最外层，避免同一子树被重复处理）；
   整批都是同一个图标时再点一次＝取消，符合「再按一下关掉」的直觉。 */
function setNodeMark(n, key){
  if(!n) return;
  const k = markKey(key);
  const targets = (selectedSet.size > 1 && selectedSet.has(n)) ? selectionRoots() : [n];
  if(!targets.length) return;
  const same = targets.every(t => (t.mark || null) === k);
  const next = same ? null : k;
  if(!next && !targets.some(t => t.mark)){ toast(tr('这些节点本来就没有标记')); return; }
  pushUndo(next ? trf('加标记 {c} 个节点', { c: targets.length }) : trf('去标记 {c} 个节点', { c: targets.length }));
  targets.forEach(t => { t.mark = next; });
  render(); save(); refreshBar();
  const what = targets.length > 1
    ? trf('{c} 个节点', { c: targets.length })
    : trf('「{n}」', { n: clip(n.text, 14) });
  toast(next
    ? trf('已给 {what} 标记「{mark}」', { what: what, mark: tr(MARK_BY[next].label) })
    : trf('已清除 {what} 的标记', { what: what }));
}

/* ---------- 视图 ---------- */
function applyTransform(){
  viewport.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
  mmSchedule();                                   // B5：缩略图上的视口框跟着动
}

function fitWidth(keepScale){
  if(!flat.length) return;
  const b = bounds();
  const w = b.maxX, h = b.maxY - b.minY;
  const sw = Math.max(200, stage.clientWidth  - 48);
  const sh = Math.max(200, stage.clientHeight - 48);
  if(!keepScale){
    const sW = sw / w, sH = sh / h;
    let s = Math.min(sW, sH, 1);
    if(s < MIN_FIT) s = Math.min(Math.max(sW, MIN_FIT), 1);
    scale = clamp(s, MIN_SCALE, MAX_SCALE);
  }
  tx = 24;
  ty = (h * scale < stage.clientHeight) ? (stage.clientHeight - h * scale) / 2 - b.minY * scale : 24 - b.minY * scale;
  applyTransform();
}
function zoomAt(px, py, f){
  const ns = clamp(scale * f, MIN_SCALE, MAX_SCALE);
  tx = px - (px - tx) * (ns / scale);
  ty = py - (py - ty) * (ns / scale);
  scale = ns;
  applyTransform();
}
function ensureVisible(n){
  const W = stage.clientWidth, H = stage.clientHeight;
  const nw = n.w || NODE_W;
  const left = tx + n.x * scale, top = ty + (n.y - n.h / 2) * scale;
  const right = left + nw * scale, bottom = top + n.h * scale;
  if(left < 16 || right > W - 16) tx = W / 2 - (n.x + nw / 2) * scale;
  if(top  < 16 || bottom > H - 16) ty = H / 2 - n.y * scale;
  applyTransform();
}
