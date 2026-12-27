/* ---- 生成 JSON Patch (RFC 6902) ---- */
function genPatch(a, b) {
  const ops = [];
  function ptr(pa) { return '/' + pa.map(function (s) { return String(s).replace(/~/g, '~0').replace(/\//g, '~1'); }).join('/'); }
  function walk(a, b, pa) {
    const ap = a !== null && typeof a === 'object';
    const bp = b !== null && typeof b === 'object';
    if (Array.isArray(a) !== Array.isArray(b) || (ap !== bp)) { ops.push({ op: 'replace', path: ptr(pa), value: b }); return; }
    if (Array.isArray(a)) {
      const n = Math.max(a.length, b.length);
      for (let i = n - 1; i >= 0; i--) {
        if (i >= a.length) ops.push({ op: 'add', path: ptr(pa.concat(i)), value: b[i] });
        else if (i >= b.length) ops.push({ op: 'remove', path: ptr(pa.concat(i)) });
        else walk(a[i], b[i], pa.concat(i));
      }
      return;
    }
    if (ap) {
      const keys = Object.keys(a).concat(Object.keys(b));
      const seen = {};
      keys.forEach(function (k) {
        if (seen[k]) return; seen[k] = 1;
        const np = pa.concat(k);
        if (!(k in a)) ops.push({ op: 'add', path: ptr(np), value: b[k] });
        else if (!(k in b)) ops.push({ op: 'remove', path: ptr(np) });
        else walk(a[k], b[k], np);
      });
      return;
    }
    if (a !== b) ops.push({ op: 'replace', path: ptr(pa), value: b });
  }
  walk(a, b, []);
  return ops;
}

