/* ---------- R27：输出分段渲染 + 后台解析 ---------- */
let chunkState = null;
let treeVisibleLimit = LIMITS.TREE_VISIBLE;
function renderOutputText(text) {
  const old = $('chunkMoreBtn'); if (old) old.remove();
  chunkState = null;
  if (text.length > LARGE_TEXT) {
    chunkState = { lines: text.split('\n'), shown: 0 };
    output.innerHTML = '';
    appendChunk();
  } else {
    output.innerHTML = highlightJSON(text);
  }
}
function appendChunk() {
  if (!chunkState) return;
  const s = chunkState;
  const next = Math.min(s.lines.length, s.shown + LIMITS.CHUNK_LINES);
  const seg = s.lines.slice(s.shown, next).join('\n');
  output.insertAdjacentHTML('beforeend', (s.shown ? '\n' : '') + highlightJSON(seg));
  s.shown = next;
  let btn = $('chunkMoreBtn');
  if (s.shown < s.lines.length) {
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'chunkMoreBtn'; btn.className = 'chunk-more ghost';
      btn.addEventListener('click', appendChunk);
      outWrap.appendChild(btn);
    }
    btn.textContent = '继续加载剩余 ' + (s.lines.length - s.shown) + ' 行';
  } else if (btn) btn.remove();
}
function parseAsync(text) {
  return new Promise(function (resolve) {
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || text.length < LIMITS.BIG_TEXT_WORKER) { resolve(nativeParse(text)); return; }
    try {
      const src = 'self.onmessage=function(e){try{self.postMessage({ok:true,value:JSON.parse(e.data)})}catch(err){self.postMessage({ok:false,error:String(err)})}}';
      const url = URL.createObjectURL(new Blob([src], { type: 'application/javascript' }));
      const w = new Worker(url);
      w.onmessage = function (ev) { URL.revokeObjectURL(url); w.terminate(); resolve(ev.data.ok ? { value: ev.data.value, error: null } : { value: null, error: new Error(ev.data.error) }); };
      w.onerror = function () { URL.revokeObjectURL(url); w.terminate(); resolve(nativeParse(text)); };
      w.postMessage(text);
    } catch (e) { resolve(nativeParse(text)); }
  });
}

/* ---------- 更多操作下拉统一分发 ---------- */
$('moreOps').addEventListener('change', function () {
  const v = this.value; this.value = '';
  if (v === 'ndjson') runNdjsonParse();
  else if (v === 'tondjson') runNdjsonExport();
  else if (v === 'quality') openQuality();
  else if (v === 'redactCfg') $('redactPanel').style.display = 'flex';
  else if (v === 'toquery') runToQuery();
  else if (v === 'fromquery') runFromQuery();
  else if (v === 'totoml') runToToml();
  else if (v === 'fromtoml') runFromToml();
  else if (v === 'mock') runSchemaMock();
  else if (v === 'fold') runFoldOutput();
  else if (v === 'editout') openOutEdit();
  else if (v === 'workspace') openWs();
  else if (v === 'about') $('aboutPanel').style.display = 'flex';
  else if (v === 'cmd') openCmd();
});
/* ---------- R09 主搜索 → 树过滤联动 ---------- */
function syncTreeFilter(q) {
  if (currentMode !== 'tree' || currentValue === null) return;
  $('treeSearch').value = q || '';
  renderTreeRoot(currentValue, (q || '').trim() || undefined);
  treeBuilt = true;
}

