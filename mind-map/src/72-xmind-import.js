/* ====== ZIP 解压 / .xmind 读取 BEGIN ====== */
/* 浏览器没有现成的「同步」解压接口，而 .xmind 就是一个 zip（几乎都是 deflate 压缩）。
   所以这里手写一个最小 ZIP 读取器 + DEFLATE 解压器，做到零依赖也能打开 XMind。 */
function readU16(u, p){ return u[p] | (u[p + 1] << 8); }
function readU32(u, p){ return (u[p] | (u[p + 1] << 8) | (u[p + 2] << 16)) + u[p + 3] * 0x1000000; }
function u8Text(u){ return new TextDecoder('utf-8').decode(u); }

const LBASE = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
const LEXT  = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
const DBASE = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
const DEXT  = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
const CLORDER = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];

/* 由码长表构造规范 Huffman 解码表（puff 算法） */
function huffTable(lengths){
  const n = lengths.length, MAXB = 15;
  const count = new Int32Array(MAXB + 1);
  for(let i = 0; i < n; i++) if(lengths[i]) count[lengths[i]]++;
  let left = 1;
  for(let b = 1; b <= MAXB; b++){ left <<= 1; left -= count[b]; if(left < 0) throw new Error('压缩数据损坏'); }
  const offs = new Int32Array(MAXB + 1);
  for(let b = 1; b < MAXB; b++) offs[b + 1] = offs[b] + count[b];
  const symbol = new Int32Array(n);
  for(let i = 0; i < n; i++) if(lengths[i]) symbol[offs[lengths[i]]++] = i;
  return { count, symbol };
}
let FIX_L = null, FIX_D = null;
function fixedTables(){
  if(!FIX_L){
    const l = new Int32Array(288);
    for(let i = 0; i < 288; i++) l[i] = (i < 144) ? 8 : (i < 256) ? 9 : (i < 280) ? 7 : 8;
    const d = new Int32Array(30); for(let i = 0; i < 30; i++) d[i] = 5;
    FIX_L = huffTable(l); FIX_D = huffTable(d);
  }
  return [FIX_L, FIX_D];
}
/* 解压一段裸 DEFLATE 数据（无 zlib 头） */
function inflateRaw(src){
  let pos = 0, bb = 0, bc = 0;
  let buf = new Uint8Array(Math.max(4096, Math.min(1 << 22, src.length * 3))), len = 0;
  function grow(){ const nb = new Uint8Array(buf.length * 2); nb.set(buf); buf = nb; }
  function put(b){ if(len >= buf.length) grow(); buf[len++] = b; }
  function bits(n){
    while(bc < n){
      if(pos >= src.length) throw new Error('压缩数据不完整');
      bb |= src[pos++] << bc; bc += 8;
    }
    const v = bb & ((1 << n) - 1);
    bb >>>= n; bc -= n;
    return v;
  }
  function decode(t){
    let code = 0, first = 0, index = 0;
    for(let b = 1; b <= 15; b++){
      code |= bits(1);
      const cnt = t.count[b];
      if(code - cnt < first) return t.symbol[index + (code - first)];
      index += cnt; first += cnt; first <<= 1; code <<= 1;
    }
    throw new Error('压缩数据损坏');
  }
  let last = 0;
  do{
    last = bits(1);
    const type = bits(2);
    if(type === 0){                                   // 未压缩块
      bb = 0; bc = 0;                                 // 位缓冲始终按整字节填充，丢弃后即字节对齐
      if(pos + 4 > src.length) throw new Error('压缩数据不完整');
      const n = src[pos] | (src[pos + 1] << 8);
      pos += 4;
      for(let i = 0; i < n; i++){ if(pos >= src.length) throw new Error('压缩数据不完整'); put(src[pos++]); }
    }else if(type === 1 || type === 2){
      let lt, dt;
      if(type === 1){ const f = fixedTables(); lt = f[0]; dt = f[1]; }
      else{
        const hlit = bits(5) + 257, hdist = bits(5) + 1, hclen = bits(4) + 4;
        const cl = new Int32Array(19);
        for(let i = 0; i < hclen; i++) cl[CLORDER[i]] = bits(3);
        const ct = huffTable(cl);
        const lens = new Int32Array(hlit + hdist);
        let i = 0;
        while(i < lens.length){
          const s = decode(ct);
          if(s < 16) lens[i++] = s;
          else if(s === 16){
            if(!i) throw new Error('压缩数据损坏');
            const prev = lens[i - 1], r = 3 + bits(2);
            for(let k = 0; k < r; k++) lens[i++] = prev;
          }else if(s === 17){ const r = 3 + bits(3); for(let k = 0; k < r; k++) lens[i++] = 0; }
          else { const r = 11 + bits(7); for(let k = 0; k < r; k++) lens[i++] = 0; }
        }
        lt = huffTable(lens.subarray(0, hlit));
        dt = huffTable(lens.subarray(hlit));
      }
      for(;;){
        const sym = decode(lt);
        if(sym === 256) break;
        if(sym < 256) put(sym);
        else{
          const s = sym - 257;
          if(s >= 29) throw new Error('压缩数据损坏');
          const l = LBASE[s] + bits(LEXT[s]);
          const ds = decode(dt);
          const d = DBASE[ds] + bits(DEXT[ds]);
          if(d > len) throw new Error('压缩数据损坏');
          for(let k = 0; k < l; k++) put(buf[len - d]);
        }
      }
    }else throw new Error('不支持的压缩块');
  }while(!last);
  return buf.subarray(0, len);
}
/* 读取 zip，返回 { 文件名: Uint8Array }（store 直接取，deflate 走上面的解压） */
function unzip(buf){
  const u = new Uint8Array(buf);
  let eocd = -1;
  const from = Math.max(0, u.length - 66000);
  for(let i = u.length - 22; i >= from; i--){ if(readU32(u, i) === 0x06054b50){ eocd = i; break; } }
  if(eocd < 0) throw new Error('不是有效的 zip / xmind 文件');
  const total = readU16(u, eocd + 10);
  let p = readU32(u, eocd + 16);
  const out = {};
  for(let k = 0; k < total; k++){
    if(p + 46 > u.length || readU32(u, p) !== 0x02014b50) break;
    const method = readU16(u, p + 10);
    const csize  = readU32(u, p + 20);
    const nlen   = readU16(u, p + 28), elen = readU16(u, p + 30), clen = readU16(u, p + 32);
    const lho    = readU32(u, p + 42);
    const name   = u8Text(u.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + elen + clen;
    if(name.charAt(name.length - 1) === '/') continue;
    if(lho + 30 > u.length || readU32(u, lho) !== 0x04034b50) continue;
    const ln = readU16(u, lho + 26), le = readU16(u, lho + 28);
    const st = lho + 30 + ln + le;
    const data = u.subarray(st, Math.min(u.length, st + csize));
    out[name] = (method === 0) ? data : (method === 8 ? inflateRaw(data) : null);
  }
  return out;
}
/* ---- .xmind → 本工具的树 ---- */
/* ====== v64：导入上下文（外框 / 概要 / 联系 / 插图四类一起收） ======
   XMind 的 id 不是本工具的 uid（可能超长、可能含中文），所以另建一张 byId 映射；
   只有真正被联系引用的节点才发 uid —— 与「n.uid 只在当端点时发」的约定保持一致。 */
function xmCtx(files){
  /* v65：byId 只登记「主题 → 节点」；epById 额外登记所有能当联系端点的对象 id
     （boundary / summary 对象 / 概要主题），值用 {k,node} 延迟解析或 {k,id} 直给，
     保住「只有真正被联系引用的节点才发 uid」这条约定。 */
  return { files: files || {}, byId: new Map(), epById: new Map(),
           groups: [], links: [], images: {}, big: [],
           gseq: 0, lseq: 0, useq: 0, iseq: 0 };
}
function xmUid(node, ctx){
  if(!node.uid) node.uid = 'xm' + (++ctx.useq);
  return node.uid;
}
/* topic.image → 节点上的 img + tree.images（原图回灌表，applyImportedTree 会读） */
function xmTopicImage(t, node, ctx){
  const im = t && t.image;
  if(!im || typeof im !== 'object') return;
  const url = xmImageUrl(im.src, ctx.files);
  if(!url) return;
  /* 带时间戳，别和本工具 newId() 生成的 oid 撞上（撞了会把撤销快照里的旧图串掉） */
  const oid = 'xi' + Date.now().toString(36) + (++ctx.iseq);
  ctx.images[oid] = url;
  const w = Math.max(1, Math.round(Number(im.width) || 320));
  const h = Math.max(1, Math.round(Number(im.height) || 96));
  const g = { src: url, w, h, n: 'image', oid, ow: w, oh: h, os: url.length };
  /* 原图太大时 build() 的 imgOk 会拒掉超长 src：原图先留在 tree.images 里，
     再由 readXmindFile 异步缩一张轻量副本补上，绝不放宽 build 的净化口径。 */
  if(url.length > IMG_CAP * 1.4){ ctx.big.push({ node, g, url }); return; }
  node.img = g;
}
function xmDecode(url){
  return new Promise(res => {
    let done = false, timer = 0;
    const fin = v => { if(done) return; done = true; if(timer) clearTimeout(timer); res(v); };
    try{
      const im = new Image();
      im.onload = () => fin(im);
      im.onerror = () => fin(null);
      im.src = url;
      timer = setTimeout(() => fin(null), 2000);   // 解码不了不把导入吊死
    }catch(e){ fin(null); }
  });
}
async function xmShrinkBig(tree){
  const list = tree && tree.__xmBig;
  if(!Array.isArray(list) || !list.length){ if(tree) delete tree.__xmBig; return; }
  delete tree.__xmBig;
  for(const it of list){
    try{
      const im = await xmDecode(it.url);
      const t = im ? imgThumbOf(im, it.url) : null;
      if(t && t.src) it.node.img = imgOk(Object.assign({}, it.g, { src: t.src, w: t.w, h: t.h }));
    }catch(e){ /* 这一张放弃，其余节点照常导入 */ }
  }
}
/* v65：端点 id → 本工具端点对象。
   取证（本机 asar /renderer/3112.js）：官方生成器写的是 e.source.id / e.target.id，
   而导入器的 h() 明确接受 type==='topic' 或 'boundary' —— 也就是说 XMind 的联系线
   可以一头连在外框 / 分组框（boundary.id）上；summaries[].id 与 children.summary 里
   的概要主题 id 同样可能出现在 end1Id / end2Id 上。v64 只登记了主题 id，导致
   「框↔框」「框↔概要」「框↔节点」以及指向未引用概要主题的联系整条被丢。 */
function xmEp(ctx, rawId){
  if(rawId == null) return null;
  const key = String(rawId).trim();
  if(!key) return null;
  const e = ctx.epById && ctx.epById.get(key);
  if(e) return e.node ? { k:e.k, id: xmUid(e.node, ctx) } : { k:e.k, id:e.id };
  const n = ctx.byId.get(key);
  return n ? { k:'node', id: xmUid(n, ctx) } : null;
}
/* sheet.relationships → root.links；扩展里的 bend / shift 也一并按端点匹配回来 */
function xmSheetLinks(sh, ctx){
  const ex = (Array.isArray(sh.extensions) ? sh.extensions : []).filter(e =>
    e && e.provider === 'mindmap-studio' && e.content && Array.isArray(e.content.links))[0];
  const exMap = new Map();
  if(ex) ex.content.links.forEach(x => {
    if(x && typeof x === 'object')
      exMap.set(String(x.end1Id) + '>' + String(x.end2Id) + '>' + String(x.title || ''), x);
  });
  (Array.isArray(sh.relationships) ? sh.relationships : []).forEach(r => {
    if(!r) return;
    const a = xmEp(ctx, r.end1Id), b = xmEp(ctx, r.end2Id);
    if(!a || !b || (a.k === b.k && a.id === b.id)) return;   // 悬空端点 / 自环不进本工具
    const one = { id: 'xml' + (++ctx.lseq), t: String(r.title == null ? '' : r.title).slice(0, 60),
                  a, b };
    const key = String(r.end1Id) + '>' + String(r.end2Id) + '>' + String(r.title || '');
    const hit = exMap.get(key);
    if(hit){
      if(typeof hit.bend === 'number' && isFinite(hit.bend)) one.bend = hit.bend;
      if(typeof hit.shift === 'number' && isFinite(hit.shift)) one.shift = hit.shift;
    }
    ctx.links.push(one);
  });
}
function xmCtxFinish(tree, ctx){
  if(ctx.groups.length) tree.groups = ctx.groups;
  if(ctx.links.length) tree.links = ctx.links;
  if(Object.keys(ctx.images).length) tree.images = ctx.images;
  /* 大图清单里存的是节点引用，绝不能进 JSON：设成不可枚举，序列化 / 存档都看不见它 */
  if(ctx.big.length) Object.defineProperty(tree, '__xmBig',
    { value: ctx.big, enumerable: false, configurable: true, writable: true });   // readXmindFile 里消费掉
}

/* C2：把 XMind 里的备注读回来。Zen 是 notes.plain.content，老格式可能是纯字符串，
   还有些版本 content 里再套一层 —— 都兼容一下，读不到就当没有。 */
function xmindNoteOf(t){
  const nt = t && t.notes;
  if(!nt) return '';
  if(typeof nt === 'string') return nt.trim();
  const p = nt.plain;
  if(typeof p === 'string') return p.trim();
  if(p && typeof p.content === 'string') return p.content.trim();
  if(p && p.content && typeof p.content.content === 'string') return p.content.content.trim();
  return '';
}
/* N2：XMind 用 markers 表示「任务已完成」——新式 JSON 是数组 [{markerId}]（v62.2 修正：
   字段名是 markers，以前只认 marker 导致导入时完成标记静默丢失）；
   老版可能是单个对象或 XML 里的 <marker-ref marker-id="task-done"/>。
   三种形态都认，别的 marker（优先级 / 星标等）忽略。 */
const XMIND_DONE_RE = /^(task-done|done|completed)$/i;
function xmindDoneJson(t){
  const mk = (t && (t.markers !== undefined ? t.markers : t.marker));
  const arr = Array.isArray(mk) ? mk : (mk ? [mk] : []);
  return arr.some(m => m && typeof m.markerId === 'string' && XMIND_DONE_RE.test(m.markerId));
}
function xmindJsonTopic(t, ctx){
  if(!t) return null;
  const title = (typeof t.title === 'string' && t.title.trim()) ? t.title.trim() : (typeof t.text === 'string' ? t.text.trim() : '');
  const node = { text: title || tr('未命名'), note: xmindNoteOf(t), children: [] };
  if(xmindDoneJson(t)) node.done = true;
  const xh = linkNorm(t.href);                       // N3：XMind topic 的 href
  if(xh && linkKind(xh) !== 'bad') node.link = xh;
  /* 不带 ctx = v63 的纯文本回读（外部调用 / 老断言仍走这一条，行为一字不改） */
  if(!ctx){
    const ch0 = t.children || {};
    ['attached', 'detached', 'summary'].forEach(k => {
      if(Array.isArray(ch0[k])) ch0[k].forEach(c => { const s = xmindJsonTopic(c); if(s) node.children.push(s); });
    });
    return node;
  }
  /* v65：id 不一定是字符串（外部 XMind 文件会写数字），一律按字符串登记，
     查找侧 xmEp() 同样按字符串查；epById 让端点保留它本来的类型。 */
  const tid = (t.id == null ? '' : String(t.id).trim());
  if(tid){
    ctx.byId.set(tid, node);
    ctx.epById.set(tid, { k:'node', node });
  }
  xmTopicImage(t, node, ctx);                       // v64：插图
  const ch = t.children || {}, attached = [];
  ['attached', 'detached', 'callout'].forEach(k => {
    if(!Array.isArray(ch[k])) return;
    ch[k].forEach(c => {
      const s = xmindJsonTopic(c, ctx);
      if(!s) return;
      node.children.push(s);
      if(k === 'attached') attached.push(s);
    });
  });
  /* v65：概要。XMind 的概要主题住 children.summary，父主题用 summaries[].topicId
     指过去；range 指向 attached 的 0 基闭区间，正好就是本工具 sum:{a,b} 的口径。
     ★ 三类 id 都要登记成联系端点：summaries[].id（对象 id）、概要主题自己的 id、
       以及「没有被任何 summary 引用」的概要主题 —— v64 会把未引用的整颗丢掉，
       顺带把指向它的联系也弄没了。 */
  const sums = Array.isArray(t.summaries) ? t.summaries : [];
  const pool = Array.isArray(ch.summary) ? ch.summary : [];
  const last = Math.max(0, attached.length - 1);
  const used = new Set();
  sums.forEach(s => {
    const r = xmRange(s && s.range);
    const sid = (s && s.topicId == null) ? '' : String(s.topicId).trim();
    const raw = pool.filter(x => x && String(x.id == null ? '' : x.id).trim() === sid)[0];
    if(!raw) return;
    const sn = xmindJsonTopic(raw, ctx);
    if(!sn) return;
    used.add(raw);
    if(r) sn.sum = { a: Math.min(r.a, last), b: Math.min(Math.max(r.b, r.a), last) };
    node.children.push(sn);                        // 本工具不变量：概要排真实子节点之后
    const rid = String(raw.id == null ? '' : raw.id).trim();
    if(rid && r) ctx.epById.set(rid, { k:'sum', node: sn });   // 线落在括线上，不是卡片上
    if(s && s.id != null){
      const k = String(s.id).trim();
      if(k){ ctx.byId.set(k, sn); ctx.epById.set(k, r ? { k:'sum', node: sn } : { k:'node', node: sn }); }
    }
  });
  /* 不规范文件（有 children.summary 但缺对应 summaries）也不能丢内容：当普通子节点收下 */
  pool.forEach(x => {
    if(used.has(x)) return;
    const s = xmindJsonTopic(x, ctx);
    if(s) node.children.push(s);                 // 递归里已经登记过 x.id
  });
  /* v65：外框 / 分组框。range 退化成单点 = 本工具的 bd；(a,b) 多点 = 根上建一个 group
     并给整段成员打 gb。★ boundary.id 必须登记成联系端点：XMind 的联系线可以连在
     外框上（3112.js 的 h() 明确接受 type==='boundary'），v64 没登记就整条丢。 */
  (Array.isArray(t.boundaries) ? t.boundaries : []).forEach(b => {
    const bid = (b && b.id == null) ? '' : String(b.id).trim();
    const r = xmRange(b && b.range);
    if(!r || !attached.length){
      if(bid){ ctx.byId.set(bid, node); ctx.epById.set(bid, { k:'node', node }); }
      return;
    }
    const a = Math.min(r.a, attached.length - 1);
    const z = Math.min(Math.max(r.b, a), attached.length - 1);
    const ttl = String(b.title == null ? '' : b.title).replace(/\s+/g, ' ').trim().slice(0, 60);
    let ep;
    if(a === z){
      attached[a].bd = { t: ttl, c: null };
      ep = { k:'bd', id: xmUid(attached[a], ctx) };
    }else{
      const gid = 'xmg' + (++ctx.gseq);
      ctx.groups.push({ id: gid, t: ttl, c: null });
      for(let i = a; i <= z; i++) attached[i].gb = gid;
      ep = { k:'grp', id: gid };
    }
    if(bid){ ctx.byId.set(bid, attached[a]); ctx.epById.set(bid, ep); }
  });
  return node;
}
function lname(el){ return String(el.localName || el.nodeName || '').replace(/^.*:/, '').toLowerCase(); }
function xmindXmlTopic(el, ctx){
  const node = { text: '', note: '', children: [] };
  const tid = el.getAttribute && el.getAttribute('id');
  if(tid && ctx){
    const k = String(tid).trim();
    ctx.byId.set(k, node);                           // v64：老版 XML 的联系端点也认
    ctx.epById.set(k, { k:'node', node });           // v65：端点类型统一走 epById
    if(!ctx.xmlEls) ctx.xmlEls = new Map();
    ctx.xmlEls.set(el, node);
  }
  for(let i = 0; i < el.children.length; i++){
    const c = el.children[i], tag = lname(c);
    if(tag === 'title') node.text = (c.textContent || '').trim();
    /* v64：老版 XMind 8 的 <image src="xap:resources/…"/>（含 xhtml:img 形态） */
    else if(ctx && (tag === 'image' || tag === 'img')){
      const s = c.getAttribute('src') || c.getAttribute('href') || c.getAttribute('xlink:href') || '';
      if(s) xmTopicImage({ image: { src: s, width: c.getAttribute('width'), height: c.getAttribute('height') } }, node, ctx);
    }
    else if(tag === 'notes'){                                  // C2：老版 XMind 的 <notes><plain>…
      for(let k = 0; k < c.children.length; k++){
        if(lname(c.children[k]) === 'plain'){ node.note = (c.children[k].textContent || '').trim(); break; }
      }
    }
    else if(tag === 'marker-ref' || tag === 'marker'){           // N2：老版 XMind 的完成标记
      const mid = c.getAttribute('marker-id') || c.getAttribute('markerId') || c.getAttribute('id') || '';
      if(XMIND_DONE_RE.test(mid)) node.done = true;
    }
    else if(tag === 'children'){
      for(let j = 0; j < c.children.length; j++){
        const g = c.children[j];
        if(lname(g) !== 'topics') continue;
        if((g.getAttribute('type') || 'attached') !== 'attached') continue;
        for(let m = 0; m < g.children.length; m++){
          if(lname(g.children[m]) === 'topic') node.children.push(xmindXmlTopic(g.children[m], ctx));
        }
      }
    }
  }
  if(!node.text) node.text = tr('未命名');
  return node;
}
function xmindToTree(files){
  const ctx = xmCtx(files);                         // v64：四类的收集器
  let raw = files['content.json'];
  if(raw){
    const arr = JSON.parse(u8Text(raw));
    const sheets = Array.isArray(arr) ? arr : [arr];
    const tops = [];
    sheets.forEach(sh => {
      const rt = sh && (sh.rootTopic || sh.root || sh.topic);
      const t = rt ? xmindJsonTopic(rt, ctx) : null;
      if(t) tops.push(t);
      xmSheetLinks(sh || {}, ctx);                 // v64：sheet 上的联系
    });
    if(!tops.length) throw new Error('文件里没有找到导图的中心主题');
    const tree = (tops.length === 1) ? tops[0] : { text: tr('思维导图'), children: tops };
    xmCtxFinish(tree, ctx);
    return tree;
  }
  raw = files['content.xml'] || files['content.xml'.toUpperCase()];
  if(raw){
    const doc = new DOMParser().parseFromString(u8Text(raw), 'application/xml');
    if(doc.getElementsByTagName('parsererror').length) throw new Error('XML 结构解析失败');
    const sheets = doc.getElementsByTagName('sheet');
    const tops = [];
    for(let i = 0; i < sheets.length; i++){
      for(let j = 0; j < sheets[i].children.length; j++){
        if(lname(sheets[i].children[j]) === 'topic'){ tops.push(xmindXmlTopic(sheets[i].children[j], ctx)); break; }
      }
    }
    /* v64：老版 XML 的 <relationships> —— 端点属性有 end1/end2 与 end1Id/end2Id 两代写法 */
    const pseudo = { relationships: [] };
    const rels = doc.getElementsByTagName('relationship');
    for(let k = 0; k < rels.length; k++){
      const r = rels[k], ttl = r.getElementsByTagName('title')[0];
      pseudo.relationships.push({
        end1Id: r.getAttribute('end1Id') || r.getAttribute('end1'),
        end2Id: r.getAttribute('end2Id') || r.getAttribute('end2'),
        title: ttl ? String(ttl.textContent || '').trim() : (r.getAttribute('title') || '')
      });
    }
    /* v65：老版 XML 里 <boundary>/<summary> 的 id 也可能被 <relationship> 引用；
       映射到它所在主题（优先第一个子主题），别让这类联系凭空消失。 */
    Array.from(doc.getElementsByTagName('*')).forEach(b => {
      const tag = lname(b);
      if(tag !== 'boundary' && tag !== 'summary') return;
      const bid = b.getAttribute && b.getAttribute('id');
      if(!bid) return;
      const k = String(bid).trim();
      if(!k || ctx.byId.has(k)) return;
      let p = b.parentElement, hit = null;
      while(p && !hit){ hit = ctx.xmlEls && ctx.xmlEls.get(p); p = p.parentElement; }
      if(!hit) return;
      const rep = hit.children[0] || hit;
      ctx.byId.set(k, rep);
      ctx.epById.set(k, { k:'node', node: rep });
    });
    xmSheetLinks(pseudo, ctx);
    if(!tops.length) throw new Error('文件里没有找到导图的中心主题');
    const tree = (tops.length === 1) ? tops[0] : { text: tr('思维导图'), children: tops };
    xmCtxFinish(tree, ctx);
    return tree;
  }
  const keys = Object.keys(files).join('、');
  throw new Error('这个文件里没有 content.json（包内文件：' + (keys || '空') + '）');
}
function readXmindFile(f){
  const reader = new FileReader();
  reader.onload = async () => {
    try{
      const tree = xmindToTree(unzip(reader.result));
      await xmShrinkBig(tree);       // v64：超大原图先补一张轻量副本，再交给 build()
      const cnt = totalNodes(tree);
      if(!cnt && !tree.children.length){ toast(tr('这个 XMind 文件里没有内容')); return; }
      applyImportedTree(tree, f.name.replace(/\.[^.]+$/, '') || f.name);
      closeModal(); closeWelcome();
      toast(trf('已载入 XMind：{f}（{c} 个节点）', { f: f.name, c: cnt }));
    }catch(err){
      console.error(err);
      toastErr(tr('XMind 读取失败'), (err && err.message ? err.message : tr('文件可能不是 XMind 格式')) + tr('；可先在 XMind 里「另存为图片 / Markdown」再导入'));
    }
  };
  reader.onerror = () => toastErr(tr('文件读取失败'), tr('文件可能已被移动、改名或删除，请重新选择一次'));
  reader.readAsArrayBuffer(f);
}

/* ---------- N1：OPML 读取 ----------
   本工具是「单根」模型，而 OPML 的 <body> 允许并列多个 <outline>：
   只有一个就直接当中心主题；多个就套一个中心主题把它们装进去，不丢内容。 */
function opmlNode(el){
  const text = String(el.getAttribute('text') || el.getAttribute('title') || '').trim();
  const note = String(el.getAttribute('_note') || el.getAttribute('note') || '').trim();
  const node = { text: text || '未命名', children: [] };
  if(note) node.note = note;
  /* N2：本工具写 `_done="true"`；别的工具常见的 `_status="done"` / `completed="true"` 也一并认 */
  const dn = String(el.getAttribute('_done') || el.getAttribute('done') ||
                    el.getAttribute('completed') || el.getAttribute('_status') || '').trim();
  if(/^(true|1|yes|y|done|completed|checked|x)$/i.test(dn)) node.done = true;
  /* N3：本工具写 `_link="…"`；别的工具常见的 `url` / `href` / `_url` 一并认。
     linkKind 在这里再挡一道：OPML 是别人给的文件，不能因为属性名叫 url 就照单全收。 */
  const lk = linkNorm(el.getAttribute('_link') || el.getAttribute('url') ||
                      el.getAttribute('href') || el.getAttribute('_url') || '');
  if(lk && linkKind(lk) !== 'bad') node.link = lk;
  /* v68：本工具私有扩展（与 _note/_done/_link 同一套下划线约定）。
     这里只做「取值」，净化统一交给 build()（bdTitle/bdColor/正则/clampSums/normGroups/normLinks），
     于是外部文件塞什么都不会绕过白名单。 */
  const mmid = String(el.getAttribute('_mmid') || '').trim();
  if(MM_ID_RE.test(mmid)) node.uid = mmid;
  const fr = el.getAttribute('_mmframe');
  if(fr !== null) node.bd = { t: fr, c: el.getAttribute('_mmfc') || null };
  const sm = /^(\d{1,6}),(\d{1,6})$/.exec(String(el.getAttribute('_mmsum') || '').trim());
  if(sm) node.sum = { a: +sm[1], b: +sm[2] };
  const gr = String(el.getAttribute('_mmgrp') || '').trim();
  if(MM_ID_RE.test(gr)) node.gb = gr;
  for(let i = 0; i < el.children.length; i++){
    if(lname(el.children[i]) === 'outline') node.children.push(opmlNode(el.children[i]));
  }
  return node;
}
/* v68：把 <head> 里私有扩展块的分组框定义 / 联系线读回来。
   找不到扩展块时返回两个空数组 —— 外部 OPML 文件走原路径，一个字段都不多长。 */
function opmlStudio(doc){
  const groups = [], links = [];
  const all = doc.getElementsByTagName('*');
  for(let i = 0; i < all.length; i++){
    if(lname(all[i]) !== 'mindmapstudio') continue;
    const box = all[i];
    for(let j = 0; j < box.children.length; j++){
      const c = box.children[j], tag = lname(c);
      const at = k => String(c.getAttribute(k) == null ? '' : c.getAttribute(k));
      if(tag === 'group'){
        const id = at('_id').trim();
        if(MM_ID_RE.test(id)) groups.push({ id, t: at('_title'), c: at('_color') || null });
      }else if(tag === 'relationship'){
        const a = mmEpIn(at('_from')), b = mmEpIn(at('_to'));
        if(!a || !b) continue;
        const one = { id: at('_id').trim(), t: at('_title'), a, b };
        const bd = parseFloat(at('_bend')), sh = parseFloat(at('_shift'));
        if(at('_bend') !== '' && isFinite(bd)) one.bend = bd;
        if(at('_shift') !== '' && isFinite(sh)) one.shift = sh;
        links.push(one);
      }
    }
  }
  return { groups, links: mmNormLinks(links) };
}
function parseOpml(text){
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if(doc.getElementsByTagName('parsererror').length) throw new Error('XML 结构解析失败');
  const all = doc.getElementsByTagName('*');
  let body = null, title = '';
  for(let i = 0; i < all.length; i++){
    const t = lname(all[i]);
    if(!body && t === 'body') body = all[i];
    if(!title && t === 'title') title = String(all[i].textContent || '').trim();
  }
  if(!body) throw new Error('文件里没有 <body>');
  const tops = [];
  for(let i = 0; i < body.children.length; i++){
    if(lname(body.children[i]) === 'outline') tops.push(opmlNode(body.children[i]));
  }
  if(!tops.length) throw new Error('OPML 里没有任何条目');
  const studio = opmlStudio(doc);
  const tree = (tops.length === 1) ? tops[0] : { text: title || tr('导入的大纲'), children: tops };
  if(studio.groups.length) tree.groups = studio.groups;
  if(studio.links.length) tree.links = studio.links;
  return tree;
}
function readOpmlFile(f){
  const reader = new FileReader();
  reader.onload = () => {
    try{
      const tree = parseOpml(String(reader.result || ''));
      const cnt = totalNodes(tree);
      if(!tree.children.length && !cnt){ toast(tr('这个 OPML 文件里没有内容')); return; }
      applyImportedTree(tree, f.name.replace(/\.[^.]+$/, '') || f.name);
      closeModal(); closeWelcome();
      toast(trf('已载入 OPML：{f}（{c} 个节点）', { f: f.name, c: cnt }));
    }catch(err){
      console.error(err);
      toastErr(tr('OPML 读取失败'), (err && err.message ? err.message : tr('文件不像是 OPML 格式')) +
               tr('；确认文件后缀是 .opml，且用记事本能看到 <opml> 开头'));
    }
  };
  reader.onerror = () => toastErr(tr('文件读取失败'), tr('文件可能已被移动、改名或删除，请重新选择一次'));
  reader.readAsText(f, 'utf-8');
}
/* ====== ZIP 解压 / .xmind 读取 END ====== */

