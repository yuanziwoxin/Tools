/* ---------------- JSON Pointer (RFC 6901) 取值 ---------------- */
function resolvePointer(value, ptr) {
  if (ptr === '' || ptr === '/') return { ok: true, value: value };
  if (ptr[0] !== '/') return { ok: false, msg: 'JSON Pointer 应以 / 开头（如 /a/b/0，- 表示根）' };
  const parts = ptr.split('/').slice(1).map(function (s) {
    return s.replace(/~1/g, '/').replace(/~0/g, '~');
  });
  let cur = value;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part === '-') { if (Array.isArray(cur)) { cur = cur.length; } else return { ok: false, msg: '无法在「-」处取值：当前不是数组' }; }
    else if (Array.isArray(cur)) {
      const idx = parseInt(part, 10);
      if (isNaN(idx) || idx < 0 || idx >= cur.length) return { ok: false, msg: '数组下标越界: ' + part };
      cur = cur[idx];
    } else if (cur !== null && typeof cur === 'object') {
      if (!(part in cur)) return { ok: false, msg: '键不存在: ' + part };
      cur = cur[part];
    } else return { ok: false, msg: '无法在 ' + JSON.stringify(cur) + ' 上访问 ' + part };
  }
  return { ok: true, value: cur };
}

