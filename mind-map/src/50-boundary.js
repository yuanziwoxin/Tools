/* ====== N8：外框（Boundary） BEGIN ======
   三句话的设计前提：
   ① 字段挂在节点上（bd:{t,c}），跟着节点走 —— 复制 / 克隆 / 粘贴自动带上，
      删节点框自然消失，全程不需要任何引用清理；
   ② 布局只「预留空间」，不引入新的一列 —— 外框要的是留白，不是层级，
      所以 colX / colW 一行都不用改；
   ③ 渲染走独立一层 #frames，压在连线与节点之下，框体不吃点击、只有标题可点。
   范围（本版刻意不做）：不做多选批量加框、不做嵌套限深、不做框上拖拽改范围。 */
var framesLayer = null;                    // var + 惰性取：render 万一被更早调用也不会踩 TDZ
function framesEl(){
  if(!framesLayer) framesLayer = document.getElementById('frames');
  return framesLayer;
}
/* 标题 / 颜色的净化：外框的颜色要写进 style，标题要写进 DOM —— 外部文件带进来的
   任意字符串不能原样落地。两处收口，build() 与 bdAdd 都走这里。 */
function bdTitle(v){ return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, 60); }
function bdColor(v){
  const s = String(v == null ? '' : v);
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : null;
}
/* 卡片并集：节点自己 + 全部**可见**后代，**不含任何框**。
   折叠 / 层级截断 / 搜索过滤一律不往下走 —— 于是「折叠后框收窄」「只看命中时框跟着缩」
   都不是特判，而是这个递归的自然结果。
   注意：画框不能直接用这个（框会从子框中间穿过去），要用下面的 contentRect()。 */
function subtreeRect(n){
  const h = n.h || MIN_H, w = n.w || NODE_W;
  const r = { x1: n.x, y1: n.y - h / 2, x2: n.x + w, y2: n.y + h / 2 };
  if(n.collapsed || n.__cut || n.__fcut) return r;
  n.children.forEach(c => {
    if(c.sum) return;                 // P2：外框不把概要括进来 —— 概要有自己的括线，套两层反而看不懂
    const t = subtreeRect(c);
    if(t.x1 < r.x1) r.x1 = t.x1;
    if(t.y1 < r.y1) r.y1 = t.y1;
    if(t.x2 > r.x2) r.x2 = t.x2;
    if(t.y2 > r.y2) r.y2 = t.y2;
  });
  return r;
}
/* 一个节点自己那层框离它「内容」有多远：有分组框就按 GB_PAD（组框在最外层），
   否则按 BD_PAD。布局的让位与框的绘制必须用同一个数 —— 两边各写一份就会差出十几像素。 */
function framePadOf(n){ return n.gb ? GB_PAD : (n.bd ? BD_PAD : 0); }
/* 一侧的留白。sameGb = 这一侧紧挨着**同一个组**的成员 —— 那一侧组框是连着的，
   只需要给外框（如果有）留 20，不再留 GB_PAD，否则框住两个兄弟会把它们推开 72px。 */
function padSide(n, sameGb){ return (n.gb && !sameGb) ? GB_PAD : (n.bd ? BD_PAD : 0); }
/* 内容盒：卡片 + **子树里所有框**。框也算内容，父框才包得住子框。
   v48 之前这里用的是 subtreeRect（只有卡片），于是「父外框 + 子分组框」时
   父框会从子框中间穿过去 —— 两道虚线交叉，插了图片之后更显眼。
   递归口径与布局一致：孩子那层框沿 = 孩子的 contentRect 再外扩 framePadOf(孩子)。 */
