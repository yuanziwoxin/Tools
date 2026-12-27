function applyTheme(t) {
  if (t === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  else document.documentElement.removeAttribute('data-theme');
  $('btnTheme').textContent = (t === 'dark') ? '亮色' : '暗色';
  try { localStorage.setItem('jtk_theme', t); } catch (e) {}
}
$('btnTheme').addEventListener('click', function () {
  const cur = document.documentElement.getAttribute('data-theme');
  applyTheme(cur === 'dark' ? 'light' : 'dark');
});

/* 键盘快捷键 + 粘贴自动格式化 */
document.addEventListener('keydown', function (e) {
  if (e.ctrlKey || e.metaKey) {
    if (e.key === 'Enter') { e.preventDefault(); $('btnFormat').click(); }
    else if (e.shiftKey && (e.key === 'M' || e.key === 'm')) { e.preventDefault(); $('btnMinify').click(); }
    else if (e.shiftKey && (e.key === 'V' || e.key === 'v')) { e.preventDefault(); $('btnValidate').click(); }
  }
});
input.addEventListener('paste', function () {
  setTimeout(function () {
    const p = nativeParse(input.value);
    if (!p.error && input.value.trim() !== '') { $('btnFormat').click(); }
  }, 0);
});

/* 拖拽文件载入 */
['dragenter', 'dragover'].forEach(function (ev) {
  editor.addEventListener(ev, function (e) { e.preventDefault(); editor.classList.add('dragover'); });
});
['dragleave', 'drop'].forEach(function (ev) {
  editor.addEventListener(ev, function (e) { e.preventDefault(); editor.classList.remove('dragover'); });
});
editor.addEventListener('drop', function (e) {
  const file = e.dataTransfer.files && e.dataTransfer.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function () {
    input.value = String(reader.result);
    try { localStorage.setItem('jtk_input', input.value); } catch (err) {}
    updateGutter();
    $('btnFormat').click();
  };
  reader.readAsText(file);
});

input.addEventListener('keydown', function (e) {
  if (e.key === 'Tab') {
    e.preventDefault();
    const s = this.selectionStart, en = this.selectionEnd;
    this.value = this.value.substring(0, s) + '  ' + this.value.substring(en);
    this.selectionStart = this.selectionEnd = s + 2;
  }
});
/* 错误标记镜像层：滚动同步、编辑即清除、窗口缩放重定位 */
input.addEventListener('scroll', function () { syncMarkScroll(input, inputMark); });
input.addEventListener('input', clearInputMark);
inputA.addEventListener('scroll', function () { syncMarkScroll(inputA, errA); });
inputB.addEventListener('scroll', function () { syncMarkScroll(inputB, errB); });
inputA.addEventListener('input', function () { clearMark(errA); });
inputB.addEventListener('input', function () { clearMark(errB); });
window.addEventListener('resize', function () {
  if (inputMark.classList.contains('show')) syncMarkScroll(input, inputMark);
  if (errA.classList.contains('show')) syncMarkScroll(inputA, errA);
  if (errB.classList.contains('show')) syncMarkScroll(inputB, errB);
});

/* 对比模式：左右两个并列输入框，点「对比」自动格式化并在两侧内联高亮差异 */
