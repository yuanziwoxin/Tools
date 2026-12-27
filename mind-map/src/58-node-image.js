/* ====== N12（v47）→ v50：节点图片「双份」 BEGIN ======
   ① 图片仍是**节点的一个字段**（`n.img`），复制 / 粘贴 / 克隆 / 撤销 / 存档零改动带上；
      但文档里只放**轻量副本**（`src` ≤ 320px / 96KB），专供缩略图与布局 ——
      localStorage 仍装得下，撤销栈也不会被一张图吃光。
   ② **原图字节**（不降采样、不重编码，GIF 动画也保留）按 `oid` 存进 IndexedDB，
      只在「悬停预览 / 大图浮层 / PNG·SVG 导出」时取。`render()` 永远同步 ——
      异步只允许出现在插入落盘、浮层换图、导出边界这三处。
   ③ 导出到文件时把原图内联进 `IMG_DATA`（独立网页 .html）或 `images`（.json），
      接收方启动后灌回自己那台机器的 IndexedDB —— **仍是单文件流转，一个文件都不用多带**。
   ④ 浏览器不给用 IndexedDB（隐私模式 / 旧内核 / jsdom）时退回 v47 行为：
      内存里留着本次会话的原图，刷新后只剩轻量副本，功能不残废。
   ⑤ 旧存档（v47–v49，只有一份 1280px 图）照常读：`imgOk` 仍按 IMG_CAP 收，
      只是这些图没有 oid，放大时用的还是当年那一份。
   范围（本版刻意不做）：一个节点只放一张图；不做拖文件到节点 / 粘贴剪贴板图片；
   Word / Excel / PPT 整图一页不带图；打印 PDF 走屏幕那张轻量副本。 */
const IMG_THUMB_PX = 320;            // 轻量副本长边上限（缩略图 96px 高，2× 屏也够）
const IMG_THUMB_CAP = 96 * 1024;     // 轻量副本 data URL 字符上限
const IMG_CAP = 400 * 1024;          // 旧版唯一副本的上限：imgOk 仍按它收，别把老存档拒之门外
const IMG_FILE_MAX = 24 * 1024 * 1024;
const IMG_ORIG_CAP = 40 * 1024 * 1024;  // 导入内联原图的字符上限（挡住手改 JSON 塞天文数字）
const IMG_THUMB_H = 96;              // 必须与 CSS .node .thumb 的 height 一致（导出按同一份几何画）
const IMG_PAD_Y = 8, IMG_PAD_X = 12, IMG_GAP = 6;   // 与 .node 的 padding / .hasimg 的 gap 一致
const IMG_MIME_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;
const IMG_ZOOM_MIN = 0.2, IMG_ZOOM_MAX = 8;
const IMG_OID_RE = /^[A-Za-z0-9_-]{1,32}$/;
/* 原图库名**固定**：导出件会换 STORE_KEY，但绝不能换它 —— 换了导出件一打开就找不到图。
   与自动备份的 mindmap-autobackup 是两把独立的库，互不干扰。 */
const IMG_DB = 'mindmap-studio-orig-v1', IMG_STORE = 'blobs';

/* ---- 原图仓库：IndexedDB 持久化 + 内存 Map 一级缓存 ----
   内存 Map 不是可有可无的优化：它让「刚插入 / 刚打开导出件」的图在 IDB 事务还没落地时
   就能同步显示，render() 因而完全不用碰异步；IDB 只负责跨刷新 / 跨页签那一份。 */
var imgOrigMem = new Map();      // oid -> 原图 data URL
var imgFresh = new Set();        // 本次会话写过的 oid（GC 保护）
var imgDbPending = null;
function imgIdbOk(){ return typeof indexedDB !== 'undefined' && !!indexedDB; }
function imgDb(){
  if(!imgIdbOk()) return Promise.resolve(null);
  if(imgDbPending) return imgDbPending;
  imgDbPending = new Promise(res => {
    let done = false, timer = 0;
    const fin = v => { if(done) return; done = true; if(timer) clearTimeout(timer); res(v); };
    try{
      const r = indexedDB.open(IMG_DB, 1);
      r.onupgradeneeded = () => {
        try{ if(!r.result.objectStoreNames.contains(IMG_STORE)) r.result.createObjectStore(IMG_STORE); }catch(e){}
      };
      r.onsuccess = () => fin(r.result);
      r.onerror = () => fin(null);
      r.onblocked = () => fin(null);
      timer = setTimeout(() => fin(null), 3000);   // 打不开就当没有，绝不把启动 / 导出吊死
    }catch(e){ fin(null); }
  });
  return imgDbPending;
}
function imgDbReq(db, mode, fn){
  return new Promise(res => {
    let done = false;
    const fin = v => { if(done) return; done = true; res(v); };
    try{
      const tx = db.transaction(IMG_STORE, mode);
      const req = fn(tx.objectStore(IMG_STORE));
      let val = null;
      if(req) req.onsuccess = () => { val = req.result; };
      tx.oncomplete = () => fin({ ok: true, val });
      tx.onerror = () => fin({ ok: false, val: null });
      tx.onabort = () => fin({ ok: false, val: null });
    }catch(e){ fin({ ok: false, val: null }); }
  });
}
/* 返回「是否已落盘」。没落盘也把 url 留在内存里：本次会话照样能放大 / 导出。 */
async function imgOrigPut(oid, url){
  if(!IMG_OID_RE.test(oid) || !IMG_MIME_RE.test(url)) return false;
  imgOrigMem.set(oid, url);
  imgFresh.add(oid);
  const db = await imgDb();
  if(!db) return false;
  const r = await imgDbReq(db, 'readwrite', st => st.put(url, oid));
  return !!r.ok;
}
async function imgOrigGet(oid){
  if(!IMG_OID_RE.test(oid)) return null;
  if(imgOrigMem.has(oid)) return imgOrigMem.get(oid);
  const db = await imgDb();
  if(!db) return null;
  const r = await imgDbReq(db, 'readonly', st => st.get(oid));
  const v = (r.ok && typeof r.val === 'string' && IMG_MIME_RE.test(r.val)) ? r.val : null;
  if(v) imgOrigMem.set(oid, v);
  return v;
}
/* 导出边界：把当前用到的原图读成 { oid: dataURL }，供内联进 HTML / JSON。
   读不到（旧存档只有 oid 没原图）就跳过 —— 导出件退回轻量副本，图不会丢，只是不清。 */
