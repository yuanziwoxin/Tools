function build(src, depth){
  const n = {
    text: src.text, color: src.color || null, note: src.note || '', depth, parent: null,
    mark: markKey(src.mark),
    children: (src.children || []).map(c => build(c, depth + 1)),
    collapsed: (src.collapsed !== undefined) ? !!src.collapsed : (depth >= 2 && (src.children || []).length > 0)
  };
  const __nf = tsNorm(src.font); if(tsHas(__nf)) n.font = __nf;
  const __nr = tsRichNorm(src.rich, n.text); if(__nr && tsRichHasStyle(__nr)) n.rich = __nr;
  if(src.done === true) n.done = true;                 // N2：只认严格的 true，别把 "false" 字符串当完成
  /* N3：链接原样收下（哪怕是 javascript: 也不在打开时丢数据），
     「能不能用」由 linkKind/linkHref 在**渲染与导出那一刻**判 —— 挡住的是输出，不是数据。 */
  if(linkNorm(src.link)) n.link = linkNorm(src.link);
  /* N8：外框 { t:标题, c:颜色 }。挂在节点上 —— 删节点，框自然没了，不需要任何引用清理。
     颜色只收 6 位十六进制（它要被写进 style，不能让外部文件塞进任意字符串）。 */
  if(src.bd && typeof src.bd === 'object'){
    n.bd = { t: bdTitle(src.bd.t), c: bdColor(src.bd.c) };
    const bf = tsNorm(src.bd.font); if(tsHas(bf)) n.bd.font = bf;
    const br = tsRichNorm(src.bd.rich, n.bd.t); if(br && tsRichHasStyle(br)) n.bd.rich = br;
  }
  /* N9：分组框成员标记 —— 节点上只存一个组 id，组定义在根节点的 groups 里。
     指向不存在的组时由 normGroups() 丢掉；粘贴出来的子树天然落在这一类
     （粘贴只带节点、不带根上的 groups），所以「复制出来的不带组」不需要额外写一行。 */
  if(typeof src.gb === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(src.gb)) n.gb = src.gb;
  if(typeof src.uid === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(src.uid)) n.uid = src.uid;   // N11
  /* N12（v47）：图片 { src:dataURL, w, h, n:文件名 }。只认内嵌的图片 data URL ——
     外链（http/file）会让「断网可用 + 单文件」这两条承诺同时失效，所以一律不收。 */
  if(src.img){ const g = imgOk(src.img); if(g) n.img = g; }
  if(Array.isArray(src.links) && src.links.length){                                            // N11
    const ok = e => e && typeof e === 'object' && ['node','bd','sum','grp'].indexOf(e.k) >= 0 &&
                    typeof e.id === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(e.id);
    const ls = src.links.filter(l => l && typeof l.id === 'string' && ok(l.a) && ok(l.b))
                        .map(l => {
                          const one = { id: l.id.slice(0, 24), t: bdTitle(l.t),
                                        a: { k: l.a.k, id: l.a.id }, b: { k: l.b.k, id: l.b.id } };
                          /* N11-b：外部文件里的 bend / shift 只认真正的数字（NaN / 字符串 / 天文数字都
                             挡在外面）。注意 0 是合法值 —— 它表示「拉直 / 不偏」，与「没拖过」不是一回事。 */
                          if(typeof l.bend === 'number' && isFinite(l.bend))
                            one.bend = Math.round(clamp(l.bend, -900, 900) * 10) / 10;
                          /* v51：切向偏移（弧顶沿弦方向左右挪），净化口径与 bend 完全一致 */
                          if(typeof l.shift === 'number' && isFinite(l.shift))
                            one.shift = Math.round(clamp(l.shift, -900, 900) * 10) / 10;
                          /* v58 P3：联系说明也支持行内片段，净化口径与 bd / groups 一致 */
                          const lf = tsNorm(l.font); if(tsHas(lf)) one.font = lf;
                          const lr = tsRichNorm(l.rich, one.t); if(lr && tsRichHasStyle(lr)) one.rich = lr;
                          return one;
                        });
    if(ls.length) n.links = ls;
  }
  /* N9：分组框定义（只可能长在根节点上）。这里原样收下 —— 净化交给 normGroups()：
     导入文件 / 手改 JSON / 粘贴子树都走同一条收口，不在这里再写一份校验。 */
  if(Array.isArray(src.groups) && src.groups.length) n.groups = src.groups;
  /* P2：概要 { a, b } —— 覆盖「本节点第 a..b 个**真实子节点**」的连续区间。
     概要主题本身也是一个节点（进 children、末尾），所以选中 / 编辑 / 加子节点 / 复制
     全部白拿；a/b 只在布局与括线两处被读。越界的区间由 clampSums() 收口。 */
  if(src.sum && typeof src.sum === 'object'){
    const rawA = parseInt(src.sum.a, 10), rawB = parseInt(src.sum.b, 10);
    const a = isFinite(rawA) ? Math.max(0, rawA) : 0;
    const b = isFinite(rawB) ? Math.max(a, rawB) : a;
    n.sum = { a, b };
  }
  n.children.forEach(c => c.parent = n);
  return n;
}
function serialize(n){
  const o = { text: n.text };
  if(n.note) o.note = n.note;
  if(n.color) o.color = n.color;
  if(n.mark) o.mark = n.mark;
  if(tsHas(n.font)) o.font = tsNorm(n.font);
  if(Array.isArray(n.rich) && n.rich.length && tsRichHasStyle(n.rich)) o.rich = n.rich.map(r => Object.assign({}, r));
  if(n.done === true) o.done = true;                   // N2：没勾的节点不长这个字段
  if(linkNorm(n.link)) o.link = linkNorm(n.link);      // N3：没挂链接的节点同样不长这个字段
  if(n.bd){
    o.bd = { t: bdTitle(n.bd.t), c: bdColor(n.bd.c) };
    if(tsHas(n.bd.font)) o.bd.font = tsNorm(n.bd.font);
    if(Array.isArray(n.bd.rich) && n.bd.rich.length && tsRichHasStyle(n.bd.rich))
      o.bd.rich = n.bd.rich.map(r => Object.assign({}, r));
  }   // N8：外框随子树一起复制 / 克隆 / 粘贴
  if(n.sum) o.sum = { a: n.sum.a, b: n.sum.b };                 // P2：概要随子树一起走（区间是相对父节点算的）
  if(n.gb) o.gb = n.gb;                                         // N9：组成员标记（组定义只在根上，见下一行）
  if(n.uid) o.uid = n.uid;                                       // N11：联系端点的稳定 id（只有当端点时才发）
  /* N12 / v50：图片随子树一起复制 / 克隆 / 粘贴 / 存档。src/w/h 是**轻量副本**（供布局与缩略图），
     oid 只是个短 id（原图字节在 IndexedDB，不进文档、不进撤销快照），ow/oh/os 供放大时算尺寸。
     不存 w/h 就得等图片解码完才知道多大，布局会跳一下 —— 这一条从 v47 起没变。 */
  if(n.img){
    o.img = { src: n.img.src, w: n.img.w, h: n.img.h };
    if(n.img.n) o.img.n = n.img.n;
    if(n.img.oid) o.img.oid = n.img.oid;
    if(n.img.ow && n.img.oh){ o.img.ow = n.img.ow; o.img.oh = n.img.oh; }
    if(n.img.os) o.img.os = n.img.os;
  }
  if(n.links && n.links.length){                                 // N11：联系定义挂根节点
    o.links = n.links.map(l => {
      const one = { id: l.id, t: bdTitle(l.t), a: { k: l.a.k, id: l.a.id }, b: { k: l.b.k, id: l.b.id } };
      if(typeof l.bend === 'number' && isFinite(l.bend)) one.bend = l.bend;   // N11-b：拖出来的法线弧度
      if(typeof l.shift === 'number' && isFinite(l.shift)) one.shift = l.shift; // v51：拖出来的切向偏移
      if(tsHas(l.font)) one.font = tsNorm(l.font);                              // v58 P3
      if(Array.isArray(l.rich) && l.rich.length && tsRichHasStyle(l.rich))
        one.rich = l.rich.map(r => Object.assign({}, r));
      return one;
    });
  }
  if(n.groups && n.groups.length){                              // N9：分组框定义挂根节点 —— 不进撤销以外的任何地方
    o.groups = n.groups.map(g => {
      const q = { id: g.id, t: bdTitle(g.t), c: bdColor(g.c) };
      if(tsHas(g.font)) q.font = tsNorm(g.font);
      if(Array.isArray(g.rich) && g.rich.length && tsRichHasStyle(g.rich)) q.rich = g.rich.map(r => Object.assign({}, r));
      return q;
    });
  }
  if(n.children.length){ o.collapsed = !!n.collapsed; o.children = n.children.map(serialize); }
  return o;
}
const snapshot = () => JSON.stringify(serialize(root));

