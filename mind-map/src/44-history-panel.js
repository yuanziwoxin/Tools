/* ---------- C4：历史版本面板 ---------- */
function fmtSize(b){
  b = b || 0;
  if(b < 1024) return b + ' B';
  if(b < 1024 * 1024) return Math.round(b / 1024) + ' KB';
  return (b / 1024 / 1024).toFixed(1) + ' MB';
}
function fmtWhen(at){
  const d = new Date(at), now = new Date();
  const hhmm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const same = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if(same(d, now)) return trf('今天 {t}', { t: hhmm });
  if(same(d, new Date(now.getTime() - 86400000))) return trf('昨天 {t}', { t: hhmm });
  return trf('{m}月{d}日 {t}', { m: d.getMonth() + 1, d: d.getDate(), t: hhmm });
}
function fmtAgo(at){
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  if(s < 60) return tr('刚刚');
  if(s < 3600) return trf('{n} 分钟前', { n: Math.round(s / 60) });
  if(s < 86400) return trf('{n} 小时前', { n: Math.round(s / 3600) });
  return trf('{n} 天前', { n: Math.round(s / 86400) });
}
const histEl = document.getElementById('hist');
function renderHist(){
  const box = document.getElementById('hs-list'), tip = document.getElementById('hs-tip');
  if(!box) return;
  const list = histList();
  if(tip){
    tip.innerHTML = histOff
      ? tr('<span class="hs-warn">历史版本已停用</span> —— 本机存储写不进去（多半是空间不够了）。当前导图不受影响，但请尽快导出一份留底。')
      : trf('改动会自动留一份快照，<b>最多 {max} 份</b>、<b>至少隔 {gap} 分钟</b>一份；最新的排在最上面，满了就把最老的挤掉。当前共 <b>{n}</b> 份。',
            { max: HIST_MAX, gap: Math.round(HIST_GAP / 60000), n: list.length });
  }
  if(!list.length){
    box.innerHTML = tr('<div class="hs-empty">还没有历史版本。<br>改动画布（加个节点、删掉一支都行）之后，这里就会自动留出快照。</div>');
    return;
  }
  box.innerHTML = list.map((it, i) =>
    '<div class="hrow' + (i === 0 ? ' cur' : '') + '">' +
      '<div class="hinfo">' +
        '<div class="hwhen">' + fmtAgo(it.at) + ' · ' + fmtWhen(it.at) + (i === 0 ? tr(' · 最新') : '') + '</div>' +
        '<div class="hmeta">' + trf('{n} 个节点 · {s}', { n: it.n + 1, s: fmtSize(byteLen(it.j)) }) +
          (it.t ? ' · ' + escapeHtml(it.t) : '') + '</div>' +
      '</div>' +
      '<div class="hact">' +
        '<button class="btn" data-hi="' + i + '" data-ha="back">' + tr('回到这里') + '</button>' +
        '<button class="btn" data-hi="' + i + '" data-ha="save">' + tr('另存') + '</button>' +
        '<button class="btn danger" data-hi="' + i + '" data-ha="del">' + tr('删') + '</button>' +
      '</div>' +
    '</div>').join('');
}
function openHist(){ renderHist(); histEl.classList.add('show'); dlgOpenEl(histEl, '#hs-ok'); }
function closeHist(){ histEl.classList.remove('show'); dlgCloseEl(histEl); }
/* 回滚：先压一条撤销栈，所以「回到历史」本身也能被 Ctrl+Z 撤回 —— 敢点才有用 */
function histRestore(i){
  const it = histList()[i];
  if(!it) return;
  const when = fmtWhen(it.at);
  confirmReplace(tr('回到这个历史版本'),
    trf('会把整张图换成 <b>{w}</b> 那一份（{n} 个节点）。<br>现在画布上的内容不会被直接丢掉 —— 回去之后还能按 <b>Ctrl+Z</b> 撤回来。<br>想先留个底？点下面的备份按钮：',
      { w: when, n: it.n + 1 }),
    () => {
      if(editing) commitEdit();
      let obj = null;
      try{ obj = JSON.parse(it.j); }catch(e){}
      if(!obj || typeof obj.text !== 'string'){
        toastErr(tr('这个版本读不出来'), tr('快照数据已损坏，换个版本试试，或用「导出」留好当前内容'));
        return;
      }
      pushUndo(trf('回到 {w} 的历史版本', { w: when }));
      restoreSnapshot(it.j, null);
      toastOk(trf('已回到 {w} 的版本', { w: when }), tr('不对就按 Ctrl+Z 撤回来'));
    });
}
/* 另存：把某一份快照单独存成 .json 文件（不动画布） */
function histSaveAs(i){
  const it = histList()[i];
  if(!it) return;
  let obj = null;
  try{ obj = JSON.parse(it.j); }catch(e){}
  if(!obj){ toastErr(tr('这个版本读不出来'), tr('快照数据已损坏，没法另存')); return; }
  const base = String(it.t || tr('思维导图')).replace(/[\\/:*?"<>|]/g, '').slice(0, 24) || tr('思维导图');
  const d = new Date(it.at);
  const stamp = String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' +
                String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');
  saveAs(base + '-' + stamp + '.json', JSON.stringify(obj, null, 2), 'application/json;charset=utf-8');
  toast(trf('已另存这份快照：{f}', { f: base + '-' + stamp + '.json' }));
}
function histDel(i){
  const list = histList();
  if(!list[i]) return;
  list.splice(i, 1);
  histWrite(list);
  renderHist();
}
/* 清空做成「二次点击」而不是再叠一层确认框 —— 面板上已经有内容了，叠两层反而看不清 */
let hsClearArm = 0;
function hsClearClick(){
  const b = document.getElementById('hs-clear');
  if(!b) return;
  const now = Date.now();
  if(now - hsClearArm > 5000){
    hsClearArm = now;
    b.classList.add('primary');
    b.textContent = tr('再点一次确认清空');
    setTimeout(() => {
      if(Date.now() - hsClearArm >= 5000){ hsClearArm = 0; b.classList.remove('primary'); b.textContent = tr('清空历史'); }
    }, 5200);
    return;
  }
  hsClearArm = 0;
  b.classList.remove('primary');
    b.textContent = tr('清空历史');
  histClear();
  renderHist();
  toast(tr('已清空历史版本（画布上的内容没动）'));
}

