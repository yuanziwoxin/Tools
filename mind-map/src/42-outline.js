let outlineOpen = false;
const olPanel = document.getElementById('outline');
const olBody  = document.getElementById('ol-body');
const olCntEl = document.getElementById('ol-cnt');
function outlineToggle(force){
  outlineOpen = (force === undefined) ? !outlineOpen : !!force;
  if(olPanel) olPanel.classList.toggle('show', outlineOpen);
  document.body.classList.toggle('ol-on', outlineOpen);
  if(outlineOpen){ renderOutline(); toast(tr('大纲已打开：点一行定位到画布，双击文字改名')); }
  applyTransform();
}
function outlineLocate(n){
  if(!n) return;
  /* 画布上有三样东西可能把节点藏起来：折叠的父级、「只看命中」筛选、层级限制。
     大纲里既然列出来了，点它就应该在画布上看得见 —— 三个都放开。 */
  if(findFilter) findSetFilter(false);
  let p = n.parent;
  while(p){ p.collapsed = false; p = p.parent; }
  if(viewDepth > 0 && n.depth > viewDepth){ setViewDepth(0); if(typeof syncPrefsUI === 'function') syncPrefsUI(); }
  render();
  selectNode(n);
  ensureVisible(n);
}
/* O6：大纲的键盘操作。方向键在这里走行，所以必须 stopPropagation ——
   否则事件冒泡到 window，画布那套「方向键在树上走」会跟着一起动，一次按键动两处。 */
if(olBody){
  olBody.addEventListener('keydown', e => {
    const rows = Array.prototype.slice.call(olBody.querySelectorAll('.orow'));
    if(!rows.length) return;
    /* N2：焦点在行首那颗勾选框上时，回车 / 空格归它自己（统一委托在 document 上）。
       这里**必须先让路** —— 大纲的 Enter 是「定位到画布」，它会 stopPropagation，
       不让路的话委托永远收不到这个按键，勾选框的键盘可达就是假的。 */
    if(e.target && e.target.classList && e.target.classList.contains('odone')) return;
    const cur = (e.target && e.target.closest) ? e.target.closest('.orow') : null;
    const i = rows.indexOf(cur);
    const focusRow = k => {
      if(k < 0 || k >= rows.length) return;
      rows.forEach((r, j) => { r.tabIndex = (j === k) ? 0 : -1; });
      try{ rows[k].focus(); }catch(_){}
    };
    const node = cur ? cur.__olNode : null;
    if(e.key === 'ArrowDown'){ e.preventDefault(); e.stopPropagation(); focusRow(i < 0 ? 0 : Math.min(i + 1, rows.length - 1)); return; }
    if(e.key === 'ArrowUp'){   e.preventDefault(); e.stopPropagation(); focusRow(i < 0 ? 0 : Math.max(i - 1, 0)); return; }
    if(e.key === 'ArrowRight' || e.key === 'ArrowLeft'){
      e.preventDefault(); e.stopPropagation();          // 方向键归大纲管，不要再冒泡到画布
      if(!node || !node.children.length) return;        // 叶子行：什么也不做，但也别把按键放走
      const want = (e.key === 'ArrowRight');            // → 展开、← 收起
      if(node.collapsed === want){
        node.collapsed = !want;
        render();                                       // 会重建整棵大纲
        /* 新行都是新元素，焦点得自己接回来 —— 否则按一下方向键焦点就掉了 */
        const again = Array.prototype.slice.call(olBody.querySelectorAll('.orow')).find(r => r.__olNode === node);
        if(again){ again.tabIndex = 0; try{ again.focus(); }catch(_){} }
      }
      return;
    }
    if(e.key === 'Enter' || e.key === 'F2'){
      if(!node) return;
      e.preventDefault(); e.stopPropagation();
      if(e.key === 'F2'){ const tx = cur.querySelector('.otxt'); if(tx) outlineEditStart(tx, node); }
      else outlineLocate(node);
    }
  });
}
function outlineEditStart(holder, n){
  const inp = document.createElement('input');
  inp.type = 'text'; inp.className = 'oinp'; inp.value = n.text;
  holder.replaceWith(inp);
  inp.focus(); inp.select();
  let done = false;
  const finish = keep => {
    if(done) return; done = true;
    if(keep){
      const v = inp.value.trim();
      if(v && v !== n.text){
        pushUndo(trf('在大纲里改名：{x}', { x: clip(v, 14) }));
        if(tsTextChanged(n, v)) toast(tr('改名后原节点的行内样式已清除'));
        save();
      }
    }
    render();                                           // render() 里会顺带重画大纲
  };
  inp.addEventListener('keydown', e => {
    e.stopPropagation();                                // 别让画布快捷键抢走按键
    if(e.key === 'Enter'){ e.preventDefault(); finish(true); }
    else if(e.key === 'Escape'){ e.preventDefault(); finish(false); }
  });
  inp.addEventListener('blur', () => finish(true));
}
let olClickTimer = 0;
/* ---------- N4：大纲侧栏拖拽排序 ----------
   在侧栏里直接把节点挪走：拖到某行的上/下缘＝排到它前/后，拖到行中间＝变成它的子节点。
   落点判定与画布拖拽共用同一套环路检查（isSelfOrDescendant），拖不进自己的子树里。
   侧栏操作比画布拖拽省手势 —— 不用先缩放、先定位，长列表里挪一大段尤其明显。 */
