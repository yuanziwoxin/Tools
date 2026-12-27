/* =====================================================================
   C5：工作区 —— 本机全部页签的清单 + 整包搬迁
   ---------------------------------------------------------------------
   以前 `SLOT_MAX = 24` 只是一个内部上限：页签确实存在（每个标签页占一个槽），
   但用户既看不见它们，也没法把「这台机器上的 8 张图」一次搬到另一台电脑上。
   这一屏只做两件事：看得见（切换 / 另存 / 删除）、搬得走（整包导出导入）。
   ---------------------------------------------------------------------
   三条硬规矩（每一条都有反证守着）：
   1) 导入只**新增**槽，绝不覆盖已有内容，也**绝不依赖 pruneSlots 去挤地方** ——
      那个函数按「最久没动」删，会连用户还没导出的图一起删掉。容量不够就明说。
   2) 导入的槽 `at` 一律取**现在**：包里的时间可能是十天前的，照抄的话
      pruneSlots 一跑就把这批刚导进来的页签当成过期清掉了。
   3) 切换页签必须**清空撤销栈**：否则在 B 页签按 Ctrl+Z 撤回的是 A 页签的状态，
      再一保存就把 A 的内容写进 B 了。
   ===================================================================== */
const wsEl = document.getElementById('ws');
const WS_KIND = 'workspace';        // 工作区包的 kind 标记（也是 .json，靠它跟单张导图区分）
const WS_VER  = 1;                  // 包格式版本
let wsArm = { id: '', at: 0 };      // 删除的两步确认（跟「清空历史」同一套手感）

function wsCountDoc(doc){
  let n = 0;
  (function w(x){ n++; (x.children || []).forEach(w); })(doc);
  return n;                         // 含根节点
}
/* 一个槽的内容 → {ok, doc, nodes, name}。读不出来（没有 / 坏 JSON / 不是导图）一律 ok:false */
function wsReadSlot(id){
  let raw = '';
  try{ raw = localStorage.getItem(slotKey(id)) || ''; }catch(e){}
  if(!raw) return { ok:false, doc:null, nodes:0, name:'' };
  let doc = null;
  try{ doc = JSON.parse(raw); }catch(e){ return { ok:false, doc:null, nodes:0, name:'' }; }
  if(!doc || typeof doc.text !== 'string') return { ok:false, doc:null, nodes:0, name:'' };
  return { ok:true, doc, nodes:wsCountDoc(doc), name:String(doc.text || '') };
}
/* 清单：登记表里的每个槽都列出来（登记了但内容坏掉的也列 —— 让用户能删掉它） */
function wsEntries(){
  const slots = readSlots();
  const out = [];
  Object.keys(slots).forEach(id => {
    const s = slots[id] || {};
    const r = wsReadSlot(id);
    out.push({
      id: id,
      cur: id === slotId,
      live: slotAlive(id),
      closed: !!s.closed,
      at: s.at || 0,
      ok: r.ok,
      nodes: r.nodes,
      doc: r.doc,
      name: String(s.name || '').trim() || r.name || tr('未命名导图')
    });
  });
  /* 当前页签永远排第一，其余按最近动过的排 —— 「我刚才在弄的那张」伸手就能找到 */
  out.sort((a, b) => (b.cur ? 1 : 0) - (a.cur ? 1 : 0) || (b.at - a.at));
  return out;
}
function renderWs(){
  const box = document.getElementById('ws-list'), tip = document.getElementById('ws-tip');
  if(!box) return;
  const list = wsEntries();
  if(tip){
    tip.innerHTML = trf('本机共有 <b>{n}</b> 个页签（最多 <b>{max}</b> 个）。一个浏览器标签页就是一个页签 —— 关掉页面内容也不会丢，随时能在这里重新打开。{w}',
      { n: list.length, max: SLOT_MAX,
        w: list.length >= SLOT_MAX ? tr('<br><span class="ws-warn">已经到上限了</span>：导入工作区包之前，请先删掉几个。') : '' });
  }
  if(!list.length){
    box.innerHTML = tr('<div class="ws-empty">本机还没有页签。</div>');
    return;
  }
  box.innerHTML = list.map(it => {
    const openTxt = it.cur ? tr('当前') : tr('打开');
    const openOff = (it.cur || it.live) ? ' disabled' : '';
    const openTip = it.cur ? tr('这就是你正在编辑的页签')
      : (it.live ? tr('这个页签正开在另一个标签页里 —— 先去那边关掉，别两个页面抢同一份存档') : tr('把这个页签的内容载入当前页面'));
    return '<div class="wrow' + (it.cur ? ' cur' : '') + '">' +
      '<div class="winfo">' +
        '<div class="wname">' + escapeHtml(it.name) +
          (it.cur ? '<span class="wtag cur">' + tr('本页签') + '</span>' : '') +
          (!it.cur && it.live ? '<span class="wtag live">' + tr('其它页面开着') + '</span>' : '') +
        '</div>' +
        '<div class="wmeta">' + (it.ok ? trf('{n} 个节点', { n: it.nodes }) : tr('数据损坏，读不出来')) +
          (it.at ? ' · ' + fmtAgo(it.at) : '') +
          (!it.cur && it.closed ? tr(' · 已关闭') : '') +
        '</div>' +
      '</div>' +
      '<div class="wact">' +
        '<button class="btn" data-wi="' + escapeHtml(it.id) + '" data-wa="open" title="' + escapeHtml(openTip) + '"' + openOff + '>' + openTxt + '</button>' +
        '<button class="btn" data-wi="' + escapeHtml(it.id) + '" data-wa="save"' + (it.ok ? '' : ' disabled') + ' title="' + escapeHtml(tr('把这个页签单独存成 .json')) + '">' + tr('另存') + '</button>' +
        '<button class="btn danger" data-wi="' + escapeHtml(it.id) + '" data-wa="del"' + (it.cur ? ' disabled' : '') + ' title="' + escapeHtml(tr('只删本机这一份，导出的文件不受影响')) + '">' +
          ((wsArm.id === it.id) ? tr('确定删') : tr('删')) + '</button>' +
      '</div>' +
    '</div>';
  }).join('');
}
function openWs(){
  if(editing) commitEdit();
  saveNow();                 // 先把当前这页落盘：清单里的名字 / 节点数才是「现在」的
  wsArm = { id:'', at:0 };
  renderWs();
  wsEl.classList.add('show');
  dlgOpenEl(wsEl, '#ws-ok');
}
function closeWs(){ wsEl.classList.remove('show'); dlgCloseEl(wsEl); }

