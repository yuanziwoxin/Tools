/* ---------- R10 输出折叠 / 就地编辑 ---------- */
function collapseJsonText(text, level) {
  const lines = String(text).split('\n');
  const out = [];
  let hidden = 0, lastIndent = '';
  lines.forEach(function (line) {
    const m = /^(\s*)/.exec(line);
    const depth = Math.floor(m[1].replace(/\t/g, '  ').length / 2);
    if (depth > level) { hidden++; lastIndent = m[1]; return; }
    if (hidden) { out.push(lastIndent + '… ' + hidden + ' 行已折叠'); hidden = 0; }
    out.push(line);
  });
  if (hidden) out.push(lastIndent + '… ' + hidden + ' 行已折叠');
  return out.join('\n');
}
function runFoldOutput() {
  if (!currentText) { showNotice('⚠ 当前没有可折叠的结果。'); return; }
  const lv = parseInt($('foldLevel').value, 10) || 3;
  const folded = collapseJsonText(currentText, lv);
  output.innerHTML = highlightJSON(folded);
  showNotice('ℹ 已折叠到第 ' + lv + ' 层（仅为查看视图，复制/下载仍是完整结果）。', 'info');
}
function openOutEdit() {
  if (!currentText) { showNotice('⚠ 当前没有可编辑的结果。'); return; }
  $('outEdit').value = currentText;
  $('outEdit').style.display = 'block';
  $('output').style.display = 'none';
  $('outEditBar').style.display = 'flex';
  try { $('outEdit').focus(); } catch (e) {}
}
function cancelOutEdit() {
  $('outEdit').style.display = 'none';
  $('outEditBar').style.display = 'none';
  $('output').style.display = 'block';
}
function applyOutEdit() {
  const t = $('outEdit').value;
  input.value = t;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  cancelOutEdit();
  const p = nativeParse(t);
  if (!p.error) {
    const r = formatJSON(t, $('indent').value, $('sortKeys').checked);
    if (r.ok) showFormatted(r.text, r.value, '✓ 已应用就地编辑');
    showNotice('✓ 编辑已回填到输入框并重新格式化。', 'info');
  } else showNotice('⚠ 编辑后的内容不是合法 JSON，已保留在输入框供修正。');
}
$('btnApplyOutEdit').addEventListener('click', applyOutEdit);
$('btnCancelOutEdit').addEventListener('click', cancelOutEdit);

/* ---------- R13 跳转后返回摘要 ---------- */
$('backToSummary').addEventListener('click', function () {
  this.classList.remove('show');
  try { diffSummary.scrollIntoView({ block: 'start' }); } catch (e) {}
});

