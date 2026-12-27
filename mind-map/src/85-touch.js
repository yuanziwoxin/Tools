/* =====================================================================
   C1：触屏手势（Pointer Events）
   —— 为什么鼠标那份不能直接换成 pointer*：PointerEvent 会**先于** mousedown 触发，
      两套监听都收就会「按一下动两下」。所以 pointerdown 里遇到 pointerType === 'mouse'
      一律早退，鼠标走原来的路径，手指走这里。
   —— 手势清单：单指拖动画布 / 单指拖节点改挂 / 双指缩放（锚点不跑）/ 长按出菜单 /
      双击改名 / 点空白取消选中。
   —— 不设 touch-action:none 的话，浏览器会把手指拖动当页面滚动，中途发 pointercancel 掐掉，
      所以 #stage 与 .node 上都写了（见 CSS，测试里有静态守卫盯着）。
   ===================================================================== */
const TOUCH_TH = 10;                 // 手指抖动比鼠标大，阈值放宽到 10px
const LONG_PRESS_MS = 520;           // 长按出菜单（比系统 ~500ms 略长，免得抢在双击之前）
const DBL_TAP_MS = 340;              // 两次点击的间隔上限
const DBL_TAP_DIST = 30;             // 两次点击的位置偏差上限
const ptrs = new Map();              // pointerId -> {x, y}
let pinch = null;                    // 双指缩放基线
let touchOnNode = null;              // 这一下按在哪个节点上（抬手时判断「是不是点了空白」）
let lpTimer = 0, lpAt = null, lpFired = false;
let lastTapAt = 0, lastTapNode = null, lastTapPos = null;
let touchHinted = false;

