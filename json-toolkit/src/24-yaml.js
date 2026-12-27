/* ---------------- JSON → YAML ---------------- */
function yamlScalar(v) {
  if (v === null) return 'null';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') {
    if (v === '') return '""';
    if (/^[\s]/.test(v) || /[\s]$/.test(v)) return JSON.stringify(v);
    if (/[\n\r]/.test(v) || /[:#\-?\[\]{}&*!|>'"%@`,]/.test(v) || /^(true|false|null|yes|no|~)$/i.test(v) || /^-?\d/.test(v) || /^[\[{]/.test(v)) return JSON.stringify(v);
    return v;
  }
  return JSON.stringify(v);
}
function jsonToYaml(value, indent) {
  indent = indent || 0;
  const pad = '  '.repeat(indent);
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return value.map(function (item) {
      if (item !== null && typeof item === 'object') {
        const s = jsonToYaml(item, indent + 1);
        return pad + '- ' + (s.indexOf(pad + '  ') === 0 ? s.slice((indent + 1) * 2) : s);
      }
      return pad + '- ' + yamlScalar(item);
    }).join('\n');
  }
  if (value !== null && typeof value === 'object') {
    const keys = Object.keys(value);
    if (keys.length === 0) return '{}';
    return keys.map(function (k) {
      const v = value[k];
      if (v !== null && typeof v === 'object' && (Array.isArray(v) ? v.length > 0 : Object.keys(v).length > 0)) {
        return pad + k + ':\n' + jsonToYaml(v, indent + 1);
      }
      return pad + k + ': ' + yamlScalar(v);
    }).join('\n');
  }
  return pad + yamlScalar(value);
}

/* ---------------- YAML → JSON（标准块级语法） ---------------- */
function stripYamlComment(line) {
  let res = '', inStr = false, q = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inStr) {
      res += c;
      if (c === q && line[i - 1] !== '\\') inStr = false;
      continue;
    }
    if (c === '"' || c === "'") { inStr = true; q = c; res += c; continue; }
    if (c === '#') break;
    res += c;
  }
  return res;
}
function yamlParse(text) {
  const rawLines = text.replace(/\r/g, '').split('\n');
  const items = [];
  for (let raw of rawLines) {
    const line = stripYamlComment(raw);
    if (line.trim() === '') continue;
    const trimmed = line.replace(/^\s+/, '');
    const indent = line.length - trimmed.length;
    items.push({ indent: indent, content: trimmed });
  }
  let i = 0;
  function parseScalar(s) {
    s = s.trim();
    if (s === '') return '';
    if (s[0] === '"' && s.endsWith('"')) { try { return JSON.parse(s); } catch (e) { return s.slice(1, -1); } }
    if (s[0] === "'" && s.endsWith("'")) return s.slice(1, -1).replace(/''/g, "'");
    if (s === 'true') return true;
    if (s === 'false') return false;
    if (s === 'null' || s === '~') return null;
    if (/^-?\d+$/.test(s)) return parseInt(s, 10);
    if (/^-?\d*\.\d+$/.test(s)) return parseFloat(s);
    return s;
  }
  function isMapEntry(s) { return /^[^:]+:(\s.*)?$/.test(s) || s.endsWith(':'); }
  function parseSeq(indent) {
    const arr = [];
    while (i < items.length && items[i].indent === indent && (items[i].content === '-' || items[i].content.startsWith('- '))) {
      const rest = items[i].content === '-' ? '' : items[i].content.slice(2);
      if (rest === '') {
        i++;
        if (i < items.length && items[i].indent > indent) arr.push(parseValueAt(items[i].indent));
        else arr.push(null);
      } else if (rest[0] === '{' || rest[0] === '[') {
        throw new Error('YAML→JSON 暂不支持 flow 风格（{...}/[...]）');
      } else if (isMapEntry(rest)) {
        arr.push(parseMapInline(indent, rest));
      } else {
        arr.push(parseScalar(rest)); i++;
      }
    }
    return arr;
  }
  function parseMap(indent) {
    const obj = {};
    while (i < items.length && items[i].indent === indent && !items[i].content.startsWith('-') && items[i].content !== '') {
      const m = items[i].content.match(/^([^:]+):\s*(.*)$/);
      if (!m) break;
      const key = m[1].trim().replace(/^["']|["']$/g, '');
      const val = m[2];
      i++;
      if (val === '') {
        if (i < items.length && items[i].indent > indent) obj[key] = parseValueAt(items[i].indent);
        else if (i + 1 < items.length && items[i + 1].indent > indent) obj[key] = parseValueAt(items[i + 1].indent);
        else obj[key] = null;
      } else if (val[0] === '{' || val[0] === '[') {
        throw new Error('YAML→JSON 暂不支持 flow 风格（{...}/[...]）');
      } else obj[key] = parseScalar(val);
    }
    return obj;
  }
  function parseMapInline(indent, firstEntry) {
    const obj = {};
    const m = firstEntry.match(/^([^:]+):\s*(.*)$/);
    const key = m[1].trim().replace(/^["']|["']$/g, '');
    const val = m[2];
    i++;
    if (val === '') {
      if (i < items.length && items[i].indent > indent) obj[key] = parseValueAt(items[i].indent);
      else obj[key] = null;
    } else if (val[0] === '{' || val[0] === '[') {
      throw new Error('YAML→JSON 暂不支持 flow 风格（{...}/[...]）');
    } else obj[key] = parseScalar(val);
    while (i < items.length && items[i].indent > indent && !(items[i].indent === indent && items[i].content.startsWith('-'))) {
      if (items[i].content.startsWith('-')) break;
      const lm = items[i].content.match(/^([^:]+):\s*(.*)$/);
      if (!lm) break;
      const k2 = lm[1].trim().replace(/^["']|["']$/g, '');
      const v2 = lm[2];
      i++;
      if (v2 === '') {
        if (i < items.length && items[i].indent > indent) obj[k2] = parseValueAt(items[i].indent);
        else obj[k2] = null;
      } else if (v2[0] === '{' || v2[0] === '[') {
        throw new Error('YAML→JSON 暂不支持 flow 风格（{...}/[...]）');
      } else obj[k2] = parseScalar(v2);
    }
    return obj;
  }
  function parseValueAt(indent) {
    const line = items[i].content;
    if (line === '-' || line.startsWith('- ')) return parseSeq(indent);
    return parseMap(indent);
  }
  if (items.length === 0) return null;
  const result = parseValueAt(items[0].indent);
  if (i < items.length) throw new Error('YAML 解析存在未消费的内容');
  return result;
}