function imgCollectOids(node, set){
  if(!node) return set;
  if(node.img && node.img.oid) set.add(node.img.oid);
  (node.children || []).forEach(c => imgCollectOids(c, set));
  return set;
}
async function imgInlineFor(oids){
  const out = {};
  for(const oid of Array.from(oids)){
    const u = await imgOrigGet(oid);
    if(u) out[oid] = u;
  }
  return out;
}
function imgInlineRoot(){ return imgInlineFor(imgCollectOids(root, new Set())); }
/* 接收边界：导出件 / .json 打开时，把内联的原图灌回本源。返回收下的张数。 */
function imgBootInline(obj){
  if(!obj || typeof obj !== 'object' || Array.isArray(obj)) return 0;
  let n = 0;
  Object.keys(obj).forEach(oid => {
    const url = obj[oid];
    if(IMG_OID_RE.test(oid) && typeof url === 'string' && url.length <= IMG_ORIG_CAP && IMG_MIME_RE.test(url)){
      imgOrigMem.set(oid, url);
      imgFresh.add(oid);
      imgOrigPut(oid, url);       // 落本源的库；不 await，启动一毫秒都不等
      n++;
    }
  });
  return n;
}
/* 保守 GC：只删「任何存档 / 撤销快照 / 当前画布 / 本次会话都没引用」的原图。
   宁可留几张孤儿，也绝不删掉「撤销一下还能撤回来」的那一张。 */
function imgUsedOids(){
  const used = new Set(imgFresh);
  imgOrigMem.forEach((_, k) => used.add(k));
  const scan = s => {
    if(typeof s !== 'string') return;
    const re = /"oid":"([A-Za-z0-9_-]{1,32})"/g;
    let m; while((m = re.exec(s))) used.add(m[1]);
  };
  try{
    for(let i = 0; i < localStorage.length; i++) scan(localStorage.getItem(localStorage.key(i)));
  }catch(e){}
  try{ undoStack.forEach(x => scan(JSON.stringify(x))); }catch(e){}
  try{ redoStack.forEach(x => scan(JSON.stringify(x))); }catch(e){}
  try{ scan(JSON.stringify(serialize(root))); }catch(e){}
  try{ Object.keys(IMG_DATA || {}).forEach(k => used.add(k)); }catch(e){}
  return used;
}
async function imgGc(){
  const db = await imgDb();
  if(!db) return 0;
  const used = imgUsedOids();
  const r = await imgDbReq(db, 'readonly', st => st.getAllKeys());
  if(!r.ok || !Array.isArray(r.val)) return 0;
  const dead = r.val.filter(k => typeof k === 'string' && !used.has(k));
  if(!dead.length) return 0;
  const d = await imgDbReq(db, 'readwrite', st => { dead.forEach(k => st.delete(k)); return null; });
  return d.ok ? dead.length : 0;
}
/* 看图时用哪一份：内存里命中原图就用原图，否则先用轻量副本把画面顶上，再异步补。 */
function imgViewOf(n, url){
  if(!n || !n.img) return null;
  return url
    ? { src: url, w: n.img.ow || n.img.w, h: n.img.oh || n.img.h, orig: true }
    : { src: n.img.src, w: n.img.w, h: n.img.h, orig: false };
}
function imgBestSync(n){
  if(!n || !n.img) return null;
  return imgViewOf(n, n.img.oid ? imgOrigMem.get(n.img.oid) : null);
}
async function imgBest(n){
  if(!n || !n.img) return null;
  return imgViewOf(n, n.img.oid ? await imgOrigGet(n.img.oid) : null);
}
/* 导出用原图：调用方先把原图准备好，绘制时再统一走 imgXSrc()。 */
var imgXTable = null;
async function imgPrepareExport(nodes){
  const ids = new Set();
  (nodes || []).forEach(n => { if(n && n.img && n.img.oid) ids.add(n.img.oid); });
  imgXTable = await imgInlineFor(ids);
  return imgXTable;
}
function imgXSrc(n){
  if(!n || !n.img) return '';
  return (imgXTable && n.img.oid && imgXTable[n.img.oid]) || n.img.src;
}

