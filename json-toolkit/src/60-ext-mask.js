/* ---- 敏感字段脱敏 ---- */
function makeMask(s, style) {
  const str = String(s == null ? '' : s);
  if (style === 'same') return '*'.repeat(Math.max(3, str.length));
  if (style === 'partial') return str.length <= 4 ? '****' : str.slice(0, 2) + '****' + str.slice(-2);
  return '***';
}
function redactOptions() {
  const extra = ($('redactKeys') ? $('redactKeys').value : '').split(/[,，\s]+/).filter(Boolean).map(function (s) { return s.toLowerCase(); });
  return { extra: extra, style: $('redactMask') ? $('redactMask').value : 'fixed', byValue: $('redactByValue') ? $('redactByValue').checked : true };
}
function looksSensitiveValue(s) {
  if (/^[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(s)) return true;
  if (/^1[3-9]\d{9}$/.test(s)) return true;
  if (/^\d{17}[\dXx]$/.test(s)) return true;
  if (/^\d{16,19}$/.test(s)) return true;
  if (/^[A-Za-z0-9._-]{32,}$/.test(s)) return true;
  return false;
}
function redactValue(v, opts) {
  const o = Object.assign({ extra: [], style: 'fixed', byValue: true }, opts || {});
  const sensitiveKey = function (k) {
    if (SENSITIVE_KEY_RE.test(k)) return true;
    const kl = String(k).toLowerCase();
    if (SENSITIVE_SHORT_KEYS.indexOf(kl) >= 0) return true;
    // 驼峰/分隔符边界才视为敏感：userAuth、authToken、sign_key 命中；design、signal、author 不误伤
    const words = String(k).replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z\u4e00-\u9fff]+/)
      .map(function (x) { return x.toLowerCase(); });
    if (words.some(function (x) { return SENSITIVE_SHORT_KEYS.indexOf(x) >= 0; })) return true;
    return o.extra.some(function (x) { return kl === x; });
  };
  if (Array.isArray(v)) return v.map(function (x) { return redactValue(x, o); });
  if (v !== null && typeof v === 'object') {
    const out = {};
    Object.keys(v).forEach(function (k) {
      out[k] = sensitiveKey(k) ? makeMask(v[k], o.style) : redactValue(v[k], o);
    });
    return out;
  }
  if (typeof v === 'string' && o.byValue && looksSensitiveValue(v)) return makeMask(v, o.style);
  return v;
}

