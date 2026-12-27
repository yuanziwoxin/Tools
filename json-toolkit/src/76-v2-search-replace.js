/* ---------- R08：命中列表 / 替换 ---------- */
function renderSearchList(q) {
  const el = $('searchList');
  if (!q || !allSearchMarks.length) { el.classList.remove('show'); el.innerHTML = ''; return; }
  const rows = allSearchMarks.slice(0, 20).map(function (m, i) {
    return '<div data-i="' + i + '">#' + (i + 1) + ' ' + escapeHtml((m.textContent || '').slice(0, 48)) + '</div>';
  }).join('');
  el.innerHTML = rows + (allSearchMarks.length > 20 ? '<div class="tv-meta">… 共 ' + allSearchMarks.length + ' 处命中</div>' : '');
  el.classList.add('show');
}
$('searchList').addEventListener('click', function (e) {
  const d = e.target.closest ? e.target.closest('[data-i]') : null;
  if (!d) return;
  searchCur = parseInt(d.getAttribute('data-i'), 10);
  $('searchCount').textContent = (searchCur + 1) + '/' + allSearchMarks.length;
  updateSearchCur();
});
function replaceInInput(all) {
  const q = $('searchInput').value;
  if (!q) return 0;
  const rep = $('replaceInput').value, useRe = $('searchRegex').checked, opts = searchOpts();
  const m = findMatches(input.value, q, useRe, opts);
  if (!m || m.error || !m.length) return 0;
  const targets = all ? m : [m[0]];
  let out = '', last = 0, n = 0;
  targets.forEach(function (mm) { out += input.value.slice(last, mm.start) + rep; last = mm.end; n++; });
  out += input.value.slice(last);
  input.value = out;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  runSearch();
  return n;
}
$('btnReplace').addEventListener('click', function () { replaceInInput(false); });
$('btnReplaceAll').addEventListener('click', function () { replaceInInput(true); });
['searchCase', 'searchWhole'].forEach(function (id) { $(id).addEventListener('change', runSearch); });

/* ---------- R14：结果回填 ---------- */
function getResultJsonText() {
  const t = $('getStatus').textContent || '';
  const i = t.indexOf('\n');
  if (i < 0) return null;
  let s = t.slice(i + 1);
  const j = s.indexOf('\n\n🔍');
  if (j >= 0) s = s.slice(0, j);
  return s;
}
$('btnToInput').addEventListener('click', function () {
  if (!currentText) { showNotice('⚠ 当前没有可回填的结果。'); return; }
  input.value = currentText;
  updateGutter(); updateCaret(); clearInputMark();
  showNotice('✓ 已把当前结果回填到输入框。', 'info');
});
$('btnGetToInput').addEventListener('click', function () {
  const t = getResultJsonText();
  if (t == null) { showNotice('⚠ 请先执行取值，再回填。'); return; }
  input.value = t;
  updateGutter(); updateCaret(); clearInputMark();
  showNotice('✓ 已把取值结果回填到输入框。', 'info');
});