let olDragNode = null, olOverRow = null;
const OL_ZONE = 0.28;                        // 行的上下各 28% 算「插到前 / 后」，中间 44% 算「放进去」

/* 落点区域名 → 高亮类名。用显式映射，不做字符串拼接 ——
   zone 内部叫 'inside'，而 CSS 里的类名是 'ol-over-in'，拼出来会是 'ol-over-inside'：
   没有这条规则，中间落点就一点提示都不给。这类 bug jsdom 抓不到（它不解析外部样式表），
   只有真 Chrome 按真实 CSS 级联算 getComputedStyle 才会露出来。 */
const OL_ZONE_CLS = { before:'ol-over-before', after:'ol-over-after', inside:'ol-over-in' };
function olZoneCls(z){ return OL_ZONE_CLS[z] || OL_ZONE_CLS.inside; }

function olClearDropMarks(){
  if(!olOverRow) return;
  /* 从映射里取类名而不是手抄一遍，避免以后加了新落点、这里忘了跟着删 */
  olOverRow.classList.remove(OL_ZONE_CLS.before, OL_ZONE_CLS.after, OL_ZONE_CLS.inside, 'ol-bad');
  olOverRow = null;
}

/* 落点区域。根节点没有同级概念，永远只有「放进去」 */
function olZoneFor(row, n, clientY){
  if(n === root) return 'inside';
  const r = row.getBoundingClientRect();
  if(!r.height) return 'inside';
  const t = (clientY - r.top) / r.height;
  if(t < OL_ZONE) return 'before';
  if(t > 1 - OL_ZONE) return 'after';
  return 'inside';
}
/* 能不能把 drag 放到 target 上：不能放自己，也不能放进自己的子树 */
function olCanDrop(drag, target){
  return !!drag && !!target && drag !== target && drag !== root && !isSelfOrDescendant(drag, target);
}
/* 真正执行移动。返回是否发生了改变（没改动就别压撤销栈） */
function outlineMove(drag, target, zone){
  if(!drag || !target) return false;
  if(drag === root){ toastWarn(tr('中心主题不能移动'), tr('它是整张图的根，改不动位置；可以移动它的下一级')); return false; }
  if(drag === target) return false;
  if(isSelfOrDescendant(drag, target)){ toastErr(tr('不能移进自己的下级'), tr('那样会把这一支从树上摘下来，换个落点再放')); return false; }
  if(zone !== 'inside' && !target.parent) zone = 'inside';     // 兜底：根节点只能当父级
  const op = drag.parent;
  if(!op) return false;
  const oi = op.children.indexOf(drag);
  const inside = (zone === 'inside');
  /* 「原地不动」必须挡在 pushUndo 之前，否则撤销栈里会多出一条什么也没干的记录。
     同父比较时用的是「拖动前的下标」—— 拖动本身会占一格，所以要按落点方向各让一位。 */
  if(inside){
    if(target === op && oi === op.children.length - 1) return false;
  }else if(target.parent === op){
    const ti0 = op.children.indexOf(target);
    if(zone === 'before' ? (oi === ti0 - 1) : (oi === ti0 + 1)) return false;
  }
  pushUndo(trf('在大纲里移动「{x}」', { x: clip(target.text, 14) }));
  op.children.splice(oi, 1);
  if(inside){
    target.collapsed = false;                                  // 放进去了就展开，否则用户看不到结果
    target.children.push(drag);
  }else{
    /* 插入位必须在「把 drag 摘掉之后」再算 —— 先摘后插，下标才是干净的 */
    const tp = target.parent;
    tp.children.splice(tp.children.indexOf(target) + (zone === 'after' ? 1 : 0), 0, drag);
  }
  fixDepth(root, 0);
  selectNode(drag);
  render(); save();
  toast(trf('已把「{a}」移到「{b}」{pos}', {
        a: clip(drag.text, 14), b: clip(target.text, 14),
        pos: inside ? tr('下面') : (zone === 'before' ? tr('前面') : tr('后面')) }));
  return true;
}

