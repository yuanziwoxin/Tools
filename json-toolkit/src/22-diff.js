/* ---------------- 两 JSON 对比（LCS 行级 diff） ---------------- */
function diffLines(aLines, bLines) {
  const n = aLines.length, m = bLines.length;
  if (n > DIFF_LINE_CAP || m > DIFF_LINE_CAP) return null;
  const dp = [];
  for (let x = 0; x <= n; x++) dp.push(new Array(m + 1).fill(0));
  for (let x = n - 1; x >= 0; x--) {
    for (let y = m - 1; y >= 0; y--) {
      if (aLines[x] === bLines[y]) dp[x][y] = dp[x + 1][y + 1] + 1;
      else dp[x][y] = Math.max(dp[x + 1][y], dp[x][y + 1]);
    }
  }
  const res = [];
  let x = 0, y = 0;
  while (x < n && y < m) {
    if (aLines[x] === bLines[y]) { res.push({ t: 'eq', a: aLines[x], b: bLines[y] }); x++; y++; }
    else if (dp[x + 1][y] >= dp[x][y + 1]) { res.push({ t: 'del', a: aLines[x] }); x++; }
    else { res.push({ t: 'add', b: bLines[y] }); y++; }
  }
  while (x < n) { res.push({ t: 'del', a: aLines[x] }); x++; }
  while (y < m) { res.push({ t: 'add', b: bLines[y] }); y++; }
  return res;
}
function renderDiff(res) {
  let html = '';
  for (const r of res) {
    if (r.t === 'eq') html += '<span class="diff-line diff-eq">  ' + escapeHtml(r.a) + '</span>';
    else if (r.t === 'del') html += '<span class="diff-line diff-del">- ' + escapeHtml(r.a) + '</span>';
    else html += '<span class="diff-line diff-add">+ ' + escapeHtml(r.b) + '</span>';
  }
  return html;
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function escapeAttr(s) {
  return escapeHtml(s).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