/* ---- 数据：收口只在这一处 ---- */
function imgOk(o){
  if(!o || typeof o !== 'object') return null;
  const src = String(o.src == null ? '' : o.src);
  if(!IMG_MIME_RE.test(src)) return null;                  // 只认内嵌的图片 data URL（外链会让「断网可用」失效）
  if(src.length > IMG_CAP * 1.4) return null;              // 手改 JSON 塞进来的超大图直接不收
  const w = Math.round(Number(o.w)), h = Math.round(Number(o.h));
  if(!(w > 0 && h > 0) || w > 20000 || h > 20000) return null;
  const one = { src, w, h };
  const nm = bdTitle(o.n);
  if(nm) one.n = nm;
  /* v50：原图引用。oid 只是个短 id，不占存档空间；ow/oh 供大图浮层按原图尺寸缩放，
     os 供显示文件体积。四个字段都可选 —— 没有它们就是 v47–v49 的旧图，照常能看。 */
  if(typeof o.oid === 'string' && IMG_OID_RE.test(o.oid)) one.oid = o.oid;
  const ow = Math.round(Number(o.ow)), oh = Math.round(Number(o.oh));
  if(ow > 0 && oh > 0 && ow <= 40000 && oh <= 40000){ one.ow = ow; one.oh = oh; }
  const os = Math.round(Number(o.os));
  if(os > 0 && os <= 200 * 1024 * 1024) one.os = os;
  return one;
}
/* 有图没字的节点在文本语境里要有个名字（大纲 / 复制为文本 / 拖拽幽灵都靠它） */
function nodeLabel(n){
  const t = String((n && n.text) || '');
  if(t) return t;
  return (n && n.img) ? tr('（图片）') : '';
}
/* v50：有原图就报原图尺寸 —— 用户放大时关心的是「这一张到底多少像素」。 */
function imgDim(n){
  if(!n || !n.img) return '';
  const g = n.img;
  return (g.ow && g.oh) ? (g.ow + '×' + g.oh) : (g.w + '×' + g.h);
}
function imgKb(g){ return Math.max(1, Math.round((g && g.src ? g.src.length : 0) / 1024)); }
/* 缩略图在节点里的位置（节点本地坐标 → 世界坐标由调用方加 oy）。
   与 CSS 是同一份数：上内边距 8、左右 12、固定高 96；文字从 8+96+6 往下排。 */
function imgThumbBox(x, y, w, h){
  const ny = y - h / 2;
  return { x: x + IMG_PAD_X, y: ny + IMG_PAD_Y, w: Math.max(1, w - IMG_PAD_X * 2), h: IMG_THUMB_H };
}

/* ---- 图片元素缓存：屏幕 / PNG / SVG 共用同一批已解码的 Image ---- */
var imgCache = new Map();
function imgElOf(src){
  let im = imgCache.get(src);
  if(!im){
    im = new Image();
    im.decoding = 'async';
    im.src = src;
    imgCache.set(src, im);
    /* 缓存无上限会跟着「换过多少张图」一路涨 —— 只留最近 24 张，够一屏用 */
    if(imgCache.size > 24) imgCache.delete(imgCache.keys().next().value);
  }
  return im;
}
function imgReady(im){
  if(im.complete && im.naturalWidth) return Promise.resolve(true);
  return new Promise(res => {
    let done = false;
    const fin = ok => { if(done) return; done = true; im.removeEventListener('load', on); im.removeEventListener('error', off); res(ok); };
    const on = () => fin(true), off = () => fin(false);
    im.addEventListener('load', on); im.addEventListener('error', off);
    setTimeout(() => fin(!!im.naturalWidth), 2500);        // 坏图不许把导出卡死
  });
}
function imgPreload(nodes){
  /* v50：导出前 imgPrepareExport() 已把原图灌进 imgXTable，这里等的就是那一份高清图 */
  const list = (nodes || []).filter(n => n && n.img).map(n => imgReady(imgElOf(imgXSrc(n))));
  return Promise.all(list);
}

/* ---- 插入：读文件 → 降采样 → 重编码 → 写进去 ---- */
var imgTarget = null;
function imgPick(n){
  if(!n) return;
  imgTarget = n;
  const inp = document.getElementById('imgfile');
  if(!inp) return;
  inp.value = '';                                          // 同一张图再选一次也要能触发 change
  inp.click();
}
function imgFileChange(){
  const inp = document.getElementById('imgfile');
  const f = inp && inp.files && inp.files[0];
  const n = imgTarget;
  imgTarget = null;
  if(!f || !n) return;
  imgRead(f, n);
}
function imgRead(file, n){
  if(!/^image\//.test(String(file.type || ''))){
    toastErr(tr('这不是图片文件'), tr('只能插入 JPG / PNG / WebP / GIF 这类图片'));
    return;
  }
  if(file.size > IMG_FILE_MAX){
    toastErr(trf('图片太大（{s} MB）', { s: Math.round(file.size / 1048576) }), tr('先压到 20 MB 以内再插入'));
    return;
  }
  const fr = new FileReader();
  fr.onerror = () => toastErr(tr('读取图片失败'), tr('换一张图试试，或先把图片存到本地再插入'));
  fr.onload = () => {
    /* v50：FileReader 给的就是**原文件字节**的 data URL —— 不经过 canvas，
       分辨率、无损 PNG、GIF 动画全都保住，直接交给原图仓库。 */
    const origUrl = String(fr.result || '');
    const im = new Image();
    im.onerror = () => toastErr(tr('这张图片解不开'), tr('有些 HEIC / RAW 格式浏览器不认识，先转成 JPG 或 PNG'));
    im.onload = () => imgApplyTwo(n, im, file.name, origUrl, file.size);
    im.src = origUrl;
  };
  fr.readAsDataURL(file);
}
/* 有没有透明像素：决定能不能转 JPEG（转 JPEG 会把透明填白，图标 / 截图会挂白底） */
function imgHasAlpha(im){
  try{
    const cv = document.createElement('canvas');
    const s = 64 / Math.max(im.naturalWidth || 1, im.naturalHeight || 1);
    cv.width = Math.max(1, Math.round((im.naturalWidth || 1) * s));
    cv.height = Math.max(1, Math.round((im.naturalHeight || 1) * s));
    const c = cv.getContext && cv.getContext('2d');
    if(!c) return false;
    c.drawImage(im, 0, 0, cv.width, cv.height);
    const d = c.getImageData(0, 0, cv.width, cv.height).data;
    for(let i = 3; i < d.length; i += 4) if(d[i] < 250) return true;
    return false;
  }catch(e){ return false; }
}
function imgReencode(im, w, h, alpha, q){
  try{
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = cv.getContext && cv.getContext('2d');
    if(!c) return '';
    /* 透明图不铺白底；不透明图铺白底再编码 JPEG —— 否则半透明边缘会发黑 */
    if(!alpha){ c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); }
    c.drawImage(im, 0, 0, w, h);
    return cv.toDataURL(alpha ? 'image/png' : 'image/jpeg', q);
  }catch(e){ return ''; }
}
/* 轻量副本：长边 ≤ IMG_THUMB_PX、data URL ≤ IMG_THUMB_CAP，逐档试到达标为止。
   **小图早退**：本来就小、格式也合法的图直接原样收，不再无条件走一遍 JPEG 0.82
   —— v47 那个坑会把无损 PNG 变成有损 JPEG，明明没超任何上限也糊一层。 */
