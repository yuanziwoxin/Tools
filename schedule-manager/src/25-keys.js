/* =====================================================================
   键盘快捷键（P2-2）
   日程工具是高频录入场景，而此前全站只处理 Enter / Escape 两个键：想新建要摸鼠标、
   想翻到下周要点按钮、想回今天要点按钮。这里补齐一组。

   三条守卫规则放在最前面，它们比"支持哪些键"更重要：
     1) 正在输入（INPUT / TEXTAREA / SELECT / contentEditable）时一律不劫持。
        否则在标题框里打一个 "n" 就会弹出新建框、打一个 "t" 就跳回今天——
        这是快捷键最典型的翻车方式，而它只在用户打字时才暴露。
     2) 弹框打开时只放行 Esc，其余交给表单自己处理。
     3) 带 Ctrl / ⌘ / Alt 的一律不劫持（Ctrl+Z 撤销除外），不抢浏览器自身快捷键。

   翻页不自己算日期，而是**去点现成的按钮**（[data-act=shift] 那一排）。
   这样快捷键和按钮走的是同一条代码路径，不会出现"按钮翻一周、快捷键翻一天"的漂移。
   ===================================================================== */
var UNDO = [], UNDO_MAX = 12, UNDO_SKIP = 2 * 1024 * 1024, UNDO_LOCK = false, PREV_JSON = '';
function kbTyping(el) {
  if (!el || !el.tagName) return false;
  var tg = String(el.tagName).toUpperCase();
  return tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || el.isContentEditable === true;
}
function kbDlgOpen() {
  var m = document.getElementById('mask');
  return !!(m && m.innerHTML && m.className.indexOf('hide') < 0);
}
/* ---------- 撤销（Ctrl / ⌘ + Z） ----------
   快照做在 save() 里，而不是散在各个按钮里：save() 是**唯一**的写入点，任何改动
   都必然经过它，所以能抓到全部变更；反过来，在每个业务按钮里补一次入栈迟早会漏。
   PREV_JSON 是上一次落盘时的快照，也就是"本次修改之前"的状态。
   两次落盘内容相同时不入栈 —— 否则那些"顺手 save() 一下"的写法会把撤销栈塞满空操作。 */
