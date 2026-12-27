/* ---- 事件绑定 ---- */
// 搜索
$('searchInput').addEventListener('input', runSearch);
$('searchRegex').addEventListener('change', runSearch);
// 滚轮 / 滚动条 / 窗口缩放时，输入区搜索高亮镜像层必须跟随 textarea
input.addEventListener('scroll', syncSearchMirrorScroll);
window.addEventListener('resize', syncSearchMirrorScroll);
$('searchNext').addEventListener('click', function () { gotoSearch(1); });
$('searchPrev').addEventListener('click', function () { gotoSearch(-1); });
$('searchInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); gotoSearch(e.shiftKey ? -1 : 1); } });
// 树搜索
$('treeSearch').addEventListener('input', function () {
  const q = this.value.trim().toLowerCase();
  if (!currentValue) return;
  renderTreeRoot(currentValue, q || undefined);
});
// JWT
$('jwtInput').addEventListener('input', runJwt);
// XML
$('btnToXml').addEventListener('click', function () {
  const p = nativeParse(input.value);
  if (p.error) { showError('JSON 非法，无法转换', p.error); return; }
  const xml = jsonToXml(p.value);
  showRaw(xml, '✓ XML 输出 · ' + xml.length + ' 字符', 'xml');
  pushFormatHistory('toxml', true);
});
$('btnFromXml').addEventListener('click', function () {
  const r = xmlToJson(input.value);
  if (!r.ok) { statusEl.className = 'status err show'; statusEl.textContent = '✗ ' + r.msg; setResultTag('✗ 解析失败', 'err'); meta.textContent = ''; pushFormatHistory('fromxml', false); return; }
  const text = JSON.stringify(r.value, null, 2);
  showFormatted(text, r.value, '✓ XML → JSON · ' + text.length + ' 字符');
  pushFormatHistory('fromxml', true);
});
// 脱敏
$('btnRedact').addEventListener('click', function () {
  const p = nativeParse(input.value);
  if (p.error) { showError('JSON 非法', p.error); return; }
  const red = redactValue(p.value, redactOptions());
  const text = JSON.stringify(red, null, 2);
  showFormatted(text, red, '✓ 已脱敏 · ' + text.length + ' 字符');
});
// Schema 校验
$('btnSchema').addEventListener('click', function () { $('schemaPanel').style.display = 'flex'; if (!lastSchema) lastSchema = $('schemaInput').value; });
$('schemaClose').addEventListener('click', function () { $('schemaPanel').style.display = 'none'; });
$('schemaPanel').addEventListener('click', function (e) { if (e.target === this) this.style.display = 'none'; });
$('btnSchemaRun').addEventListener('click', function () {
  const p = nativeParse(input.value);
  if (p.error) { $('schemaResult').className = 'schema-result err'; $('schemaResult').style.display = 'block'; $('schemaResult').textContent = '数据非法：' + p.error.message; return; }
  let sch;
  try { sch = JSON.parse($('schemaInput').value); } catch (e) { $('schemaResult').className = 'schema-result err'; $('schemaResult').style.display = 'block'; $('schemaResult').textContent = 'Schema 非法：' + e.message; return; }
  lastSchema = $('schemaInput').value;
  const errs = validateSchema(sch, p.value, '', [], sch, 0);
  if (errs.length === 0) { $('schemaResult').className = 'schema-result ok'; $('schemaResult').style.display = 'block'; $('schemaResult').textContent = '✓ 校验通过，数据符合 Schema。'; }
  else { $('schemaResult').className = 'schema-result err'; $('schemaResult').style.display = 'block'; $('schemaResult').textContent = '✗ 校验未通过（' + errs.length + ' 处）：\n' + errs.join('\n'); }
});
// 帮助
$('btnHelp').addEventListener('click', function () { $('helpPanel').style.display = 'flex'; });
$('helpClose').addEventListener('click', function () { $('helpPanel').style.display = 'none'; });
$('helpPanel').addEventListener('click', function (e) { if (e.target === this) this.style.display = 'none'; });
// 历史：搜索 / 导入 / 导出
$('histSearch').addEventListener('input', renderHistoryList);
$('histExport').addEventListener('click', function () {
  const list = loadHistory();
  const blob = new Blob([JSON.stringify(list, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'json-toolkit-history.json'; a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
});
$('histImport').addEventListener('click', function () { $('histImportFile').click(); });
$('histImportFile').addEventListener('change', function (e) {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  const reader = new FileReader();
  reader.onload = function () {
    try {
      const arr = JSON.parse(reader.result);
      if (!Array.isArray(arr)) throw new Error('文件格式错误（应为历史记录数组）');
      const cur = loadHistory(); const seen = {}; const out = [];
      cur.concat(arr).forEach(function (x) { if (x && x.id && !seen[x.id]) { seen[x.id] = 1; out.push(x); } });
      const cap = Math.max(HIST_MAX, 500);
      const kept = out.slice(0, cap);
      saveHistory(kept); renderHistoryList();
      showNotice(out.length > cap
        ? '⚠ 导入合并后共 ' + out.length + ' 条，超过上限 ' + cap + ' 条，已保留最近 ' + cap + ' 条（可调高「保留条数」）。'
        : '✓ 已导入历史记录，合并后共 ' + kept.length + ' 条。', 'info');
    } catch (err) { window.alert('导入失败：' + err.message); }
  };
  reader.readAsText(f); e.target.value = '';
});
// 选项持久化
OPT_IDS.forEach(function (id) { const el = $(id); if (el) el.addEventListener('change', persistOpts); });
// 全局快捷键
document.addEventListener('keydown', function (e) {
  const tag = (e.target.tagName || '').toLowerCase();
  const inField = tag === 'input' || tag === 'textarea';
  if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); openCmd(); return; }
  if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')) {
    e.preventDefault();
    if (compareMode) { $('cmpSearchInput').focus(); }
    else { $('searchInput').focus(); }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'C' || e.key === 'c')) { e.preventDefault(); if (currentText) { try { navigator.clipboard.writeText(currentText); } catch (e2) { const ta = document.createElement('textarea'); ta.value = currentText; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e3) {} document.body.removeChild(ta); } } return; }
  if (e.key === 'Escape') {
    ['decodePanel', 'historyPanel', 'schemaPanel', 'helpPanel', 'cmdPanel', 'redactPanel', 'qualityPanel', 'aboutPanel', 'wsPanel'].forEach(function (id) { $(id).style.display = 'none'; });
    $('searchList').classList.remove('show');
    ['btnDecode', 'btnDiff', 'btnHistory'].forEach(function (id) { $(id).classList.remove('active-toggle'); });
    return;
  }
  if (e.key === '?' && !inField) { e.preventDefault(); $('helpPanel').style.display = 'flex'; return; }
});
// opLabel 已在函数定义处补充 topatch/toxml/fromxml