/* ---------- 打包导出 ---------- */
function wsPackage(){
  const list = wsEntries().filter(x => x.ok);
  return {
    app : 'mindmap-studio',
    kind: WS_KIND,
    ver : WS_VER,
    at  : Date.now(),
    slots: list.map(x => ({ name: x.name, at: x.at, doc: x.doc }))
  };
}
async function wsExport(){
  if(editing) commitEdit();
  saveNow();                 // 打包要含「刚改完还没落盘」的那一份
  const pkg = wsPackage();
  if(!pkg.slots.length){ toast(tr('工作区里还没有可导出的内容')); return; }
  /* v50：多页签包把所有槽引用到的原图一起内联，仍然是**一个 .json** */
  const ids = new Set();
  pkg.slots.forEach(s => imgCollectOids(s.doc, ids));
  const images = await imgInlineFor(ids);
  if(Object.keys(images).length) pkg.images = images;
  const d = new Date(), p = n => String(n).padStart(2, '0');
  const stamp = d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  const name = trf('工作区-{n}个页签-{t}.json', { n: pkg.slots.length, t: stamp });
  const r = await saveOut(name, JSON.stringify(pkg, null, 2), 'application/json;charset=utf-8',
    { description: tr('工作区包'), accept: { 'application/json': ['.json'] } });
  if(r === 'cancel') return;
  toastOk(tr('已导出工作区包'), trf('{n} 个页签都在「{f}」里；换台机器用「导入工作区包」整包搬回去', { n: pkg.slots.length, f: name }));
}

/* ---------- 导入 ---------- */
function wsParsePackage(obj){
  if(!obj || typeof obj !== 'object' || Array.isArray(obj)) return tr('这个文件不是有效的 JSON 对象');
  if(obj.kind !== WS_KIND) return tr('这不是工作区包（缺少 kind=workspace 标记）');
  if(!Array.isArray(obj.slots)) return tr('工作区包里没有页签列表');
  const ver = Number(obj.ver || 1);
  if(!isFinite(ver) || ver > WS_VER) return trf('这个工作区包来自更新的版本（v{v}），请先升级本工具', { v: obj.ver || '?' });
  return '';
}
/* 返回真正导进来的页签数（0 = 一个也没进来） */
function wsImportObject(obj){
  const err = wsParsePackage(obj);
  if(err){ toastErr(tr('导入工作区包失败'), trf('{e}。单张导图的 .json 请用顶部「打开」', { e: err })); return 0; }
  /* v50：多页签包里的原图一次灌回；「打开 / 拖进来 / 面板导入」三条路都走这个函数 */
  if(obj.images && typeof obj.images === 'object') imgBootInline(obj.images);
  const slots = readSlots();
  const room  = SLOT_MAX - Object.keys(slots).length;
  if(room <= 0){
    toastErr(trf('工作区已满 {n} 个页签', { n: SLOT_MAX }), tr('先在「工作区」里删掉几个（可以先「另存」出去留底），再来导入'));
    return 0;
  }
  let added = 0, bad = 0, stop = '';
  const now = Date.now();
  for(let i = 0; i < obj.slots.length; i++){
    if(stop) break;
    const it = obj.slots[i] || {};
    const doc = it.doc;
    if(!doc || typeof doc !== 'object' || typeof doc.text !== 'string'){ bad++; continue; }
    if(added >= room){ stop = 'full'; break; }
    let raw = '';
    try{ raw = JSON.stringify(doc); }catch(e){ bad++; continue; }
    const id = newId();
    try{ localStorage.setItem(slotKey(id), raw); }
    catch(e){ stop = isQuotaError(e) ? 'quota' : 'write'; break; }
    /* at 取现在：包里的时间可能很旧，照抄会被 pruneSlots 当过期清掉。
       closed 标记成「已关闭」：它不是「另一个正在开着的页面」，所以能立刻被打开。 */
    slots[id] = { name: String(it.name || doc.text || '').slice(0, 60), at: now, closed: true };
    writeSlots(slots);        // 成功一份就登记一份：中途失败也不会留下「有数据、没登记」的孤儿槽
    added++;
  }
  const left = Math.max(0, obj.slots.length - added - bad);
  if(added){
    const extra = [];
    if(bad)  extra.push(trf('跳过 {n} 个损坏的页签', { n: bad }));
    if(left) extra.push(trf('还有 {n} 个没导入（{r}）',
      { n: left, r: (stop === 'quota' || stop === 'write') ? tr('本地空间不够') : trf('页签已满 {n}', { n: SLOT_MAX }) }));
    toastOk(trf('已导入 {n} 个页签', { n: added }),
      trf('在列表里点「打开」就能切过去{x}', { x: extra.length ? '；' + extra.join('，') : '' }));
  }else if(bad){
    toastErr(tr('这个工作区包里没有可用的页签'), trf('共 {n} 个页签的数据都读不出来，换个文件试试', { n: bad }));
  }
  return added;
}
function wsImportPick(){
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.json,application/json';
  inp.onchange = () => {
    const f = inp.files && inp.files[0];
    if(!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      let obj = null;
      try{ obj = JSON.parse(String(rd.result || '')); }
      catch(e){ toastErr(tr('这个文件读不出来'), tr('不是有效的 JSON，请确认选的是「导出工作区包」得到的那个文件')); return; }
      if(wsImportObject(obj)) renderWs();
    };
    rd.onerror = () => toastErr(tr('文件读取失败'), tr('文件可能已被移动、改名或删除，请重新选择一次'));
    rd.readAsText(f, 'utf-8');
  };
  inp.click();
}

