function buildTree(value, keyName, filter) {
  const wrap = document.createElement('div');
  wrap.className = 'tree-node';
  const line = document.createElement('div');
  line.className = 'tree-line';
  const isObj = value !== null && typeof value === 'object';
  if (!isObj) {
    if (filter) {
      const txt = (keyName !== undefined ? keyName + ': ' : '') + (typeof value === 'string' ? '"' + value + '"' : String(value));
      if (txt.toLowerCase().indexOf(filter) < 0) return null;
    }
    if (keyName !== undefined) {
      const k = document.createElement('span'); k.className = 'tv-key'; k.textContent = keyName + ': ';
      line.appendChild(k);
    }
    const valSpan = document.createElement('span');
    valSpan.className = 'tv-' + (value === null ? 'null' : typeof value);
    valSpan.textContent = (typeof value === 'string') ? '"' + value + '"' : String(value);
    line.appendChild(valSpan);
    wrap.appendChild(line);
    if (filter) wrap.classList.add('match');
    return wrap;
  }
  const toggle = document.createElement('span'); toggle.className = 'tv-toggle'; toggle.textContent = '▾';
  const label = document.createElement('span');
  if (keyName !== undefined) { label.className = 'tv-key'; label.textContent = keyName + ': '; }
  const bracket = Array.isArray(value) ? '[' + value.length + ']' : '{' + Object.keys(value).length + '}';
  const meta2 = document.createElement('span'); meta2.className = 'tv-meta'; meta2.textContent = bracket;
  line.appendChild(toggle); line.appendChild(label); line.appendChild(meta2);
  const children = document.createElement('div'); children.className = 'tv-children';
  let anyChild = false;
  if (Array.isArray(value)) {
    value.forEach(function (item, idx) { const c = buildTree(item, idx, filter); if (c) { children.appendChild(c); anyChild = true; } });
  } else {
    Object.keys(value).forEach(function (k) { const c = buildTree(value[k], k, filter); if (c) { children.appendChild(c); anyChild = true; } });
  }
  if (filter && !anyChild) return null;
  if (filter && keyName !== undefined && keyName.toLowerCase().indexOf(filter) >= 0) wrap.classList.add('match');
  toggle.addEventListener('click', function () {
    const collapsed = wrap.classList.toggle('collapsed');
    toggle.textContent = collapsed ? '▸' : '▾';
  });
  wrap.appendChild(line); wrap.appendChild(children);
  return wrap;
}
function renderTreeRoot(value, filter) {
  treeRoot.innerHTML = '';
  const node = buildTree(value, undefined, filter);
  if (!node) { treeRoot.innerHTML = '<div class="tv-meta">无匹配节点</div>'; return; }
  treeRoot.appendChild(node);
  const nodes = node.querySelectorAll('.tree-node');
  // R29：硬上限，避免超大 JSON 一次挂载过多 DOM 节点
  const hardCap = Math.min(nodes.length, MAX_TREE_NODES);
  for (let i = hardCap; i < nodes.length; i++) nodes[i].style.display = 'none';
  if (nodes.length > MAX_TREE_NODES) {
    const tip = document.createElement('div');
    tip.className = 'tv-meta';
    tip.textContent = '⚠ 节点数超过上限 ' + MAX_TREE_NODES + '，已截断显示；可用搜索缩小范围。';
    treeRoot.appendChild(tip);
    return;
  }
  if (nodes.length > treeVisibleLimit) {
    for (let i = treeVisibleLimit; i < nodes.length; i++) nodes[i].style.display = 'none';
    const btn = document.createElement('button');
    btn.className = 'tv-lazy ghost';
    btn.textContent = '继续加载剩余 ' + (nodes.length - treeVisibleLimit) + ' 个节点';
    btn.addEventListener('click', function () { treeVisibleLimit *= 2; renderTreeRoot(value, filter); });
    treeRoot.appendChild(btn);
  }
}
$('treeExpand').addEventListener('click', function () {
  treeRoot.querySelectorAll('.tree-node.collapsed').forEach(function (n) {
    n.classList.remove('collapsed'); n.querySelector('.tv-toggle').textContent = '▾';
  });
});
$('treeCollapse').addEventListener('click', function () {
  treeRoot.querySelectorAll('.tree-node').forEach(function (n) {
    if (n.querySelector('.tv-children')) { n.classList.add('collapsed'); n.querySelector('.tv-toggle').textContent = '▸'; }
  });
});

/* 按钮：格式化 / 压缩 / 校验 / 统计 / 转换 */
$('btnFormat').addEventListener('click', function () {
  renderRiskNotice(input.value);   // 文本级扫描，不依赖解析成功
  const indent = $('indent').value;
  const sortKeys = $('sortKeys').checked;
  const r = formatJSON(input.value, indent, sortKeys);
  if (!r.ok) { showError('JSON 非法，无法格式化', r.error); pushFormatHistory('format', false); return; }
  let text = r.text;
  if ($('escapeUnicode').checked) text = escapeNonAscii(text);
  showFormatted(text, r.value, '✓ 格式化结果 · ' + text.length + ' 字符' + (sortKeys ? '（已排序）' : ''));
  pushFormatHistory('format', true);
});

