/* ---------------- JSON → CSV ---------------- */
function flattenRow(obj, prefix, out) {
  Object.keys(obj).forEach(function (k) {
    const v = obj[k], key = prefix ? prefix + '.' + k : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flattenRow(v, key, out);
    else out[key] = v;
  });
  return out;
}
function jsonToCsv(value) {
  if (!Array.isArray(value)) return { ok: false, msg: 'CSV 仅支持「对象数组」（如 [{"a":1},{"a":2}]）' };
  if (value.length === 0) return { ok: true, text: '' };
  const flat = value.map(function (row) {
    return (row && typeof row === 'object' && !Array.isArray(row)) ? flattenRow(row, '', {}) : {};
  });
  const headers = [];
  const seen = {};
  flat.forEach(function (row) {
    Object.keys(row).forEach(function (k) { if (!seen[k]) { seen[k] = 1; headers.push(k); } });
  });
  if (headers.length === 0) return { ok: false, msg: '数组元素不是对象，无法生成 CSV 表头' };
  function csvCell(v) {
    if (v === null || v === undefined) return '';
    let s = (typeof v === 'object') ? JSON.stringify(v) : String(v);
    if (/[",\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  const rows = [headers.map(csvCell).join(',')];
  flat.forEach(function (row) {
    rows.push(headers.map(function (h) { return csvCell(row[h]); }).join(','));
  });
  return { ok: true, text: rows.join('\n') };
}

/* ---------------- CSV → JSON ---------------- */
function parseCsvRows(text) {
  const rows = []; let row = []; let field = ''; let inQ = false; let i = 0;
  text = text.replace(/\r/g, '');
  while (i < text.length) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQ = false; i++; continue;
      }
      field += c; i++; continue;
    } else {
      if (c === '"') { inQ = true; i++; continue; }
      if (c === ',') { row.push(field); field = ''; i++; continue; }
      if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += c; i++;
    }
  }
  if (field !== '' || row.length > 0) { row.push(field); rows.push(row); }
  return rows;
}
function csvCellToVal(s) {
  if (s === undefined || s === '') return '';
  if ((s[0] === '"' && s.endsWith('"')) || (s[0] === "'" && s.endsWith("'"))) return s.slice(1, -1);
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null') return null;
  if (/^-?\d+$/.test(s)) return parseInt(s, 10);
  if (/^-?\d*\.\d+$/.test(s)) return parseFloat(s);
  return s;
}
function setDotPath(o, path, val) {
  const parts = path.split('.');
  let cur = o;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object' || cur[parts[i]] === null) cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = val;
}
function csvToJson(text) {
  const rows = parseCsvRows(text);
  if (rows.length === 0) return { ok: false, msg: 'CSV 为空' };
  const headers = rows[0];
  const out = rows.slice(1).map(function (r) {
    const o = {};
    headers.forEach(function (h, idx) { setDotPath(o, h, csvCellToVal(r[idx])); });
    return o;
  });
  return { ok: true, value: out };
}