function imgThumbOf(im, origUrl){
  const w0 = im.naturalWidth || im.width, h0 = im.naturalHeight || im.height;
  if(!(w0 > 0 && h0 > 0)) return null;
  if(Math.max(w0, h0) <= IMG_THUMB_PX && origUrl.length <= IMG_THUMB_CAP && IMG_MIME_RE.test(origUrl))
    return { src: origUrl, w: w0, h: h0, w0, h0 };
  const alpha = imgHasAlpha(im);
  const base = Math.min(1, IMG_THUMB_PX / Math.max(w0, h0));
  const tries = alpha
    ? [[1, 1], [0.8, 1], [0.62, 1], [0.45, 1], [0.32, 1]]        // 透明图不能转 JPEG，只能缩像素
    : [[1, 0.86], [1, 0.72], [0.82, 0.68], [0.62, 0.58], [0.45, 0.5]];
  let best = null;
  for(const [k, q] of tries){
    const w = Math.max(1, Math.round(w0 * base * k)), h = Math.max(1, Math.round(h0 * base * k));
    const url = imgReencode(im, w, h, alpha, q);
    if(!url) break;
    best = { src: url, w, h, w0, h0 };
    if(url.length <= IMG_THUMB_CAP) break;
  }
  return best;
}
/* 插入的唯一编排：生成轻量副本 → 原图进仓库 → 走同步的 imgApply() 写入口。
   浏览器不认识的 data URL（如 SVG）不给 oid，退回 v47 的「只有一份副本」。 */
function imgApplyTwo(n, im, name, origUrl, size){
  const t = imgThumbOf(im, origUrl || '');
  if(!t){ toastErr(tr('这张图片处理不了'), tr('浏览器没能把这个格式画出来，先转成 JPG 或 PNG')); return; }
  const o = { src: t.src, w: t.w, h: t.h, n: name };
  if(IMG_MIME_RE.test(origUrl || '') && origUrl.length <= IMG_ORIG_CAP){
    o.oid = newId();
    o.ow = t.w0; o.oh = t.h0; o.os = Math.round(size || origUrl.length);
    imgOrigMem.set(o.oid, origUrl);      // 同步可见：插完立刻能放大 / 导出
    imgFresh.add(o.oid);
    imgOrigPut(o.oid, origUrl).then(ok => { if(ok) toast(tr('原图已按原样保存，放大和导出都用它')); });
  }
  imgApply(n, o, !!(n && n.img));
}
/* 老调用点 / 测试仍可只用一张解码好的 Image 走完整流程 */
function imgApplyEncoded(n, im, name){ return imgApplyTwo(n, im, name, String(im.src || ''), 0); }
/* 唯一的写入口：撤销 → 写字段 → 重画 → 存盘 → 提示。
   测试也走这里（跳过「读文件 + canvas」那段浏览器专有的路）。 */
function imgApply(n, o, replacing){
  if(!n) return false;
  const g = imgOk(o);
  if(!g){ toastErr(tr('这张图片读不出可用数据'), tr('换一张 JPG / PNG 试试')); return false; }
  pushUndo(trf(replacing ? '更换图片「{n}」' : '插入图片「{n}」', { n: clip(nodeLabel(n) || tr('节点'), 14) }));
  n.img = g;
  render(); save(); refreshBar();
  const kb = Math.max(1, Math.round(g.src.length / 1024));
  toast(trf('已插入图片（{w}×{h}，约 {k} KB）', { w: g.w, h: g.h, k: kb }));
  return true;
}
function imgDel(n){
  if(!n || !n.img) return;
  pushUndo(trf('移除图片「{n}」', { n: clip(nodeLabel(n) || tr('节点'), 14) }));
  delete n.img;
  imgHoverHide();
  render(); save(); refreshBar();
  /* v50：原图**不在这里删** —— 一删，Ctrl+Z 撤回来的就只剩个空引用。
     交给 imgGc() 在确认所有槽 / 快照都不再引用之后回收。 */
  toast(tr('图片已移除（文字和子树都还在）'));
}

/* ---- 悬停预览：贴在缩略图边上的原图，滚轮缩放、单击看大图 ---- */
var imgHoverEl = null, imgHoverNode = null, imgHoverTimer = 0, imgHoverScale = 1, imgHoverG = null;
/* v53：拖动状态。这里**不记**「框相对锚点的偏移」—— 因为拖动时画布和缩略图一起移动，
   框相对缩略图的几何关系一点没变。记了就变成双重计数：位置重算（滚轮缩放 / 异步换原图）
   会拿「已经移动过的缩略图」再加一遍偏移，框直接跳出一整段。 */
