/* ====== N9：分组框（Group frame）BEGIN ======
   与单节点外框（N8）的三点差别 —— 想清楚这三条，其余全是既有设施的复用：
   ① 范围不同：外框的范围由节点自己决定（它 + 它的可见后代），分组框的范围是**一组节点**，
      所以它必须是独立对象，不能挂在某个成员身上（挂谁身上都会跟着那个节点被删 / 被移而失真）；
   ② 存法不同：组定义放根节点 `groups:[{id,t,c}]`，成员节点只挂 `gb:<id>`。
      复制 / 粘贴子树时 gb 指向的组不存在 → normGroups() 收掉，正是想要的结果（粘出来的不带组）；
   ③ 不参与布局：它是**背景层**，画在连线与节点之下。让位要重排整棵树，跨分支的组又没法
      局部让位；线在背后被节点盖住，视觉上已经足够「框住」，而布局代码一行都不用改。
   边界（本版刻意不做）：不做嵌套分组框（一个节点只属于一个组）、不做框上拖拽改范围。 */
function gbNewId(){
  const used = new Set((root.groups || []).map(g => g.id));
  let i = 1;
  while(used.has('g' + i)) i++;
  return 'g' + i;                         // 确定性 id：撤销 / 存档回读 / 测试都好核对
}
function gbColorOf(g){ return (g && bdColor(g.c)) || BD_COLORS[0]; }
/* 全树收口：丢掉无效的组定义、指向不存在组的 gb、成员不足 2 个的组（删到只剩一个，框没意义了）。
   与 clampTree 同一个套路 —— 只在 render() 开头跑一次，结构怎么变都不怕漏调。 */
function normGroups(tree){
  if(!tree) return;
  const list = Array.isArray(tree.groups) ? tree.groups : [];
  const seen = new Set(), keep = [];
  list.forEach(g => {
    if(!g || typeof g !== 'object') return;
    const id = String(g.id == null ? '' : g.id);
    if(!/^[A-Za-z0-9_-]{1,24}$/.test(id) || seen.has(id)) return;   // 重复 id 只留第一个
    seen.add(id);
    /* v56：组标题的整段样式 / 行内片段与 id、t、c 一样要活着过这次重建。
       仍走 tsNorm / tsRichNorm 白名单，外部 JSON 塞不进任意颜色或字号。 */
    const gt = bdTitle(g.t);
    const one = { id, t: gt, c: bdColor(g.c) };
    const gf = tsNorm(g.font); if(tsHas(gf)) one.font = gf;
    const gr = g.rich ? tsRichNorm(g.rich, gt) : null;
    if(gr && tsRichHasStyle(gr)) one.rich = gr;
    keep.push(one);
  });
  const members = new Map();
  (function w(n){
    if(n === tree){
      if(n.gb) delete n.gb;                // 根节点永远不进组：它代表整张图，框它没有意义
    }else if(n.gb){
      if(!seen.has(n.gb)) delete n.gb;     // 组已经没了（粘贴出来的子树就落在这里）
      else {
        if(!members.has(n.gb)) members.set(n.gb, []);
        members.get(n.gb).push(n);
      }
    }
    (n.children || []).forEach(w);
  })(tree);
  tree.groups = keep.filter(g => (members.get(g.id) || []).length >= 2);
  const alive = new Set(tree.groups.map(g => g.id));
  (function w(n){
    if(n !== tree && n.gb && !alive.has(n.gb)) delete n.gb;
    (n.children || []).forEach(w);
  })(tree);
}
/* 全树找成员（不能只看 flat：折叠起来的成员也是成员，删组时同样要清标记） */
function gbMembers(id){
  const out = [];
  if(!root) return out;
  (function w(n){
    if(n !== root && n.gb === id) out.push(n);
    (n.children || []).forEach(w);
  })(root);
  return out;
}
/* 组的包围盒 = 成员**可见子树**的并集。走 subtreeRect 而不是节点自身矩形，
   于是「组里某个分支折叠了 → 框跟着缩」「只看命中 → 框只包住命中的」都不是特判。
   成员全被挡掉时返回 null，整组不画 —— 与单节点外框同一套收窄口径。 */
function groupRect(gid){
  let r = null;
  flat.forEach(n => {
    if(n.gb !== gid) return;
    const t = contentRect(n);        // 成员子树里的框也算内容
    if(!r){ r = { x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2 }; return; }
    if(t.x1 < r.x1) r.x1 = t.x1;
    if(t.y1 < r.y1) r.y1 = t.y1;
    if(t.x2 > r.x2) r.x2 = t.x2;
    if(t.y2 > r.y2) r.y2 = t.y2;
  });
  return r;
}
/* 渲染：先往 frag 里塞分组框，再塞单节点外框 —— DOM 顺序靠前的画在下面，
   所以「组框在背景、节点自带的外框在里面」，不会反压。 */
