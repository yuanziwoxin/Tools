/* ---------------- UI 绑定 ---------------- */
const $ = function (id) { return document.getElementById(id); };
const input = $('input');
const gutter = $('gutter');
const editor = $('editor');
const statusEl = $('status');
const outWrap = $('outWrap');
const output = $('output');
const tree = $('tree');
const treeRoot = $('treeRoot');
const meta = $('meta');
const resultTag = $('resultTag');
/* ② 输出结果 后的醒目成功/失败标识：ok=绿、err=红、warn=黄；传空字符串即隐藏 */
function setResultTag(text, kind) {
  resultTag.textContent = text || '';
  resultTag.className = 'result-tag' + (kind ? ' ' + kind : '');
}
const getStatus = $('getStatus');
const getWrap = $('getWrap');
const errView = $('errView');
const inputMark = $('inputMark');
const compareView = $('compareView');
const inputA = $('inputA');
const inputB = $('inputB');
const diffA = $('diffA');
const diffB = $('diffB');
const errA = $('errA');
const errB = $('errB');
const cmpStatus = $('cmpStatus');
let compareMode = false;
let diffShown = false;
let diffPathMapA = null, diffPathMapB = null;
let lastDiffRes = null, lastALines = null, lastBLines = null;
let cmpSearchMarks = [], cmpSearchCur = -1;

let currentText = '';
let currentValue = null;
let currentExt = 'json';
let currentMode = 'text';
let treeBuilt = false;
let errorLine = null;

/* 行号 */
function updateGutter() {
  const n = Math.max(1, input.value.split('\n').length);
  let html = '';
  for (let k = 1; k <= n; k++) {
    html += '<div class="ln' + (k === errorLine ? ' err' : '') + '" data-line="' + k + '">' + k + '</div>';
  }
  gutter.innerHTML = html;
  gutter.scrollTop = input.scrollTop;
}
gutter.addEventListener('click', function (e) {
  const t = e.target.closest('.ln');
  if (t) jumpToLine(parseInt(t.getAttribute('data-line'), 10));
});
input.addEventListener('scroll', function () { gutter.scrollTop = input.scrollTop; });
input.addEventListener('input', onInputChanged);
input.addEventListener('keyup', updateCaret);
input.addEventListener('click', updateCaret);
input.addEventListener('select', updateCaret);
function updateCaret() {
  if (!document.getElementById('caretInfo')) return;
  const pos = input.selectionStart == null ? 0 : input.selectionStart;
  const before = input.value.slice(0, pos);
  const lines = before.split('\n');
  const line = lines.length;
  const col = lines[lines.length - 1].length + 1;
  document.getElementById('caretInfo').textContent = '行 ' + line + ', 列 ' + col;
}
let autoTimer = null;
let undoStack = [];
function pushUndo(t) { undoStack.push(t); if (undoStack.length > 50) undoStack.shift(); }
/* 格式化只改空白/缩进，按「光标前非空白字符数」把位置从旧文本映射到新文本，避免绝对偏移错位 */
function remapCaret(oldText, oldPos, newText) {
  let n = 0;
  const lim = Math.min(oldPos, oldText.length);
  for (let i = 0; i < lim; i++) if (!/\s/.test(oldText[i])) n++;
  if (n === 0) return 0;
  let c = 0;
  for (let i = 0; i < newText.length; i++) {
    if (!/\s/.test(newText[i])) { c++; if (c === n) return i + 1; }
  }
  return newText.length;
}
function renderRiskNotice(text) {
  const r = scanJsonRisks(text);
  if (!r.dups.length && !r.bigs.length) { hideNotice(); return r; }
  let h = '<button class="nt-close" title="关闭">×</button>';
  if (r.dups.length) h += '<div>⚠ <b>重复键 ' + r.dups.length + ' 处</b>：' + r.dups.slice(0, 8).map(function (d) { return '<code>' + escapeHtml(d.path) + '</code>（第 ' + d.line + ' 行）'; }).join('、') + (r.dups.length > 8 ? ' …' : '') + ' —— 解析时后者会静默覆盖前者。</div>';
  if (r.bigs.length) h += '<div>⚠ <b>超精度数字 ' + r.bigs.length + ' 处</b>：' + r.bigs.slice(0, 5).map(function (b) { return '<code>' + escapeHtml(b.raw) + '</code> → ' + b.approx; }).join('、') + (r.bigs.length > 5 ? ' …' : '') + '。可开启「精度安全模式」以字符串保留原文。</div>';
  showNotice(h);
  return r;
}
function showNotice(html, kind) {
  const n = $('notice');
  n.innerHTML = html;
  n.className = 'notice show' + (kind === 'info' ? ' info' : '');
}
function hideNotice() { const n = $('notice'); n.className = 'notice'; n.innerHTML = ''; }
function onInputChanged() {
  // 手动编辑时搜索高亮镜像层必须重算，否则会显示已被删除的旧命中
  if ($('searchInput').value) {
    const sy = input.scrollTop, sl = input.scrollLeft;
    runSearch();
    input.scrollTop = sy; input.scrollLeft = sl;
    syncSearchMirrorScroll();
    gutter.scrollTop = sy;
  } else if (searchMark.classList.contains('show')) clearSearch();
  updateGutter();
  updateCaret();
  saveInputSafely(input.value);
  if ($('autoFormat').checked) {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(function () {
      const p = nativeParse(input.value);
      if (!p.error) {
        const r = formatJSON(input.value, $('indent').value, $('sortKeys').checked);
        if (r.ok) {
          const oldText = input.value, oldPos = input.selectionStart;
          const sy = input.scrollTop;
          if (r.text !== oldText) {
            pushUndo(oldText);               // 程序赋值会清空原生 undo 栈，先自行留档
            input.value = r.text;
            const np = remapCaret(oldText, oldPos, r.text);
            try { input.setSelectionRange(np, np); } catch (e) {}
          }
          input.scrollTop = sy;
          updateGutter(); updateCaret();
          clearInputMark();
          if (statusEl.className.indexOf('err') >= 0 || currentExt === 'json') {
            let out = r.text;
            if ($('escapeUnicode').checked) out = escapeNonAscii(out);
            showFormatted(out, r.value, '✓ 自动格式化 · ' + out.length + ' 字符');
          }
          renderRiskNotice(input.value);
          if ($('searchInput').value) runSearch();
        }
      }
    }, LIMITS.AUTO_FORMAT_MS);
  }
}
/* Ctrl+Z：自动格式化重写过输入时优先用自建撤销栈还原（原生 undo 已被程序赋值清空） */
document.addEventListener('keydown', function (e) {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z') && document.activeElement === input && undoStack.length) {
    e.preventDefault();
    input.value = undoStack.pop();
    updateGutter(); updateCaret(); clearInputMark(); hideNotice();
  }
});
$('notice').addEventListener('click', function (e) {
  if (e.target.classList && e.target.classList.contains('nt-close')) hideNotice();
});

