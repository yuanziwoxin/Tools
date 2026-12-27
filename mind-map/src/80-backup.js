/* =====================================================================
   自动备份：每次改动后，把导图写成独立 HTML 存进「auto_backup」目录
   用的是 File System Access API（Edge / Chrome 等 Chromium 系浏览器）。
   第一次要你手动选一次目录，之后句柄存在 IndexedDB，自动续用。
   ===================================================================== */
const BK_DIRNAME = 'auto_backup';
const BK_DB = 'mindmap-autobackup', BK_STORE = 'kv';
let bkDir = null, bkRoot = null, bkState = 'off',   // off / on / paused / unsupported
    bkLastAt = 0, bkLastCount = -1, bkLastFile = '', bkTimer = null, bkWriting = false,
    /* v69：写文件偶发失败不该把自动备份永久停掉 —— 退避重试；权限类失效才 paused，
       并用低频轮询探测权限（queryPermission 不需要用户手势），权限一回来就自动续上。 */
    bkRetry = 0, bkWatchTimer = null, bkWriteAt = 0, bkProbeAt = 0;
const BK_RETRY_MS = 3000, BK_RETRY_MAX = 3, BK_WATCH_MS = 5000, BK_WRITE_STUCK_MS = 60000;

function bkSupported(){
  return typeof window.showDirectoryPicker === 'function' && typeof window.indexedDB === 'object';
}
function idbDone(req){ return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); }); }
function idbOpen(){
  return new Promise((res, rej) => {
    const r = indexedDB.open(BK_DB, 1);
    r.onupgradeneeded = () => { if(!r.result.objectStoreNames.contains(BK_STORE)) r.result.createObjectStore(BK_STORE); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function bkStore(v){
  const db = await idbOpen();
  const tx = db.transaction(BK_STORE, 'readwrite');
  tx.objectStore(BK_STORE).put(v, 'dir');
  await new Promise(r => { tx.oncomplete = r; tx.onerror = r; });
}
async function bkLoad(){
  try{
    const db = await idbOpen();
    const tx = db.transaction(BK_STORE, 'readonly');
    return (await idbDone(tx.objectStore(BK_STORE).get('dir'))) || null;
  }catch(e){ return null; }
}
/* gesture=true 时才允许弹权限请求（浏览器要求必须由用户点击触发） */
async function bkPerm(h, gesture){
  if(!h) return 'denied';
  if(!h.queryPermission) return 'granted';
  const opt = { mode: 'readwrite' };
  let p = await h.queryPermission(opt);
  if(p === 'granted') return p;
  if(gesture && p === 'prompt' && h.requestPermission){ try{ p = await h.requestPermission(opt); }catch(e){ return 'denied'; } }
  return p;
}
/* 文件名取根节点内容，顺手清掉 Windows 不允许的字符 */
function bkFileName(){
  let s = String((root && root.text) || '').trim()
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/^\.+|\.+$/g, '')
    .trim();
  if(s.length > 60) s = s.slice(0, 60).trim();
  if(!s) s = '未命名导图';
  return s;
}
function bkStamp(d){
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}
/* =====================================================================
   跨页面备份防撞：两个页面备份同名导图时不应该互相覆盖
   —— 每张图备份完，把「我刚写过这个文件名」记进 localStorage，
      别的页面写之前先看一眼，15 秒内有别人写过就自动另存一份带时间戳的。
   ===================================================================== */
const BK_CLASH_KEY = STORE_KEY + ':bkclash';
const BK_CLASH_TTL = 7 * 24 * 3600 * 1000;
function bkReadClash(){
  try{ return JSON.parse(localStorage.getItem(BK_CLASH_KEY) || '{}') || {}; }catch(e){ return {}; }
}
/* 某个槽（＝某个标签页）现在还活着吗：槽还在、没被标记关闭、心跳也没断 */
function slotAlive(id){
  if(!id || id === slotId) return false;
  const s = readSlots()[id];
  if(!s || s.closed) return false;
  return (Date.now() - (s.at || 0)) < CLAIM_IDLE * 3;
}
function bkMarkWrite(base){
  try{
    const m = bkReadClash(), now = Date.now();
    m[base] = { id: slotId, at: now };
    Object.keys(m).forEach(k => { if(now - (m[k].at || 0) > BK_CLASH_TTL) delete m[k]; });
    localStorage.setItem(BK_CLASH_KEY, JSON.stringify(m));
  }catch(e){}
}
/* 只要「上一个写这个文件的是另一个还开着的页面」，就别覆盖它 —— 另存带时间戳的一份 */
function bkOtherTabWriting(base){
  try{
    const c = bkReadClash()[base];
    if(!c) return false;
    if(c.id === slotId) return false;         // 自己写的，覆盖没问题
    return slotAlive(c.id);                   // 对方页面还开着 → 让路
  }catch(e){ return false; }
}
async function bkHas(name){
  try{ await bkDir.getFileHandle(name); return true; }catch(e){ return false; }
}
async function bkWriteNow(manual){
  /* A6：导出「选中分支」时 root 被临时换成了子树的副本，此时写备份会把整图写成那一支 */
  if(exportScoping) return false;
  /* v69：上一次写入若卡在 await 上（文件被占用 / 系统休眠），别让 bkWriting 永久闸死自动备份 */
  if(bkWriting && Date.now() - bkWriteAt > BK_WRITE_STUCK_MS) bkWriting = false;
  if(bkState !== 'on' || !bkDir || bkWriting) return false;
  bkWriting = true; bkWriteAt = Date.now();
  try{
    if(await bkPerm(bkDir, !!manual) !== 'granted'){
      bkState = 'paused'; bkRetry = 0; bkUpdateUI(); bkWatch(); return false;
    }
    /* 注意：这里千万不能 commitEdit() —— 那会把用户正在打字的编辑框连根拔掉。
       备份应当「看见」正在输入的内容，但不打断输入。 */
    const doc = withLiveEdit(() => serialize(root));   // 快照先取（含正在输入的内容），再 await 原图
    const inline = await imgInlineFor(imgCollectOids(doc, new Set()));
    const html = withLiveEdit(() => buildStandaloneHtml(inline, doc));
    const cnt  = totalNodes(root);
    const base = bkFileName();
    let name = base + '.html';
    /* 保护一：节点大幅减少（比如清空画布、删除整个分支）时不覆盖上一份好备份，改存时间戳版本 */
    const dropped = (bkLastCount > 0 && cnt < bkLastCount / 2) || (await bkHas(name) && cnt <= 1);
    /* 保护二：另一个页面正在备份同名导图时不抢文件，否则两张图会互相覆盖 */
    const clash = bkOtherTabWriting(base);
    if(dropped || clash) name = base + '-' + bkStamp(new Date()) + '.html';
    const fh = await bkDir.getFileHandle(name, { create: true });
    const w  = await fh.createWritable();
    await w.write(html);
    await w.close();
    bkLastAt = Date.now(); bkLastCount = cnt; bkLastFile = name; bkRetry = 0;
    bkMarkWrite(base);
    bkUpdateUI();
    if(manual) toast(trf('已备份：{p}', { p: BK_DIRNAME + '\\' + name }) + (clash ? tr('（另一个页面也在备份同名导图，已另存一份）') : ''));
    else if(clash) toast(trf('检测到另一个页面在备份同名导图，本次已另存为 {n}', { n: name }));
    return true;
  }catch(e){
    if(manual) toast(trf('备份失败：{e}', { e: (e && e.message || e) }));
    /* v69：只有权限类错误才必须让用户点「恢复」；普通写入异常（文件占用 / 磁盘暂忙）
       保持 on 并退避重试，绝不能一次失败就把自动备份永久停掉。 */
    const en = String((e && e.name) || '');
    if(en === 'NotAllowedError' || en === 'SecurityError'){
      bkState = 'paused'; bkUpdateUI(); bkWatch();
    }else if(bkState === 'on' && !manual){
      bkRetry++;
      if(bkRetry <= BK_RETRY_MAX){
        clearTimeout(bkTimer);
        bkTimer = setTimeout(() => bkWriteNow(false), BK_RETRY_MS * bkRetry);
      }else{
        bkState = 'paused'; bkUpdateUI(); bkWatch();
      }
    }
    return false;
  }finally{ bkWriting = false; bkWriteAt = 0; }
}
/* v69：paused 不是终点 —— 借「用户又有改动」这个时机探测一次权限（带节流），
   浏览器把权限还回来就立刻自愈，不必每次都等 5 秒轮询。 */
function bkSchedule(){
  if(bkState === 'paused' && bkDir){ bkProbe(); return; }
  if(bkState !== 'on') return;
  clearTimeout(bkTimer);
  bkTimer = setTimeout(() => { bkWriteNow(false); }, 3000);
}
async function bkAutoResume(){
  if(bkState !== 'paused' || !bkDir) return false;
  let p = null;
  try{ p = await bkPerm(bkDir, false); }catch(e){ return false; }
  if(p !== 'granted' || bkState !== 'paused') return false;
  clearTimeout(bkWatchTimer); bkWatchTimer = null;
  bkState = 'on'; bkRetry = 0; bkUpdateUI();
  await bkWriteNow(false);
  toast(tr('自动备份已恢复'));
  return true;
}
async function bkProbe(){
  if(bkState !== 'paused' || !bkDir) return;
  const now = Date.now();
  if(now - bkProbeAt < BK_WATCH_MS) return;   // 每次改动都查太吵，5 秒节流
  bkProbeAt = now;
  await bkAutoResume();
}
function bkWatch(){
  clearTimeout(bkWatchTimer);
  if(bkState !== 'paused' || !bkDir) return;
  bkWatchTimer = setTimeout(async () => {
    if(bkState !== 'paused' || !bkDir) return;
    if(await bkAutoResume()) return;
    bkWatch();                                 // 权限还没回来，继续等
  }, BK_WATCH_MS);
}
async function bkPick(){
  if(!bkSupported()){ toast(tr('当前浏览器不支持直接写入文件夹，请改用「导出 ▾ → 独立网页」手动备份')); return; }
  try{
    const r = await window.showDirectoryPicker({ id: 'mindmap-autobackup-root', mode: 'readwrite' });
    const d = await r.getDirectoryHandle(BK_DIRNAME, { create: true });
    bkRoot = r; bkDir = d;
    await bkStore({ root: r, dir: d, name: r.name, at: Date.now() });
    bkState = 'on'; bkUpdateUI();
    await bkWriteNow(true);
    toast(trf('自动备份已开启 → {p}', { p: r.name + '\\' + BK_DIRNAME }));
  }catch(e){
    const n = e && e.name;
    if(n === 'AbortError') return;                       // 用户自己取消了选择
    const blocked = n === 'SecurityError' || /security|permission|denied|not allowed/i.test(String(e && e.message || ''));
    toast(blocked
      ? tr('浏览器不允许从本地网页直接写目录，请改用「导出 ▾ → 独立网页」手动保存')
      : (trf('开启失败：{e}', { e: (e && e.message || e) })));
  }
}
async function bkResume(){
  if(!bkDir){ bkPick(); return; }
  const p = await bkPerm(bkDir, true);
  if(p === 'granted'){ clearTimeout(bkWatchTimer); bkWatchTimer = null; bkState = 'on'; bkUpdateUI(); await bkWriteNow(true); toast(tr('自动备份已恢复')); }
  else toast(tr('仍无写入权限，可重新选择目录'));
}
function bkStop(){
  bkState = 'off'; bkDir = null; bkRoot = null;
  clearTimeout(bkTimer); clearTimeout(bkWatchTimer); bkWatchTimer = null; bkRetry = 0; bkProbeAt = 0; bkUpdateUI();
  bkStore(null).catch(() => {});
  toast(tr('已关闭自动备份（本地存档仍在）'));
}
async function bkInit(){
  if(!bkSupported()){ bkState = 'unsupported'; bkUpdateUI(); return; }
  const saved = await bkLoad();
  if(!saved || !saved.dir){ bkState = 'off'; bkUpdateUI(); return; }
  bkDir = saved.dir; bkRoot = saved.root || null;
  bkState = (await bkPerm(bkDir, false)) === 'granted' ? 'on' : 'paused';
  bkUpdateUI();
  if(bkState === 'on') bkSchedule();
  else if(bkState === 'paused') bkWatch();   // v69：上次的权限若已恢复，页面一开就自己续上
}
const BK_LABEL = { off: '自动备份 · 未开启', on: '自动备份 · 已开启', paused: '自动备份 · 已暂停', unsupported: '自动备份 · 不可用' };
function bkUpdateUI(){
  const btn = document.getElementById('btn-bak');
  const st  = document.getElementById('bk-state');
  if(btn){ btn.textContent = tr(BK_LABEL[bkState] || BK_LABEL.off); btn.classList.toggle('primary', bkState === 'on'); }
  if(st){
    const map = { off: '还没开启', on: '已开启', paused: '权限已失效，点「恢复」', unsupported: '当前浏览器不支持' };
    st.textContent = tr(map[bkState] || '');
  }
  setTxt('bk-dir',  bkRoot && bkRoot.name ? (bkRoot.name + '\\' + BK_DIRNAME) : tr('（未选择）'));
  setTxt('bk-file', bkFileName() + '.html');
  setTxt('bk-last', bkLastAt ? new Date(bkLastAt).toLocaleString(langTag()) : tr('（还没有备份过）'));
  const resume = document.getElementById('bk-resume');
  if(resume) resume.style.display = (bkState === 'paused') ? '' : 'none';
}
function setTxt(id, v){ const el = document.getElementById(id); if(el) el.textContent = v; }

