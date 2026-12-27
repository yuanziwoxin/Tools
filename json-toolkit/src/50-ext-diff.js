/* ==================== 新增功能（P0/P1） ==================== */
const diffSummary = $('diffSummary');
const searchMark = $('searchMark');
let lastCmpA = null, lastCmpB = null;
let allSearchMarks = [], searchCur = -1;
let lastSchema = '';
const SENSITIVE_KEY_RE = /(pass(word|wd)?|pwd|token|secret|api[_-]?key|authorization|cookie|session|mobile|phone|email|id[_-]?card|身份证)/i;
const SENSITIVE_SHORT_KEYS = ['auth', 'sign', 'signature', 'tel', 'mail', 'salt'];

/* ---- 对比：规范化（递归排序键） ---- */
function canonicalize(v) {
  if (Array.isArray(v)) return v.map(canonicalize);
  if (v && typeof v === 'object') {
    const o = {};
    Object.keys(v).sort().forEach(function (k) { o[k] = canonicalize(v[k]); });
    return o;
  }
  return v;
}
/* ---- 结构化差异摘要 ---- */
function structuralDiff(a, b) {
  const removed = [], added = [], changed = [];
  function join(pa) { return pa.length ? pa.join('.') : '(root)'; }
  function walk(a, b, pa) {
    const ap = a !== null && typeof a === 'object';
    const bp = b !== null && typeof b === 'object';
    if (Array.isArray(a) !== Array.isArray(b) || (ap !== bp)) { changed.push(join(pa)); return; }
    if (Array.isArray(a)) {
      const n = Math.max(a.length, b.length);
      for (let i = 0; i < n; i++) {
        if (i >= a.length) added.push(join(pa) + '[' + i + ']');
        else if (i >= b.length) removed.push(join(pa) + '[' + i + ']');
        else walk(a[i], b[i], pa.concat('[' + i + ']'));
      }
      return;
    }
    if (ap) {
      const keys = Object.keys(a).concat(Object.keys(b));
      const seen = {};
      keys.forEach(function (k) {
        if (seen[k]) return; seen[k] = 1;
        const np = pa.concat(k);
        if (!(k in a)) added.push(join(np));
        else if (!(k in b)) removed.push(join(np));
        else walk(a[k], b[k], np);
      });
      return;
    }
    if (a !== b) changed.push(join(pa));
  }
  walk(a, b, []);
  return { added: added, removed: removed, changed: changed };
}
function renderDiffSummary(sd) {
  const code = function (arr, side, base) {
    return arr.map(function (p, i) {
      const extra = (base + i) >= 25 ? ' ds-extra' : '';
      return '<code class="ds-path' + extra + '" data-path="' + escapeAttr(p) + '" data-side="' + side + '">' + escapeHtml(p) + '</code>';
    }).join('、');
  };
  if (!sd.added.length && !sd.removed.length && !sd.changed.length) {
    diffSummary.innerHTML = '<div class="ds-title">✓ 两份数据在结构上完全一致（忽略键顺序时顺序不计入差异）。</div>';
  } else {
    let h = '<div class="ds-title">结构化差异摘要（点击路径可跳转）</div>';
    if (sd.removed.length) h += '<div class="ds-a">仅 A 有（' + sd.removed.length + '）：' + code(sd.removed, 'a', 0) + '</div>';
    if (sd.added.length) h += '<div class="ds-b">仅 B 有（' + sd.added.length + '）：' + code(sd.added, 'b', sd.removed.length) + '</div>';
    if (sd.changed.length) h += '<div class="ds-c">值不同（' + sd.changed.length + '）：' + code(sd.changed, 'b', sd.removed.length + sd.added.length) + '</div>';
    const total = sd.removed.length + sd.added.length + sd.changed.length;
    if (total > 25) h += '<button class="ds-expand" id="dsExpand">展开全部 ' + total + ' 条 ▾</button>';
    diffSummary.innerHTML = h;
  }
  diffSummary.classList.remove('expanded');
  diffSummary.style.display = 'block';
}
// 由格式化后的 JSON 文本行构建 路径 -> 行号 映射，供结构化摘要点击跳转
function pathFromStack(stack) {
  let s = '';
  for (let i = 0; i < stack.length; i++) {
    const e = stack[i];
    if (!e) continue;
    if (e.kind === 'k') s += (s ? '.' : '') + e.name;
    else s += '[' + e.idx + ']';
  }
  return s;
}
function buildPathMap(lines) {
  const stack = [], map = {}, arrIdx = {};
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const km = line.match(/^(\s*)"((?:\\.|[^"\\])*)"\s*:\s*(.*)$/);
    const indent = km ? km[1].length : (line.match(/^(\s*)/)[1].length);
    const depth = Math.floor(indent / 2);
    if (km) {
      const key = km[2], val = km[3];
      stack.length = depth; stack[depth] = { kind: 'k', name: key };
      const p = pathFromStack(stack);
      if (!map[p]) map[p] = i + 1; // 1-based，与 diff 行号(data-ln)一致
      if (/^\s*[\[{]/.test(val)) arrIdx[depth + 1] = 0;
    } else {
      const content = line.slice(indent).trim();
      if (i === 0 && (content === '{' || content === '[')) continue; // 根容器开括号，不计入
      if (content === '' || content === '}' || content === ']') continue;
      const isContainer = /^[\[{]/.test(content);
      const idx = arrIdx[depth] || 0;
      stack.length = depth; stack[depth] = { kind: 'a', idx: idx };
      const p = pathFromStack(stack);
      if (!map[p]) map[p] = i + 1;
      if (isContainer) arrIdx[depth + 1] = 0;
      arrIdx[depth] = idx + 1;
    }
  }
  return map;
}
// 点击结构化摘要路径：滚动到对应 diff 行并高亮
function jumpToDiffPath(rawPath, side) {
  const target = side === 'a' ? diffA : diffB;
  const map = side === 'a' ? diffPathMapA : diffPathMapB;
  if (!target || !target.querySelector || !diffShown) return;
  let ln = (rawPath === '(root)') ? 1 : (map ? map[rawPath] : undefined);
  if (ln === undefined) return;
  let el = target.querySelector('.dl[data-ln="' + ln + '"]');
  if (!el && $('onlyDiff').checked) { // 只看差异可能隐藏了目标行，临时关闭以定位
    $('onlyDiff').checked = false; renderCompareDiff();
    el = target.querySelector('.dl[data-ln="' + ln + '"]');
  }
  if (!el) return;
  try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
  el.classList.add('flash');
  setTimeout(function () { el.classList.remove('flash'); }, 1200);
  const back = $('backToSummary');
  if (back) {
    back.classList.add('show');
    clearTimeout(back._timer);
    back._timer = setTimeout(function () { back.classList.remove('show'); }, 6000);
  }
}
diffSummary.addEventListener('click', function (e) {
  const ex = e.target.closest ? e.target.closest('.ds-expand') : null;
  if (ex) {
    const on = diffSummary.classList.toggle('expanded');
    ex.textContent = on ? '收起 ▲' : '展开全部 ▾';
    return;
  }
  const c = e.target.closest ? e.target.closest('.ds-path') : null;
  if (!c) return;
  jumpToDiffPath(c.getAttribute('data-path'), c.getAttribute('data-side') || 'b');
});
