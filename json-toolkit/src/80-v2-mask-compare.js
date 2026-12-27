/* ---------- R05：脱敏配置面板 ---------- */
$('redactClose').addEventListener('click', function () { $('redactPanel').style.display = 'none'; });
$('redactPanel').addEventListener('click', function (e) { if (e.target === this) this.style.display = 'none'; });
$('btnRedactApply').addEventListener('click', function () {
  $('redactPanel').style.display = 'none';
  $('btnRedact').click();
  persistOpts();
});

/* ---------- R12：对比操作链 ---------- */
function parseIgnorePaths(s) {
  return String(s || '').split(/[,，\s]+/).map(function (x) { return x.trim(); }).filter(Boolean);
}
function omitPaths(value, list) {
  if (!list.length) return value;
  function clone(v) {
    if (Array.isArray(v)) return v.map(clone);
    if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach(function (k) { o[k] = clone(v[k]); }); return o; }
    return v;
  }
  const out = clone(value);
  list.forEach(function (p) {
    const parts = p.replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean);
    if (!parts.length) return;
    let cur = out;
    for (let i = 0; i < parts.length - 1; i++) { if (cur == null) return; cur = cur[parts[i]]; }
    const last = parts[parts.length - 1];
    if (cur && typeof cur === 'object') {
      if (Array.isArray(cur) && /^\d+$/.test(last)) cur.splice(parseInt(last, 10), 1);
      else delete cur[last];
    }
  });
  return out;
}
function swapAB() {
  const t = inputA.value; inputA.value = inputB.value; inputB.value = t;
  if (diffShown) $('btnDiffRun').click();
}
$('btnSwapAB').addEventListener('click', swapAB);
let autoCmpTimer = null;
function scheduleAutoCmp() {
  if (!$('autoCmp').checked || !diffShown) return;
  clearTimeout(autoCmpTimer);
  autoCmpTimer = setTimeout(function () { $('btnDiffRun').click(); }, 600);
}
inputA.addEventListener('input', scheduleAutoCmp);
inputB.addEventListener('input', scheduleAutoCmp);