function renderOutline(){
  if(!olBody) return;
  olBody.innerHTML = '';
  let count = 0;
  (function walk(n, depth){
    count++;
    const row = document.createElement('div');
    row.className = 'orow' + (n === selected ? ' active' : '');
    /* O6：树语义。aria-level 与画布节点同一口径（depth + 1）。
       roving tabindex：整棵大纲只留**一个** Tab 站 —— 当前选中那一行；
       其余行 tabIndex = -1（仍可用脚本聚焦）。否则几十个节点会把 Tab 键
       排成一长串，键盘用户得按上百次才能走到别的地方。 */
    row.setAttribute('role', 'treeitem');
    row.setAttribute('aria-level', String(depth + 1));
    if(n.children.length) row.setAttribute('aria-expanded', n.collapsed ? 'false' : 'true');
    row.setAttribute('aria-selected', n === selected ? 'true' : 'false');
    row.tabIndex = (n === selected) ? 0 : -1;
    row.__olNode = n;                                    // 键盘操作用它反查节点
    row.style.paddingLeft = (10 + depth * 13) + 'px';
    const tri = document.createElement('span');
    tri.className = 'otri' + (n.children.length ? '' : ' leaf');
    tri.textContent = n.children.length ? (n.collapsed ? '▸' : '▾') : '·';
    const tx = document.createElement('span');
    tx.className = 'otxt';
    tx.textContent = nodeLabel(n) || tr('（空）');   // N12：只有图的节点不能显示成「（空）」
    row.appendChild(tri);
    /* N2：行首勾选框。点它只改完成态，不触发「定位」——
       所以 stopPropagation 必须放在前面，否则 200ms 后那记定位还是会把画布带跑。 */
    const ck = document.createElement('span');
    ck.className = 'odone' + (n.done === true ? ' on' : '');
    ck.textContent = n.done === true ? '☑' : '☐';
    ck.title = n.done === true ? tr('已完成，点一下取消') : tr('点一下标记「已完成」');
    ck.setAttribute('role', 'checkbox');
    ck.setAttribute('aria-checked', n.done === true ? 'true' : 'false');
    ck.setAttribute('aria-label', trf('完成：{x}', { x: n.text || '' }));
    ck.addEventListener('click', e => { e.stopPropagation(); setNodeDone(n); });
    row.appendChild(ck);
    if(n.done === true) row.classList.add('done');
    const mk = markOf(n);                                // N5：标记排在文字前面，扫一眼就能看到
    if(mk){
      const ms = document.createElement('span');
      ms.className = 'omk'; ms.textContent = mk.ic;
      ms.title = trf('标记：{x}', { x: tr(mk.label) });
      row.appendChild(ms);
    }
    row.appendChild(tx);
    /* N2：分支的完成度 —— 一个都没勾的分支不挂徽标，免得整列都是 0/N 的噪声 */
    if(n.children.length){
      const ds = doneStat(n);
      if(ds.done){
        const pg = document.createElement('span');
        pg.className = 'oprog';
        pg.textContent = ds.done + '/' + ds.total;
        pg.title = trf('完成度 {a}/{b}（{p}%）', { a: ds.done, b: ds.total, p: donePct(ds) });
        row.appendChild(pg);
      }
    }
    if(n.note){                                        // C2：有备注的行挂个小铅笔
      const nm = document.createElement('span');
      nm.className = 'onote';
      nm.textContent = '✎';
      nm.title = trf('备注：{x}', { x: n.note });
      row.appendChild(nm);
    }
    /* N3：行尾链环 —— 点它打开链接，不触发「定位」（stopPropagation 必须在前，
       否则 200ms 后那记定位还是会把画布带跑） */
    const lkv = linkOf(n);
    if(lkv){
      const ol = document.createElement('span');
      ol.className = 'olink';
      ol.innerHTML = LINK_SVG;
      ol.title = trf('链接：{x}（点这里打开）', { x: lkv });
      ol.setAttribute('role', 'link');
      ol.addEventListener('click', e => { e.stopPropagation(); openLink(n); });
      row.appendChild(ol);
    }
    /* 折叠三角：只改状态、不定位 */
    tri.addEventListener('click', e => {
      e.stopPropagation();
      if(!n.children.length) return;
      n.collapsed = !n.collapsed;
      render();                                         // 画布 + 大纲一起更新
    });
    /* 单击定位：延后一点点，好给双击改名让路
       （单击会触发 render() 重建整列，若立刻执行，双击的第二下就打不到这个元素了） */
    row.addEventListener('click', () => {
      clearTimeout(olClickTimer);
      olClickTimer = setTimeout(() => outlineLocate(n), 200);
    });
    tx.addEventListener('dblclick', e => { e.stopPropagation(); clearTimeout(olClickTimer); outlineEditStart(tx, n); });
    /* N4：拖着这一行去排序 / 改挂。根节点不给拖（它没有父级可换） */
    row.draggable = (n !== root);
    row.addEventListener('dragstart', e => {
      if(e.target && e.target.closest && e.target.closest('.oinp')){ e.preventDefault(); return; }   // 正在就地改名
      clearTimeout(olClickTimer);                                                                   // 别拖完又跳一次定位
      olDragNode = n;
      row.classList.add('ol-drag');
      if(e.dataTransfer){
        try{ e.dataTransfer.setData('text/plain', n.text); e.dataTransfer.effectAllowed = 'move'; }catch(_){}
      }
    });
    row.addEventListener('dragend', () => {
      row.classList.remove('ol-drag');
      olDragNode = null;
      olClearDropMarks();
    });
    row.addEventListener('dragover', e => {
      if(!olDragNode || olDragNode === n) return;
      e.preventDefault();                                    // 不 preventDefault 就不会触发 drop
      olClearDropMarks();
      olOverRow = row;
      row.classList.add(olCanDrop(olDragNode, n) ? olZoneCls(olZoneFor(row, n, e.clientY)) : 'ol-bad');
      if(e.dataTransfer){ try{ e.dataTransfer.dropEffect = 'move'; }catch(_){} }
    });
    row.addEventListener('dragleave', e => {
      if(e.relatedTarget && row.contains(e.relatedTarget)) return;
      row.classList.remove('ol-over-before', 'ol-over-after', 'ol-over-in', 'ol-bad');
      if(olOverRow === row) olOverRow = null;
    });
    row.addEventListener('drop', e => {
      if(!olDragNode || olDragNode === n) return;
      e.preventDefault();
      outlineMove(olDragNode, n, olZoneFor(row, n, e.clientY));
      olDragNode = null;
      olClearDropMarks();
    });
    olBody.appendChild(row);
    if(!n.collapsed) n.children.forEach(c => walk(c, depth + 1));
  })(root, 0);
  /* O6：一行都没被选中时（比如刚清空画布），把唯一的 Tab 站留给第一行 ——
     不然整棵大纲一个焦点都进不去。 */
  if(!olBody.querySelector('.orow[tabindex="0"]')){
    const first = olBody.querySelector('.orow');
    if(first) first.tabIndex = 0;
  }
  if(olCntEl) olCntEl.textContent = trf('· {n} 项', { n: count });
}