function contentRect(n){
  const h = n.h || MIN_H, w = n.w || NODE_W;
  const r = { x1: n.x, y1: n.y - h / 2, x2: n.x + w, y2: n.y + h / 2 };
  if(n.collapsed || n.__cut || n.__fcut) return r;
  n.children.forEach(c => {
    if(c.sum) return;                 // 与外框口径一致：概要括线不算内容
    const t = contentRect(c), p = framePadOf(c);
    if(t.x1 - p < r.x1) r.x1 = t.x1 - p;
    if(t.y1 - p < r.y1) r.y1 = t.y1 - p;
    if(t.x2 + p > r.x2) r.x2 = t.x2 + p;
    if(t.y2 + p > r.y2) r.y2 = t.y2 + p;
  });
  return r;
}
/* ---------------- v55：框沿避让卡片 ----------------
   跨分支的分组框（以及包住别的分支的外框）算出来是一个外包矩形，中间那几支并不属于这个框。
   插图把卡片从 46px 撑到 138px 后，矩形的一条边很可能正好从别人的卡片中间穿过去；
   #frames 在 #nodes 之下，被压住的那一段虚线就看不见了 —— 用户看到的正是「节点盖住框线」。
   这里把「压到卡片的框沿」向外推，直到整张卡片被包进框里（再留 8px 空隙），
   边框便不会再从任何卡片上穿过。屏幕 / PNG / SVG / PPT / 联系端点 / 概要括线 /
   标签遮挡清单一律走下面的 bdFrameBox() / gbFrameBox()，不许各写一份几何。 */
const FRAME_EDGE_BAND = 4;      // 边框 2.4 / 2.6px + 一点余量
const FRAME_KEEP_M = 8;         // 包进来之后再留的空隙
function frameOuterRect(inner, pad){
  return { x1: inner.x1 - pad, y1: inner.y1 - pad, x2: inner.x2 + pad, y2: inner.y2 + pad };
}
function keepOutFrameRect(F){
  if(!flat || !flat.length) return F;
  for(let pass = 0; pass < 6; pass++){
    let changed = false;
    for(const n of flat){
      const w = n.w || NODE_W, h = n.h || MIN_H;
      const q = { x1: n.x, y1: n.y - h / 2, x2: n.x + w, y2: n.y + h / 2 };
      const hit = (ax1, ay1, ax2, ay2) => q.x1 < ax2 && q.x2 > ax1 && q.y1 < ay2 && q.y2 > ay1;
      const B = FRAME_EDGE_BAND;
      if(hit(F.x1, F.y1, F.x2, F.y1 + B) && q.y1 < F.y1){ F.y1 = q.y1 - FRAME_KEEP_M; changed = true; }
      if(hit(F.x1, F.y2 - B, F.x2, F.y2) && q.y2 > F.y2){ F.y2 = q.y2 + FRAME_KEEP_M; changed = true; }
      if(hit(F.x1, F.y1, F.x1 + B, F.y2) && q.x1 < F.x1){ F.x1 = q.x1 - FRAME_KEEP_M; changed = true; }
      if(hit(F.x2 - B, F.y1, F.x2, F.y2) && q.x2 > F.x2){ F.x2 = q.x2 + FRAME_KEEP_M; changed = true; }
    }
    if(!changed) break;
  }
  return F;
}
/* 一个框最终的四要素（x/y/w/h）。minW/minH 与旧版绘制里的 Math.max 兜底逐位一致。 */
function frameBox(inner, pad, minW, minH){
  const F = keepOutFrameRect(frameOuterRect(inner, pad));
  const w = Math.max(minW, F.x2 - F.x1), h = Math.max(minH, F.y2 - F.y1);
  return { x: F.x1, y: F.y1, w: w, h: h, x2: F.x1 + w, y2: F.y1 + h };
}
function bdFrameBox(n){ return frameBox(contentRect(n), BD_PAD, 40, 26); }
function gbFrameBox(gid){ const r = groupRect(gid); return r ? frameBox(r, GB_PAD, 44, 30) : null; }

