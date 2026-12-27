/* ====== v65：统一「外框」BEGIN ======
   单节点外框（bd，圈一个节点及其子树）与旧称「分组框」（gb，圈选中的多个节点）
   本质是同一个东西的两种范围。用户只见一个功能点、一个名字；内部保留两种存储，
   于是旧存档 / XMind 导入 / 联系端点 / 文字样式都不用迁移，零回归。 */
function frameOf(){
  if(!selected) return null;
  if(selected.bd) return { k:'bd', node:selected, obj:selected.bd };
  if(selected.gb){
    const g = (root.groups || []).find(x => x.id === selected.gb);
    if(g) return { k:'gb', node:selected, obj:g };
  }
  return null;
}
function frameAdd(){
  if(selectedSet.size > 1 && gbTargets().length >= 2){ gbAdd(); return; }
  bdAdd(selected);
}
function frameEdit(){
  const f = frameOf();
  if(!f) return;
  if(f.k === 'bd') editBdOf(f.node); else editGbOf(f.node);
}
function frameDel(){
  const f = frameOf();
  if(!f) return;
  clearFrameSel();
  if(f.k === 'bd') bdDel(f.node); else gbDel(f.node);
}
function frameSetColor(col){
  const f = frameOf();
  if(!f){ bdSetColor(selected, col); return; }     // 没框时顺手加一个，沿用旧行为
  if(f.k === 'bd') bdSetColor(f.node, col); else gbSetColor(f.node, col);
}
function frameColor(){
  const f = frameOf();
  return !f ? '' : (f.k === 'bd' ? bdColorOf(f.node) : gbColorOf(f.obj));
}
/* 点外框标题 = 选中这个外框：给框体一个可见的选中环，点别处自然消失。
   框体本身仍是 pointer-events:none，画布平移 / 框选 / 联系线命中都不受影响。 */
function clearFrameSel(){
  const L = framesEl();
  if(L) L.querySelectorAll('.bdf.sel, .gbf.sel').forEach(el => el.classList.remove('sel'));
}
function selectFrame(el){
  clearFrameSel();
  if(el) el.classList.add('sel');
}
/* v67：右键「外框区域内（标题之外）」也能直接弹外框菜单。
   框体本身是 pointer-events:none，右键空白处事件会冒泡到 stage；
   这里按几何命中帧 DOM 元素的包围盒，命中即选中该帧并弹菜单。
   标题自带的 contextmenu 监听会 stopPropagation，不会重复触发；
   节点 / 联系 / 链接各自在更靠前的监听里 stopPropagation，故组件区域不会误判成外框。 */
function frameAtPoint(cx, cy){
  const L = framesEl();
  if(!L) return null;
  const els = L.querySelectorAll('.bdf, .gbf');
  let best = null, bestArea = Infinity;
  for(const d of els){
    const r = d.getBoundingClientRect();
    if(cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom){
      const area = (r.width || 0) * (r.height || 0);
      if(area < bestArea){ bestArea = area; best = d; }
    }
  }
  return best;
}
/* 选中某个外框元素（与标题右键的 selectNode + selectFrame 完全等价，统一一处） */
function selectFrameEl(d){
  if(!d) return;
  if(d.classList.contains('bdf')){
    const lb = d.querySelector('.bdft');
    const n = lb && lb.dataset.fi != null ? flat[+lb.dataset.fi] : null;
    if(n) selectNode(n);
    selectFrame(d);
  } else if(d.classList.contains('gbf')){
    const lb = d.querySelector('.gbft');
    const gid = lb && lb.dataset.gi;
    const m = gid ? flat.find(n => n.gb === gid) : null;
    if(m) selectNode(m);
    selectFrame(d);
  }
}
/* ====== v65：统一「外框」END ====== */