function jumpToLine(line) {
  const lines = input.value.split('\n');
  let idx = 0;
  for (let i = 0; i < line - 1 && i < lines.length; i++) idx += lines[i].length + 1;
  input.focus();
  input.setSelectionRange(idx, idx);
  const lh = 20;
  input.scrollTop = Math.max(0, (line - 1) * lh - input.clientHeight / 2);
  gutter.scrollTop = input.scrollTop;
}

/* 输出模式切换 */
function countNodes(v) {
  let n = 0;
  (function walk(x) {
    n++;
    if (x === null || typeof x !== 'object') return;
    if (Array.isArray(x)) x.forEach(walk);
    else Object.keys(x).forEach(function (k) { walk(x[k]); });
  })(v);
  return n;
}
function setMode(m) {
  currentMode = m;
  errView.style.display = 'none';
  $('segText').classList.toggle('active', m === 'text');
  $('segTree').classList.toggle('active', m === 'tree');
  if (m === 'tree') {
    if (!$('treeSearch').value && $('searchInput').value) $('treeSearch').value = $('searchInput').value;
    if (currentValue !== null) {
      if (!treeBuilt) {
        renderTreeRoot(currentValue, $('treeSearch').value.trim() || undefined);
        treeBuilt = true;
      }
    } else {
      treeRoot.innerHTML = '<div class="tv-meta">当前无可显示数据（请先格式化 / 解析出数据，或当前为对比结果）。</div>';
    }
    output.style.display = 'none';
    tree.style.display = 'block';
  } else {
    output.style.display = 'block';
    tree.style.display = 'none';
  }
}
$('segText').addEventListener('click', function () { setMode('text'); });
$('segTree').addEventListener('click', function () { setMode('tree'); });