function undoPush(prevJson, nowJson) {
  if (UNDO_LOCK) return;
  if (!prevJson || prevJson === nowJson) return;
  if (prevJson.length > UNDO_SKIP) return;   /* 数据太大就不留快照，免得内存被撑爆 */
  UNDO.push(prevJson);
  if (UNDO.length > UNDO_MAX) UNDO.shift();
}
function undoDepth() { return UNDO.length; }
function undoRestore() {
  if (!UNDO.length) { toast('没有可撤销的操作'); return false; }
  var s = UNDO.pop(), o = null;
  try { o = JSON.parse(s); } catch (e) { o = null; }
  if (!o || !Array.isArray(o.tasks)) { toast('撤销失败：快照已损坏，数据未改动'); return false; }
  /* 走与 load() 同一套补齐，避免还原出一个缺字段的半成品 */
  o.groups = o.groups || []; o.members = o.members || []; o.goals = o.goals || [];
  o.trash = Array.isArray(o.trash) ? o.trash : [];
  if (!(Array.isArray(o.domains) && o.domains.length)) {
    o.domains = [{ id: 'work', n: '工作', hex: '#378ADD' }, { id: 'study', n: '学习', hex: '#7F77DD' }, { id: 'life', n: '生活', hex: '#1D9E75' }];
  }
  o.tasks.forEach(normTask);
  o.remind = o.remind || defRemind();
  S = o;
  /* 撤销本身不该再进撤销栈，否则 Ctrl+Z 会在两个状态之间来回跳 */
  UNDO_LOCK = true;
  try { save(); } finally { UNDO_LOCK = false; }
  render();
  toast('已撤销上一步' + (UNDO.length ? '（还可撤销 ' + UNDO.length + ' 步）' : '（已到最早）'));
  return true;
}
/* ---------- 翻页：去点现成的按钮，不另算一套日期 ---------- */
function kbShiftBtn(dir) {
  var act = 'shift', n = dir;
  if (ptab === 'day' || ptab === 'chain') n = dir;
  else if (ptab === 'week') n = dir * 7;
  else if (ptab === 'month') { act = 'shiftm'; n = dir; }
  else if (ptab === 'year') { act = 'shifty'; n = dir; }
  else if (ptab === 'cal') { if (calLevel === 'days') { act = 'shiftm'; n = dir; } else { act = 'shifty'; n = dir; } }
  else if (ptab === 'gantt') act = 'gshift';
  else if (ptab === 'stats') act = 'statshift';
  else return null;
  return document.querySelector('[data-act="' + act + '"][data-n="' + n + '"]');
}
var KB_SHORTCUTS = [
  ['/', '聚焦搜索框'],
  ['n', '新建日程'],
  ['t', '回到今天 / 本周 / 本月'],
  ['←  →', '上一个 / 下一个周期（随当前视图：日 / 周 / 月 / 年 / 日历 / 时间线 / 统计）'],
  ['Ctrl / ⌘ + Z', '撤销上一步修改（最多 ' + UNDO_MAX + ' 步）'],
  ['?', '打开这份说明'],
  ['Esc', '关闭弹框；在搜索框里则清空搜索']
];
function kbHelpDlg() {
  var h = '<h3>键盘快捷键</h3><div class="kbtab">';
  KB_SHORTCUTS.forEach(function (o) {
    h += '<div class="kbrow"><kbd>' + esc(o[0]) + '</kbd><span>' + esc(o[1]) + '</span></div>';
  });
  h += '</div>';
  h += '<div class="note" style="margin-top:10px">输入框内打字时快捷键一律不生效，'
    + '所以可以直接在标题里写 n / t 这些字母。← → 只在当日 / 当周 / 当月 / 当年 / '
    + '日历 / 时间线 / 统计这几个视图里可用，且与页面上的「前一天 / 上一周」按钮完全等效。</div>';
  h += '<div class="dlg-ops"><span></span><span><button type="button" class="btn primary" data-act="close">知道了</button></span></div>';
  dialog(h);
}
document.addEventListener('keydown', function (e) {
  /* 守卫 1：正在输入就不劫持（Esc 例外，清空搜索 / 关弹框仍然要能用） */
  if (e.key !== 'Escape' && kbTyping(e.target)) return;
  /* 守卫 1b：焦点在「行内进度条」这个自定义滑杆上时，方向键 / Home / End 归它自己用。
     否则按一下 ← 会同时发生"进度 −5%"和"翻到上一周"两件事，用户根本反应不过来。
     只让这几个键，n / t / ? / Esc 等仍然照常可用。 */
  if (e.target && e.target.closest && e.target.closest('[data-act="ltprg"]')
    && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp'
      || e.key === 'ArrowDown' || e.key === 'Home' || e.key === 'End')) return;
  /* 守卫 2：弹框打开时只放行 Esc */
  if (e.key !== 'Escape' && kbDlgOpen()) return;
  /* 守卫 3：带修饰键的一律不劫持（Ctrl+Z 除外） */
  var mod = e.ctrlKey || e.metaKey || e.altKey;
  if (mod && !(e.key === 'z' || e.key === 'Z')) return;
  var k = e.key;
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (k === 'z' || k === 'Z')) {
    e.preventDefault(); undoRestore(); return;
  }
  if (k === 'Escape') {
    /* 在搜索框里按 Esc：清空搜索并退出输入，比"什么都不发生"更符合直觉 */
    if (e.target && e.target.id === 'q') { setQ(''); if (e.target.blur) e.target.blur(); }
    return;
  }
  if (k === '?') { e.preventDefault(); kbHelpDlg(); return; }
  if (k === '/') {
    var q = document.getElementById('q');
    if (q) { e.preventDefault(); q.focus(); if (q.select) q.select(); }
    return;
  }
  if (k === 'n' || k === 'N') {
    var nb = document.querySelector('[data-act="newtask"]');
    if (nb) { e.preventDefault(); nb.click(); }
    return;
  }
  if (k === 't') {
    var tb = document.querySelector('[data-act="today"]');
    if (tb) { e.preventDefault(); tb.click(); }
    return;
  }
  if (k === 'ArrowLeft' || k === 'ArrowRight') {
    var sb = kbShiftBtn(k === 'ArrowLeft' ? -1 : 1);
    if (sb) { e.preventDefault(); sb.click(); }
    return;
  }
});
