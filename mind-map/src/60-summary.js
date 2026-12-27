/* ====== P2：概要（Summary） BEGIN ======
   三句话的设计前提：
   ① 概要主题就是父节点 children 里的一个**普通节点**，只多一个 { sum:{a,b} } 标记 ——
      选中 / 双击编辑 / 加子节点 / 上色 / 复制 / 撤销 / 导出遍历全部白拿，一行不用写；
   ② 它和它的子树**不进全局列**（colX / colW）—— 括线落在两级之间，硬塞进某一列
      会把整张图的列宽撑歪；它自成一片，x 由「覆盖区间的右沿」现推；
   ③ 区间是**索引**（a..b 指向真实子节点），不是引用 —— 本工具节点没有 id，
      所以任何结构改动后都要 clamp：越界自动收窄，收没了概要自己消失。
   范围（本版刻意不做）：跨父区间、不连续区间、概要的概要不保证好看。 */

const isSum    = n => !!(n && n.sum);
const realKids = n => (n && n.children ? n.children.filter(c => !c.sum) : []);
const sumKids  = n => (n && n.children ? n.children.filter(c => c.sum) : []);
/* 概要子树在**布局**意义上的子节点：折叠 / 被层级截断时为空（与外框包围盒同一套口径） */
function subKids(n){
  if(!n || n.collapsed || n.__cut) return [];
  return n.children.filter(c => !c.sum);
}

/* 概要节点必须排在 children 末尾 —— 这样 realKids 的下标与 children 前段一一对应，
   而且「新增子节点」永远是 push 到真实节点之后、概要之前，不会插进区间里 */
function normalizeSumOrder(p){
  const sums = p.children.filter(c => c.sum);
  if(!sums.length) return false;
  const first = p.children.indexOf(sums[0]);
  if(first === p.children.length - sums.length) return false;
  p.children = p.children.filter(c => !c.sum).concat(sums);
  return true;
}
/* 区间收口：a/b 夹进 [0, 真实子节点数 - 1]；一个真实子节点都不剩就把概要摘掉。
   返回是否动过数据 —— render 开头无条件跑一次，于是 15 处结构改动点都不用各自记得调。 */
function clampSums(p){
  const rk = realKids(p);
  let changed = false;
  for(let i = p.children.length - 1; i >= 0; i--){
    const s = p.children[i];
    if(!s.sum) continue;
    if(!rk.length){ p.children.splice(i, 1); changed = true; continue; }
    const a = Math.max(0, Math.min(rk.length - 1, s.sum.a | 0));
    const b = Math.max(a, Math.min(rk.length - 1, s.sum.b | 0));
    if(a !== s.sum.a || b !== s.sum.b){ s.sum.a = a; s.sum.b = b; changed = true; }
  }
  return changed;
}
function clampTree(n){
  let changed = normalizeSumOrder(n);
  if(clampSums(n)) changed = true;
  n.children.forEach(c => { if(clampTree(c)) changed = true; });
  return changed;
}
/* 插入 / 删除一个真实子节点后，把受影响的区间挪一挪。
   at = 该位置在**真实子节点数组**里的下标（插入取新位置，删除取旧位置）。
   规则：插在区间前 → 整体后移；插在区间内 → 只有尾端扩张（紧接尾端之后插入不算，
   与 XMind 一致：在最后一个被概括的主题后面按 Enter 新建，新主题不进概要）。 */