var hovDrag = null, hovMoved = false;
/* v54：滚轮缩放「以指针为锚」需要的两项状态。
   hovPointer 记最近一次真实指针位置（客户端坐标），只用于「收起之前复查指针还在不在框里」；
   hovPinned 表示这张预览已经被手动缩放 / 拖过，异步换原图时别再把它贴回缩略图边上。 */
var hovPointer = { x: -1, y: -1 }, hovPinned = false;
function imgHoverBox(){ if(!imgHoverEl) imgHoverEl = document.getElementById('imghover'); return imgHoverEl; }
function hovTrack(e){
  if(Number.isFinite(e.clientX) && Number.isFinite(e.clientY)){
    hovPointer.x = e.clientX; hovPointer.y = e.clientY;
  }
}
function hovRect(el){
  if(!el || !el.getBoundingClientRect) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}
/* 纯几何：缩放前后把「指针底下那一处画面」钉住，返回预览框该补的位移。
   拿不到有效矩形（jsdom 的布局桩 / 还没排版）就返回 null，调用方一律不动位置 —— 绝不乱跳。 */
function hovAnchorShift(before, after, px, py){
  if(!before || !after || !(before.w > 0) || !(before.h > 0) || !(after.w > 0) || !(after.h > 0)) return null;
  const ax = clamp((px - before.x) / before.w, 0, 1);
  const ay = clamp((py - before.y) / before.h, 0, 1);
  return { dx: (px - ax * after.w) - after.x, dy: (py - ay * after.h) - after.y };
}
/* 收起前的复查：布局自己动了一下（缩放 / 换原图）时浏览器可能先派一次 mouseleave，
   但指针其实还压在预览上。图放大后会溢出框的边，所以框和图两个矩形都算「在里面」。 */
function hovPointerInside(){
  const box = imgHoverBox();
  if(!box || !imgHoverNode || hovPointer.x < 0 || hovPointer.y < 0) return false;
  const inR = r => !!(r && r.w > 0 && r.h > 0 &&
    hovPointer.x >= r.x && hovPointer.x <= r.x + r.w &&
    hovPointer.y >= r.y && hovPointer.y <= r.y + r.h);
  return inR(hovRect(box)) || inR(hovRect(box.querySelector('img')));
}
function imgHoverCap(n){
  const box = imgHoverBox(), g = imgHoverG || (n && n.img ? imgBestSync(n) : null);
  if(!box || !n || !n.img || !g) return;
  const cap = box.querySelector('.ih-cap');
  if(cap) cap.textContent = (n.img.n || tr('图片')) + ' · ' + g.w + '×' + g.h +
                            ' · ' + imgKb(g) + ' KB' + (g.orig ? ' · ' + tr('原图') : '');
}
/* 预览的「1 倍」= 当前这份图的像素尺寸；放不下就按视口缩到能看见全图 */
function imgHoverFit(){
  const box = imgHoverBox(), im = box && box.querySelector('img');
  if(!im || !imgHoverNode || !imgHoverNode.img) return;
  const maxW = Math.min(760, window.innerWidth * 0.64) - 18;
  const maxH = window.innerHeight * 0.64 - 18;
  const g = imgHoverG || imgBestSync(imgHoverNode);
  if(!g) return;
  imgHoverScale = Math.min(1, maxW / g.w, maxH / g.h);
  if(!(imgHoverScale > 0)) imgHoverScale = 0.2;
  imgHoverSize();
}
function imgHoverSize(){
  const box = imgHoverBox(), im = box && box.querySelector('img');
  if(!im || !imgHoverNode || !imgHoverNode.img) return;
  const g = imgHoverG || imgBestSync(imgHoverNode);
  if(!g) return;
  im.style.width = Math.round(g.w * imgHoverScale) + 'px';
  im.style.height = Math.round(g.h * imgHoverScale) + 'px';
  /* 只改百分比那一格：提示文案是静态文本节点，要留给 i18n 的 DOM 走查去翻（写整个 .ih-tip
     会让它的 __zh 变成「100% · 滚轮缩放…」，切语言时查不到词条，就永远停在中文）。 */
  const pct = box.querySelector('#ih-pct');
  if(pct) pct.textContent = Math.round(imgHoverScale * 100) + '%';
}
function imgHoverPlace(thumbEl){
  const box = imgHoverBox();
  if(!box || !thumbEl) return;
  const r = thumbEl.getBoundingClientRect();
  const bw = box.offsetWidth || 260, bh = box.offsetHeight || 200;
  let x = r.right + 14, y = r.top + r.height / 2 - bh / 2;
  if(x + bw > window.innerWidth - 10) x = r.left - bw - 14;
  if(x < 10) x = Math.max(10, (window.innerWidth - bw) / 2);
  y = Math.max(10, Math.min(window.innerHeight - bh - 10, y));
  box.style.left = Math.round(x) + 'px';
  box.style.top  = Math.round(y) + 'px';
}
function imgHoverShow(n, thumbEl){
  const box = imgHoverBox();
  if(!box || !n || !n.img) return;
  imgHoverKeep();
  const im = box.querySelector('img');
  if(!im) return;
  imgHoverNode = n;
  hovPinned = false;                          // 新一次悬停：重新以缩略图为锚
  /* v50：先用「已经能同步拿到的最好的那一份」把画面顶上，绝不等异步；
     原图若还在 IndexedDB 里没进内存，取回来后再换一次高清图并重算尺寸。 */
  imgHoverG = imgBestSync(n);
  if(!imgHoverG) return;
  if(im.getAttribute('src') !== imgHoverG.src) im.setAttribute('src', imgHoverG.src);
  im.setAttribute('alt', n.img.n || tr('图片'));
  imgHoverCap(n);
  box.classList.add('show');
  imgHoverFit();
  imgHoverPlace(thumbEl);
  if(n.img.oid && !imgHoverG.orig) imgBest(n).then(g => {
    if(imgHoverNode !== n || !g || !g.orig) return;      // 用户已经移开 / 换了节点
    imgHoverG = g;
    im.setAttribute('src', g.src);
    imgHoverCap(n);
    imgHoverFit();
    const th = n.el && n.el.querySelector('.thumb');
    if(th && !hovPinned) imgHoverPlace(th);    // v54：已经手动缩过 / 拖过的，不许再拽回锚点
  }).catch(() => {});
}
function imgHoverKeep(){ if(imgHoverTimer){ clearTimeout(imgHoverTimer); imgHoverTimer = 0; } }
function imgHoverHideSoon(){
  imgHoverKeep();
  imgHoverTimer = setTimeout(() => { imgHoverTimer = 0; if(hovPointerInside() || hovDrag) return; imgHoverHide(); }, 140);
}
function imgHoverHide(){
  imgHoverKeep();
  imgHoverNode = null;
  imgHoverG = null;
  hovDrag = null;                              // 收起来时把拖动状态一起清掉，免得下一次「粘」在手上
  hovMoved = false;
  hovPinned = false;
  const box = imgHoverBox();
  if(box) box.classList.remove('show');
}
/* v54：滚轮缩放以指针为锚 —— 缩放前后指针底下还是同一处画面，预览框不会再从指针底下抽走。
   旧版每滚一格都 imgHoverPlace(th) 重贴回缩略图：框一变大就纵向重居中、甚至横向翻到另一边，
   指针掉出框 → mouseleave → 立刻收起（真 Chrome 量到：1280 宽、指针在右侧 85%，放大 1 格就没了）。
   这里**绝不重贴锚点**，只按指针锚补一段位移；没有指针坐标（脚本直接调用）就纯改尺寸。 */
