/* ---------- R24 工作区 / 命名会话 ---------- */
function loadWs() { try { const a = JSON.parse(lsGet('jtk_ws') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function saveWs(a) { lsSet('jtk_ws', JSON.stringify(a)); }
function renderWsList() {
  const list = loadWs();
  const attr = function (s) { return escapeHtml(s).replace(/"/g, '&quot;').replace(/'/g, '&#39;'); };
  $('wsList').innerHTML = list.length
    ? list.map(function (x, i) {
        return '<div class="ws-item"><span style="flex:1;">' + escapeHtml(x.name) + '<small> · ' + relTime(x.ts) + '</small></span>'
          + '<button class="ghost ws-load" data-i="' + i + '" aria-label="载入会话 ' + attr(x.name) + '">载入</button>'
          + '<button class="ghost ws-del" data-i="' + i + '" aria-label="删除会话 ' + attr(x.name) + '">删除</button></div>';
      }).join('')
    : '<div class="hint">暂无保存的会话。</div>';
}
function openWs() { $('wsPanel').style.display = 'flex'; renderWsList(); }
$('btnWsSave').addEventListener('click', function () {
  const name = $('wsName').value.trim();
  if (!name) { showNotice('⚠ 请输入会话名称。'); return; }
  const list = loadWs().filter(function (x) { return x.name !== name; });
  list.unshift({ name: name, text: input.value, a: inputA.value, b: inputB.value, ts: Date.now() });
  saveWs(list); renderWsList(); $('wsName').value = '';
});
$('wsList').addEventListener('click', function (e) {
  const t = e.target;
  const i = t.getAttribute && t.getAttribute('data-i');
  if (i == null) return;
  const list = loadWs(), rec = list[parseInt(i, 10)];
  if (!rec) return;
  if (t.classList.contains('ws-del')) { list.splice(parseInt(i, 10), 1); saveWs(list); renderWsList(); return; }
  input.value = rec.text || '';
  if (rec.a != null) inputA.value = rec.a;
  if (rec.b != null) inputB.value = rec.b;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  $('wsPanel').style.display = 'none';
  showNotice('✓ 已载入会话「' + escapeHtml(rec.name) + '」。', 'info');
});
$('wsClose').addEventListener('click', function () { $('wsPanel').style.display = 'none'; });
$('wsPanel').addEventListener('click', function (e) { if (e.target === this) this.style.display = 'none'; });