/* ---------- C4-2：撤销栈的内存封顶 ----------
   原来只数步数（`> 80`），可大图的一步快照就有几百 KB —— 80 步能吃掉几十 MB，
   而且**没有任何上界**：树越大，内存涨得越没边。现在改成「步数 + 字节」双保险：
   任一条超了就从最老的开始丢，丢掉几步记在 undoDropped 上，统计面板里如实说
   「更早的 N 步已经放不下」。字节数按 UTF-16 算（JS 字符串 / localStorage 都是两个字节一个字符）。
   stackBytes 每次现算（只是把存的 length 加起来，纳秒级），不做增量维护 —— 免得增量漂移。 */
const UNDO_MAX = 80;                        // 最多留多少步
const UNDO_BYTES_MAX = 6 * 1024 * 1024;     // 以及最多吃多少内存（6 MB）
let undoDropped = 0, redoDropped = 0;
/* N7：每一步除了快照，还带一句人能看懂的名字 —— 「撤销」不该是盲撤。
   条目形状 { j: 快照 JSON, l: 步骤名, at: 时间戳 }。

   命名口径（整份文件只有这一套）：
   **`l` 描述「撤到这一步时，被撤掉的那个动作」**。pushUndo 永远在改动**之前**调，所以
   栈顶那条的名字正好就是「下一次 Ctrl+Z 将要撤掉的事」；撤销时把这个名字原样塞进重做栈，
   重做时再原样塞回来 —— 于是来回撤十次，名字也不会串到别的步骤上。 */