/* ---------- 切换 / 另存 / 删除 ---------- */
function wsOpen(id){
  if(!id || id === slotId){ toast(tr('这就是当前页签')); return; }
  if(slotAlive(id)){
    toastErr(tr('这个页签正在另一个标签页里开着'), tr('两个页面同时写一份存档会互相覆盖 —— 请先关掉那边，或直接在那边继续编辑'));
    return;
  }
  const slots = readSlots();
  if(!slots[id]){ toastErr(tr('这个页签已经不在了'), tr('可能被别的页面清理掉了，刷新一下工作区再看看')); renderWs(); return; }
  const r = wsReadSlot(id);
  if(!r.ok){ toastErr(tr('这个页签的内容读不出来'), tr('数据可能已损坏：可以「另存」留个底再删掉它')); return; }
  if(editing) commitEdit();
  saveNow();                       // 先把现在这页存好，再走
  releaseSlot();                   // 当前槽标记「已关闭」，别的页面（或下次启动）能立刻接手
  slotId = id;
  try{ sessionStorage.setItem(TAB_KEY, id); }catch(e){}
  touchSlot();
  root = build(r.doc, 0);
  selected = null;
  selectedSet = new Set();
  /* 换了一整张图：撤销栈必须清空，否则 Ctrl+Z 会把上一个页签的状态搬进来 */
  undoStack = []; redoStack = []; undoDropped = 0; redoDropped = 0;
  histLast = 0;                    // 历史是跟着槽走的，新槽的节流从头算
  setDocName('');
  render(); fitWidth(); refreshBar(); save();
  closeWs();
  toastOk(trf('已切换到「{x}」', { x: (String(slots[id].name || '').trim() || r.name || tr('未命名导图')) }),
          tr('原来那页还在工作区里，随时能切回去'));
}
function wsSaveAs(id){
  const r = wsReadSlot(id);
  if(!r.ok){ toastErr(tr('这个页签的内容读不出来'), tr('没法另存；建议直接删掉它')); return; }
  /* 文件名跟清单里显示的名字一致（登记表里的 name 优先），用户才知道存出来的是哪一页 */
  const sl = readSlots()[id] || {};
  const base = String(sl.name || '').trim().replace(/[\\/:*?"<>|]/g, '').slice(0, 24) ||
               String(r.name || tr('思维导图')).replace(/[\\/:*?"<>|]/g, '').slice(0, 24) || tr('思维导图');
  saveAs(base + '.json', JSON.stringify(r.doc, null, 2), 'application/json;charset=utf-8');
  toast(trf('已另存「{x}」', { x: base }), tr('这份 .json 可以用顶部「打开」单独载入'));
}
function wsDel(id){
  if(!id || id === slotId){ toast(tr('当前页签不能删自己'), tr('先切到别的页签，再回来删它')); return; }
  if(slotAlive(id)){
    toastErr(tr('这个页签正在另一个标签页里开着'), tr('那边还在写这份存档，删了也会被它写回来 —— 请先关掉那个页面'));
    return;
  }
  const now = Date.now();
  if(!(wsArm.id === id && now - wsArm.at < 5000)){
    wsArm = { id: id, at: now };
    renderWs();
    toast(tr('再点一次「确定删」才真的删'), tr('只删本机这个页签，已经导出的文件不受影响'));
    return;
  }
  wsArm = { id:'', at:0 };
  const slots = readSlots();
  if(!slots[id]){ renderWs(); return; }
  const nm = String(slots[id].name || '').trim() || tr('未命名导图');
  dropSlot(slots, id);             // 连它的历史快照一起删，别留一堆白占空间的孤儿
  writeSlots(slots);
  renderWs();
  toast(trf('已删除页签「{x}」', { x: nm }), tr('它的历史快照也一并清掉了'));
}

document.getElementById('btn-ws').onclick   = openWs;
document.getElementById('ws-ok').onclick    = closeWs;
document.getElementById('ws-close').onclick = closeWs;
document.getElementById('ws-export').onclick = () => { wsExport(); };
document.getElementById('ws-import').onclick = wsImportPick;
wsEl.addEventListener('mousedown', e => { if(e.target === wsEl) closeWs(); });
/* 列表里三颗按钮走委托 —— 每次 renderWs 都是整片重建，逐行绑会漏 */
document.getElementById('ws-list').addEventListener('click', e => {
  const b = (e.target && e.target.closest) ? e.target.closest('[data-wa]') : null;
  if(!b || b.disabled) return;
  const id = b.getAttribute('data-wi'), act = b.getAttribute('data-wa');
  if(act === 'open') wsOpen(id);
  else if(act === 'save') wsSaveAs(id);
  else if(act === 'del') wsDel(id);
});

/* ---------- N7：操作步骤面板 ----------
   三段时间轴，从上到下：可重做（还没发生的未来）→ 现在的画布 → 可撤销（已经走过的过去）。
   行里的名字就是 pushUndo 时登记的那个动作；点一行 = 把栈退到那一格（见 jumpTo）。
   面板是「视图」，不存任何状态 —— 每次都从 undoStack / redoStack 现算，所以撤完再开也对得上。 */
const stepsEl = document.getElementById('steps');
const stepsListEl = document.getElementById('sp-list');

/* 行清单：{kind:'redo'|'cur'|'undo', idx: 栈内下标, steps: 要跳几步, l: 名字, at: 时间} */
function stepsRows(){
  const rows = [];
  /* redoStack[0] 是「最远的未来」，末尾才是「下一步就能重做的那格」—— 所以正序即时间顺序 */
  for(let i = 0; i < redoStack.length; i++){
    const e = redoStack[i] || {};
    rows.push({ kind:'redo', idx:i, steps: redoStack.length - i, l: e.l || '', at: e.at || 0 });
  }
  rows.push({ kind:'cur', idx:-1, steps:0, l:'', at:0 });
  /* 撤销栈倒着列：栈顶（刚发生的那步）贴着「现在」 */
  for(let i = undoStack.length - 1; i >= 0; i--){
    const e = undoStack[i] || {};
    rows.push({ kind:'undo', idx:i, steps: undoStack.length - i, l: e.l || '', at: e.at || 0 });
  }
  return rows;
}
function renderSteps(){
  const box = stepsListEl, tip = document.getElementById('sp-tip');
  if(!box) return;
  if(tip){
    let t = trf('现在能撤销 <b>{u}</b> 步、重做 <b>{r}</b> 步。点任意一行直接跳过去 —— 等于连按那么多次 <b>Ctrl+Z</b> / <b>Ctrl+Y</b>。',
            { u: undoStack.length, r: redoStack.length });
    if(undoDropped){
      t += trf('<br><span class="sp-warn">更早的 {n} 步</span>因内存封顶已经丢弃（大图一步快照就很大，属正常）。', { n: undoDropped });
    }
    tip.innerHTML = t;
  }
  const rows = stepsRows();
  const html = rows.map(r => {
    if(r.kind === 'cur'){
      return '<div class="srow cur" aria-current="true">' +
        '<span class="sico">●</span>' +
        '<span class="sinfo"><span class="sname">' + tr('现在的内容') + '</span>' +
        '<span class="smeta">' + trf('{n} 个节点 · 画布上正在编辑的这一份', { n: totalNodes(root) + 1 }) + '</span></span>' +
      '</div>';
    }
    const future = r.kind === 'redo';
    const tipTxt = future ? trf('重做到「{l}」之后', { l: r.l }) : trf('撤销到「{l}」之前', { l: r.l });
    return '<div class="srow' + (future ? ' future' : '') + '" role="button" tabindex="0"' +
      ' data-sk="' + r.kind + '" data-si="' + r.idx + '" title="' + escapeHtml(tipTxt) + '">' +
      '<span class="sico">' + (future ? '↷' : '↶') + '</span>' +
      '<span class="sinfo"><span class="sname">' + escapeHtml(r.l) + '</span>' +
      '<span class="smeta">' + (future ? trf('重做 {n} 步回到这里', { n: r.steps }) : trf('撤销 {n} 步回到这里', { n: r.steps })) +
        (r.at ? ' · ' + fmtWhen(r.at) : '') + '</span></span>' +
    '</div>';
  }).join('') + (undoStack.length || redoStack.length ? ''
      : tr('<div class="s-empty">还没有可撤销的操作。加个节点、改个字、上点颜色……这里会一行行记下来。</div>'));
  box.innerHTML = html;
}
function openSteps(){
  if(editing) commitEdit();
  renderSteps();
  stepsEl.classList.add('show');
  dlgOpenEl(stepsEl, '#sp-list .srow[data-sk]');
}
function closeSteps(){ stepsEl.classList.remove('show'); dlgCloseEl(stepsEl); }
function stepsJump(kind, idx){
  const moved = jumpTo(kind, idx);
  if(!moved) return;                 // 坏快照 / 点的就是现在：面板不动
  renderSteps();                     // 栈长度变了，清单要跟着重画
  /* 这里**不用**再 refreshBar()：jumpTo 收尾时 selectNode() 或 refreshBar() 已经过一遍，
     多调一次只是重复劳动（反证实证过一次，删掉后「跳到最初按钮变灰」照样成立）。 */
}
/* 行是整片重建的，逐行绑事件会漏 —— 走委托。
   回车 / 空格不用自己处理：role=button 的键盘激活已经有一条全局委托（见文件末尾）。 */
stepsListEl.addEventListener('click', e => {
  const row = (e.target && e.target.closest) ? e.target.closest('.srow') : null;
  if(!row || row.classList.contains('cur')) return;
  const sk = row.getAttribute('data-sk');
  if(sk !== 'undo' && sk !== 'redo') return;
  stepsJump(sk, parseInt(row.getAttribute('data-si'), 10));
});
document.getElementById('sp-ok').onclick    = closeSteps;
document.getElementById('sp-close').onclick = closeSteps;
stepsEl.addEventListener('mousedown', e => { if(e.target === stepsEl) closeSteps(); });

/* ---------- B5：缩略图导航 ----------
   右下角一张小图：每个节点一个小矩形，蓝框是当前视口。
   点一下 / 按住拖，就把视口移过去 —— 大图里比滚轮一点点找路快得多。 */
const mmCanvas = document.getElementById('minimap');
const MM_W = 176, MM_H = 128, MM_MIN_NODES = 8;
let mmView = null, mmDragging = false, mmRaf = 0;
function mmVisible(){ return flat.length >= MM_MIN_NODES; }
function drawMinimap(){
  if(!mmCanvas) return;
  if(!mmVisible()){ mmCanvas.style.display = 'none'; mmView = null; return; }
  mmCanvas.style.display = 'block';
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if(mmCanvas.width !== Math.round(MM_W * dpr) || mmCanvas.height !== Math.round(MM_H * dpr)){
    mmCanvas.width = Math.round(MM_W * dpr); mmCanvas.height = Math.round(MM_H * dpr);
  }
  const g = mmCanvas.getContext('2d');
  if(!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, MM_W, MM_H);
  const b = bounds();
  const pad = 7;
  const cw = Math.max(1, b.maxX), chh = Math.max(1, b.maxY - b.minY);
  const k = Math.min((MM_W - pad * 2) / cw, (MM_H - pad * 2) / chh);
  const ox = (MM_W - cw * k) / 2;
  const oy = (MM_H - chh * k) / 2 - b.minY * k;
  mmView = { k: k, ox: ox, oy: oy };
  flat.forEach(n => {
    g.fillStyle = (n.depth === 0) ? '#2f6fed' : (hlColorOf(n) || branchColor(n));
    g.fillRect(n.x * k + ox, (n.y - n.h / 2) * k + oy,
               Math.max(1.6, (n.w || NODE_W) * k), Math.max(1.6, n.h * k));
  });
  /* 当前视口（把屏幕四角反算回内容坐标） */
  const sw = stage.clientWidth || 900, sh = stage.clientHeight || 600;
  g.strokeStyle = 'rgba(47,111,237,.95)';
  g.lineWidth = 1.5;
  g.strokeRect((-tx) / scale * k + ox, (-ty) / scale * k + oy, (sw / scale) * k, (sh / scale) * k);
}
function mmSchedule(){
  if(!mmCanvas || mmRaf) return;
  mmRaf = rafCall(() => { mmRaf = 0; drawMinimap(); });   // O3：和主渲染共用同一套 rAF 封装
}
/* 把内容坐标 (cx,cy) 移到屏幕正中 —— 缩略图点击最终落到这里 */
function minimapCenterOn(cx, cy){
  const sw = stage.clientWidth || 900, sh = stage.clientHeight || 600;
  tx = sw / 2 - cx * scale;
  ty = sh / 2 - cy * scale;
  applyTransform();
}
function minimapGo(clientX, clientY, rect){
  if(!mmView) return;
  const r = rect || (mmCanvas.getBoundingClientRect ? mmCanvas.getBoundingClientRect() : { left: 0, top: 0 });
  minimapCenterOn(((clientX - r.left) - mmView.ox) / mmView.k,
                  ((clientY - r.top)  - mmView.oy) / mmView.k);
}
if(mmCanvas){
  mmCanvas.addEventListener('mousedown', e => {
    e.preventDefault(); e.stopPropagation();          // 别让画布把自己也拖走了
    mmDragging = true;
    minimapGo(e.clientX, e.clientY);
  });
  window.addEventListener('mousemove', e => { if(mmDragging) minimapGo(e.clientX, e.clientY); });
  window.addEventListener('mouseup', () => { mmDragging = false; });
  /* C1：触屏上也得能按住缩略图挪视口。
     缩略图现在是挂在 body 上的浮层（不在 #stage 里），所以本来也不会冒泡到画布；
     这一句 stopPropagation 是防着以后把它挪进画布，顺手挡住那一层的指针逻辑。 */
  mmCanvas.addEventListener('pointerdown', e => {
    if(e.pointerType === 'mouse') return;            // 鼠标走上面的 mousedown
    e.preventDefault(); e.stopPropagation();
    mmDragging = true;
    minimapGo(e.clientX, e.clientY);
  });
  window.addEventListener('pointermove', e => {
    if(e.pointerType === 'mouse') return;
    if(mmDragging) minimapGo(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', e => {
    if(e.pointerType === 'mouse') return;
    mmDragging = false;
  });
  /* O6：canvas 里的图形屏幕阅读器读不出来，鼠标拖拽键盘也够不着 ——
     所以给一条键盘替代路径：Home / End 直接跳到第一个 / 最后一个一级分支，
     ←/→ 在分支之间逐个走。跳过去的同时选中并把它带进视野，
     效果等价于「用鼠标点缩略图上那个位置」。 */
  mmCanvas.addEventListener('keydown', e => {
    const br = (root && root.children) ? root.children : [];
    if(!br.length) return;
    const cur = br.indexOf(selected);
    let t = null;
    if(e.key === 'Home')                                        t = br[0];
    else if(e.key === 'End')                                    t = br[br.length - 1];
    else if(e.key === 'ArrowRight' || e.key === 'ArrowDown')     t = br[cur < 0 ? 0 : (cur + 1) % br.length];
    else if(e.key === 'ArrowLeft'  || e.key === 'ArrowUp')       t = br[cur < 0 ? br.length - 1 : (cur - 1 + br.length) % br.length];
    else return;
    e.preventDefault(); e.stopPropagation();              // 别冒泡到画布那套方向键导航
    selectNode(t);
    ensureVisible(t);                                    // 视口真的跟着移动
  });
}

/* ---------- O3：渲染节流 ----------
   render() 本身仍然保持同步 —— 全文件 60 多处调用它，导出 / fitWidth / 缩略图 / 大纲
   都要在它跑完之后立刻读 flat 和节点元素，把它异步化会把这些全部打乱。

   真正要节流的是「高频输入」这一条路：搜索框边打边搜，一秒能敲十几次，
   每一次都全量建 DOM + 重排 + 重画连线，图一大就掉帧。
   renderSoon() 把同一帧里的多次请求合并成一次（第 2、3、N 次直接并掉）。

   反过来，如果这一帧内已经有人同步调过 render()，排队中的那次就没意义了 ——
   render() 一进门先把它取消，免得同一帧白渲两遍。 */
let renderQueued = 0;            // 排队中的 rAF 句柄（0 = 没有排队）
let renderCount  = 0;            // 本次会话真实渲染次数（统计面板自查用）
let renderCost   = 0;            // 上一次渲染耗时 ms（保留一位小数）
/* render() 会把整片节点层 innerHTML='' 换掉，而**真实浏览器在「把当前聚焦的元素移出文档」时
   会派发一次 blur** —— 那会命中 attachEditor 里的 blur → commitEdit()，于是正在进行的编辑被
   提前掐断：文字被 trim 提交、输入框消失，还会嵌套多跑一次 render。
   jsdom 不派发这个 blur，所以这个坑一直没被测出来，是第 28 轮真 Chrome 复核抓到的。
   重建期间先把闸门关上；restoreEditing() 把编辑框接回来之后再打开。
   注意只挡「我们自己换 DOM」造成的失焦 —— 用户在重建之外点别处，blur 照常提交。 */
let rebuildingDOM = false;
function nowMs(){
  return (window.performance && window.performance.now) ? window.performance.now() : Date.now();
}
function rafCall(cb){
  const r = window.requestAnimationFrame;
  return r ? r.call(window, cb) : setTimeout(cb, 16);
}
function cafCall(h){
  if(window.cancelAnimationFrame) window.cancelAnimationFrame.call(window, h);
  else clearTimeout(h);
}
function renderSoon(){
  if(renderQueued) return;                     // 本帧已经排过队 —— 这次请求合并掉
  renderQueued = rafCall(() => { renderQueued = 0; render(); });
}
/* v61：启动几何复核 ------------------------------------------------------
   render() 里的 n.w / n.h 来自 DOM 实测，而 contentRect() → keepOutFrameRect()
   → bdFrameBox() / gbFrameBox() 这条唯一的框几何链全读这两个数。启动那一串
   render() 都在 <script> 同步执行期间跑完，那一刻图片解码、字体度量、顶栏高度
   （v60 的 ResizeObserver 会改 stage.style.top）、滚动条或 CSS 变量都还可能没落地。
   首帧量到的尺寸一旦与最终布局不符，外框 / 分组框就按错的尺寸画，而且之后
   没有任何复核 —— 用户看到的正是「刷新后插图节点压住框线，动一下又正常，
   再刷新又不一定」。
   这里在资源落地后做一次**带尺寸校验**的幂等复核：只有 DOM 实测与 render 记录的
   尺寸真的不一致，才补一次 renderSoon()（rAF 合并，render 仍同步）。尺寸一致时
   什么都不做 —— 正常启动零视觉变化；重渲后尺寸就一致了，天然收敛，不会连渲。
   宽度用 offsetWidth（render 不写 style.width，能反映布局变化）；高度因为 render
   会写 style.height 锁死，改用 scrollHeight 与当次记录的 n.__sh 比对。 */
function geomStableRecheck(){
  if(!root || !flat || !flat.length) return;
  for(const n of flat){
    const el = n.el;
    if(!el || !el.isConnected) continue;
    const w = el.offsetWidth, h = el.scrollHeight;
    if(w > 0 && Math.abs(w - (n.w || 0)) > 0.5) { renderSoon(); return; }
    if(h > 0 && n.__sh && Math.abs(h - n.__sh) > 0.5) { renderSoon(); return; }
  }
}
function cancelRenderSoon(){
  if(!renderQueued) return false;
  cafCall(renderQueued);
  renderQueued = 0;
  return true;
}

function render(){
  cancelRenderSoon();                          // 马上要同步渲了，排队的那次别再白跑一趟
  imgHoverHide();                              // N12：节点元素要重建了，悬停预览先收掉（别挂在一个已经消失的缩略图上）
  const __t0 = nowMs();
  const __ed = captureEditing();
  if(findQuery) findCompute();
  clampTree(root);                             // P2：结构改动后的区间收口，统一在渲染前跑一次
  normGroups(root);                            // N9：分组框收口（无效组 / 孤儿 gb / 单人组），同一处一次
  normLinks(root);                             // N11：联系收口（端点没了 / 组没了 / 自连 / 重复 id）
  flat = [];
  (function walk(n, inSum){
    flat.push(n);
    /* P2：概要素材的整棵子树都不进全局列 —— 它们自成一片，x 由 placeSums 现推 */
    n.__inSum = !!inSum;
    const cut = isCut(n);
    n.__cut = cut;
    /* 「只看命中」时，既没命中、子孙里也没有命中的分支不再往下展开 */
    const fblock = !!(findFilter && findQuery && n.children.length && !n.collapsed && !cut && !n.__hasHit);
    n.__fcut = fblock;
    if(!n.collapsed && !cut && !fblock) n.children.forEach(c => walk(c, inSum || !!n.sum));
  })(root, false);
  /* 换 DOM 前后把 blur 闸门关一下（详见 rebuildingDOM 的说明） */
  rebuildingDOM = true;
  try{
    nodesLayer.innerHTML = '';
    svg.innerHTML = '';
    /* O3：一次建好、一次插入。
       逐个 appendChild 等于把「插入」重复 N 遍，每插一次都要让样式失效一遍；
       先装进 DocumentFragment 再整体挂上去，只失效一次。 */
    const frag = document.createDocumentFragment();
    flat.forEach(n => frag.appendChild(makeEl(n)));
    nodesLayer.appendChild(frag);
    /* O3：先读测量、再写 class，拆成两趟。
       旧写法是「读 offsetHeight → 可能 add class → 下一个节点再读」，读写交替会让浏览器
       在每次 add 之后重新计算样式，N 个节点就是 N 次；拆开之后两趟各归各，不再互相打断。 */
    flat.forEach(n => {
      n.h = Math.max(n.el.offsetHeight, MIN_H);
      n.w = n.el.offsetWidth || NODE_W;              // auto 档按内容伸缩；jsdom 里量不到就退回默认宽
      n.__sh = n.el.scrollHeight;                    // v61：内容自然高度，供启动后的几何复核比对
    });
    /* 文字被 clamp 截断时打角标 —— 之前是静默吃掉，用户根本不知道有字没显示 */
    flat.forEach(n => {
      const t = n.el.querySelector('.txt');
      /* v59：styled 节点不限行，不会截断，自然也不该挂 ⋯ 角标 */
      if(t && !n.el.classList.contains('styled') && txtClipped(t, n.text, tsOf('node', n))) n.el.classList.add('clipped');
    });
    /* 列起点：按每层实测最宽节点推算（固定档位时各列等宽，结果与旧的 depth*(NODE_W+GAP_X) 完全一致） */
    const colW = [];
    flat.forEach(n => {
      if(n.sum || n.__inSum) return;          // P2：概要与它的子树不参与列宽，否则整张图会被撑歪
      colW[n.depth] = Math.max(colW[n.depth] || 0, n.w || NODE_W);
    });
    colX = [];
    for(let d = 0; d < colW.length; d++) colX[d] = d ? (colX[d - 1] + (colW[d - 1] || NODE_W) + GAP_X) : 0;
    layoutTree();                              // C3：左→右 / 上→下，由 layoutMode 决定
    placeSums();                               // P2：概要主题与它的子树（依赖上面算好的兄弟坐标）
    flat.forEach(n => {
      n.el.style.left   = n.x + 'px';
      n.el.style.top    = (n.y - n.h / 2) + 'px';
      n.el.style.height = n.h + 'px';
    });
    drawEdges();
    renderFrames();                        // N8：外框（节点定位完成后才算得出包围盒）
    drawLinks();                           // N11：联系曲线（节点之下、连线之上）
    renderLinkLabels();                    // N11：联系标签（贴在节点之上，要能点）
  }finally{
    rebuildingDOM = false;
  }
  restoreEditing(__ed);
  tsSyncBar();                       // v57：重画后按接回的选区重新定位浮选工具栏
  /* v58 P3：文字样式面板开着时，外面改了字 / 切了语言，行内片段区也要跟着重画 */
  const __fsp = document.getElementById('fontstyle');
  if(__fsp && __fsp.classList.contains('show')) tsInlineSync();
  if(outlineOpen) renderOutline();     // B4：画布一有变化，右侧大纲跟着重画
  if(statsEl && statsEl.classList.contains('show')) renderStats();   // B8：统计面板开着就实时刷新
  mmSchedule();                        // B5：缩略图跟着重画
  syncEmptyTip();                      // O7：空画布时在中央给一句引导
  /* O3：记下这次的真实耗时与次数 —— 统计面板要显示，大图提示也靠它判阈值 */
  renderCount++;
  renderCost = Math.round((nowMs() - __t0) * 10) / 10;
}

/* O7：空画布的中央引导。
   只在「真的什么都没有、且没在编辑」时出现 —— 编辑态下那一格就是输入框，不需要再压一层字。 */
var emptyTipEl = null;                     // var + 惰性取：render 万一被更早调用也不会踩 TDZ
function syncEmptyTip(){
  if(!emptyTipEl) emptyTipEl = document.getElementById('empty-tip');
  if(!emptyTipEl) return;
  const empty = !!root && !root.children.length && !editing;
  if(empty){
    emptyTipEl.innerHTML =
      trf('<div class="big">画布还是空的</div>按 <kbd>Tab</kbd> 加一个子节点，或双击中间的主题改名字<br>' +
          '也可以点顶部 <b>「导入」</b>贴一段文字，或 <b>「📐 模板」</b>挑一套骨架');
  }
  emptyTipEl.classList.toggle('show', empty);
}

/* 一级分支自动配色；有显式 color 的优先 */
function palette(){ return (PALETTES[paletteKey] || PALETTES.vivid).colors; }
function branchColor(n){
  let top = n;
  while(top && top.depth > 1) top = top.parent;
  if(!top) return '#8894a6';
  if(top.color) return top.color;
  const P = palette();
  const i = top.parent ? top.parent.children.indexOf(top) : 0;
  return P[((i % P.length) + P.length) % P.length];
}
/* 高亮色：自己或祖先里最近的一个「用户显式上过」的颜色（null = 没上过色，走主题配色）。
   高亮是给整棵子树打的标记，但新增的节点、或当初已有自己颜色的节点可能没带标记，
   所以要往上找一层，而不是只看自己。 */
function hlColorOf(n){
  let x = n;
  while(x){ if(x.color) return x.color; x = x.parent; }
  return null;
}
/* 节点皮肤：边框与底色随主题、层级变化 —— 深层节点边框必须足够清晰。
   被高亮的分支整条都要跟着变色（不能只变连线），所以先看 hlColorOf 再看主题配色。 */
function nodeSkin(n){
  const hl = hlColorOf(n);
  const c = hl || branchColor(n);
  const m = THEME_META[theme] || THEME_META.light;
  const base = m.base || '#ffffff';
  /* P2：概要不跟「层级」走，跟「它是概括」走 —— 深浅主题都给一块明显着色的底 + 实色描边。
     普通浅层节点是 .88（几乎白），这里 .70，差出来的 18% 就是「一眼看出不一样」的那口气。
     深色主题同理：底色在 surface 里掺 30% 分支色，比深层普通节点的纯色底亮一档。 */
  if(n.sum){
    const surf = m.dark ? (m.surface || '#0f1420') : base;
    /* 深浅主题各比「普通浅层节点」重一档：浅色 0.88 → 0.70，深色 0.70 → 0.55。
       深色主题不能直接抄 0.70 —— 那正好等于深层普通节点的底色，概要就白染了。 */
    return { bd: c, bl: c, bg: mix(c, surf, m.dark ? .55 : .70) };
  }
  if(m.dark){
    const surf = m.surface || '#0f1420';
    /* 高亮的：整条分支都给实色边框 + 带色底，深层也一样（否则只有连线变色，节点看着没反应） */
    if(hl)       return { bd: mix(c,'#ffffff',.18), bl: mix(c,'#ffffff',.18), bg: mix(c, surf, .70) };
    if(n.depth <= 1) return { bd: mix(c,'#ffffff',.18), bl: mix(c,'#ffffff',.18), bg: mix(c, surf, .70) };
    return { bd: mix(c,'#9fb2d4',.30), bl: mix(c,'#ffffff',.25), bg: mix(surf,'#000000',.12) };
  }
  if(hl || n.depth <= 1) return { bd: c, bl: c, bg: mix(c, base, .88) };
  return { bd: mix(c, base, .22), bl: mix(c, base, .45), bg: base };
}
/* 取节点的十六进制色（branchColor 可能返回 rgb()，Office / PPT 里只认 6 位 hex） */
function hexOf(c){
  let s = String(c || '').trim();
  if(s.charAt(0) === '#'){
    s = s.slice(1);
    if(s.length === 3) s = s.replace(/./g, ch => ch + ch);
    return (s.length === 6) ? s.toUpperCase() : (s + '000000').slice(0, 6).toUpperCase();
  }
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(s);
  if(m) return [1,2,3].map(i => ('0' + parseInt(m[i], 10).toString(16)).slice(-2)).join('').toUpperCase();
  return '8894A6';
}

function makeEl(n){
  const el = document.createElement('div');
  el.className = 'node' + (n.depth === 0 ? ' root' : (n.children.length ? ' branch' : ' leaf'));
  if(n.sum) el.classList.add('sum');          // P2：概要主题 —— 位置与括线配对，外观不特殊处理
  if(n.depth > 0){
    const sk = nodeSkin(n);
    el.style.borderColor    = sk.bd;
    el.style.borderLeftColor = sk.bl;
    el.style.background     = sk.bg;
  }
  el.innerHTML = '<div class="txt"></div>' +
                 '<div class="clipmark" title="' + tr('文字被截断，双击节点可查看 / 编辑完整内容') + '">⋯</div>' +
                 (n.note ? '<div class="notemark" title="' + escapeHtml(trf('备注：{x}', { x: clip(n.note, 120) })) + '">✎</div>' : '');
  if(tsStyledNode(n)) el.classList.add('styled');   // v59：有字样的节点不限行
  renderRuns(el.querySelector('.txt'), n, 'text', 'node');
  /* N12：有图就把缩略图插到最前面（.hasimg 把节点改成上下两段；没有文字时 .txt 是空的，
     CSS 里 :empty 直接不占位）。图挂在 n.img 上 —— 复制 / 粘贴 / 撤销 / 存档全自动带上。 */
  if(n.img){
    el.classList.add('hasimg');
    const th = document.createElement('div');
    th.className = 'thumb';
    th.title = (n.img.n ? n.img.n + ' · ' : '') + imgDim(n) +
               '\n' + tr('悬停看原图 · 滚轮缩放 · 单击看大图');
    const im = document.createElement('img');
    im.setAttribute('src', n.img.src);
    im.setAttribute('alt', n.img.n || tr('图片'));
    im.setAttribute('draggable', 'false');
    /* v61：缩略图是每次 render 重建的，旧监听随旧元素一起消失，不会堆积。
       图片解码晚于首帧时补一次尺寸校验，尺寸没变就什么都不做。 */
    im.addEventListener('load', geomStableRecheck, { once:true });
    im.addEventListener('error', geomStableRecheck, { once:true });
    th.appendChild(im);
    th.__node = n;
    el.insertBefore(th, el.firstChild);
  }
  /* N5：语义图标挂在「左上角」——备注角标在右上角、截断角标在左下角，三处互不叠字。
     追加而不是塞进上面那串：纯绝对定位，不参与 offsetHeight 实测，tidy-tree 的列宽一个像素都不变。 */
  const mk = markOf(n);
  if(mk) el.insertAdjacentHTML('beforeend',
    '<div class="markmark" title="' + escapeHtml(trf('标记：{x}', { x: tr(mk.label) })) + '">' + mk.ic + '</div>');
  /* N2：完成态 = 右下角对勾 + 标题删除线（.node.done .txt）。
     角标同样是追加的绝对定位元素，不参与 offsetHeight 实测，坐标不受影响。 */
  if(n.done === true){
    el.classList.add('done');
    el.insertAdjacentHTML('beforeend', '<div class="donemark" title="' + tr('已完成（Ctrl+Enter 取消）') + '">✓</div>');
  }
  /* N3：链接角标在右上角，与备注角标同一个角 —— 有链接时备注往左让 23px（.notemark.shift）。
     这颗是唯一可点的角标：点它直接打开链接，所以要把 pointer 事件从节点身上截下来，
     否则会顺带触发「拖拽 / 选中」（用户只是想打开链接，不是想搬动节点）。 */
  const lv = linkOf(n);
  if(lv){
    el.insertAdjacentHTML('beforeend', '<div class="linkmark" role="link" title="' +
      escapeHtml(trf('链接：{x}（点这里打开）', { x: lv })) + '">' + LINK_SVG + '</div>');
    const nm = el.querySelector('.notemark');
    if(nm) nm.classList.add('shift');
  }

  /* 无障碍 + 悬停看全文：节点里被 clamp 掉的字，至少鼠标移上去能看到。
     N12：只有图没有字的节点，标题不能是空串 —— 用 nodeLabel 兜一句「（图片）」。 */
  el.setAttribute('role', 'treeitem');
  el.setAttribute('aria-level', String(n.depth + 1));
  el.setAttribute('aria-selected', n === selected ? 'true' : 'false');
  if(n.children.length) el.setAttribute('aria-expanded', (n.collapsed || n.__cut || n.__fcut) ? 'false' : 'true');
  el.title = nodeLabel(n) + (n.note ? '\n\n' + trf('备注：{x}', { x: n.note }) : '');
  if(n.img) el.title += (el.title ? '\n' : '') + '🖼 ' + (n.img.n || tr('图片')) + ' · ' + imgDim(n);
  if(n.sum) el.title = tr('概要（概括左边那几个节点）') + '\n' + el.title;
  if(mk) el.title = tr(mk.label) + ' ' + mk.ic + '\n' + el.title;
  if(n.done === true) el.title = tr('✓ 已完成') + '\n' + el.title;
  /* N3：悬停就看到目标地址 —— 不用点开才知道这个节点跳到哪 */
  if(lv) el.title = '🔗 ' + lv + '\n' + el.title;
  /* N2：分支的完成度放在悬停提示里 —— 画布上不再加第三颗角标，避免拥挤。
     一个勾都没有的分支**不加这段**：悬停提示的第一行必须还是节点原文（既有行为），
     满屏「完成度 0/N」也只是噪声。 */
  const dstat = n.children.length ? doneStat(n) : null;
  if(dstat && dstat.total && dstat.done) el.title += '\n\n' + trf('完成度 {a}/{b}（{p}%）', { a: dstat.done, b: dstat.total, p: donePct(dstat) });
  el.setAttribute('aria-checked', n.done === true ? 'true' : 'false');

  const cut = !!n.__cut;
  const fcut = !!n.__fcut;
  if(n.children.length){
    const hiddenByCut = (cut || fcut) && !n.collapsed;
    if(n.collapsed || hiddenByCut) el.classList.add('collapsed');
    const t = document.createElement('div');
    t.className = 'toggle' + (hiddenByCut ? ' cut' : '');
    t.textContent = (n.collapsed || hiddenByCut) ? '+' : '−';
    /* 被层级挡住、但用户单独点开过的这一支：再点是"收回去"，不是把数据折叠掉 */
    const cutOpen = !!n.__cutOpen && viewDepth > 0 && n.depth >= viewDepth;
    t.title = cut
      ? trf('当前只显示到第 {d} 层，点这里只展开这一支', { d: viewDepth })
      : (cutOpen ? trf('这一支是单独展开的，点这里收回（其余仍显示到第 {d} 层）', { d: viewDepth })
                 : (fcut ? tr('这段分支没有命中搜索，点这里取消「只看命中」') : tr('展开 / 折叠')));
    t.addEventListener('click', e => {
      e.stopPropagation();
      /* 只放行点的这一支 —— 以前这里会把整张图的层级限制一起取消，等于"显示全部" */
      /* 只放行点的这一支 —— 以前这里会把整张图的层级限制一起取消，等于"显示全部"。
         顺带把这一支自身的折叠也打开：导入的深层节点默认是折叠的，只放行层级会点了没反应。 */
      if(cut){ n.__cutOpen = true; if(n.collapsed) n.collapsed = false; render();
               toast(trf('已展开这一支，其余仍显示到第 {d} 层', { d: viewDepth })); return; }
      if(fcut){ findSetFilter(false); toast(tr('已取消「只看命中」')); return; }
      if(cutOpen){ n.__cutOpen = false; render(); return; }
      toggleNode(n);
    });
    el.appendChild(t);
    if(hiddenByCut){
      const m = document.createElement('div');
      m.className = 'more';
      m.textContent = '+' + totalNodes(n);
      m.title = cut ? trf('还有 {n} 个下级节点未显示', { n: totalNodes(n) })
                    : trf('还有 {n} 个下级节点（未命中搜索）', { n: totalNodes(n) });
      el.appendChild(m);
    }
  }
  /* 搜索：标题命中橙色、只有备注命中青色、没命中的淡出 */
  if(findQuery){
    if(n.__hit)          el.classList.add('hit');
    else if(n.__hitNote) el.classList.add('hitnote');
    else                 el.classList.add('dim');
    if(n === findHits[findIdx]) el.classList.add('hitcur');
  }
  el.addEventListener('mousedown', e => {
    if(e.button !== 0) return;                       // 只响应左键
    if(e.target.closest('.toggle')) return;          // 折叠按钮不参与拖拽
    if(e.target.closest('.linkmark')) return;        // N3：按在链接角标上不是想拖节点
    nodeDragStart(e, n);
  });
  /* N3：点角标 = 打开链接。三个 stopPropagation 各有各的用处：
     mousedown 挡「准备拖拽」、click 挡「选中 / 加选」、两者一起才能保证点角标只做一件事。 */
  const lmk = lv ? el.querySelector('.linkmark') : null;
  if(lmk){
    lmk.addEventListener('mousedown', e => { if(e.button === 0) e.stopPropagation(); });
    lmk.addEventListener('click', e => { e.stopPropagation(); openLink(n); });
  }
  el.addEventListener('click', e => {
    e.stopPropagation();
    /* N3：Alt+单击 = 打开链接。
       **Ctrl+单击是 B6 的「加选」，绝不能抢** —— 报告里点名的冲突就在这里，
       所以链接走 Alt（鼠标 Alt 键在本工具里原本没有别的用途）。
       没挂链接的 Alt+单击照旧当普通单击，不会变成「点了没反应」。 */
    if(e.altKey && lv){ openLink(n); return; }
    /* B6：Ctrl/⌘ 点击在选里加/减；Shift 点击追加；普通点击仍然单选 */
    if(e.ctrlKey || e.metaKey) toggleInSelection(n);
    else if(e.shiftKey) addToSelection(n);
    else selectNode(n);
  });
  el.addEventListener('dblclick', e => { e.stopPropagation(); selectNode(n); startEdit(n); });
  el.addEventListener('contextmenu', e => {
    e.preventDefault(); e.stopPropagation();
    /* P2：在多选状态下右键其中一员，别把多选清掉 —— 「添加概要」要的正是这一批 */
    if(selectedSet.has(n) && selectedSet.size > 1){
      selected = n; syncSelectionUI(); refreshBar();
    }else selectNode(n);
    showCtx(e.clientX, e.clientY);
  });
  if(selectedSet.has(n)) el.classList.add(n === selected ? 'selected' : 'multi');   // B6：主节点实线、其余蓝圈
  n.el = el;
  el.__node = n;                            // 反查用：拖拽时靠 elementFromPoint 找到节点
  return el;
}