function imgHoverZoom(f, clientX, clientY){
  if(!imgHoverNode) return;
  const box = imgHoverBox(), im = box && box.querySelector('img');
  if(!box || !im) return;
  const hasPt = Number.isFinite(clientX) && Number.isFinite(clientY);
  if(hasPt){ hovPointer.x = clientX; hovPointer.y = clientY; }
  /* 锚在**框**上，不是锚在 <img> 上：#imghover img 是 pointer-events:none，
     放到一定倍数后图还会溢出 max-width 的框；只有框本身才是真正接滚轮 / mouseleave 的命中区。 */
  const before = hasPt ? hovRect(box) : null;  // 写尺寸之前量，才是「上一帧」的框
  imgHoverScale = clamp(imgHoverScale * f, IMG_ZOOM_MIN, IMG_ZOOM_MAX);
  imgHoverSize();
  if(before){
    hovPinned = true;
    const sh = hovAnchorShift(before, hovRect(box), clientX, clientY);
    if(sh && (sh.dx || sh.dy)){
      box.style.left = Math.round((parseFloat(box.style.left) || 0) + sh.dx) + 'px';
      box.style.top  = Math.round((parseFloat(box.style.top)  || 0) + sh.dy) + 'px';
    }
  }
  box.classList.toggle('zoom', imgHoverScale > 1);
}

/* ---- 大图浮层：− / ＋ / 适应窗口 / 原始大小，滚轮以指针为锚、拖动平移 ---- */
var ivNode = null, ivScale = 1, ivElCache = null, ivG = null;
/* v52：图拖到框边上之后还剩下的那点位移，用 transform 补上。
   只用滚动条时，图比框小就一点都拖不动（「按住拖没反应」）；补一层偏移后，
   任何缩放档位按住都能跟着手走，且在缩放 / 适应窗口时归零，不会把图永久推歪。 */
var ivOff = { x: 0, y: 0 };
function ivApplyOff(){
  const im = ivImg();
  if(!im) return;
  im.style.transform = (ivOff.x || ivOff.y) ? 'translate(' + ivOff.x + 'px,' + ivOff.y + 'px)' : '';
}
function ivOffReset(){ ivOff.x = 0; ivOff.y = 0; ivApplyOff(); }
function ivEl(){ if(!ivElCache) ivElCache = document.getElementById('imgview'); return ivElCache; }
function ivImg(){ return document.getElementById('iv-img'); }
function ivWrap(){ return document.getElementById('iv-wrap'); }
function ivInfoText(n, g){
  return (n.img.n || tr('图片')) + ' · ' + g.w + '×' + g.h + ' · ' + imgKb(g) + ' KB' +
         (g.orig ? ' · ' + tr('原图') : '');
}
function openImgView(n){
  if(!n || !n.img) return;
  const el = ivEl();
  if(!el) return;
  imgHoverHide();
  ivNode = n;
  /* v50：同步先显示能立刻拿到的那一份（通常是轻量副本），随后异步换成原图。
     换图会改像素尺寸，所以尺寸 / 信息 / 适应窗口三样都要跟着重算一遍。 */
  ivG = imgBestSync(n);
  if(!ivG) return;
  const im = ivImg();
  if(im){
    im.setAttribute('src', ivG.src);
    im.setAttribute('alt', n.img.n || tr('图片'));
  }
  const info = document.getElementById('iv-info');
  if(info) info.textContent = ivInfoText(n, ivG);
  el.classList.add('show');
  dlgOpenEl(el, '#iv-close');
  ivFit();                                   // 先给「看得见全图」的那一档，再让用户自己放大
  if(n.img.oid && !ivG.orig) imgBest(n).then(g => {
    if(ivNode !== n || !g || !g.orig || !el.classList.contains('show')) return;
    ivG = g;
    im.setAttribute('src', g.src);
    if(info) info.textContent = ivInfoText(n, g);
    ivFit();
  }).catch(() => {});
}
function closeImgView(){
  const el = ivEl();
  if(!el) return;
  el.classList.remove('show');
  document.body.classList.remove('iv-drag');
  ivOffReset();                              // 临时偏移不跨次
  ivNode = null;
  ivG = null;
  dlgCloseEl(el);
}
/* 缩放：width/height 直接改（不是 transform）→ 放大不糊，滚动条也真实可用。
   给了指针坐标就以那个点为锚（缩放前后指针底下还是同一处画面）。
   注意比例一律用 `n.img.w × ivScale` 算，**不读 clientWidth** —— 刚写进去的样式要重排才量得到，
   读回来会是上一帧的宽度（jsdom 里更是恒定的桩值），锚点就会算偏。 */
