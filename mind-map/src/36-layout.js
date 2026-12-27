/* ---------- 布局 ---------- */
function shiftSubtree(n, dy){
  n.y += dy;
  if(!n.collapsed) n.children.forEach(c => shiftSubtree(c, dy));
}
function layout(node, depth, yTop, gbPrev, gbNext){
  /* 折叠的、以及被「显示到第 N 层」挡住的子树都不该再占纵向空间，
     否则限制层级后可见节点会被看不见的子树撑得很散 */
  /* N8：带框的节点自己吃掉上下各 pad，子树整体往下挪 —— 兄弟分支也就跟着让位了。
     v48：pad 不再只认外框 —— 有分组框时组框才是最外层，要按 GB_PAD 让（见 padSide）。
     同一个组里的相邻兄弟，朝内的那一侧不再留 GB_PAD（组框在那一侧本来就连着）——
     不留的话，框住两个兄弟会把它们推开 72px。 */
  const pT = padSide(node, gbPrev), pB = padSide(node, gbNext);
  /* P2：概要主题不参与正常折行 —— 它的位置由「所覆盖区间的右沿」反推，
     硬当普通子节点排进去会把它塞进子节点那一列，还把父节点的居中算歪 */
  const kids = (node.collapsed || isCut(node)) ? [] : node.children.filter(c => !c.sum);
  node.x = colX[depth] || 0;
  if(!kids.length){ node.y = yTop + pT + node.h / 2; return node.h + pT + pB; }
  let cursor = yTop + pT;
  kids.forEach((c, i) => {
    /* v48：块 = 「这一支在画面上真正占的高度」，**它自己那层框也算在里面**。
       于是父节点的外框自然包得住子节点的组框，兄弟之间只剩 FRAME_CLEAR 一件事 ——
       以前在兄弟之间补 ext 的做法只管得了隔壁那一支，管不了「爸爸的框」。 */
    const prev = kids[i - 1], next = kids[i + 1];
    cursor += layout(c, depth + 1, cursor,
                     !!(prev && c.gb && prev.gb === c.gb),      // 上面紧挨着同一组的成员
                     !!(next && c.gb && next.gb === c.gb));     // 下面紧挨着同一组的成员
    if(i < kids.length - 1) cursor += Math.max(GAP_Y, FRAME_CLEAR);
  });
  let total = cursor - (yTop + pT);
  if(total < node.h){
    kids.forEach(c => shiftSubtree(c, (node.h - total) / 2));
    total = node.h;
  }
  node.y = (kids[0].y + kids[kids.length - 1].y) / 2;
  return total + pT + pB;
}

/* ---------- C3：多布局（先做组织结构图） ----------
   原来只有「左→右」一种方向。汇报关系（谁向谁汇报）用「上→下」读起来才顺，
   这也是唯一一种真的会改变坐标算法的布局，所以两套布局刻意共用同一份坐标语义：
     x = 节点左沿，y = 节点垂直中心。
   于是 render 的定位、bounds / fitWidth / ensureVisible / 缩略图 / 框选命中
   全都不用动，要改的只有两件事 ——「x/y 怎么算」和「连线从哪条边出去」。 */
/* 上下层之间的呼吸空间（横向的 GAP_Y=12 在纵向太挤）。
   v46 跟 BD_PAD 一起从 44 提到 52：两层各 20px 的框留白之后，44 只剩 4px 给框线自己。 */
const ORG_GAP_Y = 52;

/* 行高按「这一层最高的那个节点」取，同层节点才会对得齐 —— 否则每个节点各自居中，
   一行看上去就是波浪线。 */
/* v48：行的上下也可能有框沿。行距 = max(ORG_GAP_Y, FRAME_CLEAR + 上一行框往下冒 + 下一行框往上冒)。
   只按 ORG_GAP_Y=52 的话，两个分组框（各 36）会叠进去 20px —— 纵向布局里最刺眼的那种交叠。 */
function orgFrameOv(n){ return framePadOf(n); }
function orgSpanOf(n){ return orgSpan.get(n) || (n.w || NODE_W); }
function orgRowY(){
  const rh = [], ovT = [], ovB = [];
  flat.forEach(n => {
    if(n.sum || n.__inSum) return;          // P2：概要自成一片，不参与「这一层多高」的计算
    const d = n.depth;
    rh[d] = Math.max(rh[d] || 0, n.h || MIN_H);
    if(n.bd || n.gb){
      const o = orgFrameOv(n);
      ovT[d] = Math.max(ovT[d] || 0, o);
      ovB[d] = Math.max(ovB[d] || 0, o);
    }
  });
  const y = [];
  let cur = 0;
  for(let d = 0; d < rh.length; d++){
    y[d] = cur + rh[d] / 2;
    cur += rh[d] + Math.max(ORG_GAP_Y, FRAME_CLEAR + (ovB[d] || 0) + (ovT[d + 1] || 0));
  }
  return y;
}
/* 每棵子树横向要占多宽（先量再摆，两趟）。只在本轮布局里用 —— 不写进节点，
   免得跟着 serialize 到处跑，也免得跟 __cut 这类「渲染标记」混在一起。 */
