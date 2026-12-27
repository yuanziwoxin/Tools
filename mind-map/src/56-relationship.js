/* ====== N11：联系（Relationship） BEGIN ======
   「这两个东西是有关系的」—— 可以跨分支、跨层级，甚至一端是外框/概要/分组框。
   与「连线」的区别：连线画的是父子结构，联系画的是**你另外说的一层意思**，还带一句说明。

   存法：`root.links = [{id, t, a:{k,id}, b:{k,id}}]`。
   端点四种：node（节点）/ bd（那个节点的外框）/ sum（那个概要主题）/ grp（分组框）。
   前三者都落到「某个节点」上，所以节点需要一个**稳定 id** —— 这是本文件第一次给节点发 id，
   只在节点被当成端点时才发（`n.uid`），不给全树发，避免动到序列化体积与既有逻辑。
   代价：复制/粘贴必须把 uid 剥掉（见 pasteSubtree），否则两份快照会抢同一个端点。
   收口在 render() 开头一次 normLinks()：端点没了 / 组没了 / 自己连自己 / 重复 id，一律清掉。 */
const RLK_COLOR = '#33405a';              // 浅底主题：比原来的 #6b7a90 深两档（「颜色加深」）
const RLK_COLOR_D = '#9aabc4';            // 深底主题（dark / midnight）：同色系提亮，深底上照样看得见
const RLK_W = 2.2;                        // 线宽：比节点卡片的 1.4px 描边粗，比外框的 2.4px 略细
const RLK_HIT = 16;                       // 命中带宽度（透明）—— 虚线太细，没有它拖不动
const RLK_DASH = [7, 5];                  // 虚线：7 实 5 空
/* v51：弯曲不再被弦长锁死。旧版把 bend 软饱和到 kCap = max(44, chord*0.85)：
   20px 的短弦只能鼓 44px，210px 的长弦 bend 拖过 300 之后视觉上几乎不动 ——
   用户「拖到极限也避不开框线」就是这么来的。现在 bend 原样生效（±900 硬夹，
   中点最多可挪 675px），另给 shift 让弧顶沿弦方向也能挪，二维才躲得开任意遮挡。 */
const RLK_BEND_MAX = 900;                 // 法线 / 切向偏移的绝对上限（build 与拖动同一口径）
const RLK_NEAR = 60;                      // 弦短于它 = 端点贴近，自动「绕出来」
const RLK_LIFT = 64;                      // 贴近时自动弧高（控制点偏移），保证线头露在卡片 / 框外
/* v53：控制点沿弦拉开多少 —— 这是「打结」的唯一开关。
   三次贝塞尔的折线 P0 → M1 → M2 → P3 必须**顺序前进**：两个控制点在弦上的间距是
   `chord - 2*lead`，一旦 2*lead > chord 就变成负的，折线自交、曲线绕成一个圈。
   v51 让 lead 随 |k| 增长（0.3c + 0.55|k|），bend 拖过 150 左右就必然回折 —— 用户报的
   「联系线会打结」就是它。现在 lead 只按弦长取固定比例，且上限死死压在 0.5 以下：
   大 k 时控制点距离变近，曲线被拉成一条细长的绕行弧 —— 窄，但绝不回头。
   （诊断：320 组 chord / bend / shift 组合，改前 242 组自交，改后 0 组；
     扫比例时 1.0 倍弦长仍不自交、1.2 倍必然自交 —— 取 0.42 是留足两倍余量。） */
const RLK_LEAD_R = 0.3;                   // 基础比例：弦长的 30%
const RLK_LEAD_CAP = 0.42;                // 上限比例：必须 < 0.5，否则折线回折 → 打结
let __lg = null;                          // 一次渲染里只算一遍几何（曲线与标签共用）

/* 屏幕上的联系色跟主题走：深底用亮色，浅底用深色。导出（PNG / SVG）永远是浅底，固定 RLK_COLOR。 */
function rlkColor(){
  const m = THEME_META[theme] || THEME_META.light;
  return m.dark ? RLK_COLOR_D : RLK_COLOR;
}

