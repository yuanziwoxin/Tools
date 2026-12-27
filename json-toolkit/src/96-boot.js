/* 初始化 */
(function init() {
  let saved = null;
  try {
    saved = localStorage.getItem('jtk_input');
    if (saved) input.value = saved;
    const th = localStorage.getItem('jtk_theme');
    if (th) applyTheme(th);
  } catch (e) {}
  loadOpts();
  HIST_MAX = Math.max(10, Math.min(500, parseInt($('histMax').value, 10) || LIMITS.HIST_MAX));
  if (saved) showNotice('✓ 已恢复上次输入（' + input.value.length + ' 字符）。', 'info');
  if (!lsGet('jtk_help_seen')) { try { $('helpPanel').style.display = 'flex'; lsSet('jtk_help_seen', '1'); } catch (e) {} }
  updateGutter();
  updateCaret();
  syncHeadHeights();
})();
window.addEventListener('load', syncHeadHeights);
window.addEventListener('resize', syncHeadHeights);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncHeadHeights);
