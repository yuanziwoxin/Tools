const HIST_MAX  = 10;                   // 一个槽最多留 10 份
const HIST_GAP  = 3 * 60 * 1000;        // 两份之间至少隔 3 分钟
const HIST_FAIL_MAX = 3;                // 连续写不进 3 次就彻底停用（多半是空间不够了）
let histOff = false, histFail = 0, histLast = 0;
function histKey(id){ return STORE_KEY + ':hist:' + id; }
function histList(){
  if(histOff) return [];
  try{
    const a = JSON.parse(localStorage.getItem(histKey(slotId)) || '[]');
    return Array.isArray(a) ? a : [];
  }catch(e){ return []; }
}
function histWrite(list){
  try{ localStorage.setItem(histKey(slotId), JSON.stringify(list)); histFail = 0; return true; }
  catch(e){
    histFail++;
    if(histFail >= HIST_FAIL_MAX) histOff = true;   // 别再反复尝试了，安静地退下
    return false;
  }
}
/* force = true 时无视时间间隔（用于「替换整张图」这类动作之前强制留底） */
function histPush(force, json){
  if(histOff) return false;
  if(!force && Date.now() - histLast < HIST_GAP) return false;
  let body;
  try{ body = json || snapshot(); }catch(e){ return false; }
  const list = histList();
  if(list.length && list[0].j === body) return false;      // 跟最新那份一模一样，不记
  list.unshift({ at: Date.now(), n: totalNodes(root), t: String((root && root.text) || '').slice(0, 40), j: body });
  if(list.length > HIST_MAX) list.length = HIST_MAX;
  if(!histWrite(list)) return false;
  histLast = Date.now();
  return true;
}
function histClear(){ histWrite([]); histLast = 0; }

/* ---------- C4-1：本地存储的健康度 ----------
   以前 `quota / estimate()` 全文件 0 次：写不进去只会笼统说一句「浏览器不允许写入」，
   而**真正最常见的原因是空间满了** —— 那种情况下这句提示是错的引导，用户不知道该去清什么。
   现在分两条路：能救的（满了）先自救，救不了的（浏览器压根不让写）才报「不可用」。 */
const STORE_WARN_BYTES = 4 * 1024 * 1024;   // 多数浏览器给 5 MB（UTF-16 字符 ×2），到 4 MB 就该提醒了
const CLEAN_IDLE = 60 * 60 * 1000;          // 别的标签页「已关闭」满 1 小时，才允许紧急清理
let storeState = { ok: true, quota: false, cleaned: 0 };
function isQuotaError(e){
  if(!e) return false;
  if(e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED') return true;
  return e.code === 22 || e.code === 1014;      // 老 Firefox / Safari 的写法
}
/* 盘点本工具在 localStorage 里占了多少（只数自己前缀的 key，别家的不算进来） */
function storeScan(){
  let bytes = 0, n = 0;
  try{
    for(let i = 0; i < localStorage.length; i++){
      const k = localStorage.key(i);
      if(!k || k.indexOf(STORE_KEY) !== 0) continue;
      bytes += byteLen(k) + byteLen(localStorage.getItem(k));
      n++;
    }
  }catch(e){}
  return { bytes, keys: n };
}
/* 自救：清掉「别的标签页已经关掉一小时以上」的旧存档 —— 只动别人的、且明确关掉的，绝不动当前这张 */
function storeCleanup(){
  const slots = readSlots();
  const now = Date.now();
  let n = 0;
  Object.keys(slots).forEach(k => {
    if(k === slotId) return;                 // 永远不动自己
    const s = slots[k];
    if(!s || !s.closed) return;              // 只清「那个页面自己关掉了」的槽
    if(now - (s.at || 0) < CLEAN_IDLE) return;
    delete slots[k];
    try{ localStorage.removeItem(slotKey(k)); localStorage.removeItem(histKey(k)); }catch(e){}
    n++;
  });
  if(n) writeSlots(slots);
  return n;
}

/* ---------- 本地自动保存 ---------- */
let saveTimer = null;
/* 立刻把当前画布写进本页签的槽（不等那 250ms 防抖）。
   C5：工作区清单与打包导出要的都是「现在这一份」—— 等防抖就会导出还没更新的旧版本。
   顺带把 save() 的函数体收在这里，写不进去的那套处理只有一份，不会两处跑偏。 */
function saveNow(){
  const json = withLiveEdit(snapshot);
  try{
    localStorage.setItem(slotKey(slotId), json);   // 只写自己这个标签页的槽
    nameSlot((root && root.text) || '');
    touchSlot();
    syncTitle();
    if(storeState.quota){ storeState.quota = false; toastOk(tr('本地存储已恢复'), tr('腾出空间了，自动保存又正常了')); }
    storeState.ok = true;
    histPush(false, json);                 // C4-3：顺手记一份历史快照（写不进就静默放弃）
  }
  catch(e){
    /* C4-1：写不进去有两种完全不同的原因，提示必须分开 —— 一种能救，一种救不了 */
    if(isQuotaError(e)){
      storeState.ok = false; storeState.quota = true;
      const n = storeCleanup();            // 先自救：把别的标签页关掉一小时的旧存档清掉
      if(n){
        try{
          localStorage.setItem(slotKey(slotId), json);
          storeState.ok = true; storeState.quota = false; storeState.cleaned += n;
          nameSlot((root && root.text) || ''); touchSlot(); syncTitle();
          toastOk(tr('已腾出本地存储'), trf('清掉了 {n} 份其它标签页的旧存档，自动保存恢复正常', { n }));
          histPush(false, json);
          bkSchedule();
          return;
        }catch(e2){ /* 清了还是写不进，往下走正常的满额提示 */ }
      }
      toastErr(tr('本地存储已满'),
        tr('这次改动没能存下来 —— 请立刻用「导出 ▾ → 导图数据 .json」留一份；也可以关掉多余的标签页腾地方'));
    }else{
      storeState.ok = false;
      toastErr(tr('本地存储不可用'), tr('浏览器不允许写入本地存储，请尽快用「导出 → 导图数据 .json」手动备份'));
    }
  }
  bkSchedule();          // 顺带触发一次自动备份（节流 3 秒）
}
function save(){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 250);
}
/* 替换整张图之前强制留一份 —— 这类操作之后旧图就只剩 Ctrl+Z 一条退路了，
   而 Ctrl+Z 一关页面就没了。有了这份快照，第二天发现后悔也回得去。 */
function histSnapshotNow(){ return histPush(true); }
function loadSaved(){
  let s = null;
  try{ s = localStorage.getItem(slotKey(slotId)); }catch(e){}   // 只读自己这个标签页的槽
  /* 升级兼容：老版本把整棵树塞在 STORE_KEY 这一把固定钥匙下。
     第一次用新版打开时把那份老存档搬进自己这个槽，之后再各存各的 —— 老用户的图不会丢。 */
  if(!s){
    try{
      const legacy = localStorage.getItem(STORE_KEY);
      if(legacy){
        const o = JSON.parse(legacy);
        if(o && typeof o.text === 'string'){
          localStorage.setItem(slotKey(slotId), legacy);
          try{ localStorage.removeItem(STORE_KEY); }catch(e){}   // 搬完就清掉，免得别的页面再来抢
          return o;
        }
      }
    }catch(e){}
  }
  if(!s) return null;
  try{
    const o = JSON.parse(s);
    return (o && typeof o.text === 'string') ? o : null;
  }catch(e){ return null; }
}