/* #RRGGBB → rgba(...)，用于外框那层 6% 的底色 */
function hexA(hex, a){
  try{
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }catch(e){ return 'rgba(127,119,221,' + a + ')'; }
}
/* 外框实际落地的颜色：没指定就用第一支默认紫（BD_COLORS[0]） */
function bdColorOf(n){ return (n && n.bd && bdColor(n.bd.c)) || BD_COLORS[0]; }
function renderFrames(){
  const L = framesEl();
  if(!L) return;
  L.innerHTML = '';
  const frag = document.createDocumentFragment();
  renderGroupFrames(frag);             // N9：分组框先入 → 画在单节点外框之下、连线之下
  flat.forEach((n, i) => {
    if(!n.bd) return;
    const B = bdFrameBox(n);        // v55：屏幕与导出 / 联系端点共用同一份几何
    const col = bdColorOf(n);
    const d = document.createElement('div');
    d.className = 'bdf';
    d.style.left   = B.x + 'px';
    d.style.top    = B.y + 'px';
    d.style.width  = B.w + 'px';
    d.style.height = B.h + 'px';
    d.style.borderColor = frameEdge(col);
    d.style.borderWidth = '2.4px';
    d.style.background  = hexA(col, FRAME_FILL_BD);
    /* 没有语义角色能表达「外框」，但至少让读屏软件知道这里有个分组、叫什么 */
    d.setAttribute('role', 'group');
    d.setAttribute('aria-label', n.bd.t ? trf('外框「{t}」', { t: n.bd.t }) : tr('外框'));
    const lb = document.createElement('div');
    lb.className = 'bdft' + (n.bd.t ? '' : ' ph');
    if(n.bd.t) renderRuns(lb, n.bd, 't', 'bd'); else lb.textContent = tr('外框标题（双击改）');
    /* v69：CSS 超长省略是必要的（不能让标题压住节点），但全文要能看见 —— 原生 title 给悬停预览。
       用户内容不进 i18n（#frames 在 I18N_SKIP 里），切英文后仍是原文本。 */
    if(n.bd.t) lb.title = n.bd.t;
    lb.style.color = frameEdge(col);
    lb.style.border = '1px solid ' + hexA(col, 0.55);
    lb.dataset.fi = i;                       // 反查：右键「编辑标题」靠它找到这一颗
    lb.addEventListener('mousedown', e => { e.stopPropagation(); });
    lb.addEventListener('click', e => { e.stopPropagation(); selectNode(n); selectFrame(d); });
    /* v65：直接右键框标题也能进「编辑 / 删除 / 改色」，不必再绕回节点上右键 */
    lb.addEventListener('contextmenu', e => {
      e.preventDefault(); e.stopPropagation();
      selectNode(n); selectFrame(d); showCtx(e.clientX, e.clientY);
    });
    lb.addEventListener('dblclick', e => { e.stopPropagation(); editBdTitle(n, lb); });
    d.appendChild(lb);
    frag.appendChild(d);
  });
  L.appendChild(frag);
}
/* 导出共用：把外框算成 [{x,y,w,h,col,title}]，坐标不含纵向偏移（oy 由调用方给）。
   PNG / SVG / PPT 都从这一份取 —— 三种图不会画成三个样。 */
function bdExportFrames(oy){
  const dy = oy || 0;
  return flat.filter(n => n.bd).map(n => {
    const B = bdFrameBox(n);        // 与屏幕同一份几何（含子框 + v55 框沿避让）
    return {
      x: B.x, y: B.y + dy, w: B.w, h: B.h,
      col: bdColorOf(n), title: n.bd.t || '', runs: tsStyledRuns(n.bd, 't', 'bd')
    };
  });
}
/* 一行字的估算宽度（没有 canvas 时用；与 estWrap 同一套 estCharW 口径） */
function estTextW(s, fs){
  let w = 0;
  for(const ch of String(s)) w += estCharW(ch) * fs;
  return w;
}
/* 右键「编辑外框标题」：先定位到这个节点对应的那颗标题，再进编辑态 */
function editBdOf(n){
  if(!n || !n.bd) return;
  const L = framesEl();
  if(!L) return;
  const i = flat.indexOf(n);
  const lb = (i >= 0) ? L.querySelector('.bdft[data-fi="' + i + '"]') : null;
  if(lb) editBdTitle(n, lb);
}
/* 行内改标题（外框 / 分组框共用）：Enter 保存 / Esc 还原 / 失焦保存。
   刻意不开浮层 —— 少一张浮层就少一处「Esc 关不掉」的无障碍风险（现有 14 张浮层的断言也不用动）。
   onSave 只在「值真的变了」时被调用，撤销名由调用方给（两处的上下文不一样）。 */
