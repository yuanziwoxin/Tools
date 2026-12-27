/* ---------------- 严格 JSON 解析器（带行列定位，含重复键检测） ---------------- */
function parseJSON(text) {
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
      } else break;
    }
  }
  function parseString() {
    i++; col++;
    let out = '';
    while (i < len) {
      const c = text[i];
      if (c === '"') { i++; col++; return out; }
      if (c === '\\') {
        i++; col++;
        if (i >= len) err('字符串中的转义符后缺少字符');
        const e = text[i];
        switch (e) {
          case '"': out += '"'; break;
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
        i++; col++;
      } else if (c === '\n' || c === '\r') {
        err('字符串未闭合（遇到换行）');
      } else {
        if (c.charCodeAt(0) < 0x20) err('字符串中包含控制字符 0x' + c.charCodeAt(0).toString(16));
        out += c; i++; col++;
      }
    }
    err('字符串未闭合');
  }
  function parseNumber() {
    const start = i;
    if (text[i] === '-') { i++; col++; }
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
  function parseKeyword(kw, val) {
    if (text.substr(i, kw.length) === kw) {
      for (let k = 0; k < kw.length; k++) { i++; col++; }
      return val;
    }
    return undefined;
  }
  function parseValue() {
    skipWs();
    if (i >= len) err('内容意外结束，期望一个值');
    const c = text[i];
    if (c === '{') return parseObject();
    if (c === '[') return parseArray();
    if (c === '"') return parseString();
    if (c === '-' || (c >= '0' && c <= '9')) return parseNumber();
    if (c === 't') { const v = parseKeyword('true', true); if (v !== undefined) return v; err('期望 true'); }
    if (c === 'f') { const v = parseKeyword('false', false); if (v !== undefined) return v; err('期望 false'); }
    if (c === 'n') { const v = parseKeyword('null', null); if (v !== undefined) return v; err('期望 null'); }
    err('非预期的字符：“' + c + '”');
  }
  function parseObject() {
    const obj = {};
    i++; col++;
    skipWs();
    if (text[i] === '}') { i++; col++; return obj; }
    while (true) {
      skipWs();
      if (text[i] !== '"') err('对象键必须是一个字符串（双引号）');
      const key = parseString();
      if (Object.prototype.hasOwnProperty.call(obj, key)) err('对象中存在重复的键名：“' + key + '”');
      skipWs();
      if (text[i] !== ':') err('对象键 “' + key + '” 后缺少冒号');
      i++; col++;
      const value = parseValue();
      obj[key] = value;
      skipWs();
      if (text[i] === ',') { i++; col++; continue; }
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
      if (text[i] === ',') { i++; col++; continue; }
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