function renderGroupFrames(frag){
  if(!root || !root.groups || !root.groups.length) return;
  root.groups.forEach(g => {
    const B = gbFrameBox(g.id);
    if(!B) return;
    const col = gbColorOf(g);
    const d = document.createElement('div');
    d.className = 'gbf';
    d.style.left   = B.x + 'px';
    d.style.top    = B.y + 'px';
    d.style.width  = B.w + 'px';
    d.style.height = B.h + 'px';
    d.style.borderColor = frameEdge(col);
    d.style.borderWidth = '2.6px';
    d.style.background  = hexA(col, FRAME_FILL_GB);
    d.setAttribute('role', 'group');
    d.setAttribute('aria-label', g.t ? trf('外框「{t}」', { t: g.t }) : tr('外框'));
    const lb = document.createElement('div');
    lb.className = 'gbft' + (g.t ? '' : ' ph');
    if(g.t) renderRuns(lb, g, 't', 'gb'); else lb.textContent = tr('外框标题（双击改）');
    /* v69：与单节点外框同一口径 —— 省略号只是显示，title 保留全文供悬停预览 */
    if(g.t) lb.title = g.t;
    lb.style.color = frameEdge(col);
    lb.style.border = '1px solid ' + hexA(col, 0.55);
    lb.dataset.gi = g.id;
    lb.addEventListener('mousedown', e => { e.stopPropagation(); });
    /* 点标题 = 选中组里第一个**看得见**的成员：右键菜单（改标题 / 改色 / 删组）
       都挂在「当前节点」上，不这样用户就没法从框本身进菜单。 */
      lb.addEventListener('click', e => {
        e.stopPropagation();
        const m = flat.find(n => n.gb === g.id);
        if(m){ selectNode(m); selectFrame(d); }
      });
    /* v65：多节点外框同样支持直接右键框标题 */
    lb.addEventListener('contextmenu', e => {
      e.preventDefault(); e.stopPropagation();
      const m = flat.find(n => n.gb === g.id);
      if(m){ selectNode(m); selectFrame(d); showCtx(e.clientX, e.clientY); }
    });
    lb.addEventListener('dblclick', e => { e.stopPropagation(); editGbTitle(g, lb); });
    d.appendChild(lb);
    frag.appendChild(d);
  });
}
/* 导出共用：与 bdExportFrames 同一套形状 [{x,y,w,h,col,title}]，PNG / SVG 都从这里取 */
function gbExportFrames(oy){
  const dy = oy || 0;
  if(!root || !root.groups || !root.groups.length) return [];
  return root.groups.map(g => {
    const B = gbFrameBox(g.id);
    if(!B) return null;
    return {
      x: B.x, y: B.y + dy, w: B.w, h: B.h,
      col: gbColorOf(g), title: g.t || '', runs: tsStyledRuns(g, 't', 'gb')
    };
  }).filter(Boolean);
}
/* 能进组的节点：多选出来的「不被别的选中节点包含」的那一批，且都不属于任何组。
   已经有组的先不掺和 —— 「把已入组的节点并进新组」等于拆了重建，
   一次误操作就丢掉原来的组标题和颜色，宁可让用户先删旧组。 */
function gbTargets(){
  const list = selectionRoots().filter(n => n !== root);
  if(list.length < 2) return [];
  if(list.some(n => n.gb)) return [];
  return list;
}
function gbAdd(){
  const list = gbTargets();
  if(list.length < 2){ toast(tr('先选中两个以上的节点')); return; }
  pushUndo(trf('给 {n} 个节点加外框', { n: list.length }));
  const id = gbNewId();
  root.groups = root.groups || [];
  root.groups.push({ id, t: '', c: null });
  list.forEach(n => { n.gb = id; });
  render(); save(); refreshBar();
  toast(tr('已加外框 · 双击框上的标题可以写名字'));
}
function gbDel(n){
  if(!n || !n.gb) return;
  const id = n.gb, ms = gbMembers(id);
  pushUndo(trf('删外框（{n} 个节点）', { n: ms.length }));
  root.groups = (root.groups || []).filter(g => g.id !== id);
  ms.forEach(x => { delete x.gb; });
  render(); save(); refreshBar();
  toast(tr('外框已删（节点都还在）'));
}
function gbSetColor(n, col){
  if(!n || !n.gb) return;
  const g = (root.groups || []).find(x => x.id === n.gb);
  if(!g) return;
  const c = bdColor(col);
  pushUndo(c ? trf('改外框颜色「{n}」', { n: clip(g.t || tr('外框'), 12) })
             : tr('取消外框的自定义颜色（回到默认紫）'));
  g.c = c;
  render(); save(); refreshBar();
}
function editGbOf(n){
  if(!n || !n.gb) return;
  const L = framesEl();
  if(!L) return;
  const lb = L.querySelector('.gbft[data-gi="' + n.gb + '"]');
  const g = (root.groups || []).find(x => x.id === n.gb);
  if(lb && g) editGbTitle(g, lb);
}
