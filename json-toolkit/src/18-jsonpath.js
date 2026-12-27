/* ---------------- JSONPath 引擎（导航子集 + 过滤，纯 JS 自实现，安全无 eval） ---------------- */
function jsonPathQuery(value, expr) {
  try {
    const subs = splitTopLevel(expr, ',');
    let out = [];
    for (const sub of subs) {
      const segs = parseJsonPath(sub);
      out = out.concat(evalJsonPath(value, segs));
    }
    return { ok: true, values: out };
  } catch (e) {
    return { ok: false, msg: e.message };
  }
}
/* 按顶层逗号（括号/引号外）切分为多个 JSONPath 子表达式，实现路径并集 */
function splitTopLevel(s, sep) {
  const res = []; let depth = 0, inq = false, q = '', cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inq) { if (c === q && s[i - 1] !== '\\') inq = false; cur += c; continue; }
    if (c === "'" || c === '"') { inq = true; q = c; cur += c; continue; }
    if (c === '[' || c === '(') depth++;
    else if (c === ']' || c === ')') depth--;
    if (c === sep && depth === 0) { res.push(cur); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) res.push(cur);
  return res;
}

function parseJsonPath(expr) {
  let i = 0;
  const n = expr.length;
  function err(m) { throw new Error('JSONPath 语法错误：' + m + '（位置 ' + i + '）'); }
  function skipWs() { while (i < n && /\s/.test(expr[i])) i++; }
  function isNameStart(c) { return c !== undefined && /[A-Za-z_$]/.test(c); }
  function readName() { let s = ''; while (i < n && /[A-Za-z0-9_$]/.test(expr[i])) { s += expr[i]; i++; } return s; }
  function expectClose() { skipWs(); if (expr[i] !== ']') err('缺少 ]'); i++; }

  function parseQuotedKeys(q) {
    i++; // 跳过开头的引号
    const names = [];
    while (i < n) {
      let s = '';
      while (i < n && expr[i] !== q) { s += expr[i]; i++; }
      i++; // 跳过结尾引号
      names.push(s);
      skipWs();
      if (expr[i] === ',') { i++; skipWs(); if (expr[i] !== q) err('联合键名应为字符串'); continue; }
      break;
    }
    expectClose();
    if (names.length === 1) return { type: 'child', key: names[0] };
    return { type: 'union', items: names.map(function (k) { return { kind: 'key', key: k }; }) };
  }

  function parseBracket() {
    i++; // 跳过 [
    skipWs();
    const c = expr[i];
    if (c === '?') return parseFilterSeg();
    if (c === '*') { i++; expectClose(); return { type: 'wildcard' }; }
    if (c === "'" || c === '"') return parseQuotedKeys(c);
    const start = i;
    let end = i, depth = 0, inq = false, q = '', closed = false;
    while (i < n) {
      const ch = expr[i];
      if (inq) { if (ch === q && expr[i - 1] !== '\\') inq = false; i++; continue; }
      if (ch === "'" || ch === '"') { inq = true; q = ch; i++; continue; }
      if (ch === '[') { depth++; i++; continue; }
      if (ch === ']') { if (depth === 0) { end = i; closed = true; break; } depth--; i++; continue; }
      i++;
    }
    if (!closed) err('缺少 ]');
    const content = expr.slice(start, end);
    i = end + 1; // 消费 ]
    if (content.trim() === '') err('括号内不能为空');
    const parts = content.split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x !== ''; });
    const items = [];
    for (const part of parts) {
      if (part.indexOf(':') >= 0) {
        const ab = part.split(':');
        const a = ab[0].trim() === '' ? null : parseInt(ab[0].trim(), 10);
        const b = ab[1].trim() === '' ? null : parseInt(ab[1].trim(), 10);
        items.push({ kind: 'slice', start: a, end: b });
      } else {
        const num = parseInt(part, 10);
        if (isNaN(num)) err('下标不是整数：' + part);
        items.push({ kind: 'index', idx: num });
      }
    }
    if (items.length === 1 && items[0].kind === 'slice') return { type: 'slice', start: items[0].start, end: items[0].end };
    if (items.length === 1) return { type: 'index', idx: items[0].idx };
    return { type: 'union', items: items };
  }

  function parseFilterSeg() {
    i++; // 跳过 ?
    skipWs();
    if (expr[i] !== '(') err('过滤器应以 ( 开始');
    i++;
    const pred = parseOr();
    skipWs();
    if (expr[i] !== ')') err('过滤器缺少 )');
    i++;
    expectClose();
    return { type: 'filter', pred: pred };
  }
  function peekOp() {
    const two = expr.substr(i, 2);
    if (two === '>=' || two === '<=' || two === '==' || two === '!=') return two;
    if (expr[i] === '>' || expr[i] === '<') return expr[i];
    return null;
  }
  function parseLiteral() {
    skipWs();
    const c = expr[i];
    if (c === "'" || c === '"') {
      const q = c; i++;
      let s = '';
      while (i < n && expr[i] !== q) { if (expr[i] === '\\' && i + 1 < n) { s += expr[i + 1]; i += 2; continue; } s += expr[i]; i++; }
      i++; return s;
    }
    if (/[0-9]/.test(c) || (c === '-' && /[0-9]/.test(expr[i + 1]))) {
      let s = ''; while (i < n && /[0-9.]/.test(expr[i])) { s += expr[i]; i++; }
      return parseFloat(s);
    }
    if (expr.substr(i, 4) === 'true') { i += 4; return true; }
    if (expr.substr(i, 5) === 'false') { i += 5; return false; }
    if (expr.substr(i, 4) === 'null') { i += 4; return null; }
    err('无法解析的字面量：' + expr.substr(i, 12));
  }
  function parsePath() {
    skipWs();
    if (expr[i] !== '@') err('过滤器路径应以 @ 开头');
    i++;
    const steps = [];
    while (i < n) {
      const c = expr[i];
      if (c === '.') {
        i++;
        let s = '';
        while (i < n && /[A-Za-z0-9_$]/.test(expr[i])) { s += expr[i]; i++; }
        if (s === '') {
          if (expr[i] === '[') {
            i++; skipWs();
            if (expr[i] !== "'" && expr[i] !== '"') err('下标或键名格式错误');
            const q = expr[i]; i++; let nm = '';
            while (i < n && expr[i] !== q) { nm += expr[i]; i++; }
            i++; skipWs(); if (expr[i] !== ']') err('缺少 ]'); i++;
            steps.push({ type: 'key', key: nm }); continue;
          }
          err('属性名不能为空');
        }
        if (s === 'length' && expr[i] === '(') { i++; skipWs(); if (expr[i] !== ')') err('length() 不接受参数'); i++; steps.push({ type: 'len' }); }
        else steps.push({ type: 'key', key: s });
      } else if (c === '[') {
        i++; skipWs();
        if (expr[i] === "'" || expr[i] === '"') {
          const q = expr[i]; i++; let nm = '';
          while (i < n && expr[i] !== q) { nm += expr[i]; i++; }
          i++; skipWs(); if (expr[i] !== ']') err('缺少 ]'); i++;
          steps.push({ type: 'key', key: nm });
        } else {
          let num = ''; while (i < n && /[0-9-]/.test(expr[i])) { num += expr[i]; i++; }
          skipWs(); if (expr[i] !== ']') err('缺少 ]'); i++;
          const nn = parseInt(num, 10); if (isNaN(nn)) err('下标不是整数');
          steps.push({ type: 'index', idx: nn });
        }
      } else break;
    }
    return steps;
  }
  function parseComparison() {
    const path = parsePath();
    skipWs();
    const op = peekOp();
    if (!op) return { type: 'cmp', path: path, op: null };
    i += op.length;
    const lit = parseLiteral();
    return { type: 'cmp', path: path, op: op, literal: lit };
  }
  function parsePrimary() {
    skipWs();
    if (expr[i] === '(') { i++; const p = parseOr(); skipWs(); if (expr[i] !== ')') err('表达式缺少 )'); i++; return p; }
    return parseComparison();
  }
  function parseUnary() {
    skipWs();
    if (expr[i] === '!') { i++; return { type: 'not', expr: parseUnary() }; }
    return parsePrimary();
  }
  function parseAnd() {
    let left = parseUnary(); skipWs();
    while (expr[i] === '&' && expr[i + 1] === '&') { i += 2; const right = parseUnary(); left = { type: 'and', left: left, right: right }; skipWs(); }
    return left;
  }
  function parseOr() {
    let left = parseAnd(); skipWs();
    while (expr[i] === '|' && expr[i + 1] === '|') { i += 2; const right = parseAnd(); left = { type: 'or', left: left, right: right }; skipWs(); }
    return left;
  }

  // 主解析
  if (expr[i] !== '$') err('必须以 $ 开头表示根节点');
  i++;
  const segs = [];
  while (i < n) {
    const c = expr[i];
    if (c === '.') {
      if (expr[i + 1] === '.') {
        i += 2; skipWs();
        if (expr[i] === '[') { segs.push({ type: 'recursive' }); }
        else if (expr[i] === "'" || expr[i] === '"') { const seg = parseQuotedKeys(expr[i]); segs.push({ type: 'recursive' }); segs.push(seg); }
        else { const name = readName(); segs.push({ type: 'recursive' }); if (name !== '') segs.push({ type: 'child', key: name }); }
      } else {
        i++; skipWs();
        if (expr[i] === '*') { i++; segs.push({ type: 'wildcard' }); }
        else { const name = readName(); if (name === '') err('属性名不能为空'); segs.push({ type: 'child', key: name }); }
      }
    } else if (c === '[') {
      segs.push(parseBracket());
    } else if (/\s/.test(c)) {
      i++;
    } else {
      err('非预期字符：“' + c + '”');
    }
  }
  return segs;
}