function sumShiftInsert(p, at){
  if(!p) return;
  sumKids(p).forEach(s => {
    if(at <= s.sum.a){ s.sum.a++; s.sum.b++; }
    else if(at <= s.sum.b){ s.sum.b++; }
  });
}
function sumShiftRemove(p, at){
  if(!p) return;
  sumKids(p).forEach(s => {
    if(at < s.sum.a){ s.sum.a--; s.sum.b--; }
    else if(at <= s.sum.b){ s.sum.b--; }
  });
}
/* 概要覆盖的真实子节点（已 clamp 过；x 还没算出来的排除掉） */
function sumCover(s){
  const p = s.parent;
  if(!p) return [];
  const rk = realKids(p);
  if(!rk.length) return [];
  const a = Math.max(0, Math.min(rk.length - 1, s.sum.a));
  const b = Math.max(a, Math.min(rk.length - 1, s.sum.b));
  const out = [];
  for(let i = a; i <= b; i++) if(rk[i] && rk[i].x !== undefined) out.push(rk[i]);
  return out;
}

/* ---------- 布局：概要主题与它的子树自成一片 ---------- */
/* 横向：概要素材在竖直方向占多高（兄弟堆叠） */
function subH(n){
  const ks = subKids(n);
  if(!ks.length) return 0;
  let t = 0;
  ks.forEach((c, i) => { t += Math.max(c.h || MIN_H, subH(c)); if(i < ks.length - 1) t += GAP_Y; });
  return t;
}
/* 纵向：概要素材在竖直方向占多高（一层一层往下） */
function subVH(n){
  const ks = subKids(n);
  if(!ks.length) return 0;
  let rowH = 0, deep = 0;
  ks.forEach(c => { rowH = Math.max(rowH, c.h || MIN_H); deep = Math.max(deep, subVH(c)); });
  return rowH + (deep ? ORG_GAP_Y + deep : 0);
}
/* 横向排法：每层 x = 上一层最宽 + GAP_X；y 以概要主题为中心上下铺开 */
function placeSubY(n, yTop){
  const ks = subKids(n);
  const h = n.h || MIN_H;
  if(!ks.length){ n.y = yTop + h / 2; return h; }
  let cursor = yTop;
  ks.forEach((c, i) => { cursor += placeSubY(c, cursor); if(i < ks.length - 1) cursor += GAP_Y; });
  let total = cursor - yTop;
  if(total < h){
    ks.forEach(c => shiftSubtree(c, (h - total) / 2));
    total = h;
  }
  n.y = (ks[0].y + ks[ks.length - 1].y) / 2;
  return total;
}
function placeSumSubMind(s){
  const ks = subKids(s);
  if(!ks.length) return;
  const lv = [];
  (function w(n, d){ (lv[d] || (lv[d] = [])).push(n); subKids(n).forEach(c => w(c, d + 1)); })(s, 0);
  let x = s.x;
  for(let d = 1; d < lv.length; d++){
    let mw = 0;
    lv[d - 1].forEach(n => { mw = Math.max(mw, n.w || NODE_W); });
    x += mw + GAP_X;
    lv[d].forEach(n => { n.x = x; });
  }
  const H = subH(s);
  let cursor = s.y - H / 2;
  ks.forEach((c, i) => { cursor += placeSubY(c, cursor); if(i < ks.length - 1) cursor += GAP_Y; });
}
/* 纵向排法：概要主题的 x 由括线中点定死，子节点围绕它居中铺开，一层一层往下 */
function placeSumSubVert(s){
  const ks = subKids(s);
  if(!ks.length) return;
  const span = new Map();
  (function m(n){
    const w = n.w || NODE_W;
    let total = w;
    const cs = subKids(n);
    if(cs.length){
      let acc = 0;
      cs.forEach((c, i) => { acc += m(c); if(i < cs.length - 1) acc += GAP_X; });
      total = Math.max(w, acc);
    }
    span.set(n, total);
    return total;
  })(s);
  (function place(n, cx){
    const cs = subKids(n);
    if(!cs.length) return;
    let W = 0;
    cs.forEach((c, i) => { W += span.get(c) || 0; if(i < cs.length - 1) W += GAP_X; });
    let cur = cx - W / 2;
    const yTop = n.y + (n.h || MIN_H) / 2 + ORG_GAP_Y;
    cs.forEach((c, i) => {
      const sp = span.get(c) || (c.w || NODE_W);
      c.x = cur + (sp - (c.w || NODE_W)) / 2;
      c.y = yTop + (c.h || MIN_H) / 2;
      place(c, cur + sp / 2);
      cur += sp + (i < cs.length - 1 ? GAP_X : 0);
    });
  })(s, s.x + (s.w || NODE_W) / 2);
}
/* 括线几何。屏幕 / PNG / SVG 三处共用这一份 —— 各画各的必然画成三个样。
   横向：竖线贴着「区间右沿 + SUM_BRACKET」，两端朝左勾 6px，中间一条短线接到概要主题。
   纵向：同一条线转 90°，贴着「区间下沿」横着躺。
   v49：外侧沿必须站在**所有框之外**。旧版只认「被覆盖兄弟自己带外框」，于是父外框、
   分组框、孙节点的外框这三种情况下，灰括线整段画在框的淡底色里，甚至贴着虚线走
   （用户报的「概要和框线重复」）。父框与组框只贡献外侧那条沿、不并进跨度 ——
   否则括线会从「只括这几个兄弟」变成「括住整支」。 */
