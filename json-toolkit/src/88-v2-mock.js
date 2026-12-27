/* ---------- R17 由 Schema 生成 Mock ---------- */
function mockFromSchema(sch, root, depth) {
  root = root || sch; depth = depth || 0;
  if (!sch || typeof sch !== 'object' || depth > 10) return null;
  if (typeof sch.$ref === 'string') { const r = resolveSchemaRef(root, sch.$ref); return r ? mockFromSchema(r, root, depth + 1) : null; }
  if (sch.default !== undefined) return sch.default;
  if (sch.example !== undefined) return sch.example;
  if (Array.isArray(sch.enum) && sch.enum.length) return sch.enum[0];
  if (sch.const !== undefined) return sch.const;
  const t = Array.isArray(sch.type) ? sch.type[0] : (sch.type || 'object');
  if (t === 'string') return sch.format === 'email' ? 'user@example.com' : (sch.format === 'uuid' ? '00000000-0000-0000-0000-000000000000' : 'string');
  if (t === 'integer' || t === 'number') return sch.minimum != null ? sch.minimum : 0;
  if (t === 'boolean') return true;
  if (t === 'null') return null;
  if (t === 'array') {
    const n = Math.min(Math.max(1, sch.minItems || 1), 20);
    const it = sch.items ? mockFromSchema(sch.items, root, depth + 1) : null;
    const arr = []; for (let i = 0; i < n; i++) arr.push(it);
    return arr;
  }
  const out = {};
  if (sch.properties) Object.keys(sch.properties).forEach(function (k) { out[k] = mockFromSchema(sch.properties[k], root, depth + 1); });
  else if (Array.isArray(sch.required)) sch.required.forEach(function (k) { out[k] = null; });
  return out;
}
function runSchemaMock() {
  let sch;
  try { sch = JSON.parse($('schemaInput').value || '{}'); }
  catch (e) { showNotice('⚠ Schema 非法，无法生成 Mock：' + e.message); return; }
  const v = mockFromSchema(sch);
  const text = JSON.stringify(v, null, 2);
  showFormatted(text, v, '✓ Mock 数据 · ' + text.length + ' 字符');
  hideNotice();
}
$('btnSchemaMock').addEventListener('click', runSchemaMock);

