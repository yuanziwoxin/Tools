/* ====== 导出工具：ZIP / Office / XMind BEGIN ====== */
const CRC_TABLE = (function(){
  const t = new Uint32Array(256);
  for(let i = 0; i < 256; i++){
    let c = i;
    for(let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();
function crc32(u8){
  let c = 0xFFFFFFFF;
  for(let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function utf8Bytes(s){ return new TextEncoder().encode(s); }
function concatBytes(list){
  let n = 0; list.forEach(b => n += b.length);
  const out = new Uint8Array(n); let p = 0;
  list.forEach(b => { out.set(b, p); p += b.length; });
  return out;
}
/* 仅用 store（不压缩）模式打包 —— docx / xlsx / xmind 都是 zip 容器，Word 与 Excel 能正常读取 */
function zipStore(files){
  const entries = files.map(f => ({ name: f.name, data: (typeof f.data === 'string') ? utf8Bytes(f.data) : f.data }));
  const now = new Date();
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF;
  const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;
  const parts = [], central = [];
  let offset = 0;
  entries.forEach(e => {
    const nb = utf8Bytes(e.name), crc = crc32(e.data), size = e.data.length;
    const lh = new Uint8Array(30 + nb.length), dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 0x0800, true);
    dv.setUint16(8, 0, true); dv.setUint16(10, dosTime, true); dv.setUint16(12, dosDate, true);
    dv.setUint32(14, crc, true); dv.setUint32(18, size, true); dv.setUint32(22, size, true);
    dv.setUint16(26, nb.length, true); dv.setUint16(28, 0, true);
    lh.set(nb, 30);
    parts.push(lh, e.data);

    const ch = new Uint8Array(46 + nb.length), cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true); cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, size, true); cv.setUint32(24, size, true);
    cv.setUint16(28, nb.length, true); cv.setUint32(42, offset, true);
    ch.set(nb, 46);
    central.push(ch);
    offset += lh.length + size;
  });
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  return concatBytes(parts.concat(central, [end]));
}
function xmlEsc(s){
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
}
/* 深度优先展开成带编号与路径的行 */
function outlineRows(tree){
  const rows = [];
  (function w(node, depth, nums, names){
    node.children.forEach((c, i) => {
      const num = nums.concat(i + 1), nm = names.concat(c.text);
      /* N2：把完成态与「下级完成度」一并算好 —— Word / Excel 两个导出都从这里取，
         不各自再走一遍树（口径只有一份，改起来也只改这里）。 */
      const ds = doneStat(c);
      rows.push({ depth: depth + 1, num: num.join('.'), text: c.text, parent: node.text || '', path: nm.join(' / '),
                  note: c.note || '', done: c.done === true, subDone: ds.done, subTotal: ds.total,
                  link: linkOf(c), st: tsWhole(c, 'text', 'node'),
                  runs: tsStyledRuns(c, 'text', 'node') });                                 // N3 + v56 + v57
      w(c, depth + 1, num, nm);
    });
  })(tree, 0, [], tree.text ? [tree.text] : []);
  return rows;
}
function colName(i){ return String.fromCharCode(65 + (i % 26)); }

/* ---- Word：每一层一个带编号的标题段落 ---- */
/* 导出用的字体随「字体」下拉走：[西文, 东亚]
   说明：Office 端不能写 CSS 字体栈，只能给 latin + eastAsia 各一个名字，
   所以这里按当前方案取最匹配的那一个 —— 屏幕上是什么观感，文档里就是什么观感。 */
const EXPORT_FONTS = {
  clear: ['Segoe UI',        'Microsoft YaHei'],
  yahei: ['Microsoft YaHei', 'Microsoft YaHei'],
  deng:  ['DengXian',        'DengXian'],
  hei:   ['SimHei',          'SimHei'],
  song:  ['Times New Roman', 'SimSun'],
  sys:   ['Segoe UI',        'Microsoft YaHei']
};
function exportFonts(){ return EXPORT_FONTS[fontKey] || EXPORT_FONTS.clear; }
function docxRFonts(){
  const f = exportFonts();
  return '<w:rFonts w:ascii="' + f[0] + '" w:hAnsi="' + f[0] + '" w:eastAsia="' + f[1] + '" w:cs="' + f[0] + '"/>';
}
/* C2：备注段落 —— 比节点正文缩进一级、小一号、灰斜体；备注里的换行拆成 <w:br/> */
function docxNotePara(note, ind, RF){
  const rpr = RF + '<w:i/><w:color w:val="6B7789"/><w:sz w:val="20"/><w:szCs w:val="20"/>';
  const runs = String(note).replace(/\r/g, '').split('\n').map((ln, i) =>
    (i ? '<w:r><w:rPr>' + rpr + '</w:rPr><w:br/></w:r>' : '') +
    '<w:r><w:rPr>' + rpr + '</w:rPr><w:t xml:space="preserve">' + (i ? '' : '备注：') + xmlEsc(ln) + '</w:t></w:r>'
  ).join('');
  return '<w:p><w:pPr><w:ind w:left="' + ind + '"/><w:spacing w:before="0" w:after="80"/></w:pPr>' + runs + '</w:p>';
}
function docxParts(tree){
  const RF = docxRFonts();
  /* N3：Word 的外部超链接必须在 document.xml.rels 里登记一条 External 关系，
     正文里再拿 r:id 引用它 —— 直接把网址写进 <w:t> 只会得到一串不能点的蓝字。
     同一个地址只登记一次（rId 复用），几十个节点都指向同一个网址时不会撑出一长串关系。 */
  const hrefs = [], ridOf = new Map();
  const ridFor = u => {
    if(!u) return '';
    if(ridOf.has(u)) return ridOf.get(u);
    const id = 'rId' + (100 + hrefs.length);
    ridOf.set(u, id); hrefs.push(u);
    return id;
  };
  /* 把一段 run 包成超链接（没有链接就原样返回）—— 标题与节点行走同一条路 */
  const asLink = (runsXml, id) => id
    ? '<w:hyperlink r:id="' + id + '" w:history="1">' + runsXml + '</w:hyperlink>'
    : runsXml;
  /* 链接跑在文字外面，所以 run 属性里给 Word 那套「蓝字 + 下划线」的超链接观感 */
  const linkRPr = color => '<w:color w:val="' + color + '"/><w:u w:val="single"/>';
  const rootHref = (linkKind(tree.link) === 'url') ? linkHref(tree.link) : '';
  const rootRid  = ridFor(rootHref);
  const rootRpr = tsDocxRPr(tsWhole(tree, 'text', 'node'),
                            RF + '<w:b/>' + (rootRid ? linkRPr('0563C1') : ''), 40) ||
    (RF + '<w:b/><w:sz w:val="40"/><w:szCs w:val="40"/>' + (rootRid ? linkRPr('0563C1') : ''));
  let body = '<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="120" w:after="240"/></w:pPr>' +
    asLink('<w:r><w:rPr>' + rootRpr + '</w:rPr>' +
           '<w:t xml:space="preserve">' + xmlEsc(tree.text) + '</w:t></w:r>', rootRid) + '</w:p>';
  /* N3：根节点挂的是本机路径 —— 写一行灰字附注（Word 打不开 file:// 的外部关系） */
  if(!rootHref && linkOut(tree)) body += docxLinkPara(linkOut(tree), 0, RF);
  /* N2：整张图的完成度摘要（一个勾都没有就不写，免得空文档多一行 0/N） */
  const dsum = doneAll(tree);
  if(dsum.done){
    body += '<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="240"/></w:pPr>' +
      '<w:r><w:rPr>' + RF + '<w:color w:val="1D7A38"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr>' +
      '<w:t xml:space="preserve">已完成 ' + dsum.done + ' / ' + dsum.total + '（' +
      Math.round(dsum.done / dsum.total * 100) + '%）</w:t></w:r></w:p>';
  }
  outlineRows(tree).forEach(r => {
    const ind = Math.min(9, r.depth - 1) * 360;
    const sz  = r.depth === 1 ? 30 : (r.depth === 2 ? 26 : 23);
    const bold = r.depth <= 3 ? '<w:b/>' : '';
    /* N2：完成的节点 —— ☑ 前缀 + 删除线 + 灰字（Word 的 w:strike 是真删除线，不是画条线） */
    const decor = r.done ? '<w:strike/><w:color w:val="8A94A6"/>' : '';
    const href = (linkKind(r.link) === 'url') ? linkHref(r.link) : '';
    const rid  = ridFor(href);
    const rprBase = RF + bold + decor + (rid ? linkRPr('0563C1') : '');
    const rpr0 = tsDocxRPr(r.st, rprBase, sz) ||
                 (rprBase + '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/>');
    /* v57 P2：行内片段拆成多个 <w:r>；前缀（编号 / 打勾）走基础 rPr，不属于用户文字。
       无样式时仍是单个 run，拼出来的 XML 与 P1 之前逐字节一致。 */
    const rows = r.runs || null;
    const prefix = (r.done ? '☑ ' : '') + r.num + '. ';
    let runsXml = rows
      ? '<w:r><w:rPr>' + rpr0 + '</w:rPr><w:t xml:space="preserve">' + xmlEsc(prefix) + '</w:t></w:r>' +
        rows.map(x => '<w:r><w:rPr>' +
          (tsDocxRPr(tsNorm(x.st), rprBase, sz) || rpr0) + '</w:rPr>' +
          '<w:t xml:space="preserve">' + xmlEsc(x.t) + '</w:t></w:r>').join('')
      : '<w:r><w:rPr>' + rpr0 + '</w:rPr>' +
        '<w:t xml:space="preserve">' + xmlEsc(prefix + r.text) + '</w:t></w:r>';
    body += '<w:p><w:pPr><w:ind w:left="' + ind + '"/><w:spacing w:before="60" w:after="60"/></w:pPr>' +
      asLink(runsXml, rid) + '</w:p>';
    if(r.note) body += docxNotePara(r.note, ind + 360, RF);
    if(!href && linkOut(r)) body += docxLinkPara(linkOut(r), ind + 360, RF);
  });
  body += '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="851" w:footer="992" w:gutter="0"/></w:sectPr>';
  const doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>' + body + '</w:body></w:document>';
  const ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '</Types>';
  const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>';
  /* 只有真有链接才写这个文件 —— 没有链接的文档保持原来的三件套，一个字节都不多 */
  let docRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
  hrefs.forEach((u, i) => {
    docRels += '<Relationship Id="rId' + (100 + i) +
      '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="' +
      xmlEsc(u) + '" TargetMode="External"/>';
  });
  docRels += '</Relationships>';
  const out = [{name:'[Content_Types].xml', data:ct}, {name:'_rels/.rels', data:rels}, {name:'word/document.xml', data:doc}];
  if(hrefs.length) out.push({name:'word/_rels/document.xml.rels', data:docRels});
  return out;
}
/* N3：本机路径在 Word 里的落点 —— 一行灰字附注，和备注同一套缩进与字号 */
function docxLinkPara(link, ind, RF){
  const rpr = RF + '<w:color w:val="6B7789"/><w:sz w:val="20"/><w:szCs w:val="20"/>';
  return '<w:p><w:pPr><w:ind w:left="' + ind + '"/><w:spacing w:before="0" w:after="80"/></w:pPr>' +
    '<w:r><w:rPr>' + rpr + '</w:rPr><w:t xml:space="preserve">🔗 ' + xmlEsc(link) + '</w:t></w:r></w:p>';
}

/* ---- Excel：一行一个节点 ---- */
function xlsxParts(tree){
  /* N2：「状态」列给每一行明确写已完成 / 未完成（方便在 Excel 里直接筛选），
     「进度」列只对分支有意义 —— 分支写出 `已完成数/下级数（百分比）`，叶子留空。 */
  /* N3：「链接」列照着 N2 那两列的克制程度来 —— 只把地址写进单元格，不去做真超链接。
     Excel 的超链接要在 sheetN.xml.rels 里另起一套 External 关系，一旦写错整份文件就打不开；
     而这一列的价值（一眼看到这个节点指向哪、能筛选、能复制）文本已经全给了。 */
  const head = ['层级', '编号', '节点', '父节点', '完整路径', '备注', '状态', '进度', '链接'];
  const data = outlineRows(tree).map(r => [
    r.depth, r.num, r.text, r.parent, r.path, r.note,
    r.done ? '已完成' : '未完成',
    r.subTotal ? (r.subDone + '/' + r.subTotal + '（' + Math.round(r.subDone / r.subTotal * 100) + '%）') : '',
    r.link || ''
  ]);
  let sheet = '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    '<cols><col min="1" max="1" width="6" customWidth="1"/><col min="2" max="2" width="9" customWidth="1"/>' +
    '<col min="3" max="3" width="46" customWidth="1"/><col min="4" max="4" width="30" customWidth="1"/>' +
    '<col min="5" max="5" width="62" customWidth="1"/><col min="6" max="6" width="52" customWidth="1"/>' +
    '<col min="7" max="7" width="10" customWidth="1"/><col min="8" max="8" width="18" customWidth="1"/>' +
    '<col min="9" max="9" width="46" customWidth="1"/></cols><sheetData>';
  [head].concat(data).forEach((row, ri) => {
    sheet += '<row r="' + (ri + 1) + '">';
    row.forEach((cell, ci) => {
      const ref = colName(ci) + (ri + 1);
      if(ri > 0 && ci === 0) sheet += '<c r="' + ref + '"><v>' + Number(cell) + '</v></c>';
      else sheet += '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xmlEsc(cell) + '</t></is></c>';
    });
    sheet += '</row>';
  });
  sheet += '</sheetData></worksheet>';
  const ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '</Types>';
  const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';
  const wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets><sheet name="思维导图" sheetId="1" r:id="rId1"/></sheets></workbook>';
  const wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '</Relationships>';
  return [
    {name:'[Content_Types].xml', data:ct},
    {name:'_rels/.rels', data:rels},
    {name:'xl/workbook.xml', data:wb},
    {name:'xl/_rels/workbook.xml.rels', data:wbRels},
    {name:'xl/worksheets/sheet1.xml', data:sheet}
  ];
}

