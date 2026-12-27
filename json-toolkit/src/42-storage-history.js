const _memStore = {};
let storageDegraded = false;
function isStorageDegraded() { return storageDegraded; }
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return (k in _memStore) ? _memStore[k] : null; } }
function lsSet(k, v) {
  try { localStorage.setItem(k, v); return true; }
  catch (e) { _memStore[k] = v; storageDegraded = true; return false; }
}
function lsRemove(k) { try { localStorage.removeItem(k); } catch (e) { delete _memStore[k]; } }

const HIST_KEY = 'jtk_history';
let HIST_MAX = LIMITS.HIST_MAX;   // 可在历史面板调整
function loadHistory() {
  try { const r = lsGet(HIST_KEY); const a = JSON.parse(r); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function saveHistory(list) {
  lsSet(HIST_KEY, JSON.stringify(list));
}
function curOpts() {
  return { indent: $('indent').value, sortKeys: $('sortKeys').checked, escapeUnicode: $('escapeUnicode').checked, loose: $('looseMode').checked };
}
function makeId() { return 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function addHistory(rec) {
  // 单条过大（>1MB）时跳过，避免撑爆 localStorage
  if ((rec.input || '').length + (rec.inputB || '').length > 1000000) return;
  const list = loadHistory();
  const idx = list.findIndex(function (r) {
    return r.mode === rec.mode && r.op === rec.op && r.input === rec.input &&
      (r.inputB || '') === (rec.inputB || '') &&
      JSON.stringify(r.opts || {}) === JSON.stringify(rec.opts || {});
  });
  if (idx >= 0) {
    // 已有相同记录：移到最前并刷新时间（最近使用在前）
    const existing = list.splice(idx, 1)[0];
    existing.ts = rec.ts;
    existing.success = rec.success; // 刷新最近一次结果状态（成功/失败）
    list.unshift(existing);
  } else {
    list.unshift(rec);
    if (list.length > HIST_MAX) list.length = HIST_MAX;
  }
  saveHistory(list);
  renderHistoryList();
}
function pushFormatHistory(op, success) {
  const inp = input.value;
  if (!inp.trim()) return;
  addHistory({ id: makeId(), ts: Date.now(), mode: 'format', op: op, input: inp, opts: curOpts(), success: !!success });
}
function pushCompareHistory(aTxt, bTxt, success) {
  if (!aTxt.trim() && !bTxt.trim()) return;
  addHistory({ id: makeId(), ts: Date.now(), mode: 'compare', op: 'diff', input: aTxt, inputB: bTxt, opts: { loose: $('looseMode').checked }, success: !!success });
}
function relTime(ts) {
  const t = (typeof ts === 'number' && isFinite(ts)) ? ts : Date.now();
  const d = Date.now() - t;
  if (d < 60000) return '刚刚';
  if (d < 3600000) return Math.floor(d / 60000) + ' 分钟前';
  if (d < 86400000) return Math.floor(d / 3600000) + ' 小时前';
  if (d < 86400000 * 7) return Math.floor(d / 86400000) + ' 天前';
  const dt = new Date(t); const p = function (n) { return (n < 10 ? '0' : '') + n; };
  return (dt.getMonth() + 1) + '-' + p(dt.getDate()) + ' ' + p(dt.getHours()) + ':' + p(dt.getMinutes());
}
function opLabel(op) {
  const m = { format: '格式化', minify: '压缩', validate: '校验', stats: '统计', yaml: '转 YAML', csv: '转 CSV', fromYaml: '解析 YAML', fromCsv: '解析 CSV', diff: '对比', topatch: '生成 Patch', toxml: '转 XML', fromxml: '解析 XML' };
  return m[op] || op;
}
function snippetOf(rec) {
  const firstLine = function (s) {
    const lines = String(s == null ? '' : s).split('\n');
    for (const l of lines) {
      const t = l.trim();
      if (t && t !== '{' && t !== '[' && t !== '}' && t !== ']') return t.length > 46 ? t.slice(0, 46) + '…' : t;
    }
    const f = lines.find(function (x) { return x.trim(); }) || '';
    return f.length > 46 ? f.slice(0, 46) + '…' : f;
  };
  if (rec.mode === 'compare') {
    const a = firstLine(rec.input), b = firstLine(rec.inputB);
    return a + '  ↔  ' + b;
  }
  return firstLine(rec.input);
}
function renderHistoryList() {
  const list = loadHistory();
  const el = $('histList');
  const q = ($('histSearch') ? $('histSearch').value : '').trim().toLowerCase();
  const f = $('histFilter') ? $('histFilter').value : 'all';
  let filtered = list.filter(function (rec) {
    const ok = rec.success !== false;
    if (f === 'ok' && !ok) return false;
    if (f === 'fail' && ok) return false;
    if (f === 'compare' && rec.mode !== 'compare') return false;
    if (f === 'fmt' && rec.mode === 'compare') return false;
    if (!q) return true;
    const hay = (opLabel(rec.op) + ' ' + (rec.op || '') + ' ' + snippetOf(rec) + ' ' + (ok ? '成功' : '失败')).toLowerCase();
    return hay.indexOf(q) >= 0;
  });
  filtered = filtered.slice().sort(function (a, b) { return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0); });
  if ($('histCount')) $('histCount').textContent = '共 ' + list.length + ' 条，显示 ' + filtered.length + ' 条';
  applyA11y();
  if (!filtered.length) {
    el.innerHTML = '<div class="hist-empty">' + (q || f !== 'all' ? '没有匹配的历史记录。' : '暂无历史记录。进行格式化或对比操作后，这里会保留最近 ' + HIST_MAX + ' 条记录，点击即可恢复。') + '</div>';
    return;
  }
  let html = '';
  for (const rec of filtered) {
    const badge = rec.mode === 'compare' ? '<span class="hist-badge cmp">对比</span>' : '<span class="hist-badge fmt">格式化</span>';
    const ok = rec.success !== false;
    const stCls = ok ? 'ok' : 'err';
    const stTxt = ok ? '成功' : '失败';
    html += '<div class="hist-item' + (rec.pinned ? ' pinned' : '') + '" data-id="' + escapeAttr(rec.id) + '">'
      + '<div class="hist-row1">' + badge + '<span class="hist-title">' + escapeHtml(opLabel(rec.op)) + '</span></div>'
      + '<div class="hist-snip">' + escapeHtml(snippetOf(rec)) + '</div>'
      + '<div class="hist-meta">' + relTime(rec.ts) + '</div>'
      + '<div class="hist-right"><span class="hist-status ' + stCls + '">' + stTxt + '</span>'
      + '<button class="hist-pin' + (rec.pinned ? ' on' : '') + '" title="置顶/取消置顶" aria-label="置顶或取消置顶该记录" data-id="' + escapeAttr(rec.id) + '">★</button>'
      + '<button class="hist-del" title="删除该记录" aria-label="删除该记录" data-id="' + escapeAttr(rec.id) + '">×</button></div>'
      + '</div>';
  }
  el.innerHTML = html;
}
function restoreHistory(rec) {
  if (!rec) return;
  $('historyPanel').style.display = 'none';
  if (rec.mode === 'compare') {
    if (!compareMode) $('btnDiff').click();
    inputA.value = rec.input || '';
    inputB.value = rec.inputB || '';
    if (rec.opts) $('looseMode').checked = !!rec.opts.loose;
    showEditState();
    $('btnDiffRun').click();
  } else {
    if (compareMode) $('btnDiff').click();
    input.value = rec.input || '';
    if (rec.opts) {
      if (rec.opts.indent != null) $('indent').value = rec.opts.indent;
      $('sortKeys').checked = !!rec.opts.sortKeys;
      $('escapeUnicode').checked = !!rec.opts.escapeUnicode;
      $('looseMode').checked = !!rec.opts.loose;
    }
    const map = { format: 'btnFormat', minify: 'btnMinify', validate: 'btnValidate', stats: 'btnStats', yaml: 'btnYaml', csv: 'btnCsv', fromYaml: 'btnFromYaml', fromCsv: 'btnFromCsv' };
    const id = map[rec.op];
    if (id) $(id).click();
  }
}
$('btnHistory').addEventListener('click', function () { renderHistoryList(); $('historyPanel').style.display = 'flex'; });
$('historyClose').addEventListener('click', function () { $('historyPanel').style.display = 'none'; });
$('historyPanel').addEventListener('click', function (e) { if (e.target === this) this.style.display = 'none'; });
$('histClear').addEventListener('click', function () {
  if (loadHistory().length === 0) return;
  if (window.confirm('确定清空全部历史记录？此操作不可撤销。')) { saveHistory([]); renderHistoryList(); }
});
$('histList').addEventListener('click', function (e) {
  const del = e.target.closest('.hist-del');
  if (del) {
    e.stopPropagation();
    const id = del.getAttribute('data-id');
    saveHistory(loadHistory().filter(function (r) { return r.id !== id; }));
    renderHistoryList();
    return;
  }
  const pin = e.target.closest('.hist-pin');
  if (pin) {
    e.stopPropagation();
    const pid = pin.getAttribute('data-id');
    const arr = loadHistory();
    arr.forEach(function (r) { if (r.id === pid) r.pinned = !r.pinned; });
    saveHistory(arr); renderHistoryList();
    return;
  }
  const item = e.target.closest('.hist-item');
  if (item) {
    const id = item.getAttribute('data-id');
    restoreHistory(loadHistory().find(function (r) { return r.id === id; }));
  }
});

/* 强制两个头部等高（CSS 已设 min-height 基线，此处作兜底保证极端情况对齐） */
function syncHeadHeights() {
  const heads = document.querySelectorAll('.pane-head');
  heads.forEach(function (h) { h.style.height = 'auto'; });
  let max = 0;
  heads.forEach(function (h) { if (h.offsetHeight > max) max = h.offsetHeight; });
  heads.forEach(function (h) { h.style.height = max + 'px'; });
}

