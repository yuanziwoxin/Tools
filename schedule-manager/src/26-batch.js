/* =====================================================================
   批量操作（P2-1）
   团队合并导入之后要把几十条日程重新分派，之前只能逐条点开、改负责人、保存——
   10 人 × 几十条就是几百次点击。

   交互上做成「先勾选、再一次改完」，而不是「先选操作再挑对象」：
   前者能看着清单挑，选错了看得见；后者在长列表里根本不知道改到了谁。

   作用域规则（在弹框里明确写出来，避免"我以为只改这一天"）：
     · 负责人 / 领域 / 重要度 —— 这几个是**系列级**字段，重复日程按整条系列改；
     · 完成 / 顺延 / 删除 —— 勾的是「某一次发生」时只作用于这一次
       （复用 P1-② 的 doneOcc / moveOcc / skipOcc），勾的是整条时才动整条。
   每次批量只 save() 一次，所以 Ctrl+Z 一步就能全部撤回。
   ===================================================================== */
var BATCH = {};
function batchCount() { var n = 0; for (var k in BATCH) if (BATCH[k]) n++; return n; }
function batchIds() { var a = []; for (var k in BATCH) if (BATCH[k]) a.push(k); return a; }
function batchClear() { BATCH = {}; }
function batchToggle(id) { if (BATCH[id]) delete BATCH[id]; else BATCH[id] = 1; }
function batchHas(id) { return !!BATCH[id]; }
function batchBoxHtml(id) {
  var on = batchHas(id);
  /* 用 <button> 而不是 <input type=checkbox>：整页的点击都是事件委托，
     button 能直接接 data-act，也不必额外处理 indeterminate 之类的表单状态 */
  return '<button type="button" class="bchk' + (on ? ' on' : '') + '" data-act="sel" data-id="' + esc(id) + '"'
    + ' aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="选择这条日程（用于批量操作）"'
    + ' title="选择（用于批量操作）">' + (on ? '✓' : '') + '</button>';
}
/* 「全选本视图」直接从**页面上已经渲染出来的行**取 id。
   这就是"当前筛选结果"，不必为每个视图再抄一份取数逻辑——抄一份迟早会和视图走偏。 */
function batchSelAll() {
  var ns = [].slice.call(document.querySelectorAll('#app [data-act="sel"]'));
  for (var i = 0; i < ns.length; i++) BATCH[ns[i].getAttribute('data-id')] = 1;
  return ns.length;
}
/* 把选中的 id 整理成要改的条目。
   scope='series' 时同一锚点只留一条（系列级字段改 N 遍没有意义，计数还会虚高）；
   scope='once'  时每个实例各留一条（可以一次改其中两次发生）。 */
