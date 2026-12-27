function runDecode() {
  const v = $('decodeInput').value.trim();
  const el = $('decodeResult');
  if (!v) { el.className = 'getmsg'; el.textContent = ''; return; }
  const hints = tryDecode(v);
  if (hints.length === 0) {
    el.className = 'getmsg warn show';
    el.textContent = '未识别到时间戳或 Base64 编码（可输入 10/13 位时间戳，或标准 Base64 字符串）';
  } else {
    el.className = 'getmsg ok show';
    el.textContent = '识别结果：\n' + hints.join('\n');
  }
}
$('btnDecode').addEventListener('click', function () {
  const p = $('decodePanel');
  const show = p.style.display === 'none' || p.style.display === '';
  p.style.display = show ? 'flex' : 'none';
  if (show) { $('decodeInput').value = ''; $('decodeResult').className = 'getmsg'; $('decodeInput').focus(); }
  $('btnDecode').classList.toggle('active-toggle', show);
});
$('btnDecodeClose').addEventListener('click', function () {
  $('decodePanel').style.display = 'none';
  $('btnDecode').classList.remove('active-toggle');
});
$('decodePanel').addEventListener('click', function (e) { if (e.target === this) this.style.display = 'none'; });
$('decodeInput').addEventListener('input', runDecode);

/* 历史记录：保留最近一段时间的格式化 / 对比操作，点击即可恢复 */
/* 安全存储：localStorage 在部分环境（如 file:// 隐私模式）会被禁用，
   此时自动退化为内存存储，保证历史功能在本次会话内仍可用 */
