/* ---------------- 宽松模式解析器（JSON5 子集） ---------------- */
function parseJSONLoose(text) {
  let i = 0, line = 1, col = 1;
  const len = text.length;

  function err(msg) {
    const e = new Error(msg);
    e.line = line; e.col = col; e.index = i;
    throw e;
  }
  function skipWs() {
    while (i < len) {
      const c = text[i];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
        if (c === '\n') { line++; col = 1; } else { col++; }
        i++;
      } else if (text.charCodeAt(i) === 0xFEFF) {
        i++;
      } else if (c === '/' && text[i + 1] === '/') {
        i += 2; col += 2;
        while (i < len && text[i] !== '\n') { i++; col++; }
      } else if (c === '/' && text[i + 1] === '*') {
        i += 2; col += 2;
        while (i < len && !(text[i] === '*' && text[i + 1] === '/')) {
          if (text[i] === '\n') { line++; col = 1; } else { col++; }
          i++;
        }
        if (i >= len) err('块注释 /* 未闭合');
        i += 2; col += 2;
      } else break;
    }
  }
  function parseString(quote) {
    i++; col++;
    let out = '';
    while (i < len) {
      const c = text[i];
      if (c === quote) { i++; col++; return out; }
      if (c === '\\') {
        i++; col++;
        if (i >= len) err('字符串中的转义符后缺少字符');
        const e = text[i];
        if (e === quote) { out += quote; }
        else {
          switch (e) {
            case '\\': out += '\\'; break;
            case '/': out += '/'; break;
            case 'b': out += '\b'; break;
            case 'f': out += '\f'; break;
            case 'n': out += '\n'; break;
            case 'r': out += '\r'; break;
            case 't': out += '\t'; break;
            case 'u': {
              if (i + 4 >= len) err('\\u 转义缺少 4 位十六进制');
              const hex = text.substr(i + 1, 4);
              if (!/^[0-9a-fA-F]{4}$/.test(hex)) err('\\u 后不是合法的 4 位十六进制：' + hex);
              out += String.fromCharCode(parseInt(hex, 16));
              i += 4; col += 4;
              break;
            }
            default: err('非法的转义字符：\\' + e);
          }
        }
        i++; col++;
      } else if (c === '\n' || c === '\r') {
        err('字符串未闭合（遇到换行）');
      } else {
        if (c.charCodeAt(0) < 0x20) err('字符串中包含控制字符');
        out += c; i++; col++;
      }
    }
    err('字符串未闭合');
  }
  function parseKey() {
    skipWs();
    const c = text[i];
    if (c === '"') return parseString('"');
    if (c === "'") return parseString("'");
    if (/[A-Za-z_$]/.test(c)) {
      const start = i;
      while (i < len && /[A-Za-z0-9_$]/.test(text[i])) { i++; col++; }
      return text.substring(start, i);
    }
    err('对象键必须是字符串（双引号/单引号）或合法标识符');
  }
  function parseNumber() {
    const start = i;
    let sign = 1;
    if (text[i] === '-') { sign = -1; i++; col++; }
    if (text.substr(i, 8) === 'Infinity') { i += 8; col += 8; return sign * Infinity; }
    if (text.substr(i, 3) === 'NaN') { i += 3; col += 3; return NaN; }
    if (text[i] === '0') { i++; col++; }
    else if (text[i] >= '1' && text[i] <= '9') { while (i < len && /[0-9]/.test(text[i])) { i++; col++; } }
    else err('数字格式错误');
    if (text[i] === '.') {
      i++; col++;
      if (!(text[i] >= '0' && text[i] <= '9')) err('数字格式错误');
      while (i < len && /[0-9]/.test(text[i])) { i++; col++; }
    }
    if (text[i] === 'e' || text[i] === 'E') {
      i++; col++;
      if (text[i] === '+' || text[i] === '-') { i++; col++; }
      if (!(text[i] >= '0' && text[i] <= '9')) err('数字格式错误');
      while (i < len && /[0-9]/.test(text[i])) { i++; col++; }
    }
    const num = Number(text.substring(start, i));
    if (isNaN(num)) err('无法解析的数字：' + text.substring(start, i));
    return num;
  }
  function parseKw(kw, val) {
    if (text.substr(i, kw.length) === kw) { for (let k = 0; k < kw.length; k++) { i++; col++; } return val; }
    return undefined;
  }
  function parseValue() {
    skipWs();
    if (i >= len) err('内容意外结束，期望一个值');
    const c = text[i];
    if (c === '{') return parseObject();
    if (c === '[') return parseArray();
    if (c === '"') return parseString('"');
    if (c === "'") return parseString("'");
    if (c === '-' || (c >= '0' && c <= '9')) return parseNumber();
    if (c === 't') { const v = parseKw('true', true); if (v !== undefined) return v; err('期望 true'); }
    if (c === 'f') { const v = parseKw('false', false); if (v !== undefined) return v; err('期望 false'); }
    if (c === 'n') {
      if (text.substr(i, 4) === 'null') { parseKw('null', null); return null; }
      if (text.substr(i, 3) === 'NaN') { i += 3; col += 3; return NaN; }
      err('期望 null 或 NaN');
    }
    if (c === 'N') { const v = parseNumber(); if (Number.isNaN(v)) return v; err('期望 NaN'); }
    if (c === 'I' || c === 'i') { const v = parseNumber(); if (v === Infinity || v === -Infinity) return v; err('期望 Infinity'); }
    err('非预期的字符：“' + c + '”');
  }
  function parseObject() {
    const obj = {};
    i++; col++;
    skipWs();
    if (text[i] === '}') { i++; col++; return obj; }
    while (true) {
      const key = parseKey();
      skipWs();
      if (text[i] !== ':') err('对象键 “' + key + '” 后缺少冒号');
      i++; col++;
      const value = parseValue();
      obj[key] = value; // 宽松模式允许重复键（后者覆盖）
      skipWs();
      if (text[i] === ',') {
        i++; col++; skipWs();
        if (text[i] === '}' || text[i] === ']') { i++; col++; return obj; }
        continue;
      }
      if (text[i] === '}') { i++; col++; return obj; }
      err('对象中期望逗号或右花括号');
    }
  }
  function parseArray() {
    const arr = [];
    i++; col++;
    skipWs();
    if (text[i] === ']') { i++; col++; return arr; }
    while (true) {
      const value = parseValue();
      arr.push(value);
      skipWs();
      if (text[i] === ',') {
        i++; col++; skipWs();
        if (text[i] === '}' || text[i] === ']') { i++; col++; return arr; }
        continue;
      }
      if (text[i] === ']') { i++; col++; return arr; }
      err('数组中期望逗号或右方括号');
    }
  }

  skipWs();
  if (i >= len) err('空输入，没有可解析的内容');
  const result = parseValue();
  skipWs();
  if (i < len) err('解析完成后仍有多余内容：“' + text.substr(i, 20).replace(/\n/g, '\\n') + '”');
  return result;
}

