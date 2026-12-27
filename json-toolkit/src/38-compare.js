function exitCompare() {
  compareMode = false;
  compareView.classList.remove('show');
  $('panes').style.display = 'flex';
  $('btnDiff').classList.remove('active-toggle');
}
function showEditState() {
  diffShown = false;
  diffA.style.display = 'none'; diffB.style.display = 'none';
  clearMark(errA); clearMark(errB);
  inputA.style.display = ''; inputB.style.display = '';
  $('btnDiffEdit').style.display = 'none';
  cmpStatus.textContent = ''; cmpStatus.className = 'cmp-status';
}
function showCompareError(side, err) {
  const el = (side === 'a') ? errA : errB;
  const ta = (side === 'a') ? inputA : inputB;
  // 直接在对应输入框的原始文本上标记全部问题片段 + ^，文本框保持可编辑
  const probs = findProblems(ta.value, isLooseMode());
  markInPlace(ta, el, probs, err);
  let msg = '✗ JSON ' + (side === 'a' ? 'A' : 'B') + ' 解析失败（第 ' + err.line + ' 行，第 ' + err.col + ' 列）';
  if (err && err.message) msg += '：' + err.message;
  msg += (probs.length > 1 ? '（共 ' + probs.length + ' 处问题）' : '');
  if (!isLooseMode()) msg += '\n若含注释/单引号/尾逗号/无引号键，可勾选工具栏「宽松模式 (JSON5)」后重试。';
  cmpStatus.className = 'cmp-status';
  cmpStatus.textContent = msg;
}
function renderSideDiff(elm, lines, res, side) {
  let html = '', ln = 0;
  for (const r of res) {
    if (side === 'a') {
      if (r.t === 'eq' || r.t === 'del') {
        ln++;
        const cls = r.t === 'del' ? 'del' : 'eq';
        html += '<div class="dl ' + cls + '"><span class="lno">' + ln + '</span>' + escapeHtml(r.a) + '</div>';
      }
    } else {
      if (r.t === 'eq' || r.t === 'add') {
        ln++;
        const cls = r.t === 'add' ? 'add' : 'eq';
        html += '<div class="dl ' + cls + '"><span class="lno">' + ln + '</span>' + escapeHtml(r.b) + '</div>';
      }
    }
  }
  elm.innerHTML = html;
}
// 在单行文本中按搜索词/正则生成带 <mark class="srch"> 的转义 HTML；counter.n 用于全局定位序号
function highlightDiffLine(text, term, useRegex, counter) {
  if (!term) return escapeHtml(text);
  let matches = [];
  if (useRegex) {
    let re; try { re = new RegExp(term, 'gi'); } catch (e) { return escapeHtml(text); }
    let m, g = 0;
    while ((m = re.exec(text)) !== null && g++ < 5000) {
      if (m[0] === '') { re.lastIndex++; continue; }
      matches.push({ start: m.index, end: m.index + m[0].length });
    }
  } else {
    const q = term.toLowerCase(), t = text.toLowerCase(); let i = 0;
    while ((i = t.indexOf(q, i)) !== -1) { matches.push({ start: i, end: i + term.length }); i += term.length; }
  }
  if (!matches.length) return escapeHtml(text);
  let html = '', last = 0;
  for (const mm of matches) {
    html += escapeHtml(text.slice(last, mm.start));
    html += '<mark class="srch" data-i="' + (counter.n++) + '">' + escapeHtml(text.slice(mm.start, mm.end)) + '</mark>';
    last = mm.end;
  }
  html += escapeHtml(text.slice(last));
  return html;
}
// 统一渲染两侧 diff：支持「只看差异」过滤 + 搜索高亮；搜索命中序号跨两侧连续编号
function renderCompareDiff() {
  if (!lastDiffRes) return;
  const onlyDiff = $('onlyDiff').checked;
  const term = $('cmpSearchInput').value;
  const useRe = $('cmpSearchRegex').checked;
  const counter = { n: 0 };
  function sideHtml(elm, lines, res, side) {
    let html = '', orig = 0;
    for (const r of res) {
      let text = null, cls = null;
      if (side === 'a') {
        if (r.t === 'eq') { orig++; if (onlyDiff) continue; cls = 'eq'; text = r.a; }
        else if (r.t === 'del') { orig++; cls = 'del'; text = r.a; }
        else continue;
      } else {
        if (r.t === 'eq') { orig++; if (onlyDiff) continue; cls = 'eq'; text = r.b; }
        else if (r.t === 'add') { orig++; cls = 'add'; text = r.b; }
        else continue;
      }
      html += '<div class="dl ' + cls + '" data-ln="' + orig + '"><span class="lno">' + orig + '</span>' +
        highlightDiffLine(text, term, useRe, counter) + '</div>';
    }
    elm.innerHTML = html;
  }
  sideHtml(diffA, lastALines, lastDiffRes, 'a');
  sideHtml(diffB, lastBLines, lastDiffRes, 'b');
  cmpSearchMarks = [].concat(
    Array.prototype.slice.call(diffA.querySelectorAll('mark.srch')),
    Array.prototype.slice.call(diffB.querySelectorAll('mark.srch'))
  );
  if (cmpSearchMarks.length) { cmpSearchCur = 0; updateCmpSearchCur(); }
  else { cmpSearchCur = -1; }
  updateCmpSearchCount();
}
function updateCmpSearchCount() {
  const el = $('cmpSearchCount');
  if (!cmpSearchMarks.length) { el.textContent = $('cmpSearchInput').value ? '0' : ''; return; }
  el.textContent = (cmpSearchCur + 1) + '/' + cmpSearchMarks.length;
}
function updateCmpSearchCur() {
  cmpSearchMarks.forEach(function (m, i) { m.classList.toggle('cur', i === cmpSearchCur); });
  if (cmpSearchCur >= 0 && cmpSearchMarks[cmpSearchCur]) {
    try { cmpSearchMarks[cmpSearchCur].scrollIntoView({ block: 'center' }); } catch (e) {}
  }
}
function runCmpSearch() {
  renderCompareDiff();
}
function gotoCmpSearch(delta) {
  if (!cmpSearchMarks.length) return;
  cmpSearchCur = (cmpSearchCur + delta + cmpSearchMarks.length) % cmpSearchMarks.length;
  updateCmpSearchCount();
  updateCmpSearchCur();
}
$('btnDiff').addEventListener('click', function () {
  compareMode = !compareMode;
  if (compareMode) {
    compareView.classList.add('show');
    $('panes').style.display = 'none';
    if (!inputA.value.trim()) inputA.value = input.value;
    try { const b = localStorage.getItem('jtk_inputB'); if (b) inputB.value = b; } catch (e) {}
    $('btnDiff').classList.add('active-toggle');
    showEditState();
  } else {
    exitCompare();
  }
});
$('btnDiffClose').addEventListener('click', function () {
  if (compareMode) $('btnDiff').click();
});
$('btnDiffEdit').addEventListener('click', showEditState);
$('diffA').addEventListener('click', showEditState);
$('diffB').addEventListener('click', showEditState);
$('errA').addEventListener('click', showEditState);
$('errB').addEventListener('click', showEditState);
$('btnDiffRun').addEventListener('click', function () {
  try { localStorage.setItem('jtk_inputB', inputB.value); } catch (e) {}
  // 先回到编辑态基线：显示文本框、隐藏 diff/错误覆盖层，再重新解析
  inputA.style.display = ''; inputB.style.display = '';
  diffA.style.display = 'none'; diffB.style.display = 'none';
  clearMark(errA); clearMark(errB);
  diffSummary.style.display = 'none'; diffSummary.innerHTML = '';
  $('btnPatch').style.display = 'none';
  const pA = nativeParse(inputA.value);
  const pB = nativeParse(inputB.value);
  if (pA.error) {
    showCompareError('a', pA.error);
    pushCompareHistory(inputA.value, inputB.value, false);
    return;
  }
  if (pB.error) {
    showCompareError('b', pB.error);
    pushCompareHistory(inputA.value, inputB.value, false);
    return;
  }
  lastCmpA = pA.value; lastCmpB = pB.value;
  const ignore = $('ignoreOrder').checked;
  const omitList = parseIgnorePaths($('ignorePaths').value);
  const aSrc = omitPaths(pA.value, omitList);
  const bSrc = omitPaths(pB.value, omitList);
  const aVal = ignore ? canonicalize(aSrc) : aSrc;
  const bVal = ignore ? canonicalize(bSrc) : bSrc;
  const indentStr = '  ';
  const aTxt = JSON.stringify(aVal, null, indentStr);
  const bTxt = JSON.stringify(bVal, null, indentStr);
  inputA.value = aTxt; inputB.value = bTxt;
  // 结构化差异摘要（始终计算，超大文件也能给出结论）
  const sd = structuralDiff(aSrc, bSrc);
  renderDiffSummary(sd);
  const aLines = aTxt.split('\n');
  const bLines = bTxt.split('\n');
  if (aLines.length > DIFF_LINE_CAP || bLines.length > DIFF_LINE_CAP) {
    cmpStatus.className = 'cmp-status';
    cmpStatus.textContent = '⚠ 文档过大（任一侧超过 ' + DIFF_LINE_CAP + ' 行），已仅展示结构化差异摘要；如需逐行对比请缩减规模。';
    pushCompareHistory(aTxt, bTxt, false);
    return;
  }
  const res = diffLines(aLines, bLines);
  let del = 0, add = 0;
  res.forEach(function (r) { if (r.t === 'del') del++; else if (r.t === 'add') add++; });
  lastDiffRes = res; lastALines = aLines; lastBLines = bLines;
  diffPathMapA = buildPathMap(aLines);
  diffPathMapB = buildPathMap(bLines);
  renderCompareDiff();
  diffA.style.display = 'block'; diffB.style.display = 'block';
  inputA.style.display = 'none'; inputB.style.display = 'none';
  $('btnDiffEdit').style.display = '';
  diffShown = true;
  $('cntA').textContent = '· ' + aLines.length + ' 行';
  $('cntB').textContent = '· ' + bLines.length + ' 行';
  cmpStatus.className = 'cmp-status ok';
  cmpStatus.textContent = '✓ 对比完成 · 差异 ' + (del + add) + ' 处（A 独有 ' + del + ' / B 独有 ' + add + '）' + (ignore ? '（已忽略键顺序）' : '');
  $('btnPatch').style.display = '';
  pushCompareHistory(aTxt, bTxt, true);
});
$('btnPatch').addEventListener('click', function () {
  if (lastCmpA == null || lastCmpB == null) { cmpStatus.className = 'cmp-status'; cmpStatus.textContent = '请先成功对比后再生成 Patch'; return; }
  if (compareMode) $('btnDiff').click(); // 退出对比，回到主面板展示 Patch 结果
  const patch = genPatch(lastCmpA, lastCmpB);
  if (patch.length > 5000) cmpStatus.className = 'cmp-status'; cmpStatus.textContent = '⚠ 差异过大，Patch 超过 5000 条，已截断展示前 5000 条。';
  const text = JSON.stringify(patch.slice(0, 5000), null, 2);
  showFormatted(text, patch, '✓ JSON Patch · ' + Math.min(patch.length, 5000) + ' 条');
  pushFormatHistory('topatch', true);
});

