/* ---- JSON Schema 轻量校验（draft-07 核心子集） ---- */
function resolveSchemaRef(root, ref) {
  if (!root || typeof ref !== 'string' || ref.charAt(0) !== '#') return null;
  const parts = ref.slice(2).split('/');
  let cur = root;
  for (const p of parts) {
    const k = p.replace(/~1/g, '/').replace(/~0/g, '~');
    if (cur && typeof cur === 'object' && k in cur) cur = cur[k]; else return null;
  }
  return cur;
}
function validateSchema(sch, val, path, errs, root, depth) {
  errs = errs || [];
  root = root || sch;
  depth = depth || 0;
  if (!sch || typeof sch !== 'object' || depth > 24) return errs;
  const add = function (m) { errs.push((path || '') + ' : ' + m); };
  const typeOf = function (v) { if (v === null) return 'null'; if (Array.isArray(v)) return 'array'; return typeof v; };
  function matchType(t, v) {
    if (!t) return true;
    const tt = typeOf(v);
    if (Array.isArray(t)) return t.some(function (x) { return matchType(x, v); });
    if (t === 'integer') return tt === 'number' && Number.isInteger(v);
    return t === tt;
  }
  const sub = function (s, p) { const a = []; validateSchema(s, val, p == null ? path : p, a, root, depth + 1); return a; };
  // $ref（本地 definitions / $defs）
  if (typeof sch.$ref === 'string') {
    const target = resolveSchemaRef(root, sch.$ref);
    if (target) return validateSchema(target, val, path, errs, root, depth + 1);
    add('无法解析 $ref ' + sch.$ref); return errs;
  }
  // 组合关键字
  if (Array.isArray(sch.allOf)) sch.allOf.forEach(function (s, i) { validateSchema(s, val, (path || '') + '/allOf/' + i, errs, root, depth + 1); });
  if (Array.isArray(sch.anyOf)) {
    const ok = sch.anyOf.some(function (s) { return sub(s).length === 0; });
    if (!ok) add('不满足 anyOf 中任意一个约束');
  }
  if (Array.isArray(sch.oneOf)) {
    let cnt = 0;
    sch.oneOf.forEach(function (s) { if (sub(s).length === 0) cnt++; });
    if (cnt !== 1) add('oneOf 应恰好满足 1 个约束，实际满足 ' + cnt + ' 个');
  }
  if (sch.not && sub(sch.not).length === 0) add('不应满足 not 中的约束');
  if (sch.const !== undefined && JSON.stringify(val) !== JSON.stringify(sch.const)) add('值必须等于 const ' + JSON.stringify(sch.const));
  // 基础校验
  if (sch.type && !matchType(sch.type, val)) add('期望类型 ' + JSON.stringify(sch.type) + '，实际为 ' + typeOf(val));
  if (sch.enum && sch.enum.indexOf(val) === -1) add('值不在枚举 ' + JSON.stringify(sch.enum) + ' 中');
  if (typeOf(val) === 'string') {
    if (sch.minLength != null && val.length < sch.minLength) add('字符串长度 ' + val.length + ' < minLength ' + sch.minLength);
    if (sch.maxLength != null && val.length > sch.maxLength) add('字符串长度 ' + val.length + ' > maxLength ' + sch.maxLength);
    if (sch.pattern) {
      let re = null;
      try { re = new RegExp(sch.pattern); } catch (e) { add('pattern 不是合法正则：' + sch.pattern); }
      if (re && !re.test(val)) add('不匹配 pattern ' + sch.pattern);
    }
    const f = sch.format;
    if (f === 'email' && !/^[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(val)) add('不是合法 email');
    if (f === 'uri' && !/^\w+:\/\//.test(val)) add('不是合法 uri');
    if (f === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(val)) add('不是合法 date (YYYY-MM-DD)');
    if (f === 'date-time' && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(val)) add('不是合法 date-time');
    if (f === 'ipv4' && !/^(\d{1,3}\.){3}\d{1,3}$/.test(val)) add('不是合法 ipv4');
    if (f === 'uuid' && !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(val)) add('不是合法 uuid');
  }
  if (typeOf(val) === 'number') {
    if (sch.minimum != null && val < sch.minimum) add('数值 ' + val + ' < minimum ' + sch.minimum);
    if (sch.maximum != null && val > sch.maximum) add('数值 ' + val + ' > maximum ' + sch.maximum);
    if (sch.multipleOf != null && val % sch.multipleOf !== 0) add('数值 ' + val + ' 不是 ' + sch.multipleOf + ' 的整数倍');
  }
  if (typeOf(val) === 'array') {
    if (sch.minItems != null && val.length < sch.minItems) add('数组长度 ' + val.length + ' < minItems ' + sch.minItems);
    if (sch.maxItems != null && val.length > sch.maxItems) add('数组长度 ' + val.length + ' > maxItems ' + sch.maxItems);
    if (sch.items && !Array.isArray(sch.items)) val.forEach(function (it, i) { validateSchema(sch.items, it, (path || '') + '/' + i, errs, root, depth + 1); });
    if (Array.isArray(sch.items)) sch.items.forEach(function (s, i) { if (i < val.length) validateSchema(s, val[i], (path || '') + '/' + i, errs, root, depth + 1); });
    if (sch.uniqueItems) {
      const seen = Object.create(null), dup = [];
      val.forEach(function (x, i) { const k = JSON.stringify(x); if (seen[k]) dup.push(i); else seen[k] = 1; });
      if (dup.length) add('uniqueItems 冲突，重复下标 ' + dup.join(','));
    }
    if (sch.contains) {
      let hit = false;
      val.forEach(function (x) { const a = []; validateSchema(sch.contains, x, path, a, root, depth + 1); if (!a.length) hit = true; });
      if (!hit) add('contains 未匹配到任何元素');
    }
  }
  if (typeOf(val) === 'object') {
    if (Array.isArray(sch.required)) sch.required.forEach(function (r) { if (!(r in val)) add('缺少必填字段 ' + r); });
    if (sch.properties) Object.keys(sch.properties).forEach(function (k) { if (k in val) validateSchema(sch.properties[k], val[k], (path || '') + '/' + k, errs, root, depth + 1); });
    if (sch.patternProperties) Object.keys(sch.patternProperties).forEach(function (p) {
      let re = null; try { re = new RegExp(p); } catch (e) { return; }
      Object.keys(val).forEach(function (k) { if (re.test(k)) validateSchema(sch.patternProperties[p], val[k], (path || '') + '/' + k, errs, root, depth + 1); });
    });
    if (sch.minProperties != null && Object.keys(val).length < sch.minProperties) add('属性数 < minProperties ' + sch.minProperties);
    if (sch.maxProperties != null && Object.keys(val).length > sch.maxProperties) add('属性数 > maxProperties ' + sch.maxProperties);
    if (sch.additionalProperties === false) {
      const allowed = sch.properties ? Object.keys(sch.properties) : [];
      Object.keys(val).forEach(function (k) { if (allowed.indexOf(k) < 0) add('不允许的额外字段 ' + k); });
    }
  }
  return errs;
}