const orgSpan = new Map();
/* v48：一排孩子从最左到最右占多宽，以及每个孩子的起点。
   「左让 / 右让」只在首尾两个孩子上出现（组框往这一排的外侧冒），中间靠 orgGap 现算。
   量（orgMeasure）与摆（place）必须用同一个函数 —— 两边各写一份，量出来的和摆出来的迟早会差。 */
function orgGap(a, b){ return Math.max(GAP_X, FRAME_CLEAR); }
function orgKids(kids){
  const offs = [];
  let x = 0;
  kids.forEach((c, i) => {
    const prev = kids[i - 1], next = kids[i + 1];
    const samePrev = !!(prev && c.gb && prev.gb === c.gb);   // 左边紧挨着同一组的成员
    const sameNext = !!(next && c.gb && next.gb === c.gb);   // 右边紧挨着同一组的成员
    if(!samePrev) x += padSide(c, false);
    offs.push(x);
    x += orgSpanOf(c);
    if(!sameNext) x += padSide(c, false);
    if(i < kids.length - 1) x += orgGap(c, kids[i + 1]);
  });
  return { offs: offs, w: x };
}
/* 一个节点的「内容跨度」= 卡片自己 or 孩子那一排（**不含它自己的框**）。
   框的留白由**父级**在 orgKids 里加（左 / 右分开算）—— 只在这里加一个对称的数，
   同组相邻兄弟会被推开两倍的 GB_PAD。 */
function orgContent(n){
  const w = n.w || NODE_W;
  const kids = (n.collapsed || isCut(n)) ? [] : n.children.filter(c => !c.sum);   // P2：概要另算
  if(!kids.length) return w;
  return Math.max(w, orgKids(kids).w);
}
function orgMeasure(n){
  const kids = (n.collapsed || isCut(n)) ? [] : n.children.filter(c => !c.sum);   // P2：概要另算
  kids.forEach(orgMeasure);
  const total = orgContent(n);
  orgSpan.set(n, total);
  return total;
}
function layoutOrg(){
  const rowY = orgRowY();
  orgSpan.clear();
  orgMeasure(root);
  (function place(n, xLeft, depth){
    const w = (n.w || NODE_W);
    const span = orgSpanOf(n);
    const kids = (n.collapsed || isCut(n)) ? [] : n.children.filter(c => !c.sum);   // P2：概要另算
    n.y = rowY[depth] || 0;
    if(!kids.length){ n.x = xLeft; return; }
    const lay = orgKids(kids);
    const ox = (span - lay.w) / 2;
    kids.forEach((c, i) => place(c, xLeft + ox + lay.offs[i], depth + 1));
    /* 父节点居中在首尾子节点的中点上（不是整块跨度的中点）—— 这样一枝独苗也不会歪到一边 */
    const a = kids[0], b = kids[kids.length - 1];
    const mid = ((a.x + (a.w || NODE_W) / 2) + (b.x + (b.w || NODE_W) / 2)) / 2;
    n.x = mid - w / 2;
  })(root, padSide(root, false), 0);
}
function layoutTree(){
  if(isVert()) layoutOrg();
  else layout(root, 0, 0);
}
/* 连线的两个端点 + 两个控制点：横向是「父右中 → 子左中」，纵向是「父下中 → 子上中」。
   屏幕 / PNG / SVG / PPTX 四种输出共用这一份 —— 以前四份各写各的，
   加一种布局就要改四处，漏一处就是「屏幕上对、导出的图错」。 */
function edgeGeom(p, c){
  const pw = p.w || NODE_W, cw = c.w || NODE_W;
  if(isVert()){
    const x1 = p.x + pw / 2, y1 = p.y + (p.h || MIN_H) / 2;
    const x2 = c.x + cw / 2, y2 = c.y - (c.h || MIN_H) / 2;
    const my = y1 + (y2 - y1) / 2;
    return { x1: x1, y1: y1, x2: x2, y2: y2, m1x: x1, m1y: my, m2x: x2, m2y: my };
  }
  const x1 = p.x + pw, y1 = p.y;
  const x2 = c.x, y2 = c.y;
  const mx = x1 + (x2 - x1) / 2;      // 与旧式 x1+(c.x-x1)/2 逐位一致，别改成 (x1+x2)/2
  return { x1: x1, y1: y1, x2: x2, y2: y2, m1x: mx, m1y: y1, m2x: mx, m2y: y2 };
}

/* 「显示到第 N 层」是否把该节点的子节点挡住（只影响显示，不动数据）。
   例外：用户单独点过某一支的 ＋（__cutOpen），就只放行这一支，层级限制对别的分支照旧生效。 */
