/* ---------- R07：命令面板 ---------- */
const CMD_ITEMS = [
  { label: '格式化 JSON', key: 'format', hint: 'Ctrl+Enter', act: function () { $('btnFormat').click(); } },
  { label: '压缩成单行', key: 'minify', hint: 'Ctrl+Shift+M', act: function () { $('btnMinify').click(); } },
  { label: '校验合法性', key: 'validate', hint: 'Ctrl+Shift+V', act: function () { $('btnValidate').click(); } },
  { label: '结构统计', key: 'stats', act: function () { $('btnStats').click(); } },
  { label: '转 YAML', key: 'toyaml', act: function () { $('btnYaml').click(); } },
  { label: '解析 YAML', key: 'fromyaml', act: function () { $('btnFromYaml').click(); } },
  { label: '转 CSV', key: 'tocsv', act: function () { $('btnCsv').click(); } },
  { label: '解析 CSV', key: 'fromcsv', act: function () { $('btnFromCsv').click(); } },
  { label: '转 XML', key: 'toxml', act: function () { $('btnToXml').click(); } },
  { label: '解析 XML', key: 'fromxml', act: function () { $('btnFromXml').click(); } },
  { label: 'Schema 校验', key: 'schema', act: function () { $('btnSchema').click(); } },
  { label: '脱敏', key: 'redact', act: function () { $('btnRedact').click(); } },
  { label: '脱敏配置', key: 'redactcfg', act: function () { $('redactPanel').style.display = 'flex'; } },
  { label: '数据质量扫描', key: 'quality', act: function () { openQuality(); } },
  { label: '对比模式', key: 'diff', act: function () { $('btnDiff').click(); } },
  { label: '解码辅助', key: 'decode', act: function () { $('btnDecode').click(); } },
  { label: '历史记录', key: 'history', act: function () { $('btnHistory').click(); } },
  { label: '解析 NDJSON / JSON Lines', key: 'ndjson', act: function () { runNdjsonParse(); } },
  { label: '导出 NDJSON', key: 'tondjson', act: function () { runNdjsonExport(); } },
  { label: '回填结果到输入框', key: 'toinput', act: function () { $('btnToInput').click(); } },
  { label: '复制结果', key: 'copy', hint: 'Ctrl+Shift+C', act: function () { $('btnCopy').click(); } },
  { label: '下载结果', key: 'download', act: function () { $('btnDownload').click(); } },
  { label: '清空', key: 'clear', act: function () { $('btnClear').click(); } },
  { label: '帮助与快捷键', key: 'help', hint: '?', act: function () { $('btnHelp').click(); } },
  { label: 'JSON → QueryString', key: 'toquery', act: function () { runToQuery(); } },
  { label: '解析 QueryString', key: 'fromquery', act: function () { runFromQuery(); } },
  { label: 'JSON → TOML', key: 'totoml', act: function () { runToToml(); } },
  { label: '解析 TOML', key: 'fromtoml', act: function () { runFromToml(); } },
  { label: '由 Schema 生成 Mock 数据', key: 'mock', act: function () { runSchemaMock(); } },
  { label: '按层级折叠输出', key: 'fold', act: function () { runFoldOutput(); } },
  { label: '就地编辑输出', key: 'editout', act: function () { openOutEdit(); } },
  { label: '工作区 / 多会话', key: 'workspace', act: function () { openWs(); } },
  { label: '关于 / 版本', key: 'about', act: function () { $('aboutPanel').style.display = 'flex'; } },
  { label: '命令面板', key: 'cmd', hint: 'Ctrl+K', act: function () { openCmd(); } }
];
let cmdVisible = [], cmdIndex = 0;
function openCmd() {
  $('cmdPanel').style.display = 'flex';
  $('cmdInput').value = '';
  cmdIndex = 0; renderCmdList('');
  try { $('cmdInput').focus(); } catch (e) {}
}
function closeCmd() { $('cmdPanel').style.display = 'none'; }
function renderCmdList(q) {
  const s = String(q || '').toLowerCase();
  cmdVisible = CMD_ITEMS.filter(function (it) {
    return !s || it.label.toLowerCase().indexOf(s) >= 0 || (it.key || '').indexOf(s) >= 0;
  });
  $('cmdList').innerHTML = cmdVisible.length
    ? cmdVisible.map(function (it, i) { return '<div class="cmd-item' + (i === cmdIndex ? ' sel' : '') + '" data-i="' + i + '">' + escapeHtml(it.label) + '<small>' + escapeHtml(it.hint || '') + '</small></div>'; }).join('')
    : '<div class="cmd-item"><small>无匹配命令</small></div>';
}
function execCmd(i) {
  const it = cmdVisible[i] || CMD_ITEMS[i];
  if (!it) return null;
  closeCmd(); it.act(); return it.label;
}
function runCmd(q) {
  const s = String(q || '').toLowerCase();
  const it = CMD_ITEMS.filter(function (x) { return x.label.toLowerCase().indexOf(s) >= 0 || (x.key || '').indexOf(s) >= 0; })[0];
  if (!it) return null;
  it.act(); return it.label;
}
$('cmdInput').addEventListener('input', function () { cmdIndex = 0; renderCmdList(this.value); });
$('cmdInput').addEventListener('keydown', function (e) {
  if (e.key === 'ArrowDown') { e.preventDefault(); cmdIndex = Math.min(cmdIndex + 1, cmdVisible.length - 1); renderCmdList($('cmdInput').value); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); cmdIndex = Math.max(0, cmdIndex - 1); renderCmdList($('cmdInput').value); }
  else if (e.key === 'Enter') { e.preventDefault(); execCmd(cmdIndex); }
});
$('cmdList').addEventListener('click', function (e) {
  const d = e.target.closest ? e.target.closest('.cmd-item') : null;
  if (d && d.getAttribute('data-i') != null) execCmd(parseInt(d.getAttribute('data-i'), 10));
});
$('cmdClose').addEventListener('click', closeCmd);
$('cmdPanel').addEventListener('click', function (e) { if (e.target === this) closeCmd(); });

