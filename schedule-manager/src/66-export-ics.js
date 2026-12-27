/* =====================================================================
   日历订阅导出 .ics（P1-④）
   原有导出只有 .md / .xlsx / .json —— 三者都只能「给人看」或「给自己备份」，
   **没有一种能被日历软件消费**。更实际的问题是：工具内的提醒依赖页面存活
   （src/22-notif.js 里是 setInterval，页面关掉就不跑），关掉页面提醒就全失效。
   .ics 是唯一能绕开这条限制的路径：导出的文件双击即可导入系统日历 /
   Outlook / Google Calendar，也可以放到静态目录做订阅链接。

   全程零依赖手写（与手写 xlsx 同一思路），要点有三：
     1. 行尾必须是 CRLF，且一行最多 75 个**字节**，续行以一个空格开头；
        中文按 UTF-8 占 3 字节，所以必须按字节折行而不是按字符。
     2. 文本里 \ ; , 与换行都需要转义，否则会被日历软件当成分隔符。
     3. 全天事件的 DTEND 是**排他的**（10/05 结束要写成 10/06），少一天就会整体错位。
   ===================================================================== */
function icsEscape(s){
  return String(s==null?'':s)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}
/* UTF-8 字节数：不依赖 TextEncoder（保持零依赖与旧环境兼容） */
function icsBytes(s){
  var n = 0;
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xD800 && c <= 0xDBFF) { n += 4; i++; }   /* 代理对 = 一个 4 字节字符 */
    else n += 3;
  }
  return n;
}
/* RFC 5545 折行：第一行 73 字节，续行因前导空格只能再放 72 字节 */
function icsFold(line){
  var MAXB = 73, out = [], cur = '', curB = 0, first = true;
  for (var i = 0; i < line.length; i++) {
    /* 代理对必须整块搬运：JS 字符串按 UTF-16 存储，一个 emoji 占两个码元，
       逐个码元切会让高/低代理项分居两行，各自落盘成 UTF-8 都会变成替换符（乱码）。
       这在 JS 里做往返比对看不出来（字符串仍相等），必须按字节序列化后才暴露。 */
    var ch = (line.charCodeAt(i) >= 0xD800 && line.charCodeAt(i) <= 0xDBFF && i + 1 < line.length)
      ? line.substr(i, 2) : line.charAt(i);
    if (ch.length === 2) i++;
    var b = icsBytes(ch);
    var lim = first ? MAXB : MAXB - 1;
    if (curB + b > lim) { out.push(cur); cur = ''; curB = 0; first = false; }
    cur += ch; curB += b;
  }
  if (cur) out.push(cur);
  if (out.length <= 1) return line;
  return out[0] + out.slice(1).map(function (s2) { return '\r\n ' + s2; }).join('');
}
function icsDate(d){ return ymd(d).replace(/-/g, ''); }
/* 全天事件的 DTEND 取「次日」：结束当天本身要算在内 */
function icsNextDay(d){ return icsDate(ds(addD(pd(ymd(d)), 1))); }
function icsStamp(ms){
  var d = new Date(ms == null ? Date.now() : ms);
  function p(n){ return (n < 10 ? '0' : '') + n; }
  return d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + 'T'
    + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds()) + 'Z';
}
function icsRRule(t){
  var r = recurOn(t); if (!r) return '';
  var F = ({ d: 'DAILY', w: 'WEEKLY', m: 'MONTHLY', y: 'YEARLY' })[r.f];
  if (!F) return '';
  var s = 'RRULE:FREQ=' + F;
  var step = Math.max(1, +r.step || 1);
  if (step > 1) s += ';INTERVAL=' + step;
  if (r.end && /^\d{4}-\d{2}-\d{2}$/.test(ymd(r.end))) s += ';UNTIL=' + icsDate(r.end);
  return s;
}
function icsDesc(t){
  var L = [];
  L.push('领域：' + domOf(t.domain).n);
  L.push('负责人：' + memName(t.owner));
  if (t.goal) L.push('目标：' + goalTitle(t.goal));
  L.push('完成度：' + (t.progress || 0) + '%');
  L.push('优先级：' + priLabel(t));
  if (t.blocked) L.push('阻塞：' + (t.blockNote || '是'));
  var sub = (t.items && t.items.length) ? subExportText(t) : '';
  if (sub) L.push('子任务：' + sub);
  if (t.note) L.push('备注：' + t.note);
  if (t.doneAt) L.push('完成时间：' + doneAtText(t.doneAt));
  return L.join('\n');
}
function buildIcs(list, opt){
  opt = opt || {};
  var now = icsStamp();
  var L = ['BEGIN:VCALENDAR', 'VERSION:2.0',
    'PRODID:-//ScheduleManager//' + VER + '//ZH',
    'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:' + icsEscape(opt.name || ('日程管理 ' + VER)),
    'X-WR-TIMEZONE:Asia/Shanghai'];
  list.forEach(function (t) {
    var d0 = ymd(t.date), d1 = ymd(t.due || t.date);
    if (d1 < d0) d1 = d0;
    var rr = icsRRule(t);
    var done = (+t.progress || 0) >= 100;
    L.push('BEGIN:VEVENT');
    L.push('UID:' + icsEscape(realId(t.id) + '@schedule-manager'));
    L.push('DTSTAMP:' + now);
    L.push('DTSTART;VALUE=DATE:' + icsDate(d0));
    L.push('DTEND;VALUE=DATE:' + icsNextDay(d1));
    /* 重复日程输出**单条**事件 + RRULE，而不是展开成几百条 —— 更省、也更符合日历软件习惯 */
    if (rr) L.push(rr);
    /* 被跳过 / 已单独完成的发生，从这条重复事件里排除掉 */
    var sk = Array.isArray(t.skipOcc) ? t.skipOcc.slice() : [];
    if (rr && sk.length) L.push('EXDATE;VALUE=DATE:' + sk.map(icsDate).join(','));
    var tag = done ? '[已完成] ' : (isOverdue(t) ? '[已超时] ' : '');
    L.push('SUMMARY:' + icsEscape(tag + (opt.withPri ? ('[' + priLabel(t) + '] ') : '') + t.title));
    L.push('DESCRIPTION:' + icsEscape(icsDesc(t)));
    if (done) L.push('STATUS:COMPLETED');
    L.push('END:VEVENT');
  });
  L.push('END:VCALENDAR');
  return L.map(icsFold).join('\r\n') + '\r\n';
}
/* 导出用的取数：与导出中心一样基于完整数据（Raw），不受顶部搜索框影响 */
function icsList(src){
  var list = allTasksRaw();
  if (src === 'me') list = list.filter(function (t) { return t.owner === vo(); });
  else if (src && src.indexOf('m:') === 0) list = list.filter(function (t) { return t.owner === src.slice(2); });
  else if (src && src.indexOf('g:') === 0) {
    var g = src.slice(2), ids = {};
    S.members.forEach(function (mm) { if ((mm.group || '未分组') === g) ids[mm.id] = 1; });
    list = list.filter(function (t) { return ids[t.owner]; });
  }
  return list.slice();
}
function icsFileName(){
  return '日程-' + memName(vo()) + '-' + today() + '.ics';
}
function icsExport(src){
  var list = icsList(src || 'me');
  if (!list.length) { toast('当前范围没有可导出的日程'); return ''; }
  var txt = buildIcs(list, { name: memName(vo()) + ' 的日程', withPri: true });
  download(new Blob([txt], { type: 'text/calendar;charset=utf-8' }), icsFileName());
  toast('已导出 ' + list.length + ' 条日程为 .ics，可导入系统日历');
  return txt;
}
