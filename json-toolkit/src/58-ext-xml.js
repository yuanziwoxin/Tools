/* ---- XML 互转 ---- */
function jsonToXml(value) {
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function nm(k) { return /^[A-Za-z_][\w-]*$/.test(k) ? k : 'item'; }
  function ind(n) { return '  '.repeat(n); }
  // R20：@xxx 键输出为元素属性，#text 输出为元素文本，与 xmlToJson 的映射对称
  function attrsOf(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return '';
    return Object.keys(o).filter(function (k) { return k.charAt(0) === '@'; })
      .map(function (k) { return ' ' + nm(k.slice(1)) + '="' + esc(o[k]) + '"'; }).join('');
  }
  function textOf(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o) || !('#text' in o)) return null;
    return esc(o['#text']);
  }
  function dataKeys(o) { return Object.keys(o).filter(function (k) { return k.charAt(0) !== '@' && k !== '#text'; }); }
  function wrap(tag, depth, r, src) {
    const a = attrsOf(src), t = textOf(src);
    if (r.empty) return ind(depth) + '<' + tag + a + (t !== null ? t : '') + '</' + tag + '>';
    if (t !== null && !r.xml) return ind(depth) + '<' + tag + a + '>' + t + '</' + tag + '>';
    if (t !== null) return ind(depth) + '<' + tag + a + '>\n' + ind(depth + 1) + t +
      '\n' + r.xml + '\n' + ind(depth) + '</' + tag + '>';
    if (r.xml.indexOf('\n') >= 0) return ind(depth) + '<' + tag + a + '>\n' + r.xml + '\n' + ind(depth) + '</' + tag + '>';
    return ind(depth) + '<' + tag + a + '>' + r.xml + '</' + tag + '>';
  }
  function inner(v, depth) {
    if (v === null || v === undefined) return { xml: '', empty: true };
    if (Array.isArray(v)) return { xml: arrXml(v, 'item', depth), empty: false };
    if (typeof v === 'object') return { xml: objXml(v, depth), empty: false };
    return { xml: esc(v), empty: false };
  }
  function objXml(obj, depth) {
    return dataKeys(obj).map(function (k) {
      const child = obj[k], tag = nm(k);
      if (Array.isArray(child)) return arrXml(child, tag, depth);
      return wrap(tag, depth, inner(child, depth + 1), child);
    }).join('\n');
  }
  function arrXml(arr, name, depth) {
    return arr.map(function (e) { return wrap(name, depth, inner(e, depth + 1), e); }).join('\n');
  }
  let body, rootAttrs = '';
  if (value === null || typeof value !== 'object') body = esc(value === undefined ? '' : value);
  else if (Array.isArray(value)) body = arrXml(value, 'item', 1);
  else {
    rootAttrs = attrsOf(value);
    const rt = textOf(value), children = objXml(value, 1);
    body = rt !== null ? (children ? rt + '\n' + children : rt) : children;
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n<root' + rootAttrs + '>' + (body === '' ? '' : '\n' + body + '\n') + '</root>';
}
function xmlToJson(xmlStr) {
  const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
  const err = doc.querySelector('parsererror');
  if (err) return { ok: false, msg: 'XML 解析失败：' + err.textContent };
  function conv(node) {
    if (node.nodeType === 3) return node.textContent.trim();
    if (node.nodeType !== 1) return null;
    const obj = {};
    for (let i = 0; i < node.attributes.length; i++) obj['@' + node.attributes[i].name] = node.attributes[i].value;
    const children = Array.prototype.filter.call(node.childNodes, function (n) { return n.nodeType === 1; });
    const texts = Array.prototype.filter.call(node.childNodes, function (n) { return n.nodeType === 3; }).map(function (n) { return n.textContent.trim(); }).filter(Boolean);
    if (children.length === 0) {
      if (!texts.length) return Object.keys(obj).length ? obj : '';
      if (!Object.keys(obj).length) return texts[0];
      obj['#text'] = texts[0];
      return obj;
    }
    children.forEach(function (ch) {
      const key = ch.tagName, val = conv(ch);
      if (key in obj) { if (!Array.isArray(obj[key])) obj[key] = [obj[key]]; obj[key].push(val); }
      else obj[key] = val;
    });
    if (texts.length) obj['#text'] = texts.join(' ');
    return obj;
  }
  return { ok: true, value: conv(doc.documentElement) };
}