function isLooseMode() {
  if (typeof document === 'undefined') return false;
  const el = document.getElementById('looseMode');
  return !!(el && el.checked);
}
function currentParserFn() {
  return isLooseMode() ? parseJSONLoose : parseJSON;
}
function nativeParse(text) {
  let src = text;
  if (preciseNumsOn() && typeof text === 'string' && text.length <= 2000000) {
    const risk = scanJsonRisks(text);
    if (risk.bigSpans.length) src = quoteBigNumbers(text, risk.bigSpans);
  }
  try {
    return { value: currentParserFn()(src), error: null };
  } catch (e) {
    return { value: null, error: e };
  }
}

function buildReplacer(sortKeys) {
  if (!sortKeys) return null;
  return function (k, v) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const sorted = {};
      Object.keys(v).sort().forEach(function (key) { sorted[key] = v[key]; });
      return sorted;
    }
    return v;
  };
}
function formatJSON(text, indent, sortKeys) {
  const p = nativeParse(text);
  if (p.error) return { ok: false, error: p.error };
  const indentStr = indent === 'tab' ? '\t' : ' '.repeat(parseInt(indent, 10));
  const replacer = buildReplacer(sortKeys);
  const out = JSON.stringify(p.value, replacer, indentStr);
  return { ok: true, text: out, value: p.value };
}

