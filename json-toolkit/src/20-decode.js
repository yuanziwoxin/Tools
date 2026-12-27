/* ---------------- 时间戳 / Base64 辅助解码 ---------------- */
function b64ToBytes(s) {
  s = s.replace(/=+$/, '').replace(/\s/g, '');
  const map = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let bits = '';
  for (let i = 0; i < s.length; i++) {
    const v = map.indexOf(s[i]);
    if (v === -1) return null;
    bits += v.toString(2).padStart(6, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.substr(i, 8), 2));
  return bytes;
}
function utf8Decode(bytes) {
  let out = '', i = 0;
  while (i < bytes.length) {
    let c = bytes[i++];
    if (c < 0x80) out += String.fromCharCode(c);
    else if (c >= 0xC0 && c < 0xE0) { const c2 = bytes[i++]; out += String.fromCharCode(((c & 0x1F) << 6) | (c2 & 0x3F)); }
    else if (c >= 0xE0 && c < 0xF0) { const c2 = bytes[i++], c3 = bytes[i++]; out += String.fromCharCode(((c & 0x0F) << 12) | ((c2 & 0x3F) << 6) | (c3 & 0x3F)); }
    else if (c >= 0xF0) {
      const c2 = bytes[i++], c3 = bytes[i++], c4 = bytes[i++];
      let cp = ((c & 0x07) << 18) | ((c2 & 0x3F) << 12) | ((c3 & 0x3F) << 6) | (c4 & 0x3F);
      cp -= 0x10000; out += String.fromCharCode(0xD800 + ((cp >> 10) & 0x3FF), 0xDC00 + (cp & 0x3FF));
    } else out += String.fromCharCode(c);
  }
  return out;
}
function isMostlyPrintable(s) {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x20 && c !== 9 && c !== 10 && c !== 13) return false;
    if (c === 0x7F) return false;
  }
  return true;
}
function fmtTs(ms) {
  const d = new Date(ms);
  if (isNaN(d.getTime())) return '(无效时间)';
  return d.toLocaleString('zh-CN') + '  (UTC ' + d.toISOString() + ')';
}
function tryDecode(value) {
  const hints = [];
  const isTs = function (s) { return /^\d{10}$/.test(s) || /^\d{13}$/.test(s); };
  if (typeof value === 'number' && Number.isFinite(value)) {
    const s = String(value);
    if (/^\d{10}$/.test(s)) hints.push('Unix 时间戳(秒) → ' + fmtTs(value * 1000));
    else if (/^\d{13}$/.test(s)) hints.push('Unix 时间戳(毫秒) → ' + fmtTs(value));
  }
  if (typeof value === 'string') {
    const s = value.trim();
    if (/^\d{10}$/.test(s)) hints.push('Unix 时间戳(秒) → ' + fmtTs(parseInt(s, 10) * 1000));
    else if (/^\d{13}$/.test(s)) hints.push('Unix 时间戳(毫秒) → ' + fmtTs(parseInt(s, 10)));
    if (/^[A-Za-z0-9+/]+={0,2}$/.test(s) && s.length >= 8 && s.length % 4 === 0) {
      const bytes = b64ToBytes(s);
      if (bytes) {
        const dec = utf8Decode(bytes);
        if (isMostlyPrintable(dec) && dec.length > 0) hints.push('Base64 解码 → ' + dec);
      }
    }
  }
  return hints;
}

