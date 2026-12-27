/* ---------- R23 历史筛选 / 容量绑定 ---------- */
$('histFilter').addEventListener('change', renderHistoryList);
$('histMax').value = String(HIST_MAX);
$('histMax').addEventListener('change', function () {
  HIST_MAX = Math.max(10, Math.min(500, parseInt(this.value, 10) || LIMITS.HIST_MAX));
  this.value = String(HIST_MAX);
  persistOpts(); renderHistoryList();
});

/* ---------- R28 无障碍 ---------- */
function applyA11y() {
  document.querySelectorAll('.modal').forEach(function (m) {
    m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
  });
  document.querySelectorAll('button:not([aria-label])').forEach(function (b) {
    const label = b.getAttribute('title') || (b.textContent || '').trim();
    if (label) b.setAttribute('aria-label', label);
  });
  document.querySelectorAll('#treeRoot .tv-toggle').forEach(function (t) { t.setAttribute('tabindex', '0'); });
}
$('treeRoot').addEventListener('keydown', function (e) {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('tv-toggle')) {
    e.preventDefault(); e.target.click();
  }
});