function placeSumOne(s){
  const cover = sumCover(s);
  if(!cover.length){
    /* 兜底：覆盖的兄弟一个都看不见时，把概要摆在父节点右侧，别让它留在旧坐标上 */
    const p = s.parent || root;
    s.x = (p.x || 0) + (p.w || NODE_W) + GAP_X;
    s.y = p.y || 0;
    s.__br = null;
    return;
  }
  /* 跨度的口径与 v48 一致：卡片 + 子树里全部框 + 自己那层框。
     一个框都没有时 contentRect 与旧的 subtreeRect 逐位相同，pad 也是 0 —— 零位移。 */
  let x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity;
  cover.forEach(c => {
    /* 这里量的是「被覆盖的这几个兄弟自己占多宽多高」，只算它们自己的框；
       不能用 frameBox() 的避让结果 —— 那会把别的分支的卡片也并进跨度，
       括线就从「只括几个兄弟」变成「括住整支」（v49 ⑤ 号反证守的正是这条）。 */
    const t = contentRect(c), pad = framePadOf(c);
    if(t.x1 - pad < x1) x1 = t.x1 - pad;
    if(t.x2 + pad > x2) x2 = t.x2 + pad;
    if(t.y1 - pad < y1) y1 = t.y1 - pad;
    if(t.y2 + pad > y2) y2 = t.y2 + pad;
  });
  /* 外侧沿：父节点的外框、成员所在的分组框，都用与 renderFrames 同一份几何现算。
     flat 在 render() 里先于 placeSums() 建好，所以 groupRect() 这里是可用的。 */
  let outerX2 = x2, outerY2 = y2;
  const p = s.parent;
  if(p && p.bd){
    const B = bdFrameBox(p);
    outerX2 = Math.max(outerX2, B.x2);
    outerY2 = Math.max(outerY2, B.y2);
  }
  const gids = new Set(cover.map(c => c.gb).filter(Boolean));
  gids.forEach(gid => {
    const B = gbFrameBox(gid);
    if(!B) return;
    outerX2 = Math.max(outerX2, B.x2);
    outerY2 = Math.max(outerY2, B.y2);
  });
  if(isVert()){
    const by = outerY2 + SUM_BRACKET;
    s.y = by + SUM_LINK + (s.h || MIN_H) / 2;
    s.x = (x1 + x2) / 2 - (s.w || NODE_W) / 2;
    s.__br = { vert: true, y: by, x1, x2, mid: (x1 + x2) / 2 };
    placeSumSubVert(s);
  }else{
    const bx = outerX2 + SUM_BRACKET;
    s.x = bx + SUM_LINK;
    s.y = (y1 + y2) / 2;
    s.__br = { vert: false, x: bx, y1, y2, mid: s.y };
    placeSumSubMind(s);
  }
}
/* 必须按 flat 的先序跑：概要主题的 x 依赖兄弟节点的最终坐标，
   而它自己的子树坐标又要在它的 x 定下来之后才排 —— 先序天然满足这个次序。 */
