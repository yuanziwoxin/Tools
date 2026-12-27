/* ---------- R15：NDJSON / JSON Lines ---------- */
function parseNdjson(text) {
  const lines = String(text).split(/\r?\n/);
  const values = [], errors = [];
  lines.forEach(function (l, i) {
    if (!l.trim()) return;
    try { values.push(JSON.parse(l)); }
    catch (e) { errors.push({ line: i + 1, msg: e.message, text: l.slice(0, 80) }); }
  });
  return { ok: errors.length === 0, value: values, errors: errors };
}
function toNdjson(value) {
  if (!Array.isArray(value)) return null;
  return value.map(function (v) { return JSON.stringify(v); }).join('\n');
}
function runNdjsonParse() {
  const r = parseNdjson(input.value);
  if (!r.value.length) { showNotice('⚠ 未解析到任何 JSON 行。'); return; }
  const text = JSON.stringify(r.value, null, 2);
  showFormatted(text, r.value, '✓ NDJSON → 数组 · ' + r.value.length + ' 行');
  if (r.errors.length) showNotice('⚠ ' + r.errors.length + ' 行解析失败（已跳过）：第 ' + r.errors.slice(0, 5).map(function (e) { return e.line; }).join('、') + ' 行');
  else hideNotice();
  pushFormatHistory('format', true);
}
function runNdjsonExport() {
  const p = nativeParse(input.value);
  if (p.error) { showError('JSON 非法，无法导出 NDJSON', p.error); return; }
  const t = toNdjson(p.value);
  if (t == null) { showNotice('⚠ 只有数组可以导出为 NDJSON（每行一个对象）。'); return; }
  showRaw(t, '✓ NDJSON · ' + p.value.length + ' 行', 'ndjson');
  hideNotice();
  pushFormatHistory('minify', true);
}

/* ---------- R22：数据质量扫描 ---------- */
function scanQuality(value, text) {
  const stats = collectStats(value);
  const risk = scanJsonRisks(text || '');
  const typeMap = Object.create(null);
  let total = 0, nullCount = 0;
  (function walk(v, key) {
    total++;
    if (v === null) { nullCount++; return; }
    const t = Array.isArray(v) ? 'array' : typeof v;
    if (key != null) { (typeMap[key] = typeMap[key] || Object.create(null))[t] = 1; }
    if (Array.isArray(v)) v.forEach(function (x) { walk(x, key); });
    else if (typeof v === 'object') Object.keys(v).forEach(function (k) { walk(v[k], k); });
  })(value, null);
  const mixed = Object.keys(typeMap).filter(function (k) { return Object.keys(typeMap[k]).length > 1; });
  return { stats: stats, dups: risk.dups.length, bigs: risk.bigs.length, mixed: mixed,
    nullRate: total ? (nullCount / total * 100).toFixed(1) : '0.0', total: total };
}
function renderQuality() {
  const p = nativeParse(input.value);
  if (p.error) { $('qualityBody').innerHTML = '<div class="q-warn">JSON 非法，无法扫描：' + escapeHtml(p.error.message || '') + '</div>'; return; }
  const q = scanQuality(p.value, input.value);
  const s = q.stats;
  let h = '<div class="q-grid">';
  h += '<div>节点总数：<b>' + q.total + '</b></div>';
  h += '<div>键总数：<b>' + s.keys + '</b></div>';
  h += '<div>最大深度：<b>' + s.maxDepth + '</b></div>';
  h += '<div>最大数组长度：<b>' + s.maxArrayLen + '</b></div>';
  h += '<div>空值占比：<b>' + q.nullRate + '%</b></div>';
  h += '<div>字符串 / 数字：<b>' + s.types.string + ' / ' + s.types.number + '</b></div>';
  h += '</div>';
  h += '<div class="' + (q.dups || q.bigs || q.mixed.length ? 'q-warn' : '') + '">';
  h += '<div>重复键：<b>' + q.dups + '</b> 处</div>';
  h += '<div>超精度数字：<b>' + q.bigs + '</b> 处</div>';
  h += '<div>同字段类型不一致：<b>' + q.mixed.length + '</b> 个' + (q.mixed.length ? '（' + escapeHtml(q.mixed.slice(0, 8).join('、')) + '）' : '') + '</div>';
  h += '</div>';
  $('qualityBody').innerHTML = h;
}
function openQuality() { $('qualityPanel').style.display = 'flex'; renderQuality(); }
$('qualityClose').addEventListener('click', function () { $('qualityPanel').style.display = 'none'; });
$('qualityPanel').addEventListener('click', function (e) { if (e.target === this) this.style.display = 'none'; });

