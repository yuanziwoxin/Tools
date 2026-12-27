/* 弹层打开时（导入 / 打开 / 导出 / 备份面板）不响应画布快捷键 */
function anyPanelOpen(){
  return !!document.querySelector('.overlay.show') ||
         !!(document.getElementById('bpanel') && document.getElementById('bpanel').classList.contains('show'));
}
/* ---------- 粘贴：自家复制的子树照旧，其它文字就解析成子树 ---------- */
document.addEventListener('paste', e => {
  if(editing) return;                                        // 正在改节点名字，让文字正常进编辑框
  const tag = (e.target && e.target.tagName || '').toLowerCase();
  if(tag === 'input' || tag === 'textarea') return;           // 搜索框 / 导入面板里正常贴
  if(anyPanelOpen() || welcomeEl.classList.contains('show')) return;
  if(!root){ return; }
  if(!selected){ toast(tr('先选中一个节点，再把文字贴上去')); return; }
  const cd = e.clipboardData || window.clipboardData;
  const txt = cd ? String(cd.getData('text') || '') : '';
  if(!txt) return;
  e.preventDefault();
  const mine = readMine(txt.trim());
  if(mine){ clipTree = mine; clipFallback = false; pasteSubtree(selected); return; }
  if(clipFallback && clipTree){ pasteSubtree(selected); return; }   // 剪贴板写不进去，只能用内部那一份
  pasteTextAsSubtree(selected, txt);
});

