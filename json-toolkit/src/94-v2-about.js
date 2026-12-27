/* ---------- R30 版本 / 关于 ---------- */
const APP_VERSION = 'v0.1.0';
window.APP_VERSION = APP_VERSION;
$('aboutVersion').textContent = APP_VERSION;
$('btnAbout').addEventListener('click', function () { $('aboutPanel').style.display = 'flex'; });
$('aboutClose').addEventListener('click', function () { $('aboutPanel').style.display = 'none'; });
$('aboutPanel').addEventListener('click', function (e) { if (e.target === this) this.style.display = 'none'; });
(function addVersionToHelp() {
  const body = document.querySelector('#helpPanel .help-body');
  if (!body) return;
  const p = document.createElement('p');
  p.className = 'hint';
  p.textContent = '当前版本 ' + APP_VERSION + ' · 单文件离线 · 零第三方依赖';
  body.appendChild(p);
})();

applyA11y();
/* ==== v2 scripts end ==== */
