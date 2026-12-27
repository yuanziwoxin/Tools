/* ---- 解码辅助：JWT ---- */
function b64urlDecode(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  return utf8Decode(b64ToBytes(s));
}
function runJwt() {
  const v = $('jwtInput').value.trim();
  const el = $('jwtResult');
  if (!v) { el.className = 'getmsg'; el.textContent = ''; return; }
  const parts = v.split('.');
  if (parts.length < 2) { el.className = 'getmsg warn show'; el.textContent = 'JWT 至少应包含 header.payload（用 . 分隔）'; return; }
  try {
    const h = JSON.parse(b64urlDecode(parts[0]));
    const p = JSON.parse(b64urlDecode(parts[1]));
    let extra = '';
    if (p.exp != null) {
      const d = p.exp * 1000, now = Date.now(), diff = Math.round((d - now) / 1000);
      extra = '\n\nexp(' + new Date(d).toLocaleString('zh-CN') + ')：' + (diff > 0 ? ('还有 ' + diff + ' 秒') : ('已过期 ' + Math.abs(diff) + ' 秒'));
    }
    el.className = 'getmsg ok show';
    el.textContent = 'Header：\n' + JSON.stringify(h, null, 2) + '\n\nPayload：\n' + JSON.stringify(p, null, 2) + extra + (parts[2] ? '\n\nSignature：' + parts[2].slice(0, 24) + '…' : '');
  } catch (e) { el.className = 'getmsg err show'; el.textContent = 'JWT 解析失败：' + e.message; }
}