function editLabel(lb, prev, onSave, opts){
  if(!lb) return;
  if(lb.dataset.edit === '1') return;      // 已经在编辑了，别再进一次（双击会连着派发两次）
  /* v69：编辑时先摘掉悬停提示，否则原生 tooltip 会压在插入光标上；结束后的 render() 会重建 title */
  lb.removeAttribute('title');
  lb.dataset.edit = '1';
  lb.classList.remove('ph');
  lb.textContent = prev;
  /* v66：没写说明时 span 里一个节点都没有，插入点没有落点（空药丸里看不见光标）。
     补一个空文本节点承载光标；textContent 仍是 ''，提交时读到的值一字不变。 */
  if(!lb.firstChild) lb.appendChild(document.createTextNode(''));
  lb.setAttribute('contenteditable', 'true');
  /* v66：`.ph` 其实挂在药丸（.rlkl）上，不是在文字 span 上 —— 单独给编辑态一个可看见的外观。
     其它调用方（外框 / 分组框标题）拿不到 .rlkl，这里自然什么都不做。 */
  const pill = (lb.closest && lb.closest('.rlkl')) || null;
  if(pill) pill.classList.add('editing');
  lb.focus();
  try{
    const rg = document.createRange();
    if(opts && opts.caret === 'end'){
      /* 联系说明：折叠到文字末尾，双击完直接接着写，看得见闪烁的插入光标。
         不再是整段高亮；想整段替换仍可用 Ctrl+A。 */
      const last = lb.lastChild;
      if(last && last.nodeType === 3) rg.setStart(last, last.length);
      else if(last) rg.setStartAfter(last);
      else rg.setStart(lb, 0);
      rg.collapse(true);
    }else{
      rg.selectNodeContents(lb);           // 外框 / 分组框标题保持老行为：进编辑态就全选
    }
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(rg);
  }catch(e){}
  const finish = keep => {
    if(lb.dataset.edit !== '1') return;
    lb.dataset.edit = '0';
    if(pill) pill.classList.remove('editing');
    lb.removeAttribute('contenteditable');
    const v = bdTitle(lb.textContent);
    if(keep && v !== prev) onSave(v);
    render();
  };
  lb.addEventListener('blur', () => finish(true));
  lb.addEventListener('keydown', e => {
    e.stopPropagation();                   // 别让画布的快捷键（删 / Tab …）在改标题时插进来
    if(e.key === 'Enter'){ e.preventDefault(); finish(true); }
    else if(e.key === 'Escape'){ e.preventDefault(); lb.textContent = prev; finish(false); }
  });
}
function editBdTitle(n, lb){
  if(!n || !n.bd || !lb) return;
  editLabel(lb, n.bd.t || '', v => {
    pushUndo(trf('改外框标题：{x}', { x: clip(n.bd.t || tr('外框'), 12) }));
    n.bd.t = v;
    delete n.bd.rich;             // v56：同上，标题变了就丢旧片段索引
    save();
  });
}
function editGbTitle(g, lb){
  if(!g || !lb) return;
  editLabel(lb, g.t || '', v => {
    pushUndo(trf('改外框标题：{x}', { x: clip(g.t || tr('外框'), 12) }));
    g.t = v;
    delete g.rich;                // v56：同上
    save();
  });
}
function bdAdd(n){
  if(!n) return;
  pushUndo(trf('加外框「{n}」', { n: clip(n.text, 14) }));
  n.bd = { t: '', c: null };
  render(); save(); refreshBar();
  toast(tr('已加外框 · 双击框上的标题可以写名字'));
}
function bdDel(n){
  if(!n || !n.bd) return;
  pushUndo(trf('删外框「{n}」', { n: clip(n.text, 14) }));
  delete n.bd;
  render(); save(); refreshBar();
  toast(tr('外框已删（节点和它的子树都还在）'));
}
/* 右键色板：点一下既定色也在没有框时顺手加上 —— 少一次「先加框再改色」的往返 */
function bdSetColor(n, col){
  if(!n) return;
  const c = bdColor(col);
  pushUndo(trf(n.bd ? '改外框颜色「{n}」' : '加外框「{n}」', { n: clip(n.text, 14) }));
  n.bd = { t: (n.bd && n.bd.t) || '', c: c };
  render(); save(); refreshBar();
}

