/* ---- 选项持久化 ---- */
const OPT_IDS = ['indent', 'sortKeys', 'escapeUnicode', 'looseMode', 'autoFormat', 'preciseNums',
  'wrapOut', 'fontSize', 'layoutMode', 'maxOut', 'searchRegex', 'searchCase', 'searchWhole',
  'cmpSearchRegex', 'ignoreOrder', 'onlyDiff', 'syncScroll', 'autoCmp', 'ignorePaths',
  'redactKeys', 'redactMask', 'redactByValue', 'histFilter', 'histMax', 'foldLevel'];
function readOpt(id) {
  const el = $(id); if (!el) return null;
  return el.type === 'checkbox' ? el.checked : el.value;
}
function writeOpt(id, v) {
  const el = $(id); if (!el || v == null) return;
  if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
}
function persistOpts() {
  const o = {};
  OPT_IDS.forEach(function (id) { const v = readOpt(id); if (v !== null) o[id] = v; });
  lsSet('jtk_opts', JSON.stringify(o));
  applyViewOpts();
}
function loadOpts() {
  try {
    const o = JSON.parse(lsGet('jtk_opts') || '{}');
    if (o.loose != null && o.looseMode == null) o.looseMode = o.loose; // 兼容 v1 键名
    OPT_IDS.forEach(function (id) { if (o[id] != null) writeOpt(id, o[id]); });
    ['indent', 'sortKeys', 'escapeUnicode', 'autoFormat'].forEach(function (id) { if (o[id] != null) writeOpt(id, o[id]); });
  } catch (e) {}
  applyViewOpts();
}