function evalPathAt(node, steps) {
  let cur = node;
  for (const st of steps) {
    if (st.type === 'len') { if (!Array.isArray(cur)) return { exists: false }; return { exists: true, value: cur.length }; }
    if (cur === null || typeof cur !== 'object') return { exists: false };
    if (st.type === 'key') { if (!(st.key in cur)) return { exists: false }; cur = cur[st.key]; }
    else { if (!Array.isArray(cur)) return { exists: false }; const j = st.idx < 0 ? cur.length + st.idx : st.idx; if (j < 0 || j >= cur.length) return { exists: false }; cur = cur[j]; }
  }
  return { exists: true, value: cur };
}

function jpCompare(a, op, b) {
  switch (op) {
    case '==': return a == b;
    case '!=': return a != b;
    case '>': return (typeof a === 'number' && typeof b === 'number') ? a > b : String(a) > String(b);
    case '<': return (typeof a === 'number' && typeof b === 'number') ? a < b : String(a) < String(b);
    case '>=': return (typeof a === 'number' && typeof b === 'number') ? a >= b : String(a) >= String(b);
    case '<=': return (typeof a === 'number' && typeof b === 'number') ? a <= b : String(a) <= String(b);
  }
  return false;
}

function evalPredicate(node, pred) {
  switch (pred.type) {
    case 'or': return evalPredicate(node, pred.left) || evalPredicate(node, pred.right);
    case 'and': return evalPredicate(node, pred.left) && evalPredicate(node, pred.right);
    case 'not': return !evalPredicate(node, pred.expr);
    case 'cmp': {
      const v = evalPathAt(node, pred.path);
      if (!pred.op) return !!(v.exists && v.value); // 存在且为真
      if (!v.exists) return false;
      return jpCompare(v.value, pred.op, pred.literal);
    }
  }
  return false;
}