$('btnMinify').addEventListener('click', function () {
  const r = formatJSON(input.value, '', false);
  if (!r.ok) { showError('JSON 非法，无法压缩', r.error); pushFormatHistory('minify', false); return; }
  let text = r.text;
  if ($('escapeUnicode').checked) text = escapeNonAscii(text);
  showFormatted(text, r.value, '✓ 压缩结果 · ' + text.length + ' 字符');
  pushFormatHistory('minify', true);
});

$('btnValidate').addEventListener('click', function () {
  renderRiskNotice(input.value);   // 文本级扫描，不依赖解析成功
  const p = nativeParse(input.value);
  if (p.error) { showError('JSON 非法', p.error); pushFormatHistory('validate', false); return; }
  clearInputMark();
  statusEl.className = 'status';
  const bytes = new Blob([input.value]).size;
  setResultTag('✓ 合法 JSON' + (isLooseMode() ? '（宽松模式）' : '') + ' · ' + input.value.length + ' 字符', 'ok');
  meta.textContent = bytes + ' 字节';
  pushFormatHistory('validate', true);
});

$('btnStats').addEventListener('click', function () {
  const p = nativeParse(input.value);
  if (p.error) { showError('JSON 非法，无法统计', p.error); pushFormatHistory('stats', false); return; }
  clearInputMark();
  const s = collectStats(p.value);
  setResultTag('✓ 结构统计', 'ok');
  meta.textContent = '';
  statusEl.className = 'status ok show';
  statusEl.innerHTML = renderStats(s);
  errorLine = null; updateGutter();
  pushFormatHistory('stats', true);
});

$('btnYaml').addEventListener('click', function () {
  const p = nativeParse(input.value);
  if (p.error) { showError('JSON 非法，无法转换', p.error); pushFormatHistory('yaml', false); return; }
  const text = jsonToYaml(p.value);
  showRaw(text, '✓ YAML 输出 · ' + text.length + ' 字符', 'yaml');
  pushFormatHistory('yaml', true);
});

$('btnCsv').addEventListener('click', function () {
  const p = nativeParse(input.value);
  if (p.error) { showError('JSON 非法，无法转换', p.error); pushFormatHistory('csv', false); return; }
  const r = jsonToCsv(p.value);
  if (!r.ok) {
    statusEl.className = 'status warn show';
    statusEl.textContent = '⚠ ' + r.msg;
    setResultTag('⚠ 转换失败', 'warn');
    meta.textContent = '';
    pushFormatHistory('csv', false);
    return;
  }
  showRaw(r.text, '✓ CSV 输出 · ' + r.text.length + ' 字符', 'csv');
  pushFormatHistory('csv', true);
});

$('btnFromYaml').addEventListener('click', function () {
  const unsupported = detectUnsupportedYaml(input.value);
  if (unsupported.length) showNotice('⚠ 当前 YAML 子集暂不支持：' + unsupported.slice(0, 3).map(escapeHtml).join('、') + '。若解析结果不符预期，请先展开这些语法后重试。');
  let val;
  try { val = yamlParse(input.value); }
  catch (e) {
    statusEl.className = 'status err show';
    statusEl.textContent = '✗ YAML 解析失败：' + e.message;
    setResultTag('✗ 解析失败', 'err');
    meta.textContent = '';
    pushFormatHistory('fromYaml', false);
    return;
  }
  const text = JSON.stringify(val, null, 2);
  showFormatted(text, val, '✓ YAML → JSON · ' + text.length + ' 字符');
  pushFormatHistory('fromYaml', true);
});

$('btnFromCsv').addEventListener('click', function () {
  const r = csvToJson(input.value);
  if (!r.ok) {
    statusEl.className = 'status warn show';
    statusEl.textContent = '⚠ ' + r.msg;
    setResultTag('⚠ 解析失败', 'warn');
    meta.textContent = '';
    pushFormatHistory('fromCsv', false);
    return;
  }
  const text = JSON.stringify(r.value, null, 2);
  showFormatted(text, r.value, '✓ CSV → JSON · ' + text.length + ' 字符');
  pushFormatHistory('fromCsv', true);
});

$('btnClear').addEventListener('click', function () {
  input.value = '';
  if (compareMode) {
    inputA.value = ''; inputB.value = '';
    try { localStorage.removeItem('jtk_inputB'); } catch (e) {}
    showEditState();
  }
  // 清空时一并清除错误红底高亮覆盖层与残留输出，避免标记残留
  clearInputMark();
  clearMark(errA); clearMark(errB);
  output.textContent = '';
  errView.style.display = 'none';
  statusEl.className = 'status'; statusEl.textContent = '';
  hideGet();
  currentText = ''; currentValue = null; treeRoot.innerHTML = '';
  meta.textContent = '等待操作';
  setResultTag('', '');
  errorLine = null; updateGutter();
  try { localStorage.removeItem('jtk_input'); } catch (e) {}
});

/* 路径取值（含解码提示） */
