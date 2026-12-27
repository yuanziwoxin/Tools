/* ---------- R16 QueryString / TOML ---------- */
function jsonToQuery(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  return Object.keys(v).map(function (k) {
    const x = v[k];
    const s = (x && typeof x === 'object') ? JSON.stringify(x) : (x === null ? 'null' : String(x));
    return encodeURIComponent(k) + '=' + encodeURIComponent(s);
  }).join('&');
}
function queryToJson(s) {
  const out = {};
  String(s).replace(/^\?/, '').split('&').forEach(function (pair) {
    if (!pair) return;
    const i = pair.indexOf('=');
    const safeDec = function (s) { try { return decodeURIComponent(s); } catch (e) { return s; } };
    const k = safeDec((i < 0 ? pair : pair.slice(0, i)).replace(/\+/g, ' '));
    const raw = safeDec((i < 0 ? '' : pair.slice(i + 1)).replace(/\+/g, ' '));
    let val = raw;
    if (/^-?\d+(\.\d+)?$/.test(raw)) val = Number(raw);
    else if (raw === 'true') val = true;
    else if (raw === 'false') val = false;
    else if (raw === 'null') val = null;
    else if (/^[\[{]/.test(raw)) { try { val = JSON.parse(raw); } catch (e) {} }
    if (k in out) { if (!Array.isArray(out[k])) out[k] = [out[k]]; out[k].push(val); }
    else out[k] = val;
  });
  return out;
}
function jsonToToml(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  function val(x) {
    if (x === null || x === undefined) return '""';
    if (typeof x === 'string') return JSON.stringify(x);
    if (typeof x === 'number' || typeof x === 'boolean') return String(x);
    if (Array.isArray(x)) return '[' + x.map(val).join(', ') + ']';
    return JSON.stringify(x);
  }
  let out = ''; const tables = [];
  Object.keys(v).forEach(function (k) {
    const x = v[k];
    if (x && typeof x === 'object' && !Array.isArray(x)) { tables.push([k, x]); return; }
    out += k + ' = ' + val(x) + '\n';
  });
  tables.forEach(function (t) {
    out += '\n[' + t[0] + ']\n';
    Object.keys(t[1]).forEach(function (k) { out += k + ' = ' + val(t[1][k]) + '\n'; });
  });
  return out;
}
function tomlToJson(s) {
  const out = {}; let cur = out;
  String(s).split(/\r?\n/).forEach(function (line) {
    const t = line.trim();
    if (!t || t.charAt(0) === '#') return;
    const m = /^\[([^\]]+)\]$/.exec(t);
    if (m) { cur = out[m[1]] = {}; return; }
    const kv = /^([^=]+?)\s*=\s*(.*)$/.exec(t);
    if (!kv) return;
    let raw = kv[2].trim();
    let inQ = '';
    for (let p = 0; p < raw.length; p++) {
      const ch = raw.charAt(p);
      if (inQ) { if (ch === inQ && raw.charAt(p - 1) !== '\\') inQ = ''; }
      else if (ch === '"' || ch === "'") inQ = ch;
      else if (ch === '#') { raw = raw.slice(0, p).trim(); break; }
    }
    let v;
    if (/^".*"$/.test(raw) || /^'.*'$/.test(raw)) v = raw.slice(1, -1);
    else if (/^\[.*\]$/.test(raw)) { try { v = JSON.parse(raw); } catch (e) { v = raw; } }
    else if (raw === 'true') v = true;
    else if (raw === 'false') v = false;
    else v = Number(raw);
    cur[kv[1].trim()] = v;
  });
  return out;
}
function runToQuery() {
  const p = nativeParse(input.value);
  if (p.error) { showError('JSON 非法，无法转换', p.error); return; }
  const s = jsonToQuery(p.value);
  if (s == null) { showNotice('⚠ QueryString 仅支持顶层对象。'); return; }
  showRaw(s, '✓ QueryString · ' + s.length + ' 字符', 'txt'); hideNotice();
}
function runFromQuery() {
  const o = queryToJson(input.value.trim());
  const text = JSON.stringify(o, null, 2);
  showFormatted(text, o, '✓ QueryString → JSON'); hideNotice();
}
function runToToml() {
  const p = nativeParse(input.value);
  if (p.error) { showError('JSON 非法，无法转换', p.error); return; }
  const s = jsonToToml(p.value);
  if (s == null) { showNotice('⚠ TOML 仅支持顶层对象。'); return; }
  showRaw(s, '✓ TOML · ' + s.length + ' 字符', 'toml'); hideNotice();
}
function runFromToml() {
  const o = tomlToJson(input.value);
  const text = JSON.stringify(o, null, 2);
  showFormatted(text, o, '✓ TOML → JSON'); hideNotice();
}