function ivScaleTo(s, clientX, clientY){
  const n = ivNode, im = ivImg(), wrap = ivWrap();
  if(!n || !im || !wrap) return;
  s = clamp(s, 0.05, 8);
  /* 缩放 / 适应窗口都从「没有临时偏移」的状态重新算锚点，否则偏移会被带进 ax/ay 里。 */
  ivOffReset();
  /* v50：用「当前显示的那一份」的像素尺寸。原图与轻量副本尺寸不同，
     拿 n.img.w 去算会把高清图的 100% 显示成 4 倍大。 */
  const g = ivG || imgBestSync(n);
  if(!g) return;
  const oldW = Math.max(1, Math.round(g.w * ivScale));
  const oldH = Math.max(1, Math.round(g.h * ivScale));
  const r = wrap.getBoundingClientRect();
  const px = (clientX === undefined || clientX === null) ? wrap.clientWidth / 2 : clientX - r.left;
  const py = (clientY === undefined || clientY === null) ? wrap.clientHeight / 2 : clientY - r.top;
  const ax = (wrap.scrollLeft + px) / oldW;
  const ay = (wrap.scrollTop + py) / oldH;
  ivScale = s;
  const newW = Math.max(1, Math.round(g.w * s));
  const newH = Math.max(1, Math.round(g.h * s));
  im.style.width  = newW + 'px';
  im.style.height = newH + 'px';
  wrap.scrollLeft = Math.round(ax * newW - px);
  wrap.scrollTop  = Math.round(ay * newH - py);
  const pct = document.getElementById('iv-pct');
  if(pct) pct.textContent = Math.round(s * 100) + '%';
}
function ivFit(){
  const n = ivNode, wrap = ivWrap();
  if(!n || !wrap) return;
  const g = ivG || imgBestSync(n);
  if(!g) return;
  const pad = 30;
  const s = Math.min(1, (wrap.clientWidth - pad) / g.w, (wrap.clientHeight - pad) / g.h);
  ivScaleTo(s > 0 ? s : 1);
}
function ivStep(f, clientX, clientY){ ivScaleTo(ivScale * f, clientX, clientY); }

