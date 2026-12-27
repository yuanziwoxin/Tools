/* ---------- R18 YAML 不支持语法检测 ---------- */
function detectUnsupportedYaml(text) {
  const found = [];
  String(text || '').split(/\r?\n/).forEach(function (l, i) {
    const t = l.trim();
    if (!t || t.charAt(0) === '#') return;
    if (/(^|\s)&[A-Za-z_][\w-]*(\s|$)/.test(l)) found.push('锚点 &（第 ' + (i + 1) + ' 行）');
    if (/(^|\s)\*[A-Za-z_][\w-]*(\s|$)/.test(l)) found.push('别名 *（第 ' + (i + 1) + ' 行）');
    if (/:\s*[|>][+-]?\s*$/.test(l)) found.push('多行块标量 | / >（第 ' + (i + 1) + ' 行）');
    if (/!![A-Za-z]/.test(l)) found.push('显式类型标签 !!（第 ' + (i + 1) + ' 行）');
  });
  return found;
}

/* ---------- R21 解码辅助扩展 ---------- */
function batchDecode(text) {
  const out = [];
  const re = /\b(\d{13}|\d{10})\b|([A-Za-z0-9+/]{12,}={0,2})/g;
  let m, guard = 0;
  while ((m = re.exec(String(text))) !== null && guard++ < 50) {
    if (m[1]) {
      const n = parseInt(m[1], 10);
      const d = new Date(m[1].length === 13 ? n : n * 1000);
      if (!isNaN(d.getTime())) out.push({ type: '时间戳', raw: m[1], value: d.toLocaleString() });
    } else if (m[2]) {
      const body = m[2].replace(/=+$/, '');
      if (body.length < 12 || body.length % 4 === 1) continue;
      try {
        const bin = atob(m[2]);
        let enc = '';
        for (let i = 0; i < bin.length; i++) enc += '%' + ('00' + bin.charCodeAt(i).toString(16)).slice(-2);
        const dec = decodeURIComponent(enc);
        if (isMostlyPrintable(dec)) out.push({ type: 'Base64', raw: m[2].slice(0, 24) + '…', value: dec.slice(0, 80) });
      } catch (e) {}
    }
  }
  return out;
}
function urlEncode(s) { return encodeURIComponent(s); }
function urlDecode(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
function htmlEncode(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function htmlDecode(s) { const d = document.createElement('div'); d.innerHTML = String(s); return d.textContent || ''; }
function unicodeEscape(s) { return String(s).split('').map(function (c) { return c.charCodeAt(0) > 127 ? '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0') : c; }).join(''); }
function unicodeUnescape(s) { return String(s).replace(/\\u([0-9a-fA-F]{4})/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); }); }
function codecShow(lines) { $('codecOut').textContent = lines.join('\n'); }
function codecSource() { return $('decodeInput').value || input.value; }
$('btnBatchDecode').addEventListener('click', function () {
  const r = batchDecode(codecSource());
  codecShow(r.length ? r.map(function (x) { return '[' + x.type + '] ' + x.raw + ' → ' + x.value; }) : ['未识别到时间戳或 Base64 串']);
});
[['btnUrlEnc', urlEncode], ['btnUrlDec', urlDecode], ['btnHtmlEnc', htmlEncode],
 ['btnUniEsc', unicodeEscape], ['btnUniUnesc', unicodeUnescape]].forEach(function (pair) {
  $(pair[0]).addEventListener('click', function () { codecShow([pair[1](codecSource())]); });
});

