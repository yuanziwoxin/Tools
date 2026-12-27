/* ====== v64：XMind 附件的二进制桥（导出 / 导入共用） ======
   取证自用户本机 XMind app.asar → renderer/3112.js 的 content.json 导入器：
     · topic.image = { src:'xap:resources/<name>.<ext>', width:number, height:number }；
       资源字节放在 zip 的 resources/ 下，而且必须在 manifest.json 的 file-entries 里
       登记，否则 26.x 的加载器按 `{path,encrypted:true}` 兜底、把图片当加密数据解不开。
     · topic.boundaries / topic.summaries / sheet.relationships 都带 class 字段。
     · sheet.relationships 的 end1Id / end2Id 必须能映射到已注册的主题 id。
   data URL ↔ Uint8Array 只在这里换一次，避免导出和导入各写一份 base64。 */
const XM_MIME_EXT = { 'image/png':'png', 'image/jpeg':'jpg', 'image/jpg':'jpg', 'image/webp':'webp', 'image/gif':'gif' };
function xmMimeOfPath(p){
  const e = String(p || '').toLowerCase().split('.').pop();
  return ({ png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp', gif:'image/gif' })[e] || '';
}
function xmDataUrlBytes(url){
  const m = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(url || ''));
  if(!m) return null;
  let bin;
  try{ bin = atob(m[2].replace(/\s/g, '')); }catch(e){ return null; }
  const u = new Uint8Array(bin.length);
  for(let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return { mime: m[1].toLowerCase(), bytes: u };
}
function xmBytesDataUrl(u8, mime){
  let s = '';
  /* 分块拼，别把上兆字节一次性丢给 apply —— 参数个数会爆栈 */
  for(let i = 0; i < u8.length; i += 8192)
    s += String.fromCharCode.apply(null, u8.subarray(i, Math.min(u8.length, i + 8192)));
  return 'data:' + mime + ';base64,' + btoa(s);
}
/* XMind 的 image.src 三种写法都认：xap:resources/…、resources/…、直接内联 data: */
function xmImageUrl(src, files){
  const s = String(src == null ? '' : src).trim();
  if(/^data:image\//i.test(s)) return IMG_MIME_RE.test(s) ? s : '';
  const p = s.replace(/^xap:/i, '').replace(/^\/+/, '');
  if(!p) return '';
  const u8 = files[p] || files['resources/' + p.replace(/^resources\//, '')];
  if(!u8 || typeof u8.length !== 'number') return '';
  const mime = xmMimeOfPath(p) || 'image/png';
  if(!XM_MIME_EXT[mime]) return '';
  try{ return xmBytesDataUrl(u8, mime); }catch(e){ return ''; }
}
/* '(a,b)' → {a,b}；XMind 的 range 是 0 基闭区间，"master" 是另一种「圈住父主题」类型 */
function xmRange(v){
  const m = /^\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)$/.exec(String(v == null ? '' : v).trim());
  if(!m) return null;
  const a = Math.max(0, parseInt(m[1], 10));
  return { a, b: Math.max(a, parseInt(m[2], 10)) };
}

/* ---- XMind：content.json（XMind Zen / 2020+ 格式） ---- */
function xmindParts(tree, origMap){
  let seq = 0, rseq = 0;
  const nextId = () => 'n' + (++seq);
  const idOf = new Map();                       // 节点 → XMind 主题 id（联系要在 sheet 上引用它）
  const res = [], resByUrl = new Map();         // v64：resources/ 二进制条目（同一张图只存一份）
  function imageOf(node){
    if(!node.img) return null;
    const url = (origMap && node.img.oid && origMap[node.img.oid]) || imgXSrc(node) || node.img.src;
    const d = xmDataUrlBytes(url);
    if(!d) return null;
    let hit = resByUrl.get(url);
    if(!hit){
      const name = 'resources/xm' + (++rseq) + '.' + (XM_MIME_EXT[d.mime] || 'png');
      hit = { src: 'xap:' + name };
      res.push({ name, data: d.bytes });
      resByUrl.set(url, hit);
    }
    return { src: hit.src,
             width:  Math.max(1, Math.round(node.img.ow || node.img.w || 320)),
             height: Math.max(1, Math.round(node.img.oh || node.img.h || 96)) };
  }
  function topic(node){
    const t = { id: nextId(), class: 'topic', title: node.text || '' };
    idOf.set(node, t.id);
    const im = imageOf(node); if(im) t.image = im;      // v64：插图 → xap:resources/…
    if(node.note) t.notes = { plain: { content: node.note } };   // C2：XMind Zen 的备注字段
    /* N2：完成态写成 XMind 自己的「任务已完成」标记（字段名是 markers —— v62.2 修正：
       以前写成 marker，XMind 读的是 markers，静默丢标记） */
    if(node.done === true) t.markers = [{ markerId: 'task-done' }];
    /* N3：XMind 的 topic 自带 href 字段，网页与本机路径它都能接。
       linkKind 挡掉危险协议 —— XMind 文件也是会发给别人的。 */
    if(linkOf(node) && linkKind(linkOf(node)) !== 'bad') t.href = linkOf(node);
    if(node.children && node.children.length){
      /* serialize 的不变量：概要主题（c.sum）恒排在真实子节点之后。
         XMind 2020+ 的规范模型：真实子主题进 children.attached，概要主题进
         children.summary，父主题再用 summaries:[{range, topicId}] 指过去。 */
      const real = node.children.filter(c => !c.sum);
      const attached = real.map(topic);
      t.children = { attached };
      /* P3：概要 → XMind 原生 summary。range 0 基闭区间，指向真实子主题下标。
         ★ v62.2 修复「XMind 打不开导出文件」：概要主题必须住在父主题的
           children.summary 里 —— XMind 导入器解析 summaries 时硬性执行
           `_(parent.children).summary`（要求它是数组再按 topicId 找概要主题），
           缺了直接抛「Not a JSON array: undefined」，整份文件打不开。
           以前把概要主题塞在 attached 里、children.summary 缺省 = 图里有概要就必崩。 */
      const sm = [], sumTopics = [];
      node.children.forEach(c => {
        if(!c.sum) return;
        const st = topic(c);                 /* 概要主题自身（含子树 / 备注）照常递归 */
        sumTopics.push(st);
        const last = real.length - 1;
        const a0 = Math.max(0, Math.min(c.sum.a | 0, last));
        const b0 = Math.max(a0, Math.min(c.sum.b | 0, last));
        sm.push({ id: nextId(), class: 'summary', range: '(' + a0 + ',' + b0 + ')', topicId: st.id });
      });
      if(sumTopics.length) t.children.summary = sumTopics;
      if(sm.length) t.summaries = sm;
    }
    /* N9：分组框 → XMind 原生 boundary。XMind 的 boundary 挂在**父主题**上，用
       range:"(a,b)" 表示「第 a..b 个子主题」—— 所以只有「组成员正好是同一父节点下
       一段连续的真实子节点」才能原样表达；跨父节点 / 不连续的组导出时跳过
       （宁可这条框没有，也不要在 XMind 里圈错范围）。
       N8：单节点外框同样能表达 —— range 退化成单点 "(i,i)"，圈住「这一个 + 它的子树」。
       下标按 node.children 原顺序算（概要主题排在真实子节点之后，不影响真实子节点的下标）。 */
    if(node.children && node.children.length){
      const bl = [];
      if(tree.groups && tree.groups.length){
        tree.groups.forEach(g => {
          const idx = [];
          node.children.forEach((c, i) => { if(!c.sum && c.gb === g.id) idx.push(i); });
          if(idx.length < 2) return;
          if(idx.length !== idx[idx.length - 1] - idx[0] + 1) return;     // 不连续
          bl.push({ id: nextId(), class: 'boundary',
                    range: '(' + idx[0] + ',' + idx[idx.length - 1] + ')', title: g.t || undefined });
        });
      }
      node.children.forEach((c, i) => {
        if(c.bd) bl.push({ id: nextId(), class: 'boundary', range: '(' + i + ',' + i + ')',
                           title: c.bd.t || undefined });
      });
      if(bl.length) t.boundaries = bl;
    }
    return t;
  }
  const rootTopic = topic(tree);
  /* N11：联系 → XMind 原生 relationship（挂在 sheet 上，两端各引一个主题 id）。
     分组框本身不是主题，用它的**第一个成员**当落点 —— 宁可在 XMind 里指到组里的一个节点，
     也不要整条联系凭空消失。 */
  const endId = ep => {
    if(!ep) return null;
    if(ep.k === 'grp'){
      let m = null;
      (function w(n){ if(m) return; if(n.gb === ep.id) m = n; n.children.forEach(w); })(tree);
      return m ? idOf.get(m) : null;
    }
    let hit = null;
    (function w(n){ if(hit) return; if(n.uid === ep.id) hit = n; n.children.forEach(w); })(tree);
    return hit ? idOf.get(hit) : null;
  };
  const rels = [], exLinks = [];
  (tree.links || []).forEach(l => {
    const a = endId(l.a), b = endId(l.b);
    if(!a || !b || a === b) return;
    rels.push({ id: nextId(), class: 'relationship', end1Id: a, end2Id: b, title: l.t || '' });
    /* v64：XMind 的 relationship 没有「弯曲弧度」这一维，把本工具的 bend / shift
       放进官方 extensions（provider 命名空间），本工具再导入时才不会把拖好的线拉直。
       XMind 只把它当不认识的扩展原样保留，不认识也不影响它打开文件。 */
    const ex = { end1Id: a, end2Id: b, title: l.t || '' };
    let has = false;
    if(typeof l.bend === 'number' && isFinite(l.bend)){ ex.bend = l.bend; has = true; }
    if(typeof l.shift === 'number' && isFinite(l.shift)){ ex.shift = l.shift; has = true; }
    if(has) exLinks.push(ex);
  });
  const sheet = { id: 'sheet1', class: 'sheet', title: (tree.text || '思维导图').slice(0, 60), rootTopic };
  if(rels.length) sheet.relationships = rels;
  if(exLinks.length) sheet.extensions = [{ provider: 'mindmap-studio', content: { v: 1, links: exLinks } }];
  const content = JSON.stringify([sheet], null, 2);
  /* v62.2：dataStructureVersion / layoutEngineVersion —— 官方 metadata 字段，
     XMind 26.x 用它判定新式 JSON 工作簿（与实测可打开的生成器口径一致）。 */
  const meta = JSON.stringify({
    dataStructureVersion: '2',
    creator: { name: 'MindMap', version: '1.0' },
    layoutEngineVersion: '4'
  }, null, 2);
  /* v64：resources/ 里的每一张图都必须在 manifest 里登记 —— 26.x 的加载器遍历
     file-entries 取资源，没登记的条目按 encrypted:true 兜底，图片会被当成密文。 */
  const entries = { 'content.json': {}, 'metadata.json': {} };
  res.forEach(r => { entries[r.name] = {}; });
  const manifest = JSON.stringify({ 'file-entries': entries }, null, 2);
  return [
    {name:'content.json', data:content},
    {name:'metadata.json', data:meta},
    {name:'manifest.json', data:manifest}
  ].concat(res);
}