function placeSums(){
  for(let i = 0; i < flat.length; i++){
    const s = flat[i];
    if(s.sum) placeSumOne(s);
  }
}
/* 括线路径（喂给 <svg>，PNG 用它同款几何另画） */
const SUM_COLOR = '#8894a6';
function sumPaths(){
  let p = '';
  flat.forEach(s => {
    if(!s.sum || !s.__br) return;
    const b = s.__br;
    if(b.vert){
      p += '<path d="M' + b.x1 + ',' + (b.y - 6) + ' L' + b.x1 + ',' + b.y + ' L' + b.x2 + ',' + b.y +
           ' L' + b.x2 + ',' + (b.y - 6) + '" fill="none" stroke="' + SUM_COLOR + '" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>';
      p += '<path d="M' + b.mid + ',' + b.y + ' L' + b.mid + ',' + (s.y - (s.h || MIN_H) / 2) +
           '" fill="none" stroke="' + SUM_COLOR + '" stroke-width="1.4" stroke-linecap="round"/>';
    }else{
      p += '<path d="M' + (b.x - 6) + ',' + b.y1 + ' L' + b.x + ',' + b.y1 + ' L' + b.x + ',' + b.y2 +
           ' L' + (b.x - 6) + ',' + b.y2 + '" fill="none" stroke="' + SUM_COLOR + '" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>';
      p += '<path d="M' + b.x + ',' + b.mid + ' L' + s.x + ',' + b.mid +
           '" fill="none" stroke="' + SUM_COLOR + '" stroke-width="1.4" stroke-linecap="round"/>';
    }
  });
  return p;
}

/* ---------- 概要的增 / 删 / 改 ---------- */
/* 谁能建概要：选中的是一批**同一个父节点下的真实子节点**，且至少两个 */
function sumTargets(){
  const list = selectionList().filter(n => n && n.parent && !n.sum);
  if(list.length < 2) return null;
  const p = list[0].parent;
  if(!list.every(n => n.parent === p)) return null;
  const rk = realKids(p);
  const idx = list.map(n => rk.indexOf(n)).filter(i => i >= 0).sort((a, b) => a - b);
  if(idx.length < 2) return null;
  return { p, a: idx[0], b: idx[idx.length - 1], n: idx.length };
}
function sumAdd(){
  const t = sumTargets();
  if(!t){
    toast(tr('请先选中同一个父节点下的 2 个以上节点（Ctrl+点击可加选）'));
    return;
  }
  if(editing) commitEdit();
  pushUndo(trf('加概要（概括 {c} 个节点）', { c: t.b - t.a + 1 }));
  const s = build({ text: tr('概要'), children: [] }, t.p.depth + 1);
  s.sum = { a: t.a, b: t.b };
  s.parent = t.p;
  s.__new = true;                       // 新建即进编辑；Esc 取消时能被 cancelEdit 干净回收
  t.p.children.push(s);
  selected = s; selectedSet = new Set([s]);
  revealDepth(s);
  render(); save(); refreshBar();
  ensureVisible(s);
  startEdit(s);
}
function sumDel(n){
  n = n || selected;
  if(!n || !n.sum) return;
  const p = n.parent;
  pushUndo(trf('删概要「{n}」', { n: clip(n.text, 14) }));
  if(p) p.children.splice(p.children.indexOf(n), 1);
  selected = p || null;
  selectedSet = selected ? new Set([selected]) : new Set();
  render(); save(); refreshBar();
  toast(tr('概要已删 · 被它概括的那些节点都还在'));
}
function sumEdit(n){
  n = n || selected;
  if(!n || !n.sum) return;
  render();
  selectNode(n);
  startEdit(n);
}
/* 概要主题的子树里还有概要时，内层的括线要能跟着走 —— 交给 placeSums 的先序即可，
   这里只提供一个「这个节点是不是任何概要覆盖范围内的兄弟」的小查询（测试与菜单用）。 */
