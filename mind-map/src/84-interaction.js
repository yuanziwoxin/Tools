/* =====================================================================
   交互：拖拽 / 滚轮 / 快捷键
   ===================================================================== */
let dragging = false, moved = false, sx = 0, sy = 0;
/* ---------- B6：Shift + 空白处拖拽 = 框选 ----------
   普通拖拽仍然是平移画布；按住 Shift 才切到框选，这样不会破坏既有的手感。 */
let boxDragging = false, boxStart = null, boxStageRect = null;
function selBoxEl(){ return document.getElementById('selbox'); }
function updateSelBox(clientX, clientY){
  const el = selBoxEl();
  if(!el || !boxStart || !boxStageRect) return;
  el.style.left   = (Math.min(boxStart.x, clientX) - boxStageRect.left) + 'px';
  el.style.top    = (Math.min(boxStart.y, clientY) - boxStageRect.top) + 'px';
  el.style.width  = Math.abs(clientX - boxStart.x) + 'px';
  el.style.height = Math.abs(clientY - boxStart.y) + 'px';
  el.style.display = 'block';
}
function finishSelBox(clientX, clientY){
  const el = selBoxEl();
  if(el) el.style.display = 'none';
  if(boxStart && boxStageRect){
    /* 屏幕坐标 → 内容坐标（要减掉画布平移和缩放） */
    const toC = (cx, cy) => ({ x: (cx - boxStageRect.left - tx) / scale, y: (cy - boxStageRect.top - ty) / scale });
    const a = toC(boxStart.x, boxStart.y), b = toC(clientX, clientY);
    const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x);
    const y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
    const hit = flat.filter(n =>
      n.x < x2 && n.x + (n.w || NODE_W) > x1 &&
      (n.y - n.h / 2) < y2 && (n.y + n.h / 2) > y1);
    if(hit.length) selectOnly(hit, hit[0]);
    else selectNode(null);
    toast(hit.length ? trf('框选了 {c} 个节点', { c: hit.length }) : tr('没框到节点'));
  }
  boxDragging = false; boxStart = null;
}
/* ---------- C1：三种输入共用的三个入口 ----------
   鼠标继续走 mousedown / mousemove / mouseup，手指与触控笔走 pointer*。
   两条路最后都落到 stageDown / stageMove / stageUp 上 —— 手感只有一份实现，
   不会出现「鼠标能拖、手指不能拖」这种各写一套才有的偏差。 */
function stageDown(e){
  hideCtx();
  if(e.target.closest('.node')) return;
  /* B6：Shift（或 Ctrl/⌘）+ 空白处拖拽 → 框选，而不是平移画布 */
  if(e.shiftKey || e.ctrlKey || e.metaKey){
    e.preventDefault();
    boxDragging = true;
    boxStart = { x: e.clientX, y: e.clientY };
    boxStageRect = stage.getBoundingClientRect();
    updateSelBox(e.clientX, e.clientY);
    return;
  }
  dragging = true; moved = false; sx = e.clientX - tx; sy = e.clientY - ty;
  stage.classList.add('dragging');
}
function stageMove(e, th){
  fsAutoPeek(e.clientY);                            // 全屏时鼠标贴到顶端 → 唤出工具栏
  if(boxDragging){ updateSelBox(e.clientX, e.clientY); return; }   // B6：正在框选
  if(ndDrag){ nodeDragMove(e); return; }           // 拖节点时不要同时平移画布
  if(!dragging) return;
  const T = th || 3;
  if(Math.abs(e.clientX - sx - tx) > T || Math.abs(e.clientY - sy - ty) > T) moved = true;
  tx = e.clientX - sx; ty = e.clientY - sy; applyTransform();
}
/* stageUp 只管收尾。要不要「取消选中」看两点：确实是空手按下（dragging）、且没动过（!moved），
   且抬手时底下不是节点。手指点在节点上时 dragging 从来不会被置真，所以天然不会误取消。 */
function stageUp(e){
  if(boxDragging){ finishSelBox(e.clientX, e.clientY); return; }   // B6：先收框选
  if(ndDrag) nodeDragEnd(e);                       // 先处理节点拖拽，再处理画布平移
  /* 事件目标不一定是元素（window / document 上收尾时），别直接 .closest */
  const t = e.target;
  const inNode = !!(t && t.closest && t.closest('.node'));
  if(dragging && !moved && !inNode) selectNode(null);
  dragging = false; stage.classList.remove('dragging');
}
stage.addEventListener('mousedown', e => stageDown(e));
window.addEventListener('mouseup', e => stageUp(e));
window.addEventListener('mousemove', e => stageMove(e));
document.addEventListener('mousedown', e => { if(!e.target.closest('#ctx')) hideCtx(); });