/* ---------- B8：结构统计 ----------
   纯「把已有的数一数」：层级分布、分支占比、叶子数。只读不改。 */
const statsEl = document.getElementById('stats');
/* O3：「多大算大图」「多慢算卡」—— 两个阈值收在一处，以后调口径只改这里 */
const BIG_GRAPH_NODES = 400;
const SLOW_RENDER_MS  = 60;
function computeStats(){
  const s = { total: 0, done: 0, byDepth: [], leaves: 0, folded: 0, maxDepth: 0, branches: [], marks: {}, links: 0 };
  (function w(n, d){
    s.total++;
    s.byDepth[d] = (s.byDepth[d] || 0) + 1;
    if(d > s.maxDepth) s.maxDepth = d;
    if(!n.children.length) s.leaves++;
    if(n.children.length && n.collapsed) s.folded++;
    if(n.mark && MARK_BY[n.mark]) s.marks[n.mark] = (s.marks[n.mark] || 0) + 1;   // N5
    if(n.done === true) s.done++;                                                // N2
    if(linkOf(n)) s.links++;                                                     // N3
    n.children.forEach(c => w(c, d + 1));
  })(root, 0);
  /* N2：每条一级分支各自的完成度（含它自己那一勾） */
  s.branches = root.children.map(c => {
    const ds = doneStat(c);
    return { text: c.text, count: 1 + totalNodes(c),
             done: (c.done === true ? 1 : 0) + ds.done,
             color: branchColor(c) };
  });
  return s;
}
function renderStats(){
  const body = document.getElementById('st-body');
  if(!body) return;
  const s = computeStats();
  const pct = v => s.total ? Math.round(v / s.total * 100) : 0;
  const bar = (p, color) => '<span class="stbar"><i style="width:' + p + '%;background:' + color + '"></i></span>';
  let h = trf('<div class="stkv"><span>节点总数 <b>{a}</b></span><span>最大深度 <b>{b}</b> 层</span>' +
    '<span>一级分支 <b>{c}</b> 个</span><span>叶子节点 <b>{d}</b> 个</span><span>折叠中 <b>{e}</b> 个</span></div>',
    { a: s.total, b: s.maxDepth, c: root.children.length, d: s.leaves, e: s.folded });
  /* N5：一眼看出这张图里有几个重点 / 风险 / 待确认 —— 标记的价值有一半在这句汇总上 */
  const mkList = MARKS.filter(m => s.marks[m.key]);
  if(mkList.length){
    h += trf('<div class="sthd">语义标记</div><div class="stkv">{x}</div>',
      { x: mkList.map(m => trf('<span>{ic} {lb} <b>{n}</b></span>',
        { ic: m.ic, lb: tr(m.label), n: s.marks[m.key] })).join('') });
  }
  /* N3：挂了链接的节点数。一个都没有就不占地方 —— 跟「语义标记」一个脾气。 */
  if(s.links){
    h += trf('<div class="sthd">链接</div><div class="stkv"><span>挂了链接 <b>{n}</b> 个节点</span></div>', { n: s.links });
  }
  /* N2：完成度 —— 一个总进度条 + 每条一级分支自己的进度。
     统计面板是「这张图现在到哪一步了」最该回答的地方，所以这部分常驻，不随勾选数量隐藏。 */
  const dPct = pct(s.done);
  h += trf('<div class="sthd">完成度</div><div class="strow"><span class="stname">已完成</span>{bar}' +
       '<span class="stnum">{done} / {total} · {pct}%</span></div>',
       { bar: bar(dPct, '#2ea44f'), done: s.done, total: s.total, pct: dPct });
  if(!s.done) h += tr('<div class="stdone-tip">还没有节点打勾。选中一个节点按 <b>Ctrl+Enter</b>（或右键「标记完成」）就能勾上，' +
                   '分支的完成度按它的全部下级自动算。</div>');
  s.branches.forEach(b => {
    if(!b.done) return;                                    // 一个都没勾的分支不占地方
    const bp = b.count ? Math.round(b.done / b.count * 100) : 0;
    h += '<div class="strow"><span class="stname" title="' + escapeHtml(b.text) + '">' + escapeHtml(b.text) + '</span>' +
         bar(bp, '#2ea44f') +
         '<span class="stnum">' + b.done + ' / ' + b.count + ' · ' + bp + '%</span></div>';
  });
  /* O3：把「上一次渲染花了多久」明明白白摆出来 —— 大图卡不卡，用户自己一眼能看到。
     这里读到的确实是上一次 render 的耗时（本次渲染还没收尾），正好名副其实。 */
  const costColor = renderCost >= SLOW_RENDER_MS ? '#d94a4a' : (renderCost >= 24 ? '#d98b27' : '');
  h += trf('<div class="sthd">渲染</div><div class="stkv"><span>上次渲染 <b{st}>{cost}</b> ms</span>' +
    '<span>累计渲染 <b>{n}</b> 次</span><span>当前显示 <b>{v}</b> 个节点</span></div>',
    { st: costColor ? ' style="color:' + costColor + '"' : '', cost: renderCost, n: renderCount, v: flat.length });
  /* 大图 + 慢渲染 = 该收一收了，顺手给出可操作的下一步 */
  if(s.total >= BIG_GRAPH_NODES && renderCost >= SLOW_RENDER_MS){
    h += trf('<div class="stnote">这张图有 <b>{n}</b> 个节点，上次渲染用了 <b>{ms}</b> ms。' +
         '折叠暂时不看的整支，或用「显示到第 N 层」把深度卡住，都能立刻轻快起来。</div>',
         { n: s.total, ms: renderCost });
  }
  /* C4：本机存档 / 撤销栈 / 历史快照 —— 以前这块全是黑盒：
     存了多少不知道、写满了也不知道（还报一句错方向的提示）、撤销栈能吃多少更没数。 */
  h += trf('<div class="sthd">本机存档与撤销</div><div class="stkv"><span>可撤销 <b>{u}</b> 步 · 约 {ub}</span>' +
    '<span>可重做 <b>{r}</b> 步</span><span>历史快照 <b>{h}</b> 份</span></div>',
    { u: undoStack.length, ub: fmtSize(stackBytes(undoStack)), r: redoStack.length, h: histList().length });
  const sb = storeScan().bytes;
  let line = trf('本机存档占用 <b>{s}</b>', { s: fmtSize(sb) });
  if(storeState.quota)          line += tr(' · <span class="bad">上次保存失败：空间已满</span>');
  else if(!storeState.ok)       line += tr(' · <span class="bad">上次保存失败：浏览器不允许写入</span>');
  else if(sb >= STORE_WARN_BYTES) line += tr(' · <span class="bad">接近上限，建议导出留底</span>');
  if(undoDropped) line += trf('<br>撤销栈封顶 {cap}，更早的 <b>{n}</b> 步已放不下（大图一步快照就很大，属正常）',
                              { cap: fmtSize(UNDO_BYTES_MAX), n: undoDropped });
  if(histOff)     line += tr('<br><span class="bad">历史版本已停用</span> —— 本机存储写不进去，请先导出留底');
  h += '<div class="ststore">' + line + '</div>';
  h += '<div class="sthd">' + tr('各层级节点数') + '</div>';
  for(let d = 0; d < s.byDepth.length; d++){
    const c = s.byDepth[d] || 0;
    h += trf('<div class="strow"><span class="stname">第 {d} 层{r}</span>{bar}' +
         '<span class="stnum">{c} 个 · {p}%</span></div>',
         { d, r: d === 0 ? tr('（根）') : '', bar: bar(pct(c), 'var(--accent)'), c, p: pct(c) });
  }
  h += '<div class="sthd">' + tr('各一级分支占比') + '</div>';
  if(!s.branches.length){
    h += tr('<div class="tiny">这根还是光的，先加几个分支吧。</div>');
  }else{
    s.branches.forEach(b => {
      h += '<div class="strow"><span class="stname" title="' + escapeHtml(b.text) + '">' + escapeHtml(b.text) + '</span>' +
           bar(pct(b.count), b.color) +
           trf('<span class="stnum">{c} 个 · {p}%</span></div>', { c: b.count, p: pct(b.count) });
    });
  }
  body.innerHTML = h;
}
function openStats(){ renderStats(); statsEl.classList.add('show'); dlgOpenEl(statsEl); }
function closeStats(){ statsEl.classList.remove('show'); dlgCloseEl(statsEl); }