function showFormatted(text, value, metaText) {
  currentText = text; currentValue = value; currentExt = 'json'; treeBuilt = false;
  clearInputMark();
  treeRoot.innerHTML = '';
  errView.style.display = 'none';
  output.style.display = 'block';
  renderOutputText(text);
  meta.textContent = '';
  statusEl.className = 'status'; statusEl.textContent = '';
  errorLine = null; updateGutter();
  setResultTag(metaText, 'ok');
  setMode('text');
}
function showRaw(text, metaText, ext) {
  currentText = text; currentValue = null; currentExt = ext || 'txt'; treeBuilt = false;
  clearInputMark();
  treeRoot.innerHTML = '';
  errView.style.display = 'none';
  output.style.display = 'block';
  output.textContent = text;
  meta.textContent = '';
  statusEl.className = 'status'; statusEl.textContent = '';
  errorLine = null; updateGutter();
  setResultTag(metaText, 'ok');
  setMode('text');
}

/* 错误位置直接在原文（输入框）里标记：扫描出全部非法片段，透明镜像覆盖层逐个高亮（红底 + ^ 列定位符），不挡编辑 */
/* 扫描文本中所有明显的非法 JSON 片段，返回每个片段的字符区间（start/end 为字符偏移，line/col 为起始行列） */
function findProblems(text, loose) {
  const problems = [];
  const n = text.length;
  if (n > 200000) return problems; // 超大文本仅依赖主解析器报错
  let i = 0, line = 1, col = 1;
  const stack = []; // 每帧 {type:'obj'|'arr', phase:'key'|'value'|'colon'|'comma'} 用于判断当前是否处于「键位置」
  function pushP(s, e, sl, sc, msg) { if (e <= s) e = s + 1; problems.push({ start: s, end: e, line: sl, col: sc, msg: msg }); }
  function isWS(c){ return c===' '||c==='\t'||c==='\r'||c==='\n'; }
  function top(){ return stack[stack.length-1]; }
  function noteValue(){ // 当前容器刚消费了一个值
    const t = top();
    if (!t) return;
    if (t.type==='obj' && t.phase==='value') t.phase='comma';
    else if (t.type==='arr' && t.phase==='value') t.phase='comma';
  }
  function handlePunct(c){
    if (c==='{'){ noteValue(); stack.push({type:'obj', phase:'key'}); }
    else if (c==='['){ noteValue(); stack.push({type:'arr', phase:'value'}); }
    else if (c==='}'){ if(top() && top().type==='obj') stack.pop(); else pushP(i,i+1,line,col,'多余的 }'); noteValue(); }
    else if (c===']'){ if(top() && top().type==='arr') stack.pop(); else pushP(i,i+1,line,col,'多余的 ]'); noteValue(); }
    else if (c===':'){ const t=top(); if(t && t.type==='obj' && t.phase==='colon') t.phase='value'; }
    else if (c===','){
      let j=i+1; while(j<n && isWS(text[j])) j++;
      if (text[j]==='}'||text[j]===']'){ if(!loose) pushP(i,i+1,line,col,'尾随逗号在 JSON 中不被允许'); }
      const t=top();
      if (t && t.phase==='comma'){ if (t.type==='obj') t.phase='key'; else t.phase='value'; }
    }
  }
  const NUM = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/;
  const NUM5 = /^[+-]?(?:0x[0-9a-fA-F]+|0[0-7]+|(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)(?:[eE][+-]?[0-9]+)?|Infinity|NaN)$/;
  while (i < n) {
    const c = text[i];
    if (isWS(c)){ if(c==='\n'){line++;col=1;} else col++; i++; continue; }
    // 注释
    if (c==='/' && (text[i+1]==='/'||text[i+1]==='*')) {
      const s=i, sl=line, sc=col;
      if (text[i+1]==='/'){ while(i<n && text[i]!=='\n'){ col++; i++; } }
      else { i+=2; col+=2; while(i<n && !(text[i]==='*'&&text[i+1]==='/')){ if(text[i]==='\n'){line++;col=1;} else col++; i++; } if(i<n){i+=2;col+=2;} }
      if(!loose) pushP(s, i, sl, sc, '注释在 JSON 中不被允许');
      continue;
    }
    // 双引号字符串
    if (c==='"') {
      const t = top();
      const atKey = !!(t && t.type==='obj' && t.phase==='key');
      const s=i, sl=line, sc=col; i++; col++; let term=false;
      while(i<n){ const d=text[i];
        if(d==='\\'){ i+=2; col+=2; continue; }
        if(d==='\n'){ line++; col=1; i++; pushP(s, i, sl, sc, '字符串未闭合（遇到换行）'); term=true; break; }
        if(d==='"'){ i++; col++; term=true; break; }
        i++; col++;
      }
      if(!term) pushP(s, i, sl, sc, '字符串未闭合（已到结尾）');
      if (atKey && t) t.phase='colon'; else noteValue();
      continue;
    }
    // 单引号字符串
    if (c==="'") {
      const t = top();
      const atKey = !!(t && t.type==='obj' && t.phase==='key');
      const s=i, sl=line, sc=col; i++; col++; let term=false;
      while(i<n){ const d=text[i];
        if(d==='\\'){ i+=2; col+=2; continue; }
        if(d==='\n'){ line++; col=1; i++; pushP(s, i, sl, sc, '单引号字符串未闭合'); term=true; break; }
        if(d==="'"){ i++; col++; term=true; break; }
        i++; col++;
      }
      if(!term) pushP(s, i, sl, sc, '单引号字符串未闭合');
      if(!loose) pushP(s, i, sl, sc, '单引号字符串在 JSON 中不被允许');
      if (atKey && t) t.phase='colon'; else noteValue();
      continue;
    }
    // 省略号 ...（非法占位符，任何模式都不允许）
    if (c==='.' && text[i+1]==='.' && text[i+2]==='.') {
      const s=i, sl=line, sc=col; i+=3; col+=3;
      pushP(s, i, sl, sc, '非法占位符 "..."（不是合法 JSON）');
      continue;
    }
    // 标点
    if (c==='{'||c==='}'||c==='['||c===']'||c===':'||c===',') { handlePunct(c); i++; col++; continue; }
    // 裸词（标识符 / 数字 / 关键字 / 非法 token）
    if (/[A-Za-z_$\-0-9+]/.test(c) || (c==='.' && /[0-9]/.test(text[i+1]||''))) {
      const s=i, sl=line, sc=col; let word='';
      while(i<n && /[A-Za-z0-9_$.+\-]/.test(text[i])){ if(text[i]==='\n'){line++;col=1;} else col++; word+=text[i]; i++; }
      const t = top();
      const atKey = !!(t && t.type==='obj' && t.phase==='key');
      if (atKey) {
        // 键位置：合法键必须是双引号字符串（宽松下也允许无引号标识符）
        if (/^NaN$/i.test(word) || /^Infinity$/i.test(word) || /^-Infinity$/i.test(word)) {
          if (!loose) pushP(s, i, sl, sc, '对象键必须用双引号包裹');
          t.phase='colon';
        } else if (/^undefined$/i.test(word)) {
          pushP(s, i, sl, sc, 'undefined 不是合法 JSON 键'); t.phase='colon';
        } else if (word==='true'||word==='false'||word==='null' || NUM.test(word) || (loose && NUM5.test(word))) {
          if (!loose) pushP(s, i, sl, sc, '对象键必须用双引号包裹');
          t.phase='colon';
        } else {
          if (!loose) pushP(s, i, sl, sc, '对象键必须用双引号包裹（无引号键）');
          t.phase='colon';
        }
      } else {
        const atValue = !t || (t.type==='arr'&&t.phase==='value') || (t.type==='obj'&&t.phase==='value');
        if (word==='true'||word==='false'||word==='null') { noteValue(); }
        else if (/^NaN$/i.test(word) || /^Infinity$/i.test(word) || /^-Infinity$/i.test(word)) { if (loose) noteValue(); else pushP(s, i, sl, sc, word + ' 不是合法 JSON 值'); }
        else if (/^undefined$/i.test(word)) { pushP(s, i, sl, sc, 'undefined 不是合法 JSON 值'); if (atValue) noteValue(); }
        else if (NUM.test(word) || (loose && NUM5.test(word))) { noteValue(); }
        else { pushP(s, i, sl, sc, '非法 token：' + word); if (atValue) noteValue(); }
      }
      continue;
    }
    // 其它非法字符
    { const s=i, sl=line, sc=col; i++; col++; pushP(s, i, sl, sc, '非法字符 "'+c+'"'); continue; }
  }
  return problems;
}
function offsetOf(text, line, col){
  let l=1, idx=0;
  while (l < line && idx < text.length) { if (text[idx]==='\n') l++; idx++; }
  return idx + (col - 1);
}
function buildMarkHTML(textValue, problems) {
  if (!problems || !problems.length) return '';
  const spans = problems.slice().sort(function (a, b) { return a.start - b.start; });
  let html = '', pos = 0;
  for (let k = 0; k < spans.length; k++) {
    const sp = spans[k];
    let s = Math.max(0, sp.start), e = Math.min(textValue.length, sp.end);
    if (e <= pos) continue; // 跳过重叠
    if (s > pos) html += escapeHtml(textValue.slice(pos, s));
    const chunk = textValue.slice(s, e);
    html += '<span class="mk-ch">' + escapeHtml(chunk) + '<span class="mk-caret">^</span></span>';
    pos = e;
  }
  if (pos < textValue.length) html += escapeHtml(textValue.slice(pos));
  return '<div class="mk-inner">' + html + '</div>';
}
function syncMirrorStyle(markEl, ta) {
  const cs = getComputedStyle(ta);
  markEl.style.fontFamily = cs.fontFamily;
  markEl.style.fontSize = cs.fontSize;
  markEl.style.fontWeight = cs.fontWeight;
  markEl.style.lineHeight = cs.lineHeight;
  markEl.style.padding = cs.padding;
  markEl.style.whiteSpace = cs.whiteSpace;
  markEl.style.wordBreak = cs.wordBreak;
  markEl.style.overflowWrap = cs.overflowWrap;
  markEl.style.letterSpacing = cs.letterSpacing;
  markEl.style.tabSize = cs.tabSize;
  markEl.style.textIndent = cs.textIndent;
}
function syncMarkScroll(ta, markEl) {
  markEl.scrollTop = ta.scrollTop;
  markEl.scrollLeft = ta.scrollLeft;
}
function markInPlace(ta, markEl, problems, err) {
  let probs = problems || [];
  if (!probs.length && err && err.line != null) {
    const s = offsetOf(ta.value, err.line, err.col);
    probs = [{ start: s, end: s + 1, line: err.line, col: err.col, msg: err.message || '解析错误' }];
  }
  syncMirrorStyle(markEl, ta);
  markEl.innerHTML = buildMarkHTML(ta.value, probs);
  markEl.style.display = ''; // 清除内联 display:none，改由 .show 类控制显隐
  markEl.classList.add('show');
  syncMarkScroll(ta, markEl);
}
function clearMark(markEl) {
  markEl.classList.remove('show');
  markEl.innerHTML = '';
}
function clearInputMark() { clearMark(inputMark); }
function showError(msg, err) {
  // 直接在输入框的原始文本上标记全部问题位置（红底白字高亮完整片段 + ^ 列定位符），文本仍可编辑
  errorLine = (err && err.line != null) ? err.line : null;
  updateGutter();
  const probs = findProblems(input.value, isLooseMode());
  markInPlace(input, inputMark, probs, err);
  // 报错信息以红色字体显示在输出结果框内（更醒目），不占用标题栏按钮左侧区域
  let detail = msg;
  if (err && err.line != null) {
    detail += '（第 ' + err.line + ' 行，第 ' + err.col + ' 列';
    if (probs.length > 1) detail += '，共 ' + probs.length + ' 处问题';
    detail += '）';
  }
  // 非报错性质的提示（宽松模式建议）另起一行，避免与报错信息混在一起
  if (!isLooseMode()) detail += '\n若含注释 / 单引号 / 尾逗号 / 无引号键，可勾选工具栏「宽松模式 (JSON5)」后重试。';
  statusEl.className = 'status err show';
  statusEl.textContent = detail;
  setResultTag('✗ 解析失败', 'err');
  meta.textContent = '';
  // 清空输出区残留内容，避免与红字报错叠加
  output.textContent = '';
  errView.style.display = 'none';
}

/* 树视图构建（filter 为搜索关键字，仅渲染命中节点及其祖先） */