function isCut(n){ return viewDepth > 0 && n.depth >= viewDepth && !n.__cutOpen; }
/* 层级一变，原来"单独展开这一支"的许可作废（新的层级下重新按需点开） */
function clearCutOpen(){ if(!root) return; (function w(n){ n.__cutOpen = false; n.children.forEach(w); })(root); }
/* 旧版「仅看主干」留下的全折叠痕迹：root 展开、其余有子节点的分支一律折叠。
   现在主干走层级了，选「全部」时把这种状态一并放开，否则老存档切回全部仍看不到全部。
   只认"整幅都是主干"这种整齐状态，用户手动折叠的零星分支不会被误伤。 */
function clearTrunkCollapse(){
  if(!root) return false;
  let hasBranch = false, allCollapsed = true;
  (function w(n){
    if(n.depth >= 1 && n.children.length){ hasBranch = true; if(!n.collapsed) allCollapsed = false; }
    n.children.forEach(w);
  })(root);
  if(root.collapsed) allCollapsed = false;
  if(!hasBranch || !allCollapsed) return false;
  (function w(n){ if(n.depth >= 1) n.collapsed = false; n.children.forEach(w); })(root);
  return true;
}

/* render() 会重建整片节点 DOM，编辑框自然会被连根拔掉 —— 于是光标消失、输入中断。
   这里在重画前后把「正在编辑」的状态（内容 + 光标位置 + 焦点）原样接回去，
   任何后台重画（自动备份、重排、层级切换）都不该打断用户打字。
   注意：commitEdit / cancelEdit 都会先把 editing 置空再 render，所以不会误接回去。 */
function captureEditing(){
  if(!editing) return null;
  const ta = editing.el && editing.el.querySelector('.editor');
  if(!ta) return null;
  return {
    node: editing,
    value: ta.value,
    start: ta.selectionStart,
    end: ta.selectionEnd,
    focused: (document.activeElement === ta)
  };
}
function restoreEditing(s){
  if(!s) return;
  const n = s.node;
  if(editing !== n) return;                       // 已经主动结束了，别多事
  if(!n.el || !document.body.contains(n.el) || !n.el.querySelector('.txt')){
    editing = null;                              // 节点被收起来了，只能放弃这次编辑
    return;
  }
  const ta = attachEditor(n, s.value, { focus: s.focused });
  if(!ta){ editing = null; return; }
  try{ ta.setSelectionRange(s.start || 0, s.end || 0); }catch(e){}
}
/* 节点文字有没有被截断（.txt 限 4 行）。
   不能用 scrollHeight 判：-webkit-line-clamp 下它跟 clientHeight 只差 0~1px，亚像素舍入一变就漏判。
   改成拿一个隐藏容器按同样的宽度 / 字号量一遍「不截断时的高度」再比较。
   先做一次廉价的字符串估算过滤掉绝大多数节点，避免大导图每次渲染都要重排几百次。 */
function txtClipped(t, text, st){
  const m = document.getElementById('meas');
  if(!m || !t) return false;
  const cs = getComputedStyle(t);
  const cw = t.clientWidth || 0;
  /* v56：行内片段可以把字号放大到 130%，量具必须跟着放大，否则「明明截断了却不给 ⋯ 角标」 */
  const scale = 1 + ((st && st.fs) || 0) * 0.1;
  /* 宽度还没定下来（比如刚 append、这一层要等布局后才统一宽度）就别判：
     按 0 宽去量，任何两三个字都会被折成两行，于是「装得下」的短标签
     （英文里的 QA / R&D 这种）也会被盖上 ⋯ 角标。 */
  if(!cw) return false;
  const fs = (parseFloat(cs.fontSize) || 13.5) * scale;
  /* 单行且没有横向溢出 → 一定没被截断（clamp 截的只会是多行）。
     这条还挡住一类误判：`.txt` 会按内容收缩，遇到「QA」这种极短标签只有 20px 宽，
     量具按同一个 20px 去排版会折成两行，于是明明一行放得下的短标签也被盖上 ⋯。 */
  const lh = parseFloat(cs.lineHeight) || (fs * 1.35);
  if(t.scrollWidth <= cw + 1 && t.clientHeight <= lh * 1.5) return false;
  const perLine = Math.max(1, Math.floor(cw / (fs * 0.98)));   // 按中文字宽≈字号估，英文只会更宽松
  if(String(text).length + 2 < perLine * 4) return false;      // 显然装得下，不必量
  m.style.width        = cw + 'px';
  m.style.fontSize     = scale === 1 ? cs.fontSize : (fs + 'px');
  m.style.fontWeight   = cs.fontWeight;
  m.style.fontFamily   = cs.fontFamily;
  m.style.lineHeight   = cs.lineHeight;
  m.style.letterSpacing = cs.letterSpacing;
  m.textContent = text;
  return m.offsetHeight > t.clientHeight + 1;
}

/* ---------- 搜索（Ctrl+F）----------
   命中标记只在渲染时算一次，不动数据：__hit = 标题命中，__hitNote = 只有备注命中，
   __hasHit = 自己或子孙命中（决定筛选时是否往下展开）。
   O1：C2 加了备注之后，这里也一并搜备注 —— 否则「写了备注却搜不到」会被当成备注没保存。 */
