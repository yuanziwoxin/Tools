/* ---- 全文搜索 ---- */
function searchOpts() {
  return {
    caseSensitive: !!($('searchCase') && $('searchCase').checked),
    wholeWord: !!($('searchWhole') && $('searchWhole').checked)
  };
}
/* \b 只认 ASCII \w，中文/假名两侧都被当成"非词"，全词搜索永远 0 命中。
   这里按连续词字符判定，并把组合附加符号（如 U+0307）视为词的一部分。 */
const WORD_CH_RE = /[\w\u0300-\u036f\u00c0-\u024f\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/;
function isWholeWordAt(text, start, end) {
  const before = start > 0 ? text.charAt(start - 1) : '';
  const after = end < text.length ? text.charAt(end) : '';
  return (!before || !WORD_CH_RE.test(before)) && (!after || !WORD_CH_RE.test(after));
}
function foldCh(c) { const l = String(c).toLowerCase(); return l.charAt(0) || c; }
function findMatches(text, query, useRegex, opts) {
  const matches = [];
  if (!query) return matches;
  const o = opts || { caseSensitive: false, wholeWord: false };
  const cs = !!o.caseSensitive, ww = !!o.wholeWord;
  let re;
  if (useRegex) {
    try { re = new RegExp(query, 'g' + (cs ? '' : 'i')); } catch (e) { return { error: e.message }; }
  } else {
    // 直接在原文上匹配。旧实现匹配 text.toLowerCase() 后拿偏移回原文截取，
    // İ(1 码元)→i+U+0307(2 码元) 这类折叠会改变长度，导致后续命中整体错位。
    const escRe = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    re = new RegExp(escRe, 'g' + (cs ? '' : 'i'));
  }
  const collect = function (m) {
    if (m[0] === '') return;
    if (ww && !isWholeWordAt(text, m.index, m.index + m[0].length)) return;
    matches.push({ start: m.index, end: m.index + m[0].length });
  };
  let m, guard = 0;
  while ((m = re.exec(text)) !== null && guard++ < 10000) { collect(m); if (m[0] === '') re.lastIndex++; }
  // JS 正则的 i 标志不把 İ 与 i 视为同一个字母；非 ASCII 且忽略大小写时改用逐字符折叠，
  // 保证命中偏移始终对应原文字符。
  if (!useRegex && !cs && /[^\x00-\x7f]/.test(text + query)) {
    matches.length = 0;
    const folded = Array.prototype.map.call(query, foldCh).join('');
    let pos = 0, g = 0;
    while (pos + folded.length <= text.length && g++ < 10000) {
      let hit = -1;
      for (let i = pos; i + folded.length <= text.length; i++) {
        let same = true;
        for (let j = 0; j < folded.length; j++) {
          if (foldCh(text.charAt(i + j)) !== folded.charAt(j)) { same = false; break; }
        }
        if (same) { hit = i; break; }
      }
      if (hit < 0) break;
      const end = hit + query.length;
      if (!ww || isWholeWordAt(text, hit, end)) matches.push({ start: hit, end: end });
      pos = Math.max(end, hit + 1);
    }
  }
  return matches;
}
function renderSearchInOutput(matches) {
  const raw = currentText == null ? '' : currentText;
  const sorted = matches.slice().sort(function (a, b) { return a.start - b.start; });
  let html = '', last = 0, idx = 0;
  for (const m of sorted) {
    if (m.start < last) continue;
    const before = raw.slice(last, m.start), inside = raw.slice(m.start, m.end);
    if (before) html += highlightJSON(before);
    html += '<mark class="srch" data-i="' + idx + '">' + highlightJSON(inside) + '</mark>';
    idx++; last = m.end;
  }
  if (last < raw.length) html += highlightJSON(raw.slice(last));
  output.innerHTML = html;
  return Array.prototype.slice.call(output.querySelectorAll('mark.srch'));
}
/* 输入区搜索高亮是覆盖在 textarea 上的透明镜像层，滚动位置必须与 textarea 保持一致，
   否则滚轮滚动文本时高亮会钉在原来的位置不动。 */
function syncSearchMirrorScroll() {
  if (!searchMark.classList.contains('show')) return;
  syncMarkScroll(input, searchMark);
}
function renderSearchInInput(matches) {
  const ta = input, ov = searchMark, inner = ov.querySelector('.mk-inner');
  syncMirrorStyle(ov, ta);
  const raw = ta.value;
  let html = '', last = 0, idx = 0;
  for (const m of matches) {
    if (m.start < last) continue;
    const line = raw.slice(0, m.start).split('\n').length;
    html += escapeHtml(raw.slice(last, m.start));
    html += '<mark class="srch" data-i="' + idx + '" data-line="' + line + '">' + escapeHtml(raw.slice(m.start, m.end)) + '</mark>';
    idx++; last = m.end;
  }
  html += escapeHtml(raw.slice(last));
  inner.innerHTML = html;
  ov.classList.add('show');
  syncMarkScroll(ta, ov);
  return Array.prototype.slice.call(inner.querySelectorAll('mark.srch'));
}
function clearSearch() {
  searchMark.classList.remove('show');
  searchMark.querySelector('.mk-inner').innerHTML = '';
  if (output.style.display !== 'none' && currentText != null) renderOutputText(currentText);
  allSearchMarks = []; searchCur = -1;
}
function runSearch() {
  const q = $('searchInput').value;
  clearSearch();
  if (!q) { $('searchCount').textContent = ''; renderSearchList(''); syncTreeFilter(''); return; }
  const useRe = $('searchRegex').checked;
  const opts = searchOpts();
  const mIn = findMatches(input.value, q, useRe, opts);
  let inMarks = [], outMarks = [];
  if (mIn && !mIn.error && mIn.length) inMarks = renderSearchInInput(mIn);
  if (currentMode === 'text' && currentText != null) {
    const mOut = findMatches(currentText, q, useRe, opts);
    if (mOut && !mOut.error && mOut.length) outMarks = renderSearchInOutput(mOut);
  }
  allSearchMarks = inMarks.concat(outMarks);
  if (allSearchMarks.length === 0) { $('searchCount').textContent = '0'; searchCur = -1; renderSearchList(q); syncTreeFilter(q); return; }
  searchCur = 0;
  $('searchCount').textContent = '1/' + allSearchMarks.length;
  updateSearchCur();
  renderSearchList(q);
  syncTreeFilter(q);
}
function updateSearchCur() {
  allSearchMarks.forEach(function (m, i) { m.classList.toggle('cur', i === searchCur); });
  const m = searchCur >= 0 ? allSearchMarks[searchCur] : null;
  if (!m) return;
  if (searchMark.contains(m)) {
    // 镜像层里的 mark 不能用 scrollIntoView：那只会滚动覆盖层自身，
    // textarea 不动，高亮反而与文本错位。改为把 textarea 滚到命中行后同步镜像层。
    const line = parseInt(m.getAttribute('data-line'), 10) || 1;
    const lh = parseFloat(getComputedStyle(input).lineHeight) || 20;
    input.scrollTop = Math.max(0, (line - 1) * lh - input.clientHeight / 2);
    syncMarkScroll(input, searchMark);
    gutter.scrollTop = input.scrollTop;
  } else {
    try { m.scrollIntoView({ block: 'center' }); } catch (e) {}
  }
}
function gotoSearch(delta) {
  if (!allSearchMarks.length) return;
  searchCur = (searchCur + delta + allSearchMarks.length) % allSearchMarks.length;
  $('searchCount').textContent = (searchCur + 1) + '/' + allSearchMarks.length;
  updateSearchCur();
}