function newUid(){
  let m = 0;
  (function w(n){ const k = /^u(\d+)$/.exec(n.uid || ''); if(k) m = Math.max(m, +k[1]); n.children.forEach(w); })(root);
  return 'u' + (m + 1);
}
function nodeUid(n){ if(!n.uid) n.uid = newUid(); return n.uid; }
function uidIndex(){
  const m = new Map();
  (function w(n){ if(n.uid) m.set(n.uid, n); n.children.forEach(w); })(root);
  return m;
}
function newLinkId(){
  let m = 0;
  (root.links || []).forEach(l => { const k = /^lk(\d+)$/.exec(l.id || ''); if(k) m = Math.max(m, +k[1]); });
  return 'lk' + (m + 1);
}
/* 端点是否还成立（结构变了会失效） */
function epOk(ep, idx){
  if(!ep || !ep.id) return false;
  if(ep.k === 'grp') return !!(root.groups || []).some(g => g.id === ep.id);
  const n = idx.get(ep.id);
  if(!n) return false;
  if(ep.k === 'bd') return !!n.bd;
  if(ep.k === 'sum') return !!n.sum;
  return ep.k === 'node';
}
function normLinks(t){
  if(!t || !t.links || !t.links.length){ if(t) delete t.links; return; }
  const idx = new Map();
  (function w(n){ if(n.uid) idx.set(n.uid, n); n.children.forEach(w); })(t);
  const seen = new Set();
  const keep = t.links.filter(l => {
    if(!l || !l.id || seen.has(l.id)) return false;
    if(!epOk(l.a, idx) || !epOk(l.b, idx)) return false;
    if(l.a.k === l.b.k && l.a.id === l.b.id) return false;      // 自己连自己
    seen.add(l.id); return true;
  });
  t.links = keep;
  if(!keep.length) delete t.links;
}
/* 端点 → 屏幕矩形（世界坐标，左上角 + 宽高）。端点不可见就返回 null，那一条先不画。 */
function epRect(ep, idx){
  if(ep.k === 'grp'){
    const B = gbFrameBox(ep.id);
    if(!B) return null;
    return { x: B.x, y: B.y, w: B.w, h: B.h };
  }
  const n = idx.get(ep.id);
  if(!n || flat.indexOf(n) < 0) return null;                     // 折叠 / 截断掉的端点不画
  if(ep.k === 'bd'){
    const B = bdFrameBox(n);
    return { x: B.x, y: B.y, w: B.w, h: B.h };
  }
  const w = n.w || NODE_W, h = n.h || MIN_H;
  return { x: n.x, y: n.y - h / 2, w, h };
}
/* 从矩形中心朝 (dx,dy) 射出去，落在边上的那个点（只在退化情形下兜底） */
function rectEdgePt(r, dx, dy){
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  let t = Infinity;
  if(Math.abs(dx) > 1e-6) t = Math.min(t, (dx > 0 ? (r.x + r.w - cx) : (cx - r.x)) / Math.abs(dx));
  if(Math.abs(dy) > 1e-6) t = Math.min(t, (dy > 0 ? (r.y + r.h - cy) : (cy - r.y)) / Math.abs(dy));
  if(!isFinite(t)) t = 0;
  return { x: cx + dx * t, y: cy + dy * t };
}
function rectCtr(r){ return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }
function insideRect(r, p){
  return p.x > r.x + 0.5 && p.x < r.x + r.w - 0.5 && p.y > r.y + 0.5 && p.y < r.y + r.h - 0.5;
}
/* 从 from 沿 (ux,uy) 射出，与矩形四边的**第一个**交点：from 在框外拿到入口、在框内拿到出口。
   两个端点都用它，才能同时保证「起点落在 r1 边上、终点落在 r2 边上」和「中间那一截不穿过
   自己的卡片」。v46 修的洞就在这里：节点连自己的外框 / 分组框时，按「各自中心朝对方中心」
   求边，两端会取到**相反的两条边**，整条线（含箭头）从卡片底下穿过去 —— 看上去就是
   「线根本没画出来」，也就抓不到、拖不了。 */