function touchPts(){ return [...ptrs.values()]; }
function pinchInfo(){
  const p = touchPts();
  const a = p[0], b = p[1];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
}
function cancelLongPress(){ if(lpTimer){ clearTimeout(lpTimer); lpTimer = 0; } }
function markTouch(){
  document.body.classList.add('touch');
  if(touchHinted) return;
  touchHinted = true;
  /* 只提示一次：触屏用户没有「右键」「悬停」这两条线索，得明说 */
  toast(tr('触屏：单指拖动画布 · 双指缩放 · 长按节点出菜单 · 双击改名'));
}
function armLongPress(e, n){
  cancelLongPress();
  lpAt = { x: e.clientX, y: e.clientY };
  lpTimer = setTimeout(() => {
    lpTimer = 0; lpFired = true;
    cancelNodeDrag();                      // 长按要的是菜单，不是「顺手把节点拖到别处」
    /* 选中已经在 pointerdown 里做过了（触屏没有 hover，按下去就先选中），这里不重复 */
    showCtx(lpAt.x, lpAt.y);
    if(navigator.vibrate){ try{ navigator.vibrate(12); }catch(_){} }   // 能震就震一下，确认手势生效
  }, LONG_PRESS_MS);
}
function startPinch(){
  cancelLongPress();
  cancelNodeDrag();
  if(boxDragging){ const el = selBoxEl(); if(el) el.style.display = 'none'; boxDragging = false; boxStart = null; }
  dragging = false; moved = true;          // 双指一律按「已经动过」算，抬手别触发点击语义
  stage.classList.remove('dragging');
  const m = pinchInfo();
  const r = stage.getBoundingClientRect();
  /* 记住中点底下的**世界坐标**：之后中点怎么移动、比例怎么变，都让它钉在原处 */
  pinch = { d0: Math.max(30, m.d), s0: scale, mid: m,
            wx: (m.x - r.left - tx) / scale, wy: (m.y - r.top - ty) / scale };
}
function movePinch(){
  const m = pinchInfo();
  const r = stage.getBoundingClientRect();
  const ns = clamp(pinch.s0 * (m.d / pinch.d0), MIN_SCALE, MAX_SCALE);
  scale = ns;
  tx = (m.x - r.left) - pinch.wx * ns;
  ty = (m.y - r.top)  - pinch.wy * ns;
  applyTransform();
}
function endPinch(){
  pinch = null;
  const rest = touchPts()[0];
  /* 松开一根手指后，剩下那根不能「跳」一下 —— 用当前位置重新对基准，
     并且把平移重新接上：不然双指一松，剩下那根手指就「拖不动」了。 */
  if(rest){ sx = rest.x - tx; sy = rest.y - ty; dragging = true; moved = true; touchOnNode = null; }
}
stage.addEventListener('pointerdown', e => {
  if(e.pointerType === 'mouse') return;            // 鼠标走 mousedown（否则一次按下会被处理两遍）
  if(!e.target || !e.target.closest) return;       // 只认落在元素上的按下
  if(e.target.closest('textarea')) return;         // 编辑框里让浏览器自己管光标与选词
  markTouch();
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  hideCtx();
  if(ptrs.size >= 2){ startPinch(); return; }
  /* 新的一下开始，上一轮留下的「动过没有」必须清掉。
     stageDown 里也会清，但那只有按在空白处才走得到；按在节点上时不清，
     就会拿上一次拖画布的 moved 去判断这一下是不是「点击」——
     表现出来正是「先拖过画布，之后双击节点永远进不了编辑」（真机复核抓到的）。 */
  moved = false;
  lpFired = false;
  const el = e.target.closest('.node');
  if(el && el.__node && !e.target.closest('.toggle')){
    const n = el.__node;
    touchOnNode = n;
    selectNode(n);                                  // 触屏没有 hover，按下去就先选中
    nodeDragStart(e, n);
    armLongPress(e, n);
    return;
  }
  touchOnNode = null;
  stageDown(e);
});
window.addEventListener('pointermove', e => {
  if(e.pointerType === 'mouse') return;
  if(!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if(pinch){ movePinch(); return; }
  if(lpTimer && lpAt && (Math.abs(e.clientX - lpAt.x) > TOUCH_TH || Math.abs(e.clientY - lpAt.y) > TOUCH_TH)){
    cancelLongPress();                              // 手指动了 = 想拖，不是想长按
  }
  stageMove(e, TOUCH_TH);                           // 平移 / 拖节点 / 框选都还是那一份实现
});
window.addEventListener('pointerup', e => {
  if(e.pointerType === 'mouse') return;
  if(!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  cancelLongPress();
  if(pinch){
    if(ptrs.size >= 2) return;
    endPinch();
    return;                                        // 收完最后两根手指都不算「点击」
  }
  /* 拖过节点也算「动过」：否则「拖到别处松手、再点它一下」会被当成双击改名 */
  const hit = touchOnNode, didMove = moved || !!(ndDrag && ndDrag.active), didLp = lpFired;
  stageUp(e);
  if(hit && !didMove && !didLp){
    const now = Date.now();
    const near = lastTapPos && Math.hypot(e.clientX - lastTapPos.x, e.clientY - lastTapPos.y) < DBL_TAP_DIST;
    if(lastTapNode === hit && near && now - lastTapAt < DBL_TAP_MS){
      lastTapAt = 0; lastTapNode = null; lastTapPos = null;
      startEdit(hit);                              // 双击改名（触屏没有 dblclick 可依赖）
    }else{
      lastTapAt = now; lastTapNode = hit; lastTapPos = { x: e.clientX, y: e.clientY };
    }
  }
  touchOnNode = null; lpFired = false;
});
/* 浏览器半路把指针收走（来电话、切窗口、被别的元素捕获）—— 别留半截拖拽状态 */
window.addEventListener('pointercancel', e => {
  if(e.pointerType === 'mouse') return;
  if(!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  cancelLongPress();
  pinch = null;
  cancelNodeDrag();
  if(boxDragging){ const el = selBoxEl(); if(el) el.style.display = 'none'; boxDragging = false; boxStart = null; }
  dragging = false; stage.classList.remove('dragging');
  touchOnNode = null; lpFired = false;
});
/* 长按之后安卓还会再补一次原生菜单 —— 触屏模式下统一挡掉（我们的菜单已经出来了） */
stage.addEventListener('contextmenu', e => {
  /* v67：右键落在某个外框的区域内（标题之外也算）—— 直接选中该外框并弹菜单，
     不必再去够那个很小的标题。框体是 pointer-events:none，事件会冒泡到这里；
     节点 / 联系 / 链接各自在更靠前的监听里 stopPropagation，故组件区域不会误判成外框。 */
  const d = frameAtPoint(e.clientX, e.clientY);
  if(d){
    e.preventDefault();
    selectFrameEl(d);
    showCtx(e.clientX, e.clientY);
    return;
  }
  if(document.body.classList.contains('touch')){
    e.preventDefault();
    if(window.getSelection){ try{ window.getSelection().removeAllRanges(); }catch(_){} }
  }
});
/* 安卓/微信内核长按是「先起一个选区，再按选区弹系统条」。
   CSS 的 user-select:none 能挡住绝大多数，但有些内核不理它、照样先 selectstart 一次，
   于是「复制 / 搜索 / 全选 / 翻译」条带着我们的菜单一起出来。
   这里把「起选区」这个动作本身掐掉 —— 没有选区，系统就没东西可弹。编辑框除外。 */
document.addEventListener('selectstart', e => {
  const t = e.target;
  if(!t || !t.closest) return;
  if(t.closest('textarea')) return;                       // 编辑框 / 导入框放行
  if(t.closest('#stage') || t.closest('#ctx')) e.preventDefault();
});
stage.addEventListener('wheel', e => {
  e.preventDefault();
  if(e.ctrlKey || e.metaKey){
    const r = stage.getBoundingClientRect();
    zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.12 : 1 / 1.12);
  }else if(e.shiftKey){ tx -= e.deltaY || e.deltaX; applyTransform(); }
  else { ty -= e.deltaY; tx -= e.deltaX; applyTransform(); }
}, {passive:false});

