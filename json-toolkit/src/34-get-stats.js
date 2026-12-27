function showGet(text, cls) {
  getStatus.className = 'getmsg ' + cls + ' show';
  getStatus.textContent = text;
  getWrap.classList.add('show');
}
function hideGet() {
  getWrap.classList.remove('show');
  getStatus.className = 'getmsg';
}
$('getClose').addEventListener('click', hideGet);
$('btnGet').addEventListener('click', function () {
  const path = $('path').value.trim();
  if (!path) { showGet('请先输入路径', 'warn'); return; }
  const p = nativeParse(input.value);
  if (p.error) { showError('JSON 非法，无法取值', p.error); hideGet(); return; }

  // JSON Pointer 模式：勾选复选框，或以 / 开头自动启用
  const usePtr = $('pointerMode').checked || path[0] === '/';
  if (usePtr) {
    const r = resolvePointer(p.value, path);
    if (!r.ok) { showGet('✗ ' + r.msg, 'err'); return; }
    const hints = tryDecode(r.value);
    let text = '✓ JSON Pointer 取值成功：\n' + ((typeof r.value === 'string') ? r.value : JSON.stringify(r.value, null, 2));
    if (hints.length) text += '\n\n🔍 辅助解码：\n' + hints.join('\n');
    showGet(text, 'ok');
    return;
  }

  // JSONPath 模式：勾选复选框，或以 $ 开头自动启用
  const useJP = $('jsonPathMode').checked || path[0] === '$';
  if (useJP) {
    const q = jsonPathQuery(p.value, path);
    if (!q.ok) { showGet('✗ ' + q.msg, 'err'); return; }
    const vals = q.values;
    let out;
    if (vals.length === 1) {
      const v = vals[0];
      out = (typeof v === 'string') ? v : JSON.stringify(v, null, 2);
    } else {
      out = JSON.stringify(vals, null, 2);
    }
    let text = '✓ JSONPath 匹配到 ' + vals.length + ' 个节点：\n' + out;
    if (vals.length === 1) {
      const hints = tryDecode(vals[0]);
      if (hints.length) text += '\n\n🔍 辅助解码：\n' + hints.join('\n');
    }
    showGet(text, 'ok');
    return;
  }

  const r = resolvePath(p.value, path);
  if (!r.ok) { showGet('✗ ' + r.msg, 'err'); return; }
  let out;
  if (typeof r.value === 'string') out = r.value;
  else out = JSON.stringify(r.value, null, 2);
  const hints = tryDecode(r.value);
  let text = '✓ 取值成功：\n' + out;
  if (hints.length) text += '\n\n🔍 辅助解码：\n' + hints.join('\n');
  showGet(text, 'ok');
});

/* 复制 / 下载 */
$('btnCopy').addEventListener('click', function () {
  if (!currentText) return;
  navigator.clipboard.writeText(currentText).then(function () {
    const b = $('btnCopy'); const t = b.textContent;
    b.textContent = '已复制 ✓';
    setTimeout(function () { b.textContent = t; }, 1200);
  }).catch(function () {
    const ta = document.createElement('textarea');
    ta.value = currentText; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  });
});
$('btnDownload').addEventListener('click', function () {
  if (!currentText) return;
  const blob = new Blob([currentText], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'json-toolkit.' + currentExt;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
});

/* 结构统计渲染 */
function renderStats(s) {
  const total = s.types.object + s.types.array + s.types.string + s.types.number + s.types.boolean + s.types.null;
  const max = Math.max(1, s.types.object, s.types.array, s.types.string, s.types.number, s.types.boolean, s.types.null);
  const bar = function (n) { return (n / max * 100).toFixed(1); };
  return '' +
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;">' +
      statBox('对象键总数', s.keys) +
      statBox('最大嵌套深度', s.maxDepth) +
      statBox('最大数组长度', s.maxArrayLen) +
      statBox('节点总数', total) +
    '</div>' +
    '<div style="margin-top:12px;">' +
      typeRow('object', s.types.object, bar(s.types.object)) +
      typeRow('array', s.types.array, bar(s.types.array)) +
      typeRow('string', s.types.string, bar(s.types.string)) +
      typeRow('number', s.types.number, bar(s.types.number)) +
      typeRow('boolean', s.types.boolean, bar(s.types.boolean)) +
      typeRow('null', s.types.null, bar(s.types.null)) +
    '</div>';
}
function statBox(k, v) {
  return '<div style="background:var(--code-bg);border:1px solid var(--border);border-radius:8px;padding:10px 12px;">' +
    '<div style="font-size:12px;color:var(--muted);">' + k + '</div>' +
    '<div style="font-size:20px;font-weight:650;margin-top:4px;">' + v + '</div></div>';
}
function typeRow(name, n, pct) {
  return '<div style="display:flex;align-items:center;gap:10px;margin:6px 0;font-size:13px;">' +
    '<div style="width:80px;color:var(--muted);">' + name + '</div>' +
    '<div style="flex:1;height:14px;background:#e9eef5;border-radius:7px;overflow:hidden;">' +
      '<span style="display:block;height:100%;background:var(--primary);width:' + pct + '%;"></span></div>' +
    '<div style="width:48px;text-align:right;">' + n + '</div></div>';
}

/* 示例载入 */
const SAMPLES = {
  api: '{\n  "code": 0,\n  "message": "success",\n  "data": {\n    "user": { "id": 1001, "name": "张三", "tags": ["vip", "active"] },\n    "list": [ { "id": 1, "title": "文章A" }, { "id": 2, "title": "文章B" } ],\n    "page": { "index": 1, "size": 10, "total": 2 }\n  }\n}',
  schema: '{\n  "type": "json_schema",\n  "json_schema": {\n    "name": "agent_response",\n    "strict": true,\n    "schema": {\n      "type": "object",\n      "properties": {\n        "answer": { "type": "string", "description": "最终回答" },\n        "confidence": { "type": "number", "minimum": 0, "maximum": 1 }\n      },\n      "required": ["answer", "confidence"],\n      "additionalProperties": false\n    }\n  }\n}',
  deep: '{\n  "level1": {\n    "level2": {\n      "level3": {\n        "level4": { "value": "deep", "items": [1, 2, 3] }\n      },\n      "flag": true\n    },\n    "count": 42\n  }\n}'
};
$('sample').addEventListener('change', function () {
  const v = this.value;
  if (!v) return;
  input.value = SAMPLES[v];
  this.value = '';
  try { localStorage.setItem('jtk_input', input.value); } catch (e) {}
  updateGutter();
  $('btnFormat').click();
});

/* 暗色模式 */