function rayExit(r, from, ux, uy){
  /* slab 法：t0 = 进入、t1 = 穿出。from 在框外时取 t0（入口），在框内时 t0 < 0、取 t1（出口）。
     只取「朝出去的那条边」是错的 —— 框在射线前面时那算的是**穿出**点，线会整个跨过卡片。 */
  let t0 = -Infinity, t1 = Infinity;
  if(Math.abs(ux) < 1e-9){
    if(from.x < r.x || from.x > r.x + r.w) return null;
  } else {
    let a = (r.x - from.x) / ux, b = (r.x + r.w - from.x) / ux;
    if(a > b){ const t = a; a = b; b = t; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  if(Math.abs(uy) < 1e-9){
    if(from.y < r.y || from.y > r.y + r.h) return null;
  } else {
    let a = (r.y - from.y) / uy, b = (r.y + r.h - from.y) / uy;
    if(a > b){ const t = a; a = b; b = t; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  if(t0 > t1 || t1 < 0) return null;
  const t = t0 >= 0 ? t0 : t1;
  return { x: from.x + ux * t, y: from.y + uy * t };
}
/* 一方包住另一方（节点在自己的外框 / 分组框里）时中心连线指不出方向 ——
   取**两条边挨得最近**的那一侧：线头最短，且只穿过框自己的留白带，不会被隔壁卡片盖住。
   注意要拿「内框的边」去比，不是「内框的中心」—— 用中心比会偏向扁的那一侧。 */
function nearestSideDir(outer, inner){
  const dl = inner.x - outer.x;
  const dr = (outer.x + outer.w) - (inner.x + inner.w);
  const dt = inner.y - outer.y;
  const db = (outer.y + outer.h) - (inner.y + inner.h);
  const m = Math.min(dl, dr, dt, db);
  if(m === dl) return { x: -1, y: 0 };
  if(m === dr) return { x: 1, y: 0 };
  if(m === dt) return { x: 0, y: -1 };
  return { x: 0, y: 1 };
}
/* 曲线实际长度：虚线与箭头都得按它缩 —— 28px 的短线上还画 10px 的箭头、7/5 的虚线，
   两者会互相吃掉，看上去就是「箭头没了、线也没了」。 */
function curveLen(g){
  let L = 0, prev = g.p1;
  for(let i = 1; i <= 24; i++){
    const q = bezPt(g, i / 24);
    L += Math.hypot(q.x - prev.x, q.y - prev.y);
    prev = q;
  }
  return L;
}
/* 三次贝塞尔：两端各留一段直出的控制点，再往法线方向鼓一点 —— 看起来是「一条弧」，不是直线。
   `bend` 是**用户拖出来的**法线偏移，`shift` 是切向偏移（v51）。给了就听它们的：线被节点 /
   外框 / 分组框 / 概要挡住时，往任意方向拖到空白处就绕开了 —— 这是「可拖动」存在的唯一理由。
   没给（没拖过）才自动取弧度，`i%2` 交替正负免得两条线叠在一起。

   v46 留下两条仍然成立的修正：① 端点用射线求交（嵌套时线不从卡片底下穿过）；
   ② 自动弧度随弦长走，长弦不鼓成一个大包。
   v51 改掉第三条（软饱和）：kCap = max(44, chord*0.85) 把 20px 的短弦锁死在 44px、
   210px 的长弦在 bend 拖过 300 之后几乎不动，用户「拖到极限也避不开框线」就是这个。
   现在 bend 原样生效、只做 ±RLK_BEND_MAX 硬夹；shift 让弧顶沿弦方向也能挪。
   v53：大 k 要「不打结」，恰恰**不能**让控制点沿弦越拉越开 —— 拉开比例一旦越过弦长的
   一半，折线 P0→M1→M2→P3 就回折（这是 v51 拖出打结的根因）。比例固定 + 上限 0.42，
   大 k 时得到一条细长的绕行弧：窄，但绝不回头。
   近距（chord < RLK_NEAR）没拖过时自动给足 RLK_LIFT，线头才露得出卡片 / 框。 */
function linkCurve(r1, r2, sign, bend, shift){
  const c1 = rectCtr(r1), c2 = rectCtr(r2);
  let ux = c2.x - c1.x, uy = c2.y - c1.y;
  const d0 = Math.hypot(ux, uy);
  if(insideRect(r2, c1) || insideRect(r1, c2)){
    const r2HasC1 = insideRect(r2, c1);
    const u = nearestSideDir(r2HasC1 ? r2 : r1, r2HasC1 ? r1 : r2);
    ux = u.x; uy = u.y;
  } else if(d0 > 1e-6){ ux /= d0; uy /= d0; }
  else { ux = 1; uy = 0; }

  const p1 = rayExit(r1, c1, ux, uy) || rectEdgePt(r1, ux, uy);
  const p2 = rayExit(r2, c1, ux, uy) || rectEdgePt(r2, -ux, -uy);

  let chx = p2.x - p1.x, chy = p2.y - p1.y, chord = Math.hypot(chx, chy);
  if(chord < 1e-6){ chx = ux; chy = uy; chord = 1; }
  const vx = chx / chord, vy = chy / chord;
  const nx = -vy, ny = vx;
  const near = chord < RLK_NEAR;
  const manual = (typeof bend === 'number' && isFinite(bend));
  /* 没拖过：近距自动绕出来，长弦按弦长克制地鼓。拖过：一律听用户的，不再压回弦长比例。 */
  const auto = near ? RLK_LIFT : clamp(chord * 0.22, 6, 40);
  const k = clamp(manual ? bend : auto * (sign < 0 ? -1 : 1), -RLK_BEND_MAX, RLK_BEND_MAX);
  const s = clamp((typeof shift === 'number' && isFinite(shift)) ? shift : 0,
                  -RLK_BEND_MAX, RLK_BEND_MAX);
  /* 两个控制点沿弦同时加 s（mid 因此沿弦走 0.75s），沿法线同时加 k（mid 走 0.75k）。
     拖动手感仍按 cf = 3(u²t + ut²) 换算，两个方向都是 1:1。
     v53：lead 只跟弦长走，**不再随 k / s 变大** —— 详见上面 RLK_LEAD_CAP 的说明。 */
  const lead = clamp(chord * RLK_LEAD_R, 6, chord * RLK_LEAD_CAP);
  const m1 = { x: p1.x + vx * (lead + s) + nx * k, y: p1.y + vy * (lead + s) + ny * k };
  const m2 = { x: p2.x + vx * (s - lead) + nx * k, y: p2.y + vy * (s - lead) + ny * k };
  const mid = { x: (p1.x + 3 * m1.x + 3 * m2.x + p2.x) / 8, y: (p1.y + 3 * m1.y + 3 * m2.y + p2.y) / 8 };
  const g = { p1, p2, m1, m2, mid, k, s, chord, near, auto: !manual };
  g.len = curveLen(g);
  return g;
}
/* 「这一侧有没有空地」的遮挡清单：节点卡片 + 自己那层框 + 分组框。
   v51：框也算内容 —— 标签压在框线 / 框标题上，和压在别人的字上一样碍事。 */
function rlkBusyRects(){
  const out = [];
  (flat || []).forEach(n => {
    const w = n.w || NODE_W, h = n.h || MIN_H;
    out.push({ x1: n.x, y1: n.y - h / 2, x2: n.x + w, y2: n.y + h / 2 });
    const p = framePadOf(n);
    if(p){
      const B = frameBox(contentRect(n), p, 40, 26);    // 自己那层框：口径不变，只补上避让
      out.push({ x1: B.x, y1: B.y, x2: B.x2, y2: B.y2 });
    }
  });
  ((root && root.groups) || []).forEach(g => {
    const B = gbFrameBox(g.id);
    if(B) out.push({ x1: B.x, y1: B.y, x2: B.x2, y2: B.y2 });
  });
  return out;
}
/* 沿曲线抽样，数有多少点钻在遮挡物里 —— 自动选边只看这个数，选更空的一侧。 */
function rlkOcclusion(g, rects){
  let hit = 0;
  for(let i = 1; i < 24; i++){
    const p = bezPt(g, i / 24);
    if(rects.some(r => p.x > r.x1 && p.x < r.x2 && p.y > r.y1 && p.y < r.y2)) hit++;
  }
  return hit;
}
/* 三次贝塞尔上的点（t=0.5 是中点） */
function bezPt(g, t){
  const u = 1 - t;
  return {
    x: u*u*u*g.p1.x + 3*u*u*t*g.m1.x + 3*u*t*t*g.m2.x + t*t*t*g.p2.x,
    y: u*u*u*g.p1.y + 3*u*u*t*g.m1.y + 3*u*t*t*g.m2.y + t*t*t*g.p2.y
  };
}
/* 标签落点：默认曲线中点，但中点经常正好压在**中间那一支**的卡片上 ——
   标签在节点之上（要能点），压上去就是盖住别人的字，截图里一眼就看得见。
   于是沿曲线往两边挪，找第一个不压任何节点卡片的点（出端点之外再试）。
   整条线都钻在节点里时（几乎不可能）就老实回中点，不硬挪。 */
function pickLabelPt(g, txt, rects){
  /* 13 ≈ 药丸半个高（9）+ 一点余量：只躲「中心点」不够，贴边压上去照样挡住第一行字。
     横向要按**药丸半宽**算 —— 标签是横着长的，只按中心点 + 13px 判，
     四个字以上的标签会横着压到隔壁卡片上（配图里就能看出来）。
     v51：遮挡清单换成 rlkBusyRects()，框线 / 框标题也算内容。 */
  /* 近距端点之间只有 20px 的缝，13px 余量会把整条缝判成「满」—— 标签于是无处可去，
     最后老老实实回中点压在别人的字上。缝比标签（16px 高）宽，留 2px 就够不覆盖了。 */
  const PAD = g.near ? 2 : 13;
  const half = Math.min(70, (String(txt || '').length * 7) / 2 + 10);
  const rs = rects || rlkBusyRects();
  const busy = p => rs.some(r => p.x > r.x1 - half && p.x < r.x2 + half &&
                                 p.y > r.y1 - PAD && p.y < r.y2 + PAD);
  const nrm = () => {
    const dx = g.p2.x - g.p1.x, dy = g.p2.y - g.p1.y, d = Math.hypot(dx, dy) || 1;
    return { x: -dy / d, y: dx / d };
  };
  /* 近距（弧已经绕出卡片）：标签挂到弧顶再外侧一点，别把刚露出来的那一截线又盖回去。 */
  if(g.near){
    const n = nrm(), s = g.k < 0 ? -1 : 1;
    const apex = { x: g.mid.x + n.x * s * 24, y: g.mid.y + n.y * s * 24 };
    if(!busy(apex)) return apex;
    if(!busy(g.mid)) return g.mid;
  }
  /* 线确实很短（端点贴在同一条缝里、又被手动拉直）：先试顺着线往外一点。 */
  if((g.len || 0) < 90){
    const dx = g.p2.x - g.p1.x, dy = g.p2.y - g.p1.y, d = Math.hypot(dx, dy) || 1;
    const out = [{ x: g.p2.x + dx / d * 28, y: g.p2.y + dy / d * 28 },
                 { x: g.p1.x - dx / d * 28, y: g.p1.y - dy / d * 28 }];
    for(const p of out) if(!busy(p)) return p;
  }
  if(!busy(g.mid)) return g.mid;
  for(let d = 0.05; d <= 0.4001; d += 0.05){
    for(const t of [0.5 - d, 0.5 + d]){
      if(t < 0.08 || t > 0.92) continue;
      const p = bezPt(g, t);
      if(!busy(p)) return p;
    }
  }
  /* 整条曲线都钻在卡片 / 框里：沿法线往外推，最多 3 档 × 26px。
     宁可让标签离自己的线远一点，也不许它压住别人的内容（v51 用户反馈）。
     连外推点都全忙时，也不老实回中点（那等于把问题原样留着）—— 挑压到东西最少的那一档。 */
  const n = nrm(), s = g.k < 0 ? -1 : 1;
  const hits = p => rs.reduce((a, r) => a + ((p.x > r.x1 - half && p.x < r.x2 + half &&
                                              p.y > r.y1 - PAD && p.y < r.y2 + PAD) ? 1 : 0), 0);
  let best = g.mid, bestHit = hits(g.mid), first = null;
  for(const sgn of [s, -s]) for(let step = 1; step <= 3; step++){
    const p = { x: g.mid.x + n.x * sgn * step * 26, y: g.mid.y + n.y * sgn * step * 26 };
    const h = hits(p);
    if(!first) first = p;
    if(h === 0) return p;
    if(h < bestHit){ bestHit = h; best = p; }
  }
  /* 全都一样忙：也取第一档外推，至少不再把标签压在曲线中点上 */
  return bestHit >= hits(g.mid) ? (first || g.mid) : best;
}
/* 同一对端点之间画了第二条时，弧度必须往**另一边**鼓：否则两条线完全重合（看上去是一条
   更粗的线），三条以上互相穿插就是用户说的「打结」。按「无向端点对」计数，第二条一定反号。 */
function linkPairKey(lk){
  const a = lk.a.k + ':' + lk.a.id, b = lk.b.k + ':' + lk.b.id;
  return a < b ? a + '|' + b : b + '|' + a;
}
function linkGeoms(){
  const out = [];
  if(!root || !root.links || !root.links.length) return out;
  const idx = uidIndex(), pairSign = new Map(), rects = rlkBusyRects();
  root.links.forEach((lk, i) => {
    const r1 = epRect(lk.a, idx), r2 = epRect(lk.b, idx);
    if(!r1 || !r2) return;
    const key = linkPairKey(lk);
    let sign = pairSign.get(key);
    const first = (sign === undefined);
    sign = first ? (i % 2 ? -1 : 1) : -sign;   // 同一对的第二条一定反着鼓
    pairSign.set(key, sign);
    /* v51：近距且**没拖过**时，自动挑露出更多的那一侧鼓。两端点几乎贴在一起，
       固定往某一侧鼓会让弧顶正好压在隔壁卡片 / 框上 —— 就是「线都很难显示出来」。
       长弦保持原来的交替口径，不惹已经躲好了的旧图；第二条仍强制反号。 */
    if(first && lk.bend === undefined && lk.shift === undefined){
      const gp = linkCurve(r1, r2, 1), gn = linkCurve(r1, r2, -1);
      if(gp.near && rlkOcclusion(gn, rects) < rlkOcclusion(gp, rects) - 1) sign = -1;
      else sign = 1;
    }
    const g = linkCurve(r1, r2, sign, lk.bend, lk.shift);
    out.push({ lk, g, la: pickLabelPt(g, lk.t, rects) });
  });
  return out;
}
function drawLinks(){
  const L = document.getElementById('rlinks');
  if(!L) return;
  __lg = linkGeoms();
  const W = svg.getAttribute('width'), H = svg.getAttribute('height');
  if(W) L.setAttribute('width', W);
  if(H) L.setAttribute('height', H);
  const col = rlkColor();
  let p = '';
  __lg.forEach(o => {
    const g = o.g, d = linkPathD(g);
    /* 虚线 + 加粗 + 深色：三件事是一组，少一件都会「看不清」（v45 用户反馈）。
       短于 30px 的线头改画实线（v46）—— 7/5 的虚线在 20px 上只剩一个点。 */
    const dash = linkDashArr(g).join(' ');
    p += '<path d="' + d + '" fill="none" stroke="' + col +
         '" stroke-width="' + RLK_W + '" stroke-opacity="1" stroke-linecap="round"' +
         (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>';
    p += '<path d="' + linkArrowD(g) + '" fill="' + col + '" fill-opacity="1" stroke="none"/>';
    /* 命中带：透明、16px 宽，专供拖动。放在同一条线上方（同层后绘制在上），
       视觉上看不见，但正好包住虚线 + 两侧各 7px —— 不然 2.2px 的虚线抓不住。 */
    p += '<path class="rlkhit" data-lk="' + o.lk.id + '" d="' + d +
         '" fill="none" stroke="transparent" stroke-width="' + RLK_HIT + '"/>';
  });
  L.innerHTML = p;
}
function renderLinkLabels(){
  const L = document.getElementById('rlabels');
  if(!L) return;
  L.innerHTML = '';
  const list = __lg || linkGeoms();
  if(!list.length) return;
  const frag = document.createDocumentFragment();
  const rc = rlkColor();                       // 与曲线同色；深底主题换亮色，CSS 里那份只是兜底
  list.forEach(o => {
    const lk = o.lk, g = o.g, la = o.la || g.mid;
    const d = document.createElement('div');
    d.className = 'rlkl' + (lk.t ? '' : ' ph');
    d.style.left = la.x + 'px';
    d.style.top  = la.y + 'px';
    d.style.color = rc;
    d.style.borderColor = hexA(rc, 0.55);
    d.dataset.lk = lk.id;
    const tx = document.createElement('span');
    tx.className = 'rlkt';
    if(lk.t) renderRuns(tx, lk, 't', 'node');       // v58 P3：联系说明支持行内片段
    else tx.textContent = tr('联系（双击写说明）');
    const x = document.createElement('span');
    x.className = 'rlkx';
    x.textContent = '×';
    x.title = tr('删除这条联系');
    x.setAttribute('role', 'button');
    d.appendChild(tx); d.appendChild(x);
    d.addEventListener('mousedown', e => e.stopPropagation());
    d.addEventListener('click', e => e.stopPropagation());
    /* 标签本身就是「线上的把手」：短线上线被标签整个盖住，只有从标签起手才拖得动。
       这里**不能** preventDefault —— 那会连带干掉 dblclick（双击改说明就没了）。 */
    d.addEventListener('pointerdown', e => {
      if(e.target && e.target.closest && e.target.closest('.rlkx')) return;   // × 是删除，不是拖
      e.stopPropagation();
      rlkDragStart(e, lk.id);
    });
    d.addEventListener('dblclick', e => { e.stopPropagation(); editLinkTitle(lk, tx); });
    x.addEventListener('click', e => { e.stopPropagation(); rlkDel(lk.id); });
    frag.appendChild(d);
  });
  L.appendChild(frag);
}
function editLinkTitle(lk, el){
  if(!lk || !el) return;
  editLabel(el, lk.t || '', v => {
    pushUndo(trf('改联系说明：{x}', { x: clip(lk.t || tr('联系'), 12) }));
    lk.t = v; save();
  }, { caret: 'end' });            // v66：双击后光标落在末尾，看得见、可以直接接着写
}
/* 端点显示名（对话框与撤销名共用一套口径）。
   占位符统一用 {t} —— 与既有的「外框「{t}」」「分组框「{t}」」同一套词条，不再另造一份近似键。 */
function epName(ep){
  if(ep.k === 'grp'){
    const g = (root.groups || []).find(x => x.id === ep.id) || {};
    return trf('外框「{t}」', { t: g.t || tr('未命名') });
  }
  const n = uidIndex().get(ep.id) || {};
  const t = clip(n.text || tr('空节点'), 16);
  if(ep.k === 'bd') return trf('外框「{t}」', { t: (n.bd && n.bd.t) || t });
  if(ep.k === 'sum') return trf('概要「{t}」', { t: t });
  return trf('节点「{t}」', { t: t });
}
/* 可当端点的对象清单（可见的才算 —— 选一个看不见的端点只会得到一条不画的线）。
   顺序即默认值的直觉：节点 → 概要 → 外框 → 分组框（与 defaultEndpoints 同一套口径）。 */
function rlkOptions(){
  const nodes = [], sums = [], bds = [], grps = [];
  flat.forEach(n => {
    nodes.push({ v: 'node:' + nodeUid(n), t: trf('节点「{t}」', { t: clip(n.text, 18) || tr('空节点') }) });
    if(n.sum) sums.push({ v: 'sum:' + nodeUid(n), t: trf('概要「{t}」', { t: clip(n.text, 18) }) });
    if(n.bd)  bds.push({ v: 'bd:' + nodeUid(n),   t: trf('外框「{t}」', { t: n.bd.t || clip(n.text, 14) }) });
  });
  (root.groups || []).forEach(g => {
    if(groupRect(g.id)) grps.push({ v: 'grp:' + g.id, t: trf('外框「{t}」', { t: g.t || tr('未命名') }) });
  });
  return nodes.concat(sums, bds, grps);
}
/* 端点类型的默认优先级：节点 → 概要 → 外框 → 分组框（用户口径）。 */
const EP_RANK = { node: 1, sum: 2, bd: 3, grp: 4 };
function epRank(k){ return EP_RANK[k] || 9; }
/* 默认起终点：从**当前选中**里按上面的优先级挑。
   一个选中节点可能同时是概要、又带外框、又在某个组里 —— 多种身份都进候选，
   排序（稳定）后第一个当起点，下一个「不是同一个身份」的当终点。
   注意「同一个身份」= 同 k 又同 id；同一节点的 node 与 bd 算两个身份（节点 → 它的外框是合法的），
   而 node / sum / bd 共用同一个 uid，不会出现 id 撞车导致的「自己连自己」误判。
   这也顺带修掉了旧行为的一个坑：原来起点取 `selected`（**最后**点中的那个），
   先点 A 再 Ctrl 点 B，起终点就被悄悄对调了。现在起点永远按身份优先级 + 选中顺序来。 */
function defaultEndpoints(){
  const cand = [], seenGrp = new Set();
  selectionRoots().forEach(n => {
    if(n === root) return;                     // 根代表整张图，不当默认端点
    const uid = nodeUid(n);
    cand.push({ k: 'node', id: uid });
    if(n.sum) cand.push({ k: 'sum', id: uid });
    if(n.bd)  cand.push({ k: 'bd',  id: uid });
    if(n.gb && !seenGrp.has(n.gb)){ seenGrp.add(n.gb); cand.push({ k: 'grp', id: n.gb }); }
  });
  if(!cand.length) return null;
  cand.sort((a, b) => epRank(a.k) - epRank(b.k));   // 稳定排序：同优先级保持选中顺序
  const a = cand[0];
  const b = cand.find(c => !(c.k === a.k && c.id === a.id)) || null;
  return { a, b };
}
function parseEp(v){
  const i = String(v || '').indexOf(':');
  if(i < 0) return null;
  const k = v.slice(0, i), id = v.slice(i + 1);
  if(['node', 'bd', 'sum', 'grp'].indexOf(k) < 0 || !id) return null;
  return { k, id };
}
let rlkOpenA = null;
function openRlinkDlg(){
  const el = document.getElementById('rlink');
  if(!el) return;
  const list = rlkOptions();
  if(list.length < 2){ toast(tr('画布上还没有两个能连的对象')); return; }
  const opts = list.map(o => '<option value="' + escapeHtml(o.v) + '">' + escapeHtml(o.t) + '</option>').join('');
  const sa = document.getElementById('rlk-a'), sb = document.getElementById('rlk-b');
  sa.innerHTML = opts; sb.innerHTML = opts;
  /* 默认起终点按「节点 → 概要 → 外框 → 分组框」的优先级从选中里挑（见 defaultEndpoints）。
     一个都没选中时两个下拉都留在第一项（节点列表开头），用户自己改。 */
  const pick = defaultEndpoints();
  if(pick) sa.value = pick.a.k + ':' + pick.a.id;
  if(!sa.value) sa.value = list[0].v;             // 兜底：候选不在清单里（理论上不会）
  if(pick && pick.b) sb.value = pick.b.k + ':' + pick.b.id;
  if(!sb.value || sb.value === sa.value){
    /* 没凑出一对（只选了一个对象，或端点它自己）→ 挑一个不同的，免得一打开就是「自己连自己」 */
    const av = sa.value;
    const alt = list.find(o => o.v !== av);
    if(alt) sb.value = alt.v;
  }
  document.getElementById('rlk-t').value = '';
  rlkOpenA = selected;
  el.classList.add('show');
  dlgOpenEl(el, '#rlk-a');
}
function closeRlinkDlg(){
  const el = document.getElementById('rlink');
  el.classList.remove('show');
  dlgCloseEl(el);
}
function rlkOk(){
  const a = parseEp(document.getElementById('rlk-a').value);
  const b = parseEp(document.getElementById('rlk-b').value);
  if(!a || !b){ toast(tr('起终点没选好')); return; }
  if(a.k === b.k && a.id === b.id){ toastErr(tr('起点和终点是同一个对象'), tr('换一个端点，才有「联系」可言')); return; }
  const t = bdTitle(document.getElementById('rlk-t').value);
  root.links = root.links || [];
  pushUndo(trf('加联系：{a} → {b}', { a: epName(a), b: epName(b) }));
  root.links.push({ id: newLinkId(), t, a, b });
  closeRlinkDlg();
  render(); save(); refreshBar();
  /* 提示改成「可拖动」—— 线被节点盖住时的唯一出路，不说用户不会知道 */
  toast(t ? trf('已加联系「{x}」', { x: t }) : tr('已加联系'),
        tr('拖动曲线可以把它拉离遮挡；双击小标签可以补一句说明'));
}
(function bindRlink(){
  const el = document.getElementById('rlink');
  if(!el) return;
  const on = (id, ev, fn) => { const d = document.getElementById(id); if(d) d.addEventListener(ev, fn); };
  on('rlk-close', 'click', closeRlinkDlg);
  on('rlk-cancel', 'click', closeRlinkDlg);
  on('rlk-ok', 'click', rlkOk);
  on('rlk-t', 'keydown', e => { e.stopPropagation(); if(e.key === 'Enter'){ e.preventDefault(); rlkOk(); } });
  el.addEventListener('keydown', e => { if(e.key === 'Escape'){ e.stopPropagation(); closeRlinkDlg(); } });
  el.addEventListener('mousedown', e => { if(e.target === el) closeRlinkDlg(); });
})();
function rlkDel(id){
  const i = (root.links || []).findIndex(l => l.id === id);
  if(i < 0) return;
  const lk = root.links[i];
  pushUndo(trf('删除联系：{a} → {b}', { a: epName(lk.a), b: epName(lk.b) }));
  root.links.splice(i, 1);
  if(!root.links.length) delete root.links;
  render(); save(); refreshBar();
}
/* ---------- N11-b：拖动曲线调弧度 ----------
   问题：曲线在节点之下（这是承诺 —— 永远不压字），代价是它会被节点 / 外框 / 分组框 / 概要盖住。
   解法不是改图层（会压字），而是让线**听用户的**：抓住它往空白处拖，弧就鼓到那边去。
   v51：从「只沿法线一维」扩成二维 —— `lk.bend`（法线）+ `lk.shift`（沿弦），
   位移按各自方向投影，都除以同一个抓点系数 cf，两个方向都是 1:1 跟手。
   于是「拖到极限还压着框 / 标签」有了出路：往任意方向拉开，而不是只有弧更鼓。
   仍然只有两个数字进数据，屏幕 / PNG / SVG / 撤销 / 存档自动同源，不需要第二套几何。 */
let rlkDrag = null;
function worldPt(cx, cy){
  const r = stage.getBoundingClientRect();
  return { x: (cx - r.left - tx) / scale, y: (cy - r.top - ty) / scale };
}
/* 抓在哪一段 —— 返回曲线上离指针最近的参数 t（夹在 0.2~0.8：
   越靠近端点，同样的 k 让那一点移动得越少，除出来的放大倍数就越野）。 */
function curveNearT(g, p){
  let best = 0.5, bd = Infinity;
  for(let i = 2; i <= 18; i++){
    const t = i / 20, q = bezPt(g, t);
    const dd = (q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y);
    if(dd < bd){ bd = dd; best = t; }
  }
  return clamp(best, 0.2, 0.8);
}
function rlkDragStart(e, hit){
  /* hit 既可能是命中带（#rlinks 里的 path），也可能是曲线上的小标签：
     短线上线被标签整个盖住，标签才是唯一抓得住的地方（用户报「根本拖不了」就是这个）。 */
  const id = (typeof hit === 'string') ? hit
           : (hit && hit.getAttribute ? hit.getAttribute('data-lk') : '');
  const list = __lg || linkGeoms();
  const o = list.find(x => x.lk.id === id);
  if(!o) return;
  const g = o.g;
  const dx = g.p2.x - g.p1.x, dy = g.p2.y - g.p1.y, d = Math.hypot(dx, dy) || 1;
  const p0 = worldPt(e.clientX, e.clientY);
  /* 抓点跟手：曲线上 t 处的点随 k 移动 cf·k（t=0.5 时正好 0.75k），
     所以把位移除以 cf —— 抓在中间还是抓在靠上的位置，手感都是 1:1，不会「拖了半米才动一点」。 */
  const t = curveNearT(g, p0), u = 1 - t;
  const cf = Math.max(0.3, 3 * (u * u * t + u * t * t));
  /* 起点就是「现在这条弧」的 k / s —— 接住再拖，不会一按就跳一下。
     法线与切向都记下来：v51 的拖动是二维的，两个方向各自投影、各自跟手。 */
  rlkDrag = { lk: o.lk, nx: -dy / d, ny: dx / d, tx: dx / d, ty: dy / d,
              cf, fromLabel: typeof hit === 'string', p0,
              c0: { x: e.clientX, y: e.clientY }, vs: (scale || 1),
              bend0: g.k, shift0: g.s || 0, pushed: false };
  document.body.classList.add('rlk-drag');
  window.addEventListener('pointermove', rlkDragMove);
  window.addEventListener('pointerup', rlkDragEnd);
  window.addEventListener('pointercancel', rlkDragEnd);
  window.addEventListener('blur', rlkDragEnd);              // 焦点被抢走也要收尾，否则线「粘」在手上
}
function rlkDragMove(e){
  const D = rlkDrag;
  if(!D) return;
  /* 从标签上起手时，浏览器会顺手把标签文字选中（手机上还会弹系统菜单）—— 每帧清一次 */
  if(D.fromLabel && window.getSelection){
    const s = window.getSelection();
    if(s && s.rangeCount) s.removeAllRanges();
  }
  /* 位移直接取**客户端**坐标差再除以按下时的缩放倍数，不再「两次 worldPt 相减」。
     原因：worldPt 依赖画布 rect / tx / ty / scale 四个量，拖动过程中任意一个变了
     （滚动条出现、欢迎浮层收起、用户滚轮缩放），两次相减就会凭空多出 / 少掉一整段位移，
     手感变成「拖了半米只动一点」。按下时把基准钉住，中途怎么变都不影响。 */
  const mx = (e.clientX - D.c0.x) / D.vs, my = (e.clientY - D.c0.y) / D.vs;
  const nb = clamp(Math.round((D.bend0 + (mx * D.nx + my * D.ny) / D.cf) * 10) / 10,
                   -RLK_BEND_MAX, RLK_BEND_MAX);
  const ns = clamp(Math.round((D.shift0 + (mx * D.tx + my * D.ty) / D.cf) * 10) / 10,
                   -RLK_BEND_MAX, RLK_BEND_MAX);
  if(nb === D.lk.bend && ns === D.lk.shift) return;
  /* pushUndo 是快照式，必须在**改**之前拍 —— 第一次真的要动的时候补一张 */
  if(!D.pushed){ pushUndo(tr('调整联系弧度')); D.pushed = true; }
  D.lk.bend = nb;
  D.lk.shift = ns;
  drawLinks(); renderLinkLabels();
}
function rlkDragEnd(){
  const D = rlkDrag;
  if(!D) return;
  rlkDrag = null;
  window.removeEventListener('pointermove', rlkDragMove);
  window.removeEventListener('pointerup', rlkDragEnd);
  window.removeEventListener('pointercancel', rlkDragEnd);
  window.removeEventListener('blur', rlkDragEnd);
  document.body.classList.remove('rlk-drag');
  if(D.pushed){ save(); refreshBar(); }
}
(function bindRlinkDrag(){
  const L = document.getElementById('rlinks');
  if(!L) return;
  const hitOf = e => {
    const t = e.target;
    return (t && t.closest && t.closest('.rlkhit')) || null;
  };
  /* 只认 pointerdown：手指 / 笔 / 鼠标一条路。
     stopPropagation 是必须的 —— 否则 stage 会把这一下当成「拖动画布」。 */
  L.addEventListener('pointerdown', e => {
    const h = hitOf(e);
    if(!h) return;
    e.stopPropagation();
    e.preventDefault();
    rlkDragStart(e, h);
  });
  /* 鼠标还会补发 mousedown，那一路要单独挡住（它走的是 stageDown → 画布平移） */
  L.addEventListener('mousedown', e => {
    if(hitOf(e)){ e.stopPropagation(); e.preventDefault(); }
  });
})();
/* 复制 / 粘贴 / 克隆出来的副本不能顶着原来的 uid —— 否则同一 id 指到两个节点上 */
function stripUid(n){ delete n.uid; n.children.forEach(stripUid); }
function linkPathD(g){
  return 'M' + svgNum(g.p1.x) + ',' + svgNum(g.p1.y) +
         ' C' + svgNum(g.m1.x) + ',' + svgNum(g.m1.y) + ' ' + svgNum(g.m2.x) + ',' + svgNum(g.m2.y) +
         ' ' + svgNum(g.p2.x) + ',' + svgNum(g.p2.y);
}
/* 虚线：短于 30px 的线头画实线 —— 7/5 的虚线在 20px 上只剩一个点，看上去「线没了」 */
const RLK_SOLID_BELOW = 30;
function linkDashArr(g){ return (g.len || 40) < RLK_SOLID_BELOW ? [] : RLK_DASH; }
/* 箭头：随线宽一起长大一点，线粗了箭头还是 9px 会显得「断头」；
   短线上再按长度缩 —— 20px 的线头塞 10px 的箭头，箭头会把线本身吃掉。 */
function linkArrowD(g){
  const AL = clamp((g.len || 40) * 0.28, 5.5, 10), AW = AL * 0.5;
  const a = Math.atan2(g.p2.y - g.m2.y, g.p2.x - g.m2.x);
  const x1 = g.p2.x - Math.cos(a) * AL + Math.sin(a) * AW, y1 = g.p2.y - Math.sin(a) * AL - Math.cos(a) * AW;
  const x2 = g.p2.x - Math.cos(a) * AL - Math.sin(a) * AW, y2 = g.p2.y - Math.sin(a) * AL + Math.cos(a) * AW;
  return 'M' + svgNum(g.p2.x) + ',' + svgNum(g.p2.y) + ' L' + svgNum(x1) + ',' + svgNum(y1) +
         ' L' + svgNum(x2) + ',' + svgNum(y2) + ' Z';
}
/* 导出用：几何与屏幕同源，只把纵向偏移折进去（PNG / SVG 共用这一份） */
function linkExportGeom(oy){
  const dy = oy || 0;
  return linkGeoms().map(o => {
    const g = o.g, la = o.la || g.mid;
    const mv = p => ({ x: p.x, y: p.y + dy });
    return { lk: o.lk, la: mv(la),
             g: { p1: mv(g.p1), p2: mv(g.p2), m1: mv(g.m1), m2: mv(g.m2), mid: mv(g.mid),
                  k: g.k, s: g.s, chord: g.chord, len: g.len, near: g.near } };
  });
}
/* ====== N11：联系 END ====== */