function escapeNonAscii(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c > 0x7F) out += '\\u' + c.toString(16).padStart(4, '0');
    else out += s[i];
  }
  return out;
}

function collectStats(value) {
  const stats = {
    keys: 0, maxDepth: 0, maxArrayLen: 0,
    types: { object: 0, array: 0, string: 0, number: 0, boolean: 0, null: 0 }
  };
  function walk(v, depth) {
    if (depth > stats.maxDepth) stats.maxDepth = depth;
    if (v === null) { stats.types.null++; return; }
    const t = typeof v;
    if (t === 'object') {
      if (Array.isArray(v)) {
        stats.types.array++;
        if (v.length > stats.maxArrayLen) stats.maxArrayLen = v.length;
        v.forEach(function (item) { walk(item, depth + 1); });
      } else {
        stats.types.object++;
        const ks = Object.keys(v);
        stats.keys += ks.length;
        ks.forEach(function (k) { walk(v[k], depth + 1); });
      }
    } else if (t === 'string') { stats.types.string++; }
    else if (t === 'number') { stats.types.number++; }
    else if (t === 'boolean') { stats.types.boolean++; }
  }
  walk(value, 1);
  return stats;
}

function resolvePath(value, path) {
  const tokens = [];
  let i = 0;
  while (i < path.length) {
    if (path[i] === '.') { i++; continue; }
    if (path[i] === '[') {
      const end = path.indexOf(']', i);
      if (end === -1) return { ok: false, msg: '路径中下标括号未闭合：' + path };
      const idxStr = path.substring(i + 1, end);
      if (!/^\d+$/.test(idxStr)) return { ok: false, msg: '路径下标必须为非负整数，得到：' + idxStr };
      tokens.push({ type: 'index', val: parseInt(idxStr, 10) });
      i = end + 1;
    } else {
      let j = i;
      while (j < path.length && path[j] !== '.' && path[j] !== '[') j++;
      const key = path.substring(i, j);
      if (key.length === 0) return { ok: false, msg: '路径中存在空键名：' + path };
      tokens.push({ type: 'key', val: key });
      i = j;
    }
  }
  if (tokens.length === 0) return { ok: false, msg: '路径为空' };

  let cur = value;
  let acc = '$';
  for (const tk of tokens) {
    if (tk.type === 'index') {
      if (!Array.isArray(cur)) return { ok: false, msg: acc + ' 不是数组，无法用下标 [' + tk.val + '] 访问' };
      if (tk.val >= cur.length) return { ok: false, msg: '下标越界：' + acc + ' 长度为 ' + cur.length + '，无法访问 [' + tk.val + ']；可用下标 0~' + (cur.length - 1) };
      cur = cur[tk.val];
      acc += '[' + tk.val + ']';
    } else {
      if (typeof cur !== 'object' || cur === null || Array.isArray(cur)) return { ok: false, msg: acc + ' 不是对象，无法访问键 “' + tk.val + '”' };
      if (!(tk.val in cur)) {
        const avail = Object.keys(cur);
        return { ok: false, msg: '键 “' + tk.val + '” 不存在于 ' + acc + (avail.length ? '；可用键：' + avail.join(', ') : '（无键）') };
      }
      cur = cur[tk.val];
      acc += '.' + tk.val;
    }
  }
  return { ok: true, value: cur };
}