function batchTargets(scope) {
  var seen = {}, out = [];
  batchIds().forEach(function (id) {
    var at = String(id).indexOf('@');
    var real = (at >= 0) ? id.slice(0, at) : id;
    var occ = (at >= 0) ? ymd(id.slice(at + 1)) : '';
    var t = taskById(real);
    if (!t) return;
    if (scope === 'series') { if (seen[real]) return; seen[real] = 1; }
    out.push({ id: id, real: real, occ: occ, t: t });
  });
  return out;
}
function batchPreview(ts) {
  var h = '<div class="bprev">', n = Math.min(ts.length, 8);
  for (var i = 0; i < n; i++) {
    h += '<div class="bpi"><span class="bpt">' + esc(ts[i].t.title) + '</span>'
      + '<span class="bpd">' + esc(ymd(ts[i].t.date)) + (ts[i].occ ? ' · 这一次 ' + esc(ts[i].occ) : '') + '</span></div>';
  }
  if (ts.length > n)h += '<div class="bpm">…… 其余 ' + (ts.length - n) + ' 条省略</div>';
  return h + '</div>';
}
/* ---------- 系列级字段：整条改 ---------- */
function batchSetSeries(fn, label) {
  var ts = batchTargets('series');
  if (!ts.length) { toast('没有可修改的日程'); return 0; }
  ts.forEach(function (o) { fn(o.t); });
  batchClear(); save(); render();
  toast('已修改 ' + ts.length + ' 条日程的' + label + '（Ctrl+Z 可撤销）');
  return ts.length;
}
function batchApplyOwner(v) { return batchSetSeries(function (t) { t.owner = v; }, '负责人'); }
function batchApplyDomain(v) { return batchSetSeries(function (t) { t.domain = v; }, '领域'); }
function batchApplyImp(v) { return batchSetSeries(function (t) { t.imp = normImp(v); }, '重要度'); }
/* ---------- 这一次级：勾到实例就只动这一次 ---------- */
function batchApplyDone() {
  var ts = batchTargets('once');
  if (!ts.length) { toast('没有可修改的日程'); return 0; }
  ts.forEach(function (o) {
    if (o.occ && recurOn(o.t)) {
      if (!Array.isArray(o.t.doneOcc)) o.t.doneOcc = [];
      if (o.t.doneOcc.indexOf(o.occ) < 0) { o.t.doneOcc.push(o.occ); o.t.doneOcc.sort(); }
      if (!o.t.doneOccAt || typeof o.t.doneOccAt !== 'object') o.t.doneOccAt = {};
      o.t.doneOccAt[o.occ] = Date.now();
    } else setProgress(o.t, 100);
  });
  batchClear(); save(); render();
  toast('已把 ' + ts.length + ' 项标记为完成（Ctrl+Z 可撤销）');
  return ts.length;
}
function batchApplyShift(n) {
  n = Math.round(+n || 0);
  if (!n) { toast('请填写要顺延的天数（正数往后、负数往前）'); return 0; }
  var ts = batchTargets('once');
  if (!ts.length) { toast('没有可修改的日程'); return 0; }
  ts.forEach(function (o) {
    if (o.occ && recurOn(o.t)) {
      var nat = occNatural(o.t, o.occ);
      if (!o.t.moveOcc || typeof o.t.moveOcc !== 'object') o.t.moveOcc = {};
      o.t.moveOcc[o.occ] = { date: ds(addD(pd(nat.date), n)), due: ds(addD(pd(nat.due), n)) };
    } else {
      o.t.date = ds(addD(pd(ymd(o.t.date)), n));
      o.t.due = ds(addD(pd(ymd(o.t.due || o.t.date)), n));
    }
  });
  batchClear(); save(); render();
  toast('已把 ' + ts.length + ' 项整体顺延 ' + n + ' 天（Ctrl+Z 可撤销）');
  return ts.length;
}
function batchApplyDel() {
  var ts = batchTargets('once');
  if (!ts.length) { toast('没有可删除的日程'); return 0; }
  var occN = 0, allN = 0, i;
  for (i = 0; i < ts.length; i++) if (ts[i].occ && recurOn(ts[i].t)) occN++; else allN++;
  var msg = '确定删除选中的 ' + ts.length + ' 项吗？';
  if (occN) msg += '\n其中 ' + occN + ' 项是重复日程的某一次发生 —— 只跳过这一次，整条系列保留。';
  if (allN) msg += '\n其中 ' + allN + ' 条会移入回收站（30 天内可恢复）。';
  msg += '\n\n整个批量操作可以用 Ctrl+Z 一步撤销。';
  if (!confirm(msg)) return 0;
  var done = 0;
  ts.forEach(function (o) {
    if (o.occ && recurOn(o.t)) {
      if (!Array.isArray(o.t.skipOcc)) o.t.skipOcc = [];
      if (o.t.skipOcc.indexOf(o.occ) < 0) { o.t.skipOcc.push(o.occ); o.t.skipOcc.sort(); }
      done++;
    } else {
      var idx = -1;
      for (var k = 0; k < S.tasks.length; k++) if (S.tasks[k].id === o.real) { idx = k; break; }
      if (idx < 0) return;
      trashAdd('task', JSON.parse(JSON.stringify(S.tasks[idx])), {});
      S.tasks.splice(idx, 1);
      done++;
    }
  });
  batchClear(); save(); render();
  toast('已删除 ' + done + ' 项（回收站可恢复，Ctrl+Z 也可撤销）');
  return done;
}
/* ---------- 弹框 ---------- */
var BATCH_KINDS = {
  owner: { t: '改负责人', series: 1 }, domain: { t: '改领域', series: 1 }, imp: { t: '改重要度', series: 1 },
  done: { t: '标记完成', series: 0 }, shift: { t: '整体顺延', series: 0 }, del: { t: '删除', series: 0 }
};
function batchDlg(kind) {
  var cfg = BATCH_KINDS[kind];
  if (!cfg) return;
  var ts = batchTargets(cfg.series ? 'series' : 'once');
  if (!ts.length) { toast('请先勾选要批量修改的日程'); return; }
  var h = '<h3>批量' + cfg.t + '</h3>';
  h += '<div class="note">已选 <b>' + ts.length + '</b> 项。（'
    + (cfg.series
      ? '负责人 / 领域 / 重要度属于整条日程，重复日程按<b>整条系列</b>改。'
      : '勾选到重复日程的「某一次发生」时只作用于<b>这一次</b>；勾选到整条日程时才动整条。')
    + ' 整个操作只保存一次，Ctrl+Z 可以一步撤销。）</div>';
  h += batchPreview(ts);
  var opts = '';
  if (kind === 'owner') {
    S.members.forEach(function (m) { opts += '<option value="' + esc(m.id) + '">' + esc(m.name) + '</option>'; });
    h += '<div class="fld"><label>改成哪个负责人</label><select name="bv">' + opts + '</select></div>';
  } else if (kind === 'domain') {
    (S.domains || []).forEach(function (d) { opts += '<option value="' + esc(d.id) + '">' + esc(d.n) + '</option>'; });
    h += '<div class="fld"><label>改成哪个领域</label><select name="bv">' + opts + '</select></div>';
  } else if (kind === 'imp') {
    [['high', '高'], ['mid', '中'], ['low', '低'], ['defer', '延后']].forEach(function (o) {
      opts += '<option value="' + o[0] + '">' + o[1] + '</option>';
    });
    h += '<div class="fld"><label>改成哪个重要度</label><select name="bv">' + opts + '</select></div>';
  } else if (kind === 'shift') {
    h += '<div class="fld"><label>顺延天数（正数往后挪，负数往前挪）</label>'
      + '<input type="number" name="bv" value="1" step="1"></div>';
  } else if (kind === 'done') {
    h += '<div class="note">会把这些日程的完成度设为 100%，并记录完成时间；重复日程的那一次会单独记为已完成。</div>';
  } else if (kind === 'del') {
    h += '<div class="note" style="color:#A32D2D">删除不可轻率：请先确认上面这份清单就是你打算删的那些。</div>';
  }
  h += '<div class="dlg-ops"><button type="button" class="btn" data-act="close">取消</button>'
    + '<button type="button" class="btn primary" data-act="bapply" data-k="' + kind + '">'
    + (kind === 'del' ? '确认删除' : '应用') + '</button></div>';
  h += '<input type="hidden" name="bk" value="' + kind + '">';
  dialog(h);
}
function batchApplyForm(f) {
  var k = (f.querySelector('[name=bk]') || {}).value || '';
  var bv = f.querySelector('[name=bv]');
  var v = bv ? bv.value : '';
  if (k === 'owner') return batchApplyOwner(v);
  if (k === 'domain') return batchApplyDomain(v);
  if (k === 'imp') return batchApplyImp(v);
  if (k === 'shift') return batchApplyShift(v);
  if (k === 'done') return batchApplyDone();
  if (k === 'del') return batchApplyDel();
  return 0;
}
/* ---------- 选中后浮出的操作条 ---------- */
function batchBarHtml() {
  var n = batchCount();
  if (!n) return '';
  return '<div class="bbar">'
    + '<span class="bn">已选 <b>' + n + '</b> 项</span>'
    + '<button class="btn mini" data-act="bselall" title="选中当前视图里显示的所有日程">全选本视图</button>'
    + '<button class="btn mini" data-act="bnone">清空选择</button>'
    + '<span class="bsep"></span>'
    + '<button class="btn mini" data-act="bkind" data-k="owner">改负责人</button>'
    + '<button class="btn mini" data-act="bkind" data-k="domain">改领域</button>'
    + '<button class="btn mini" data-act="bkind" data-k="imp">改重要度</button>'
    + '<button class="btn mini" data-act="bkind" data-k="done">标记完成</button>'
    + '<button class="btn mini" data-act="bkind" data-k="shift">整体顺延</button>'
    + '<button class="btn mini danger" data-act="bkind" data-k="del">删除</button>'
    + '</div>';
}