function stepEntry(json, label){
  const l = String(label == null ? '' : label).trim();
  return { j: json, l: l || tr('未命名操作'), at: Date.now() };
}
function byteLen(s){ return String(s == null ? '' : s).length * 2; }
/* 字节只算快照本体，名字与时间戳不算 —— 它们跟快照比可以忽略，且不该影响「一步有多大」的判断。
   裸字符串也认（早期写法 / 测试里直接塞字符串），不为形状差异单独炸掉。 */
function stackBytes(stk){
  let b = 0;
  for(let i = 0; i < stk.length; i++){
    const e = stk[i];
    b += byteLen(e && typeof e === 'object' ? e.j : e);
  }
  return b;
}
/* 接受条目对象；为了兼容测试与旧调用，纯字符串也照样收（自动包成「未命名操作」） */
function stackPush(stk, entry, isUndo){
  stk.push(typeof entry === 'string' ? stepEntry(entry, tr('未命名操作')) : entry);
  let b = stackBytes(stk), n = stk.length;
  while(n > UNDO_MAX || b > UNDO_BYTES_MAX){
    if(n <= 1) break;                       // 至少留一步，不然撤销就成了空动作
    const gone = stk.shift();
    b -= byteLen(gone && typeof gone === 'object' ? gone.j : gone); n--;
    if(isUndo) undoDropped++; else redoDropped++;
  }
}
function pushUndo(label){
  stackPush(undoStack, stepEntry(snapshot(), label), true);
  redoStack = []; redoDropped = 0;          // 一旦有新动作，之前被撤销的那条历史就作废了
}
/* 节点在树中的位置（用子节点下标表示），用于撤销后把选中还原到同一个节点 */
function pathOf(n){
  const p = [];
  let cur = n;
  while(cur && cur.parent){
    const i = cur.parent.children.indexOf(cur);
    if(i < 0) return null;              // 已从树上摘掉，无法定位
    p.unshift(i); cur = cur.parent;
  }
  return p;
}
function nodeAtPath(path){
  let cur = root;
  for(const i of path){ if(!cur || !cur.children[i]) return null; cur = cur.children[i]; }
  return cur;
}
/* 快照 JSON → 一棵新树；读不出来返回 null（N7 的跳转要「先验后动」，不能跳到一半才发现坏了一条） */
function treeFrom(json){
  try{
    const o = JSON.parse(json);
    if(!o || typeof o.text !== 'string') return null;
    return build(o, 0);
  }catch(e){ return null; }
}
/* 撤销 / 重做共用的还原动作：按路径尽量把选中还原到同一个节点 */
function restoreSnapshot(json, keep){
  root = build(JSON.parse(json), 0);
  selected = null;
  render();
  const back = keep ? nodeAtPath(keep) : null;
  if(back) selectNode(back); else refreshBar();
  save();
}
function undo(){
  if(!undoStack.length){ toast(tr('没有可撤销的操作')); return; }
  if(editing) commitEdit();
  const keep = selected ? pathOf(selected) : null;   // 撤销前记下选中位置
  const e = undoStack.pop();
  /* 名字跟着「这一个动作」走：撤掉谁，重做栈顶上就是谁 */
  stackPush(redoStack, stepEntry(snapshot(), e.l), false);
  restoreSnapshot(e.j, keep);
  toast(trf('已撤销：{x}', { x: e.l }), tr('Ctrl+Y 可重做'));
}
function redo(){
  if(!redoStack.length){ toast(tr('没有可重做的操作')); return; }
  if(editing) commitEdit();
  const keep = selected ? pathOf(selected) : null;
  const e = redoStack.pop();
  stackPush(undoStack, stepEntry(snapshot(), e.l), true);
  restoreSnapshot(e.j, keep);
  toast(trf('已重做：{x}', { x: e.l }));
}
/* N7：跳到某一步 —— 把栈「退到」指定长度，最后落在那一格的状态上。
   等价于连按 N 次撤销 / 重做（栈序、封顶、丢弃计数都完全一致），区别只有两点：
   ① 不逐步 render / toast —— 大图上连撤 30 步那样会明显卡；
   ② 先验一遍要经过的每一步都能读出来，有一条坏的就把整次跳转拒掉，绝不跳一半。 */