/* 对比模式增强：只看差异 / 同步滚动 / 搜索 */
$('onlyDiff').addEventListener('change', function () { if (diffShown) renderCompareDiff(); });
$('cmpSearchInput').addEventListener('input', runCmpSearch);
$('cmpSearchRegex').addEventListener('change', runCmpSearch);
$('cmpSearchPrev').addEventListener('click', function () { gotoCmpSearch(-1); });
$('cmpSearchNext').addEventListener('click', function () { gotoCmpSearch(1); });
$('cmpSearchInput').addEventListener('keydown', function (e) {
  if (e.key === 'Enter') { e.preventDefault(); gotoCmpSearch(e.shiftKey ? -1 : 1); }
});
// 双边同步滚动（按比例同步，防回环）
let _syncLock = false;
function _raf(fn) { if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(fn); return setTimeout(fn, 0); }
function syncScroll(src, dst) {
  if (!diffShown || !$('syncScroll').checked) return;
  if (_syncLock) return;
  const sMax = src.scrollHeight - src.clientHeight;
  const dMax = dst.scrollHeight - dst.clientHeight;
  if (sMax <= 0 || dMax <= 0) { dst.scrollTop = src.scrollTop; return; }
  _syncLock = true;
  dst.scrollTop = (src.scrollTop / sMax) * dMax;
  _raf(function () { _syncLock = false; });
}
diffA.addEventListener('scroll', function () { syncScroll(diffA, diffB); });
diffB.addEventListener('scroll', function () { syncScroll(diffB, diffA); });


/* 解码辅助弹窗 */