/* 事件接线：缩略图（悬停 / 触屏点开）、悬停层（滚轮 / 单击 / 离开）、大图浮层（按钮 / 滚轮 / 拖动） */
(function bindImgUI(){
  const inp = document.getElementById('imgfile');
  if(inp) inp.addEventListener('change', imgFileChange);
  /* v54：记下真实指针位置，供「延迟收起」在回调里复查。捕获阶段监听，不受浮层拦截影响。 */
  document.addEventListener('mousemove', hovTrack, true);
  document.addEventListener('pointermove', hovTrack, true);

  /* #nodes 是一层委托：缩略图是每次 render 重建的，逐个挂监听会跟着节点数一起漏 */
  if(nodesLayer) nodesLayer.addEventListener('mouseover', e => {
    const t = e.target && e.target.closest ? e.target.closest('.thumb') : null;
    if(!t) return;
    const n = t.__node;
    if(n && n.img) imgHoverShow(n, t);
  });
  if(nodesLayer) nodesLayer.addEventListener('mouseout', e => {
    const t = e.target && e.target.closest ? e.target.closest('.thumb') : null;
    if(!t) return;
    const to = e.relatedTarget;
    if(to && to.closest && to.closest('#imghover')) return;      // 移到预览上：继续开着
    imgHoverHideSoon();
  });

  const hb = imgHoverBox();
  if(hb){
    hb.addEventListener('mouseenter', imgHoverKeep);
    hb.addEventListener('mouseover', imgHoverKeep);   // v54：从框内一个孩子移到另一个也别让待收起计时器漏下来
    /* v54：改成宽限收起。缩放 / 异步换图让浏览器误派一次 mouseleave 时，
       140ms 后的回调会复查指针是否还在框里；真离开才收。拖动中另有 hovDrag 兜着。 */
    hb.addEventListener('mouseleave', () => { if(!hovDrag) imgHoverHideSoon(); });
    hb.addEventListener('wheel', e => {
      if(!imgHoverNode) return;
      e.preventDefault();
      imgHoverKeep();                                // 正在缩放，别让上一次「移开」的计时器把关掉
      hovTrack(e);
      imgHoverZoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY);
    }, { passive: false });
    /* v53：按住预览拖动 —— 预览框跟手走，背后的画布同时平移。
       和大图浮层里的拖动同一套语义，只是这层没有遮罩，边拖边看得见画布挪到哪儿。
       位移不到 3px 仍按「单击」处理，照旧打开大图。 */
    hb.addEventListener('pointerdown', e => {
      if(!imgHoverNode || e.button !== 0) return;
      if(e.target && e.target.closest && e.target.closest('button,a')) return;
      hovTrack(e);
      hovMoved = false;                        // 新的一下手势，先把上一次的「拖过」标记消费掉
      hovDrag = { x: e.clientX, y: e.clientY,
                  l: parseFloat(hb.style.left) || 0, t: parseFloat(hb.style.top) || 0,
                  tx0: tx, ty0: ty, moved: false };
      document.body.classList.add('ih-drag');
      try{ hb.setPointerCapture(e.pointerId); }catch(_){}
    });
    hb.addEventListener('pointermove', e => {
      const D = hovDrag;
      if(!D) return;
      hovTrack(e);
      const dx = e.clientX - D.x, dy = e.clientY - D.y;
      if(!D.moved){
        if(Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
        D.moved = true; hovMoved = true;
      }
      hovPinned = true;                        // 拖过的位置不许被异步换图贴回去
      e.preventDefault();
      hb.style.left = Math.round(D.l + dx) + 'px';
      hb.style.top  = Math.round(D.t + dy) + 'px';
      tx = D.tx0 + dx; ty = D.ty0 + dy; applyTransform();
    });
    const ihEnd = () => {
      if(!hovDrag) return;
      hovDrag = null;
      document.body.classList.remove('ih-drag');
      /* 这里**不清** hovMoved：紧随其后的那次 click 还要读它。它在下一次 pointerdown
         或 click 时被消费 —— 不清就不会因为计时器顺序不同而误开大图。 */
    };
    hb.addEventListener('pointerup', ihEnd);
    hb.addEventListener('pointercancel', ihEnd);
    hb.addEventListener('click', () => {
      if(hovMoved){ hovMoved = false; return; }   // 刚才那下是拖，不是点
      if(imgHoverNode) openImgView(imgHoverNode);
    });
  }

  const close = document.getElementById('iv-close');
  if(close){
    close.addEventListener('click', closeImgView);
    close.addEventListener('keydown', e => {
      if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); closeImgView(); }
    });
  }
  const okBtn = document.getElementById('iv-ok');
  if(okBtn) okBtn.addEventListener('click', closeImgView);
  const out = document.getElementById('iv-out');
  if(out) out.addEventListener('click', () => ivStep(1 / 1.25));
  const inBtn = document.getElementById('iv-in');
  if(inBtn) inBtn.addEventListener('click', () => ivStep(1.25));
  const fit = document.getElementById('iv-fit');
  if(fit) fit.addEventListener('click', ivFit);
  const one = document.getElementById('iv-one');
  if(one) one.addEventListener('click', () => ivScaleTo(1));
  const wrap = ivWrap();
  if(wrap){
    wrap.addEventListener('wheel', e => {
      if(!ivNode) return;
      e.preventDefault();
      ivStep(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY);
    }, { passive: false });
    /* 拖动平移（v52）：
       ① 图先跟着手走 —— 滚动条吃得下的交给 scroll，吃不下（图比框小 / 已经到边）的
          用临时 transform 补，于是任何缩放档位按住都拖得动，不再是「图一缩小就拖不动」；
       ② 背后的导图同步平移同样的距离（tx/ty）—— 遮罩很淡，边拖边能看见画布挪到哪儿；
       ③ 松手即停、不回弹、不入撤销栈，和直接在画布上拖是同一套语义。 */
    let pan = null;
    wrap.addEventListener('pointerdown', e => {
      if(!ivNode || e.button !== 0) return;
      if(e.target !== ivImg() && e.target !== wrap) return;
      pan = { x: e.clientX, y: e.clientY, l: wrap.scrollLeft, t: wrap.scrollTop, cx: 0, cy: 0 };
      document.body.classList.add('iv-drag');
      try{ wrap.setPointerCapture(e.pointerId); }catch(_){}
      e.preventDefault();
    });
    wrap.addEventListener('pointermove', e => {
      if(!pan) return;
      const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
      const wantL = pan.l - dx, wantT = pan.t - dy;
      wrap.scrollLeft = wantL;                       // 浏览器自己夹到合法区间
      wrap.scrollTop  = wantT;
      /* 滚动没吃掉的那截 = 想要的 - 实际拿到的，用 transform 补上（上限 35% 框宽内）。
         反向拖回来时它会自己收敛回 0，不会越拖越歪。 */
      const mx = Math.round(wrap.clientWidth  * 0.35);
      const my = Math.round(wrap.clientHeight * 0.35);
      ivOff.x = clamp(Math.round(wrap.scrollLeft - wantL), -mx, mx);
      ivOff.y = clamp(Math.round(wrap.scrollTop  - wantT), -my, my);
      ivApplyOff();
      /* 画布跟着走：按增量累加，避免多帧误差；画布本身没有边界，所以不需要夹 */
      tx += dx - pan.cx; ty += dy - pan.cy;
      pan.cx = dx; pan.cy = dy;
      applyTransform();
    });
    const end = () => { pan = null; document.body.classList.remove('iv-drag'); };
    wrap.addEventListener('pointerup', end);
    wrap.addEventListener('pointercancel', end);
  }
})();

/* ====== N12：节点图片 END ====== */

