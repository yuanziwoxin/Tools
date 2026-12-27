/* ---- 各格式导出 ---- */
async function exportJson(){
  /* v50：.json 也要自包含 —— 原图放进同级的 images 表，对方「打开」时灌回自己的库。
     build() 不认识 images 字段，会自然忽略，老版本工具打开也不会报错。
     **快照必须在任何 await 之前取**：「备份并新建」这类操作会在 await 的空隙里换掉 root。 */
  const doc = serialize(root);
  const inline = await imgInlineFor(imgCollectOids(doc, new Set()));
  const payload = Object.keys(inline).length ? Object.assign({}, doc, { images: inline }) : doc;
  const r = await saveOut(suggestName() + '.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
  if(r === 'download') toast(tr('已导出 .json，可随时用「打开」继续编辑（若系统提示被安全设置阻止，右键文件 → 属性 → 解除锁定）'));
  else if(r === 'fs')  toast(tr('已保存 .json，可随时用「打开」继续编辑'));
}
/* N3：Markdown 里的标题行 —— 挂了**网页链接**的节点写成真链接 `[文字](url)`。
   两条必须一起做，否则导出去的是坏链接：
     ① 标题里的方括号会截断链接，先去掉；
     ② 地址里有空格或括号时，CommonMark 要求写成 `[文字](<地址>)`。
   本机路径**不写链接**（`[文字](D:\x.pdf)` 这种会被解析器当成坏 URL），走下面那行附注。 */
function mdLinkText(text, url){
  const t = String(text == null ? '' : text).replace(/[\[\]]/g, '');
  return '[' + t + '](' + (/[\s()<>]/.test(url) ? '<' + url + '>' : url) + ')';
}
/* ====== v68：OPML / Markdown 的外框 · 概要 · 联系线（参考 XMind 的 boundary/summary/relationship）======
   两种格式都走「本工具私有扩展」：别的工具读到会当成普通引用块 / 原样保留的下划线属性，
   不认识也不影响打开；本工具再导入时能完整读回三类特性。
   与 XMind 不同的关键点：XMind 要重造主题 id，而这里直接复用运行时的稳定 uid / groupId，
   于是联系线端点 {k,id} 可以原样往返，不需要任何映射表，导入净化统一交给 build()。
   ★ 一颗螺丝：只有当节点/树真的带了这三类特性时才多写内容，普通导图输出与 v67 逐字一致。 */
const MM_EP_RE = /^(node|bd|sum|grp):([A-Za-z0-9_-]{1,24})$/;
const MM_ID_RE = /^[A-Za-z0-9_-]{1,24}$/;
const MM_KEYS  = ['id', 'frame', 'sum', 'grp', 'links'];
function mmEpIn(s){
  const m = MM_EP_RE.exec(String(s == null ? '' : s).trim());
  return m ? { k: m[1], id: m[2] } : null;
}
function mmEpOk(e){
  return !!(e && typeof e === 'object' && ['node','bd','sum','grp'].indexOf(e.k) >= 0 &&
            typeof e.id === 'string' && MM_ID_RE.test(e.id));
}
/* 联系线归一化：导入侧与导出侧共用，外部文件塞进来的坏端点 / 重复 id / 自环一概不收。
   完整收口仍由 render() 开头的 normLinks() 做一遍（端点没了 / 组没了都清掉）。 */
function mmNormLinks(list){
  const out = [], seen = new Set();
  let seq = 0;
  (Array.isArray(list) ? list : []).forEach(l => {
    if(!l || typeof l !== 'object') return;
    /* link 自身的 id 只要求「非空字符串」—— 与 build() 同口径（它只做 slice(0,24)，
       不按正则过滤）。严格校验留给**端点** id，因为端点必须能匹配到 uid / groupId。
       外部文件没写 id 时按序补一个，别让整条联系线凭空消失。 */
    if(!mmEpOk(l.a) || !mmEpOk(l.b)) return;
    if(l.a.k === l.b.k && l.a.id === l.b.id) return;
    let id = (typeof l.id === 'string' && l.id.trim()) ? l.id.trim().slice(0, 24) : '';
    /* 外部文件可能缺 id 或写了重复 id —— 跟 XMind 导入同口径：补一个唯一 id，
       不把整条联系线丢掉。do/while 保证补出来的不会撞上已有 id。 */
    if(!id || seen.has(id)){ do { id = 'ml' + (++seq); } while(seen.has(id)); }
    seen.add(id);
    const o = { id, t: bdTitle(l.t), a: { k: l.a.k, id: l.a.id }, b: { k: l.b.k, id: l.b.id } };
    if(typeof l.bend === 'number' && isFinite(l.bend)) o.bend = l.bend;
    if(typeof l.shift === 'number' && isFinite(l.shift)) o.shift = l.shift;
    out.push(o);
  });
  return out;
}
/* 哪些 uid 会被联系线引用 —— 只有这些节点才需要写出自己的编号 */
function mmUsedUids(tree){
  const s = new Set();
  (tree.links || []).forEach(l => {
    if(!l) return;
    if(l.a && l.a.k !== 'grp' && typeof l.a.id === 'string') s.add(l.a.id);
    if(l.b && l.b.k !== 'grp' && typeof l.b.id === 'string') s.add(l.b.id);
  });
  return s;
}
function mmLinksOut(links){ return mmNormLinks(links); }
function mmGroupsOut(groups){
  return (Array.isArray(groups) ? groups : []).filter(g => g && typeof g.id === 'string' && MM_ID_RE.test(g.id))
    .map(g => ({ id: g.id, t: bdTitle(g.t), c: bdColor(g.c) }));
}
/* 单个节点要写的私有元数据；没有任何特性时返回 null（一个字都不多写） */
function mmNodeMeta(n, usedUids, tree){
  const o = {};
  if(n.uid && usedUids.has(n.uid)) o.id = n.uid;
  if(n.bd){
    o.frame = bdTitle(n.bd.t);
    const c = bdColor(n.bd.c); if(c) o.fc = c;
  }
  if(n.sum) o.sum = [n.sum.a, n.sum.b];
  if(n.gb){
    const g = (tree.groups || []).filter(x => x && x.id === n.gb)[0];
    o.grp = g ? [g.id, bdTitle(g.t), bdColor(g.c) || ''] : [n.gb, '', ''];
  }
  return Object.keys(o).length ? o : null;
}
/* Markdown 回读：`> 导图：{json}`。只有合法 JSON 且带已知键才认，别把用户
   随手写的 `> 导图：聊聊` 当成元数据吞掉。取值不做净化，全部留给 build()。 */
function mmIsMeta(s){
  let o; try{ o = JSON.parse(String(s)); }catch(e){ return null; }
  if(!o || typeof o !== 'object' || Array.isArray(o)) return null;
  return MM_KEYS.some(k => o[k] !== undefined) ? o : null;
}
function mmApplyDocMeta(o, ctx){
  const n = ctx.node;
  if(n){
    if(typeof o.id === 'string' && MM_ID_RE.test(o.id)) n.uid = o.id;
    if(o.frame !== undefined) n.bd = { t: String(o.frame), c: (typeof o.fc === 'string' ? o.fc : null) };
    if(Array.isArray(o.sum) && o.sum.length === 2 &&
       typeof o.sum[0] === 'number' && typeof o.sum[1] === 'number')
      n.sum = { a: o.sum[0], b: o.sum[1] };
    if(Array.isArray(o.grp) && typeof o.grp[0] === 'string' && MM_ID_RE.test(o.grp[0])){
      const gid = o.grp[0];
      n.gb = gid;
      if(!ctx.groups.some(g => g.id === gid))
        ctx.groups.push({ id: gid, t: String(o.grp[1] == null ? '' : o.grp[1]),
                          c: (typeof o.grp[2] === 'string' && o.grp[2]) || null });
    }
  }
  if(Array.isArray(o.links)) o.links.forEach(l => ctx.links.push(l));
}
/* N3：Markdown 正文抽成纯函数 —— 导出与「复制为 Markdown」共用，测试也能直接调它断言 */
function mdOf(tree){
  const usedUids = mmUsedUids(tree);
  let md = '';
  (function w(n, d){
    const lv = linkOf(n);
    const href = (linkKind(lv) === 'url') ? linkHref(lv) : '';
    md += '#'.repeat(Math.max(1, Math.min(6, d + 1))) + ' ' +
          (href ? mdLinkText(n.text, href) : n.text) + (n.done === true ? ' ✅' : '') + '\n\n';
    /* v68：外框 / 概要 / 分组 / 端点编号写在备注**之前** —— 备注回读靠 noteLine 连吞
       后续 `> ` 行，元数据行若放在备注后面会被当成备注正文吃掉。 */
    const meta = mmNodeMeta(n, usedUids, tree);
    if(meta) md += '> 导图：' + JSON.stringify(meta) + '\n\n';
    /* C2：备注跟在本节点后面，做成引用块（导回 Markdown 阅读器也不会散架） */
    if(n.note) md += '> 备注：' + String(n.note).replace(/\r?\n/g, '\n> ') + '\n\n';
    /* N3：本机路径写成附注行 —— 和备注同一套「> 标签：值」，回读时也是同一条路。
       走 linkOut：危险协议连附注都不许出现。 */
    if(!href && linkOut(n)) md += '> 链接：' + linkOut(n) + '\n\n';
    n.children.forEach(c => w(c, d + 1));
  })(tree, 0);
  /* v68：联系线是整张图的对象，不属于任何单个节点 —— 末尾单独一行，回读时挂到根 */
  const links = mmLinksOut(tree.links);
  if(links.length) md += '> 导图：' + JSON.stringify({ links }) + '\n\n';
  return md;
}
async function exportMarkdown(){
  const md = mdOf(root);
  const r = await saveOut(suggestName() + '.md', md, 'text/markdown;charset=utf-8');
  if(r !== 'cancel') toast(tr('已导出 Markdown 大纲'));
}

/* ---------- N1：OPML 导出 ----------
   OPML 是大纲类工具之间的事实标准交换格式（XMind / 幕布 / MindManager / Workflowy /
   OmniOutliner / 飞书 文档都能读写），本体就是一个极简 XML，零依赖能手写。
   层级天然无损；备注走事实标准属性 _note —— XML 属性值里的换行必须写成 &#10;，
   否则文件会变成「合法但只有一个属性、多行内容被吞掉」，别家打开就丢备注。 */
function xmlAttr(s){
  return xmlEsc(s).replace(/\r?\n/g, '&#10;').replace(/\t/g, '&#9;');
}
/* N3：OPML 正文同样抽成纯函数，测试能直接断言（不用真的去弹「另存为」） */
function opmlOf(tree){
  const usedUids = mmUsedUids(tree);
  const groups = mmGroupsOut(tree.groups);
  const links = mmLinksOut(tree.links);
  const lines = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push('<opml version="2.0">');
  lines.push('  <head>');
  lines.push('    <title>' + xmlEsc((tree && tree.text) || tr('思维导图')) + '</title>');
  lines.push('    <dateCreated>' + new Date().toUTCString() + '</dateCreated>');
  /* v68：分组框定义与联系线是「整张图」的对象，住进 <head> 的私有扩展块。
     OPML 允许 head 里的扩展元素；下划线前缀属性与 _note/_done/_link 同一套约定，
     别的工具读到会原样保留、不认识也不会报错。只有真有内容时才写这一段。 */
  if(groups.length || links.length){
    lines.push('    <mindmapstudio version="1">');
    groups.forEach(g => {
      lines.push('      <group _id="' + xmlAttr(g.id) + '" _title="' + xmlAttr(g.t) + '"' +
                 (g.c ? ' _color="' + xmlAttr(g.c) + '"' : '') + '/>');
    });
    links.forEach(l => {
      let s = '      <relationship _id="' + xmlAttr(l.id) + '"' +
              ' _from="' + xmlAttr(l.a.k + ':' + l.a.id) + '"' +
              ' _to="' + xmlAttr(l.b.k + ':' + l.b.id) + '"' +
              ' _title="' + xmlAttr(l.t) + '"';
      if(typeof l.bend === 'number' && isFinite(l.bend)) s += ' _bend="' + l.bend + '"';
      if(typeof l.shift === 'number' && isFinite(l.shift)) s += ' _shift="' + l.shift + '"';
      lines.push(s + '/>');
    });
    lines.push('    </mindmapstudio>');
  }
  lines.push('  </head>');
  lines.push('  <body>');
  (function w(n, ind){
    const pad = '  '.repeat(ind);
    const note = n.note ? (' _note="' + xmlAttr(n.note) + '"') : '';
    /* N2：完成态走 `_done="true"`（下划线前缀是 OPML 的私有扩展约定，别的工具读到会原样保留） */
    const done = n.done === true ? ' _done="true"' : '';
    /* N3：链接走 `_link`（同一套私有扩展约定）。危险协议不写出去。 */
    const lv = linkOf(n);
    const lk = (lv && linkKind(lv) !== 'bad') ? (' _link="' + xmlAttr(lv) + '"') : '';
    /* v68：节点级三类特性。id 只在被联系线引用时写；frame/sum/grp 只在节点真有该特性时写。 */
    let mm = '';
    if(n.uid && usedUids.has(n.uid)) mm += ' _mmid="' + xmlAttr(n.uid) + '"';
    if(n.bd){
      mm += ' _mmframe="' + xmlAttr(bdTitle(n.bd.t)) + '"';
      const c = bdColor(n.bd.c); if(c) mm += ' _mmfc="' + c + '"';
    }
    if(n.sum) mm += ' _mmsum="' + n.sum.a + ',' + n.sum.b + '"';
    if(n.gb)  mm += ' _mmgrp="' + xmlAttr(n.gb) + '"';
    if(n.children.length){
      lines.push(pad + '<outline text="' + xmlAttr(n.text) + '"' + note + done + lk + mm + '>');
      n.children.forEach(c => w(c, ind + 1));
      lines.push(pad + '</outline>');
    }else{
      lines.push(pad + '<outline text="' + xmlAttr(n.text) + '"' + note + done + lk + mm + '/>');
    }
  })(tree, 2);
  lines.push('  </body>');
  lines.push('</opml>');
  return lines.join('\n') + '\n';
}
async function exportOpml(){
  const r = await saveOut(suggestName() + '.opml', opmlOf(root), 'text/x-opml;charset=utf-8',
    { description: 'OPML 大纲', accept: { 'text/x-opml': ['.opml'], 'application/xml': ['.opml'] } });
  if(r !== 'cancel') toast(tr('已导出 OPML 大纲（XMind / 幕布 / Workflowy 等都能直接打开）'));
}
async function exportWord(){
  const r = await saveOut(suggestName() + '.docx', zipStore(docxParts(root)),
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  if(r !== 'cancel') toast(tr('已导出 Word（层级标题 + 自动编号）'));
}
async function exportExcel(){
  const r = await saveOut(suggestName() + '.xlsx', zipStore(xlsxParts(root)),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  if(r !== 'cancel') toast(tr('已导出 Excel（一行一个节点）'));
}
const PPT_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
/* PPT·整图一页：把当前屏幕上看到的导图（含折叠/层级限制）整体缩放，画进一张幻灯片 */
async function exportPptMap(){
  if(editing) commitEdit();
  if(!root.children.length){
    toastWarn('画布上还没有内容', '先按 Tab 加一个子节点，或从「导入」贴一段文字生成导图');
    return;
  }
  const cur = pptMeasure();
  let trimmed = 0, structureOnly = false;

  if(cur.sz < PPT_MIN_SZ){
    const plan = pptProbeTrim();
    if(plan && plan.depth >= 1){
      const msg =
        '当前视图有 ' + cur.count + ' 个节点，整张压到一页后字号只有 ' + (cur.sz / 100).toFixed(2) +
        'pt（PowerPoint 字号下限是 1pt），导出来字会糊成黑点。\n\n' +
        '  ✅ 点「确定」：只画到第 ' + plan.depth + ' 层 —— ' + plan.count + ' 个节点，字号 ' +
        (plan.sz / 100).toFixed(1) + 'pt' + (plan.good ? '，在 PowerPoint 里直接能看清' : '（偏小，需在 PowerPoint 里放大看）') + '\n' +
        '  ↩️ 点「取消」：画全部 ' + cur.count + ' 个节点，但不带文字（纯结构色块图）\n\n' +
        '想要「全部节点 + 看得清」，请用另一种导出：PPT · 分页大纲。';
      if(window.confirm(msg)) trimmed = plan.depth; else structureOnly = true;
    }else{
      structureOnly = true;
    }
  }

  pptTrimDepth = trimmed; pptStructureOnly = structureOnly;
  let err = null, r = 'cancel';
  try{ r = await saveOut(suggestName() + '.pptx', zipStore(pptxParts(root, pptMapSlides())), PPT_MIME); }
  catch(e){ err = e; }
  finally{ pptTrimDepth = 0; pptStructureOnly = false; }

  if(err){ toastErr(tr('PPT 导出失败'), (err.message || tr('未知错误')) + tr('；可先用「PPT · 分页大纲」或「图片」导出试试')); return; }
  if(r === 'cancel') return;
  if(structureOnly){
    toast(trf('已导出结构缩略图：{c} 个节点的完整结构（文字不足 1pt 已省略）', { c: cur.count }));
  }else if(trimmed){
    toast(trf('已导出整图 PPT：为保住可读性，只画到第 {d} 层（{c} 个节点）。更深层级请用「PPT · 分页大纲」导出。',
      { d: trimmed, c: pptDrawn }));
  }else{
    toast(trf('已导出 PPT：{c} 个节点整张画在一页上（矢量图形，可在 PowerPoint 里继续放大编辑）', { c: cur.count }));
  }
}
/* PPT·分页大纲：封面 + 每个一级分支一页（文字版，导出全部节点） */
async function exportPptOutline(){
  if(editing) commitEdit();
  const r = await saveOut(suggestName() + '-分页大纲.pptx', zipStore(pptxParts(root)), PPT_MIME);
  if(r !== 'cancel') toast(trf('已导出 PPT 分页大纲（封面 + {c} 页分支）', { c: Math.max(0, root.children.length) }));
}
async function exportXmind(){
  /* v64：先把原图从 IndexedDB 备齐再打包。xmindParts 仍同步（测试 / 其它调用点
     直接传树就能跑），拿不到原图时自动退回节点上的轻量副本，图不会丢。 */
  const nodes = [];
  (function w(n){ if(!n) return; nodes.push(n); (n.children || []).forEach(w); })(root);
  const map = await imgPrepareExport(nodes);
  const r = await saveOut(suggestName() + '.xmind', zipStore(xmindParts(root, map)), 'application/vnd.xmind.workbook');
  if(r !== 'cancel') toast(tr('已导出 .xmind，可导入 XMind 继续编辑'));
}
/* PNG / SVG 固定白底风格（不跟深色主题走，否则黑底配深字反而看不清），
   但高亮过的分支要照着显示出来 —— 取色顺序与屏幕上的 nodeSkin 保持一致。 */
function pngNodeBg(n){
  if(n.depth === 0) return '#2f6fed';
  const hl = hlColorOf(n), c = hl || branchColor(n);
  if(n.sum) return mix(c, '#ffffff', .70);          // P2：概要主题 —— 与 nodeSkin 同一档着色
  if(hl) return mix(c, '#ffffff', .88);
  return n.depth === 1 ? tint(c, .07) : '#ffffff';
}
/* 节点框线：早先固定用 #e3e8ef，导出后几乎看不见；改成随分支色 / 高亮色走的清晰描边 */
function pngNodeBd(n){
  if(n.depth === 0) return '#2f6fed';
  const hl = hlColorOf(n), c = hl || branchColor(n);
  if(n.sum) return c;                               // 概要：整圈实色（屏幕上 .node.sum 同一个口径）
  return hl ? c : mix(c, '#ffffff', .35);
}
async function exportPng(){
  /* 先趁点击的手势还没过期，把「另存为」对话框开掉；canvas 编码是异步的，更晚就拿不到句柄了 */
  const name = suggestName() + '.png';
  const accept = { description: 'PNG 图片', accept: { 'image/png': ['.png'] } };
  const pre = await savePick(name, 'image/png', accept);
  if(pre === 'cancel') return;
  /* v50：先把原图从 IndexedDB 取回来灌进 imgXTable，再等解码 —— 导出用的是高清那一份。
     取不到就自动回落到轻量副本，导出不会因此失败。 */
  await imgPrepareExport(flat);
  /* N12：图片是异步解码的 —— 先把这一屏用到的图都等出来（坏图最多等 2.5 秒就放弃，
     宁可在图里留个空位，也不让「导出」按钮点了没反应） */
  await imgPreload(flat);
  /* C2：只给「看得见的」带备注节点编号（折叠起来的不在画面里，编号也没意义） */
  const visNotes = flat.filter(n => n.note);
  const noteIdx = new Map(visNotes.map((n, i) => [n, i + 1]));
  const nodes = flat.map(n => ({
    x: n.x, y: n.y, h: n.h, w: n.w || NODE_W, text: n.text, depth: n.depth,
    font: n.font || null, rich: n.rich || null,   // v56：paintPng 的 textRunsOf 靠这两个字段取样式
    note: noteIdx.get(n) || 0,
    mark: (markOf(n) || {}).ic || '',          // N5：语义图标也画进图片（左上角）
    done: n.done === true,                     // N2：完成的节点画删除线 + 右下角对勾
    /* 高亮过的分支在图片里同样要看得出来：取色与屏幕上 nodeSkin 同一套（先看高亮色，再看分支配色） */
    color: (n.depth === 0) ? '#2f6fed' : (hlColorOf(n) || branchColor(n)),
    bg: pngNodeBg(n),
    bd: pngNodeBd(n),
    sum: !!n.sum,                              // P2：概要主题画成药丸形（屏幕 / PNG / SVG 三处同一个判断）
    img: n.img || null,                        // N12：缩略图（w/h 是存下来的像素尺寸）
    imgEl: n.img ? imgElOf(imgXSrc(n)) : null, // v50：解码的是原图，画的还是 imgThumbBox 那块地方
    hasKids: n.children.length > 0,
    /* 折叠的、被层级截断的、被「只看命中」挡住的，都不该再画连线（子节点不在画面里，坐标是旧的） */
    kids: (n.collapsed || n.__cut || n.__fcut) ? [] : n.children.filter(c => !c.sum).map(c => ({ x: c.x, y: c.y, w: c.w || NODE_W, h: c.h }))
  }));
  const b = bounds(), pad = 40;
  const W = Math.ceil(b.maxX + pad * 2);
  /* 备注清单排在图片下方，所以整张图要加高 */
  const legendH = visNotes.length ? (30 + visNotes.length * 19 + 8) : 0;
  const H = Math.ceil((b.maxY - b.minY) + pad * 2 + legendH);
  /* 先按 2 倍高清算；放不下就整体降采样，而不是直接拒绝导出（大导图也能出图，只是字会按比例变小） */
  const MAXPX = 16384;
  let dpr = 2;
  if(Math.max(W, H) * dpr > MAXPX) dpr = MAXPX / Math.max(W, H);
  if(dpr < 0.05){ toast(tr('导图太大，无法导出图片。可先「仅看主干」折叠后再导出')); return; }
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(W * dpr); cv.height = Math.ceil(H * dpr);
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W * dpr, H * dpr);
  ctx.scale(dpr, dpr);
  const oy = pad - b.minY;
  /* N8：外框 —— 与节点同一套坐标（含 oy 偏移），折叠 / 截断的子树不进包围盒，
     所以「只画看得见的部分」在图片里也是自动成立的 */
  const frames = bdExportFrames(oy);
  const gframes = gbExportFrames(oy);          // N9：分组框（比单节点外框更低一层）
  paintPng(ctx, nodes.map(n => ({
    x: n.x, y: n.y + oy, h: n.h, w: n.w || NODE_W, text: n.text, depth: n.depth, note: n.note, mark: n.mark,
    font: n.font, rich: n.rich,                   // v56：第二次 map 也不能丢
    done: n.done, img: n.img, imgEl: n.imgEl,
    color: n.color, bg: n.bg, bd: n.bd, hasKids: n.hasKids,
    kids: n.kids.map(k => ({ x: k.x, y: k.y + oy, w: k.w, h: k.h }))
  })), NODE_W, gframes, frames, sumExportGeom(oy), linkExportGeom(oy));
  /* C2：备注清单画在导图下方 */
  if(legendH) paintNoteLegend(ctx, visNotes, pad, (b.maxY - b.minY) + pad * 2 + 6, W - pad * 2 - 26);
  cv.toBlob(async blob => {
    if(!blob){ toastErr(tr('图片导出失败'), tr('导图过大时可能内存不足，可先折叠部分分支，或改用「SVG 矢量图」导出')); return; }
    const r = await saveOut(name, blob, 'image/png', accept, pre);
    if(r === 'cancel') return;
    const tail = r === 'download'
      ? tr('（若系统说被 Internet 安全设置阻止：右键文件 → 属性 → 勾「解除锁定」）')
      : '';
    toast(trf('已导出 PNG（{w}×{h} 像素', { w: cv.width, h: cv.height }) +
          (dpr >= 2 ? tr('，2 倍高清') : dpr >= 1 ? tr('，原始尺寸') : tr('，大图已按比例缩小')) + '）' + tail);
  }, 'image/png');
}

/* ====== SVG 矢量导出 BEGIN ======
   与 PNG 画的是同一套东西（同样的坐标、连线、字号字重），但输出矢量：
   放大不模糊，可以直接拖进 Word / PPT / 网页，也能被 Illustrator 之类的工具继续编辑。 */
function svgNum(v){ return Math.round(v * 100) / 100; }
/* 字体栈里有双引号，进 XML 属性前先换成单引号（xmlEsc 会把它们转成实体，CSS 一样认） */
function svgFontFamily(){ return String(uiFontStack()).replace(/"/g, "'"); }
/* 换行优先用 canvas 实测（与 PNG 一致），量不到就退回估算版 estWrap（PPT 用的那套） */
function svgWrap(text, fs, weight, maxW, maxLines){
  try{
    const cv = document.createElement('canvas');
    const ctx = cv.getContext && cv.getContext('2d');
    if(ctx && typeof ctx.measureText === 'function'){
      ctx.font = weight + ' ' + fs + 'px ' + uiFontStack();
      return wrapText(ctx, text, maxW, maxLines);
    }
  }catch(e){}
  return estWrap(text, fs, maxW, maxLines);
}
/* v56：把「行 x 片段」写成 <text>/<tspan> 内容。无样式时只有一行一个片段且不带 style，
   拼出来的字符串与原来的 xmlEsc(lines[0]) + tspan 完全一致。 */
function tsSvgText(runs, plain, fill){
  if(!runs) return xmlEsc(plain);
  return runs.map(r => {
    const st = tsSvgStyle(r.st, 11.5, '700', fill);
    return st ? '<tspan style="' + st + '">' + xmlEsc(r.t) + '</tspan>' : xmlEsc(r.t);
  }).join('');
}
function tsSvgLines(lines, tx, lh, fs, fw, fill){
  let out = '';
  lines.forEach((line, i) => {
    let first = true;
    line.forEach(r => {
      const st = tsSvgStyle(r.st, fs, fw, fill);
      const a = (i === 0 && first) ? '' :
                (first ? ' x="' + svgNum(tx) + '" dy="' + svgNum(lh) + '"' : '');
      out += st ? '<tspan' + a + ' style="' + st + '">' + xmlEsc(r.t) + '</tspan>' :
                   (a ? '<tspan' + a + '>' + xmlEsc(r.t) + '</tspan>' : xmlEsc(r.t));
      first = false;
    });
  });
  return out;
}
function buildSvg(){
  const b = bounds(), pad = 40;
  const W = Math.ceil(b.maxX + pad * 2);
  /* C2：备注编号 + 底部清单（与 PNG 完全一致的那一套） */
  const visNotes = flat.filter(n => n.note);
  const noteIdx = new Map(visNotes.map((n, i) => [n, i + 1]));
  const legendH = visNotes.length ? (30 + visNotes.length * 19 + 8) : 0;
  const H = Math.ceil((b.maxY - b.minY) + pad * 2 + legendH);
  const oy = pad - b.minY;
  const ff = svgFontFamily();
  let s = '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + W + '" height="' + H +
          '" viewBox="0 0 ' + W + ' ' + H + '">\n' +
          '<title>' + xmlEsc(suggestName()) + '</title>\n' +
          '<rect width="100%" height="100%" fill="#ffffff"/>\n';
  /* N9：分组框 —— 排在外框之前（更低的层），几何与屏幕同源（groupRect），
     所以「组里某个分支折叠了 → 框跟着缩」在导出里也自动成立。 */
  const gbList = gbExportFrames(oy);
  if(gbList.length){
    s += '<g data-groups="1">\n';
    gbList.forEach(f => {
      s += '<rect x="' + svgNum(f.x) + '" y="' + svgNum(f.y) + '" width="' + svgNum(f.w) + '" height="' + svgNum(f.h) +
           '" rx="18" fill="' + hexA(f.col, FRAME_FILL_GB) + '" stroke="' + frameEdge(f.col) +
           '" stroke-width="2.6" stroke-dasharray="6 4"/>\n';
      if(f.title){
        const gst = (f.runs && f.runs.length === 1) ? f.runs[0].st : (f.runs ? tsOf('gb', null) : null);
        const fs = tsFontSize(gst, 11.5), bw = estTextW(f.title, fs) + 16, bh = 19, bx = f.x + (f.w - bw) / 2, by = f.y + 2;
        s += '<rect x="' + svgNum(bx) + '" y="' + svgNum(by) + '" width="' + svgNum(bw) + '" height="' + bh +
             '" rx="9" fill="#ffffff" stroke="' + hexA(f.col, 0.45) + '" stroke-width="1"/>\n' +
             '<text x="' + svgNum(bx + 8) + '" y="' + svgNum(by + 13.5) + '" font-family="' + xmlEsc(ff) +
             '" font-size="' + fs + '" font-weight="700" fill="' + f.col + '">' +
             tsSvgText(f.runs, f.title, f.col) + '</text>\n';
      }
    });
    s += '</g>\n';
  }
  /* N8：外框（排在连线之前 → 与屏幕上一样，框在最底层）。
     折叠 / 截断 / 过滤掉的后代不进包围盒，所以导出的框自动只包住看得见的部分。 */
  const bdList = bdExportFrames(oy);
  if(bdList.length){
    s += '<g>\n';
    bdList.forEach(f => {
      s += '<rect x="' + svgNum(f.x) + '" y="' + svgNum(f.y) + '" width="' + svgNum(f.w) + '" height="' + svgNum(f.h) +
           '" rx="16" fill="' + hexA(f.col, FRAME_FILL_BD) + '" stroke="' + frameEdge(f.col) +
           '" stroke-width="2.4" stroke-dasharray="6 4"/>\n';
      if(f.title){
        const bst = (f.runs && f.runs.length === 1) ? f.runs[0].st : (f.runs ? tsOf('bd', null) : null);
        const fs = tsFontSize(bst, 11.5), bw = estTextW(f.title, fs) + 16, bh = 19, bx = f.x + 12, by = f.y - 11;
        s += '<rect x="' + svgNum(bx) + '" y="' + svgNum(by) + '" width="' + svgNum(bw) + '" height="' + bh +
             '" rx="9" fill="#ffffff" stroke="' + hexA(f.col, 0.45) + '" stroke-width="1"/>\n' +
             '<text x="' + svgNum(bx + 8) + '" y="' + svgNum(by + 13.5) + '" font-family="' + xmlEsc(ff) +
             '" font-size="' + fs + '" font-weight="700" fill="' + f.col + '">' +
             tsSvgText(f.runs, f.title, f.col) + '</text>\n';
      }
    });
    s += '</g>\n';
  }
  /* P2：括线 —— 与屏幕上同一份几何（sumExportGeom），排在连线之前，压在它下面 */
  const sumList = sumExportGeom(oy);
  if(sumList.length){
    s += '<g data-sums="1" fill="none" stroke="' + SUM_COLOR + '" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">\n';
    sumList.forEach(b => {
      if(b.vert){
        s += '<path d="M' + svgNum(b.x1) + ',' + svgNum(b.y - 6) + ' L' + svgNum(b.x1) + ',' + svgNum(b.y) +
             ' L' + svgNum(b.x2) + ',' + svgNum(b.y) + ' L' + svgNum(b.x2) + ',' + svgNum(b.y - 6) + '"/>\n' +
             '<path d="M' + svgNum(b.mid) + ',' + svgNum(b.y) + ' L' + svgNum(b.mid) + ',' + svgNum(b.sy) + '"/>\n';
      }else{
        s += '<path d="M' + svgNum(b.x - 6) + ',' + svgNum(b.y1) + ' L' + svgNum(b.x) + ',' + svgNum(b.y1) +
             ' L' + svgNum(b.x) + ',' + svgNum(b.y2) + ' L' + svgNum(b.x - 6) + ',' + svgNum(b.y2) + '"/>\n' +
             '<path d="M' + svgNum(b.x) + ',' + svgNum(b.mid) + ' L' + svgNum(b.sx) + ',' + svgNum(b.mid) + '"/>\n';
      }
    });
    s += '</g>\n';
  }
  /* 连线：与屏幕上同一条贝塞尔曲线；折叠 / 被层级截断 / 被搜索筛选挡住的不画（子节点不在画面里，坐标是旧的） */
  s += '<g fill="none" stroke-linecap="round" stroke-opacity="0.85">\n';
  flat.forEach(n => {
    if(n.collapsed || n.__cut || n.__fcut || !n.children.length) return;
    const col = (n.depth === 0) ? '#9db4e8' : (hlColorOf(n) || branchColor(n));
    let d = '';
    n.children.forEach(c => {
      if(c.sum) return;                          // P2：概要不拉线，它走括线
      const g = edgeGeom(n, c);                  // C3：同一个端点函数，方向由布局决定
      const x1 = g.x1, y1 = g.y1 + oy, x2 = g.x2, cy = g.y2 + oy;
      d += 'M' + svgNum(x1) + ',' + svgNum(y1) +
           ' C' + svgNum(g.m1x) + ',' + svgNum(g.m1y + oy) + ' ' + svgNum(g.m2x) + ',' + svgNum(g.m2y + oy) +
           ' ' + svgNum(x2) + ',' + svgNum(cy) + ' ';
    });
    if(!d) return;
    s += '<path d="' + d.trim() + '" stroke="' + col + '" stroke-width="1.7"/>\n';
  });
  s += '</g>\n';
  /* N11：联系 —— 排在连线之后、节点之前（与屏幕同一层），几何与屏幕同源 */
  const rlkList = linkExportGeom(oy);
  if(rlkList.length){
    s += '<g data-rlinks="1" fill="none" stroke="' + RLK_COLOR + '" stroke-opacity="1" stroke-linecap="round">\n';
    rlkList.forEach(o => {
      const dash = linkDashArr(o.g).join(' ');
      s += '<path d="' + linkPathD(o.g) + '" stroke-width="' + RLK_W + '"' +
           (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>\n';
      s += '<path d="' + linkArrowD(o.g) + '" fill="' + RLK_COLOR + '" fill-opacity="1" stroke="none"/>\n';
    });
    s += '</g>\n';
    /* 标签单独一组：白底药丸 + 文字，压在自己的曲线之上 */
    s += '<g data-rlklabels="1">\n';
    rlkList.forEach(o => {
      const t = (o.lk && o.lk.t) || '';
      if(!t) return;
      const fs = 11.5;
      const lrs = textRunsOf(o.lk, 't', 'node');
      const bw = lrs.reduce((s, r) => s + estTextW(r.t, tsFontSize(r.st, fs)), 0) + 16, bh = 19;
      const la = o.la || o.g.mid;
      const bx = la.x - bw / 2, by = la.y - bh / 2;
      s += '<rect x="' + svgNum(bx) + '" y="' + svgNum(by) + '" width="' + svgNum(bw) + '" height="' + bh +
           '" rx="8" fill="#ffffff" stroke="' + RLK_COLOR + '" stroke-opacity="0.55" stroke-width="1"/>\n' +
           '<text x="' + svgNum(bx + 8) + '" y="' + svgNum(by + 13.5) + '" font-family="' + xmlEsc(ff) +
           '" font-size="' + fs + '" font-weight="700" fill="' + RLK_COLOR + '">' +
           tsSvgText(tsStyledRuns(o.lk, 't', 'node'), t, RLK_COLOR) + '</text>\n';
    });
    s += '</g>\n';
  }
  /* 节点：圆角矩形 + 左侧色条 + 多行文字 */
  s += '<g>\n';
  flat.forEach(n => {
    const w = n.w || NODE_W, h = n.h, x = n.x, y = n.y + oy - h / 2;
    const col = (n.depth === 0) ? '#2f6fed' : (hlColorOf(n) || branchColor(n));
    /* P2：概要是药丸形（rx = 半高，与屏幕 / PNG 同一个判断），且不画左边色条 */
    const rr = n.sum ? h / 2 : 9, tx = x + (n.sum ? 20 : 14);
    s += '<rect x="' + svgNum(x) + '" y="' + svgNum(y) + '" width="' + svgNum(w) + '" height="' + svgNum(h) +
         '" rx="' + svgNum(rr) + '" fill="' + pngNodeBg(n) + '" stroke="' + pngNodeBd(n) + '" stroke-width="1.4"/>\n';
    /* 左侧色条：跟着圆角走，只包住左边 4px */
    if(!n.sum)
      s += '<path d="M' + svgNum(x + 9) + ',' + svgNum(y) +
           ' A9,9 0 0 0 ' + svgNum(x) + ',' + svgNum(y + 9) +
           ' L' + svgNum(x) + ',' + svgNum(y + h - 9) +
           ' A9,9 0 0 0 ' + svgNum(x + 9) + ',' + svgNum(y + h) +
           ' L' + svgNum(x + 4) + ',' + svgNum(y + h) +
           ' L' + svgNum(x + 4) + ',' + svgNum(y) + ' Z" fill="' + col + '"/>\n';
    /* N12：缩略图用 <image> 内嵌（data URL，导出文件自己就是完整的，换台机器也能打开）。
       几何与屏幕 / PNG 同一份：上 8、左右 12、高 96；preserveAspectRatio=meet 等价于 CSS 的 contain。 */
    if(n.img){
      const tb = imgThumbBox(x, n.y + oy, w, h);
      const src = xmlEsc(imgXSrc(n));          // v50：导出优先内联原图
      /* 只写 xlink:href：它和 href 写两份等于把整张图在文件里存两遍（300KB 就变 600KB），
         而 xlink 在浏览器 / Office / Illustrator 里都认 —— 根节点已声明该命名空间。 */
      s += '<image x="' + svgNum(tb.x) + '" y="' + svgNum(tb.y) + '" width="' + svgNum(tb.w) +
           '" height="' + svgNum(tb.h) + '" preserveAspectRatio="xMidYMid meet" xlink:href="' + src + '"/>\n';
      s += '<rect x="' + svgNum(tb.x) + '" y="' + svgNum(tb.y) + '" width="' + svgNum(tb.w) +
           '" height="' + svgNum(tb.h) + '" rx="6" fill="none" stroke="#d7dee9" stroke-width="1"/>\n';
    }
    const fs = pngFontSize(n.depth), fw = pngFontWeight(n.depth, n.children.length > 0);
    const hasImg = !!n.img, maxW = w - (n.sum ? 40 : 28), maxLines = nodeMaxLines(n);
    const nRuns = textRunsOf(n, 'text', 'node');
    const plainLines = svgWrap(n.text, fs, fw, maxW, maxLines);
    const lines = tsFlow(nRuns, maxW, maxLines, (ch, st) => estCharW(ch) * tsFontSize(st, fs), plainLines);
    const lh = fs * 1.35;
    const ty = hasImg
      ? (n.y + oy - h / 2 + IMG_PAD_Y + IMG_THUMB_H + IMG_GAP + lh / 2 + fs * 0.35)
      : (n.y + oy - (lines.length - 1) * lh / 2 + fs * 0.35);
    const fill = n.depth === 0 ? '#ffffff' : (n.done === true ? '#8a94a6' : '#1f2328');
    s += '<text x="' + svgNum(tx) + '" y="' + svgNum(ty) + '" font-family="' + xmlEsc(ff) +
         '" font-size="' + fs + '" font-weight="' + fw + '" fill="' + fill + '"' +
         /* N2：SVG 自带 text-decoration，比画线更准（跟着字形走，不会长短不一） */
         (n.done === true ? ' text-decoration="line-through"' : '') + '>' +
         tsSvgLines(lines, tx, lh, fs, fw, fill);
    s += '</text>\n';
    /* C2：有备注的节点右上角打编号角标（N3：有链接时往左让 23px，与 PNG / 屏幕一致） */
    if(n.note){
      const ni = noteIdx.get(n) || 0, cx = x + w - (linkOf(n) ? 23 : 0), cy = y - 2;
      s += '<circle cx="' + svgNum(cx) + '" cy="' + svgNum(cy) + '" r="8.6" fill="' + col +
           '" stroke="#ffffff" stroke-width="1.8"/>\n' +
           '<text x="' + svgNum(cx) + '" y="' + svgNum(cy + 4) + '" text-anchor="middle" font-family="' + xmlEsc(ff) +
           '" font-size="11" font-weight="700" fill="#ffffff">' + ni + '</text>\n';
    }
    /* N5：语义图标画在左上角（备注编号在右上角），与屏幕 / PNG 保持一致 */
    const mkv = (markOf(n) || {}).ic;
    if(mkv){
      const bx = x - 8, by = y - 8;
      s += '<rect x="' + svgNum(bx) + '" y="' + svgNum(by) + '" width="19" height="19" rx="5" fill="#ffffff" stroke="' +
           pngNodeBd(n) + '" stroke-width="1.2"/>\n' +
           '<text x="' + svgNum(bx + 9.5) + '" y="' + svgNum(by + 13.5) + '" text-anchor="middle" font-family="' +
           xmlEsc(ff) + '" font-size="11">' + mkv + '</text>\n';
    }
    /* N2：完成态对勾徽标在右下角（与屏幕 / PNG 同一个位置、同一支绿） */
    if(n.done === true){
      const cx = x + w, cy = y + h;
      s += '<circle cx="' + svgNum(cx) + '" cy="' + svgNum(cy) + '" r="8.6" fill="#2ea44f" stroke="#ffffff" stroke-width="1.8"/>\n' +
           '<path d="M' + svgNum(cx - 3.7) + ',' + svgNum(cy + 0.1) +
           ' L' + svgNum(cx - 1.0) + ',' + svgNum(cy + 2.9) +
           ' L' + svgNum(cx + 3.9) + ',' + svgNum(cy - 2.6) +
           '" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>\n';
    }
    /* N3：链接角标（右上角，与 PNG 用同一份 linkArcs 几何） */
    if(linkOf(n)){
      const bx = x + w - 8, by = y - 8;
      s += '<rect x="' + svgNum(bx) + '" y="' + svgNum(by) + '" width="17" height="17" rx="5" fill="#2f6fed"/>\n';
      linkArcs(bx, by).forEach(a => {
        s += '<path d="M' + svgNum(a.sx) + ',' + svgNum(a.sy) + ' A' + a.r + ',' + a.r + ' 0 1 1 ' +
             svgNum(a.ex) + ',' + svgNum(a.ey) +
             '" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round"/>\n';
      });
    }
  });
  s += '</g>\n';
  /* C2：备注清单 */
  if(legendH){
    const lx = pad, ly0 = (b.maxY - b.minY) + pad * 2 + 6;
    s += '<g font-family="' + xmlEsc(ff) + '">\n' +
         '<text x="' + svgNum(lx) + '" y="' + svgNum(ly0 + 10) + '" font-size="12" font-weight="700" fill="#8a94a6">备注</text>\n';
    visNotes.forEach((n, i) => {
      const y = ly0 + 34 + i * 19;
      const raw = notePath(n) + '：' + String(n.note).replace(/\s*\n\s*/g, '　');
      const line = estWrap(raw, 12.5, W - pad * 2 - 26, 1)[0] || raw;
      s += '<text x="' + svgNum(lx) + '" y="' + svgNum(y) + '" font-size="12.5" font-weight="700" fill="#2f6fed">' + (i + 1) + '.</text>\n' +
           '<text x="' + svgNum(lx + 22) + '" y="' + svgNum(y) + '" font-size="12.5" fill="#44546a">' + xmlEsc(line) + '</text>\n';
    });
    s += '</g>\n';
  }
  s += '</svg>\n';
  return s;
}
async function exportSvg(){
  if(editing) commitEdit();
  const name = suggestName() + '.svg';
  const accept = { description: 'SVG 矢量图', accept: { 'image/svg+xml': ['.svg'] } };
  const pre = await savePick(name, 'image/svg+xml', accept);
  if(pre === 'cancel') return;
  await imgPrepareExport(flat);              // v50：SVG 里内联的是原图，不再是 320px 轻量副本
  const svg = buildSvg();
  const r = await saveOut(name, svg, 'image/svg+xml;charset=utf-8', accept, pre);
  if(r === 'cancel') return;
  toast(r === 'fs'
    ? tr('已保存 SVG 矢量图（放大不模糊，可直接插入 Word / PPT / 网页）')
    : tr('已导出 SVG 矢量图') + (r === 'download'
        ? tr('（若系统说被 Internet 安全设置阻止：右键文件 → 属性 → 勾「解除锁定」）') : ''));
}
/* ====== SVG 矢量导出 END ====== */
