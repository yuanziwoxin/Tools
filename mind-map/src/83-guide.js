/* ---------- 左下角使用指南 ---------- */
document.getElementById('btn-hint').onclick = () => setHint(!hintOn);
/* B4：大纲侧边栏的开关 */
document.getElementById('btn-outline').onclick = () => outlineToggle();
document.getElementById('ol-close').onclick    = () => outlineToggle(false);
/* B9：模板库 */
document.getElementById('btn-tpl').onclick = () => openTpl();
document.getElementById('tp-close').onclick  = closeTpl;
document.getElementById('tp-cancel').onclick = closeTpl;
tplEl.addEventListener('mousedown', e => { if(e.target === tplEl) closeTpl(); });
tplGridEl.addEventListener('click', e => {
  const card = e.target.closest ? e.target.closest('[data-tpl]') : null;
  if(card) applyTemplate(card.getAttribute('data-tpl'));
});
/* B8：结构统计 */
document.getElementById('btn-stats').onclick = openStats;
document.getElementById('btn-hist').onclick  = openHist;
document.getElementById('hs-ok').onclick     = closeHist;
document.getElementById('hs-close').onclick  = closeHist;
document.getElementById('hs-clear').onclick  = hsClearClick;
histEl.addEventListener('mousedown', e => { if(e.target === histEl) closeHist(); });
/* 列表里三个按钮走委托 —— 每次 renderHist 都是整片重建，逐行绑会漏 */
document.getElementById('hs-list').addEventListener('click', e => {
  const b = (e.target && e.target.closest) ? e.target.closest('[data-ha]') : null;
  if(!b) return;
  const i = parseInt(b.getAttribute('data-hi'), 10);
  const a = b.getAttribute('data-ha');
  if(a === 'back') histRestore(i);
  else if(a === 'save') histSaveAs(i);
  else if(a === 'del')  histDel(i);
});
/* O5：工具栏里的速查入口（快捷键是 ? 或 F1） */
document.getElementById('btn-help').onclick = openHelp;
document.getElementById('st-ok').onclick     = closeStats;
document.getElementById('st-close').onclick  = closeStats;
if(statsEl) statsEl.addEventListener('mousedown', e => { if(e.target === statsEl) closeStats(); });
/* v59：收起后指针还停在框里，CSS 的 :hover 会立刻把正文重新撑开 —— 加一次性锁，
   等指针真离开（mouseleave）再解锁；移开再回来仍可像以前一样 hover 临时展开。 */
document.getElementById('hint-hide').onclick = e => {
  e.stopPropagation(); setHint(false);
  const h = document.getElementById('hint');
  if(h){
    h.classList.add('locked');
    h.addEventListener('mouseleave', function off(){ h.classList.remove('locked'); }, {once:true});
  }
};
document.getElementById('hint-badge').onclick = e => { e.stopPropagation(); setHint(true); };
/* 可访问：收起按钮是 role=button + tabindex，回车 / 空格也要能收起 */
document.getElementById('hint-hide').addEventListener('keydown', e => {
  if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); document.getElementById('hint-hide').click(); }
});