function sumOf(n){ return n && n.sum ? n : null; }

/* ====== P2：概要 END ====== */
function toggleNode(n){
  const oldY = n.y;
  n.collapsed = !n.collapsed;
  render();
  ty += (oldY - n.y) * scale;
  applyTransform();
}

function drawEdges(){
  const b = bounds();
  svg.setAttribute('width',  b.maxX + 60);
  svg.setAttribute('height', (b.maxY - b.minY) + 80);
  let p = sumPaths();                        // P2：括线先画，压在连线与节点之下
  flat.forEach(n => {
    /* 被「显示到第 N 层」截断的节点，它的子节点根本不在画面里，
       此时若照画连线，用的是上一次布局留下的旧坐标，会甩出一堆指向错误位置的线 */
    if(n.collapsed || n.__cut || n.__fcut || !n.children.length) return;
    const col = (n.depth === 0) ? '#9db4e8' : (hlColorOf(n) || branchColor(n));
    n.children.forEach(c => {
      if(c.sum) return;                      // P2：概要不从父节点拉一条线，它走括线
      const g = edgeGeom(n, c);                  // C3：方向由布局决定，这里不再硬编码
      p += '<path d="M' + g.x1 + ',' + g.y1 + ' C' + g.m1x + ',' + g.m1y + ' ' + g.m2x + ',' + g.m2y + ' ' + g.x2 + ',' + g.y2 +
           '" fill="none" stroke="' + col + '" stroke-width="1.7" stroke-opacity="0.8"/>';
    });
  });
  svg.innerHTML = p;
}
/* 「同一排」：画面上看得见的同层节点，按「眼睛看到的顺序」排队。
   ↑↓ / Home / End 用它当走位表，于是同层不同父也能跳过去，而不是只在同一对父节点底下打转。
   flat 只装当前真正渲染出来的节点（折叠 / 被层级截断的子树不在里面），所以顺序就是眼睛看到的顺序。
   C3：这里本来想按布局分两种排序，后来发现不用 —— 横向布局同层 y 各不相同（按 y 排），
   纵向布局同层 y 完全相等、会自动落到 x 这一级（按 x 排），一条比较链两种布局都成立。 */
function sameDepthRow(n){
  if(!n) return [];
  return flat.filter(x => x && x.depth === n.depth)
             .sort((a, b) => (a.y - b.y) || (a.x - b.x));
}
function bounds(){
  let maxX = 0, minY = Infinity, maxY = -Infinity;
  flat.forEach(n => {
    if(n.x + (n.w || NODE_W) > maxX) maxX = n.x + (n.w || NODE_W);
    if(n.y - n.h / 2 < minY) minY = n.y - n.h / 2;
    if(n.y + n.h / 2 > maxY) maxY = n.y + n.h / 2;
  });
  if(!flat.length) return {maxX: 0, minY: 0, maxY: 0};
  return {maxX, minY, maxY};
}

function lighten(hex, depth){ return mix(hex, '#ffffff', Math.min(0.78, 0.18 + depth * 0.16)); }
function tint(hex, a){ return mix(hex, '#ffffff', 1 - a); }
function mix(h1, h2, t){
  const p = x => [parseInt(x.slice(1,3),16), parseInt(x.slice(3,5),16), parseInt(x.slice(5,7),16)];
  const [r1,g1,b1] = p(h1), [r2,g2,b2] = p(h2);
  const f = (a,b) => Math.round(a + (b - a) * t);
  return 'rgb(' + f(r1,r2) + ',' + f(g1,g2) + ',' + f(b1,b2) + ')';
}
function escapeHtml(s){ return String(s).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])); }
function clip(s, n){ s = String(s); return s.length > n ? s.slice(0, n) + '…' : s; }

