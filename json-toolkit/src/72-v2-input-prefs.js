/* ---------- R04：输入保存可见化 ---------- */
function saveInputSafely(text) {
  const ok = lsSet('jtk_input', text);
  if (!ok) showNotice('⚠ 本地存储不可用或容量已满：本次输入仅保存在内存中，刷新页面会丢失，建议先「下载」备份。');
  else if (isStorageDegraded()) storageDegraded = false;
  return ok;
}

/* ---------- R11：可读性开关 ---------- */
function applyViewOpts() {
  const b = document.body;
  b.classList.toggle('wrap-out', !!($('wrapOut') && $('wrapOut').checked));
  b.classList.toggle('single-pane', !!($('layoutMode') && $('layoutMode').value === 'single'));
  b.classList.toggle('max-out', !!($('maxOut') && $('maxOut').checked));
  const fs = $('fontSize') ? $('fontSize').value : '13';
  document.documentElement.style.setProperty('--code-fs', fs + 'px');
  if (typeof syncHeadHeights === 'function') { try { syncHeadHeights(); } catch (e) {} }
}

