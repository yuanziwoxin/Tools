/* ---------------- 语法高亮 ---------------- */
const tokenRe = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([{}\[\],:])/g;
function highlightJSON(src) {
  const esc = escapeHtml(src);
  return esc.replace(tokenRe, function (m, str, colon, kw, num, punct) {
    if (str !== undefined) {
      if (colon !== undefined) return '<span class="tk-key">' + str + '</span><span class="tk-punct">' + colon + '</span>';
      return '<span class="tk-str">' + str + '</span>';
    }
    if (kw !== undefined) return '<span class="tk-bool">' + kw + '</span>';
    if (num !== undefined) return '<span class="tk-num">' + num + '</span>';
    if (punct !== undefined) return '<span class="tk-punct">' + punct + '</span>';
    return m;
  });
}