function collectDescendants(node, out) {
  if (node === null || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(function (x) { out.push(x); collectDescendants(x, out); }); }
  else { Object.keys(node).forEach(function (k) { const v = node[k]; out.push(v); collectDescendants(v, out); }); }
}

function applySegment(nodes, seg) {
  const out = [];
  for (const node of nodes) {
    switch (seg.type) {
      case 'child':
        if (node && typeof node === 'object' && !Array.isArray(node) && (seg.key in node)) out.push(node[seg.key]);
        break;
      case 'index':
        if (Array.isArray(node)) { const j = seg.idx < 0 ? node.length + seg.idx : seg.idx; if (j >= 0 && j < node.length) out.push(node[j]); }
        break;
      case 'slice':
        if (Array.isArray(node)) {
          const s = seg.start == null ? 0 : (seg.start < 0 ? node.length + seg.start : seg.start);
          const e = seg.end == null ? node.length : (seg.end < 0 ? node.length + seg.end : seg.end);
          for (let k = s; k < e && k < node.length; k++) if (k >= 0) out.push(node[k]);
        }
        break;
      case 'wildcard':
        if (node && typeof node === 'object') { if (Array.isArray(node)) node.forEach(function (x) { out.push(x); }); else Object.keys(node).forEach(function (k) { out.push(node[k]); }); }
        break;
      case 'recursive':
        collectDescendants(node, out);
        break;
      case 'union':
        if (node && typeof node === 'object') {
          seg.items.forEach(function (it) {
            if (it.kind === 'index') { if (Array.isArray(node)) { const j = it.idx < 0 ? node.length + it.idx : it.idx; if (j >= 0 && j < node.length) out.push(node[j]); } }
            else if (it.kind === 'key') { if (!Array.isArray(node) && (it.key in node)) out.push(node[it.key]); }
            else if (it.kind === 'slice') { if (Array.isArray(node)) { const s = it.start == null ? 0 : it.start; const e = it.end == null ? node.length : it.end; for (let k = s; k < e && k < node.length; k++) if (k >= 0) out.push(node[k]); } }
          });
        }
        break;
      case 'filter':
        if (Array.isArray(node)) node.forEach(function (x) { if (evalPredicate(x, seg.pred)) out.push(x); });
        else if (node && typeof node === 'object') { if (evalPredicate(node, seg.pred)) out.push(node); }
        break;
    }
  }
  return out;
}

function evalJsonPath(root, segs) {
  let nodes = [root];
  for (const seg of segs) nodes = applySegment(nodes, seg);
  return nodes;
}