function jumpTo(kind, idx){
  const isUndo = kind === 'undo';
  const stk = isUndo ? undoStack : redoStack;
  const n = Math.max(0, Math.min(idx | 0, stk.length));
  if(n >= stk.length) return 0;                       // 点的就是现在这一格
  if(editing) commitEdit();
  const path = [], trees = [];
  for(let i = stk.length - 1; i >= n; i--){
    path.push(stk[i]);
    trees.push(treeFrom(stk[i] && stk[i].j));
  }
  if(trees.some(t => !t)){
    toastErr(tr('这一步的记录读不出来'), tr('撤销记录里有一条损坏的快照，这次跳转已取消（其它步骤照常可以撤销）'));
    return 0;
  }
  const keep = selected ? pathOf(selected) : null;
  for(let k = 0; k < path.length; k++){
    const e = stk.pop();
    /* 方向和 undo()/redo() 完全一样：撤走的进重做栈、重做的回撤销栈，名字原样带过去 */
    if(isUndo) stackPush(redoStack, stepEntry(snapshot(), e.l), false);
    else       stackPush(undoStack,  stepEntry(snapshot(), e.l), true);
    root = trees[k];
  }
  selected = null;
  render();
  const back = keep ? nodeAtPath(keep) : null;
  if(back) selectNode(back); else refreshBar();
  save();
  const last = path[path.length - 1];
  /* 详情用冒号而不是再套一层「」—— 步骤名里本来就有「节点名」，套两层读起来是乱的 */
  toast(isUndo ? trf('已撤销 {n} 步', { n: path.length }) : trf('已重做 {n} 步', { n: path.length }),
        trf('最后{x}的是：{y}', { x: isUndo ? tr('撤掉') : tr('找回'), y: last.l }));
  return path.length;
}

/* ---------- 外观偏好：主题 / 底纹 / 配色 / 显示层级 ----------
   v72：偏好快照只在这里组装 —— savePrefs() 写本机、buildStandaloneHtml() 写导出件，
   两条路拿到的字段永远一致，不会这边多了那边漏了。 */
