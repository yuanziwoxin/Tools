/* ====== PPT 导出 BEGIN ====== */
/* 手搓最小可用的 presentationml 包：
   presentation → slideMaster → slideLayout → slips；主题只要 clrScheme / fontScheme / fmtScheme 三件套。 */
const PPT_NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
               'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
               'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const PPT_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';

function pptShapeTree(inner){
  return '<p:cSld><p:spTree>' +
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
    '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
    inner +
    '</p:spTree></p:cSld>';
}
function pptShape(id, name, x, y, cx, cy, txBody){
  return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + name + '"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>' +
    '<p:spPr><a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>' +
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr>' +
    txBody + '</p:sp>';
}
/* paras: [{text, lvl, sz, b, color}] */
function pptTextBody(paras){
  let x = '<p:txBody><a:bodyPr wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720"><a:noAutofit/></a:bodyPr><a:lstStyle/>';
  (paras || []).forEach(p => {
    const lvl = Math.max(0, Math.min(4, p.lvl | 0));
    const bu = lvl === 0 ? '<a:buNone/>'
      : '<a:buFont typeface="Arial" pitchFamily="34" charset="0"/><a:buChar char="•"/>';
    x += '<a:p><a:pPr lvl="' + lvl + '" marL="' + (lvl * 342900 + 171450) + '" indent="-171450">' + bu + '</a:pPr>';
    if(p.runs){
      /* v56：有样式时按片段拆成多个 <a:r>，P2 的行内片段不用再改这里 */
      p.runs.forEach(r => {
        x += '<a:r>' + tsPptRPr(r.st, p) + '<a:t>' + xmlEsc(r.t) + '</a:t></a:r>';
      });
    }else{
      x += '<a:r><a:rPr lang="zh-CN" altLang="en-US" sz="' + (p.sz || 1800) + '" b="' + (p.b ? 1 : 0) + '" dirty="0">' +
           '<a:solidFill><a:srgbClr val="' + (p.color || '1F2328') + '"/></a:solidFill></a:rPr>' +
           '<a:t>' + xmlEsc(p.text) + '</a:t></a:r>';
    }
    x += '</a:p>';
  });
  return x + '</p:txBody>';
}
function pptSlideXml(titleParas, bodyParas){
  const t = pptShape(2, 'Title 1', 685800, 502920, 10820400, 1143000, pptTextBody(titleParas));
  const b = pptShape(3, 'Content 2', 685800, 1825620, 10820400, 4572000, pptTextBody(bodyParas));
  return PPT_XML + '<p:sld ' + PPT_NS + '>' + pptShapeTree(t + b) +
         '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
}
function pptTheme(){
  const __f = exportFonts();   /* PPT 主题字体跟随「字体」下拉 */
  return PPT_XML + '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="MindMap">' +
    '<a:themeElements>' +
      '<a:clrScheme name="MindMap">' +
        '<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>' +
        '<a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>' +
        '<a:dk2><a:srgbClr val="44546A"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2>' +
        '<a:accent1><a:srgbClr val="2F6FED"/></a:accent1><a:accent2><a:srgbClr val="0F9D8F"/></a:accent2>' +
        '<a:accent3><a:srgbClr val="E0651B"/></a:accent3><a:accent4><a:srgbClr val="8A4FD8"/></a:accent4>' +
        '<a:accent5><a:srgbClr val="D6336C"/></a:accent5><a:accent6><a:srgbClr val="5C940D"/></a:accent6>' +
        '<a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink>' +
      '</a:clrScheme>' +
      '<a:fontScheme name="MindMap">' +
        '<a:majorFont><a:latin typeface="' + __f[0] + '" panose="020F0502020204030204"/><a:ea typeface="' + __f[1] + '"/><a:cs typeface=""/></a:majorFont>' +
        '<a:minorFont><a:latin typeface="' + __f[0] + '" panose="020F0502020204030204"/><a:ea typeface="' + __f[1] + '"/><a:cs typeface=""/></a:minorFont>' +
      '</a:fontScheme>' +
      '<a:fmtScheme name="MindMap">' +
        '<a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>' +
        '<a:lnStyleLst>' +
          '<a:ln w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>' +
          '<a:ln w="12700" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>' +
          '<a:ln w="19050" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>' +
        '</a:lnStyleLst>' +
        '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>' +
        '<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>' +
      '</a:fmtScheme>' +
    '</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';
}

/* ====== 一张幻灯片放下整张导图（矢量图形版） ====== */
const EMU_PX    = 9525;                 // 1px(96dpi) = 9525 EMU
const SLIDE_W   = 12192000, SLIDE_H = 6858000;
const PPT_MARGIN = 457200;              // 幻灯片四周留白 0.5 英寸
/* 各主题的主色（与 CSS 里的 --accent 对应，PPT 里只能写 6 位 hex） */
const ACCENT_HEX = {
  light:'#2f6fed', minimal:'#111418', mint:'#12a37a', sepia:'#b8792f',
  business:'#1b3a63', ink:'#8c3b2e', graphite:'#3f4650', dark:'#5b8cff', midnight:'#4f9dea'
};
/* 文字按字符宽度估算折行（CJK 记 1 个字宽，西文 0.55），不依赖 canvas 测量 */
function estCharW(ch){
  return /[\u1100-\u11FF\u2E80-\uA4CF\uA960-\uA97F\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]/.test(ch) ? 1 : 0.55;
}
function estWrap(text, fs, maxW, maxLines){
  const lines = []; let cur = '', cw = 0;
  for(const ch of String(text)){
    const w = estCharW(ch) * fs;
    if(cur && cw + w > maxW){ lines.push(cur); cur = ch; cw = w; }
    else { cur += ch; cw += w; }
  }
  if(cur) lines.push(cur);
  if(lines.length > maxLines){
    const keep = lines.slice(0, maxLines);
    keep[maxLines - 1] = keep[maxLines - 1].replace(/.$/, '') + '…';
    return keep;
  }
  return lines;
}
/* 一条自定义几何路径：把某个父节点到它所有子节点的贝塞尔曲线画在一起 */
function pptEdgeShape(id, d, color, w){
  return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="Edge ' + id + '"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>' +
    '<p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + SLIDE_W + '" cy="' + SLIDE_H + '"/></a:xfrm>' +
    '<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="0" b="0"/>' +
    '<a:pathLst><a:path w="' + SLIDE_W + '" h="' + SLIDE_H + '">' + d + '</a:path></a:pathLst></a:custGeom>' +
    '<a:noFill/><a:ln w="' + w + '"><a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill></a:ln>' +
    '</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="zh-CN"/></a:p></p:txBody></p:sp>';
}
function pptNodeShape(id, x, y, cx, cy, fill, line, lw, txBody){
  return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="Node ' + id + '"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>' +
    '<p:spPr><a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>' +
    '<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 8000"/></a:avLst></a:prstGeom>' +
    '<a:solidFill><a:srgbClr val="' + fill + '"/></a:solidFill>' +
    '<a:ln w="' + lw + '"><a:solidFill><a:srgbClr val="' + line + '"/></a:solidFill></a:ln>' +
    '</p:spPr>' + txBody + '</p:sp>';
}
/* lines: 已折好行的文本 */
function pptNodeText(lines, sz, bold, color, ins, noteLines){
  let x = '<p:txBody><a:bodyPr wrap="square" lIns="' + ins + '" tIns="' + ins + '" rIns="' + ins + '" bIns="' + ins +
          '" anchor="ctr"><a:noAutofit/></a:bodyPr><a:lstStyle/>';
  lines.forEach(l => {
    x += '<a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="zh-CN" altLang="en-US" sz="' + sz + '" b="' + (bold ? 1 : 0) + '" dirty="0">' +
         '<a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill></a:rPr>' +
         '<a:t>' + xmlEsc(l) + '</a:t></a:r></a:p>';
  });
  /* C2：备注在节点形状里再画一行更小的字。字号同样受 1pt 下限约束，
     而且单行截断 —— 整图缩到一页时，别让备注把形状撑破。 */
  (noteLines || []).forEach(l => {
    x += '<a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="zh-CN" altLang="en-US" sz="' + Math.max(100, Math.round(sz * 0.78)) +
         '" b="0" i="1" dirty="0"><a:solidFill><a:srgbClr val="' + (color === 'FFFFFF' ? 'DCE6F7' : '6B7789') +
         '"/></a:solidFill></a:rPr><a:t>' + xmlEsc(l) + '</a:t></a:r></a:p>';
  });
  return x + '</p:txBody>';
}
/* 先用当前布局量一下：压成一页后缩放系数 k 是多少、13px 的字会变成几 pt。
   （OOXML 字号下限是 1pt = sz 100，再小的字 PowerPoint 不认，画出来也只是黑点） */
const PPT_MIN_SZ = 100;    // 1pt：OOXML 字号下限，再小 PowerPoint 不认
const PPT_GOOD_SZ = 200;   // 2pt：这个大小在正常视图下才勉强看得清
function pptMeasure(){
  if(!flat || !flat.length) render();
  if(!flat.length) return { k: 1, sz: 9999, count: 0, bw: 1, bh: 1 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  flat.forEach(n => {
    if(n.x < minX) minX = n.x;
    if(n.x + (n.w || NODE_W) > maxX) maxX = n.x + (n.w || NODE_W);
    if(n.y - n.h / 2 < minY) minY = n.y - n.h / 2;
    if(n.y + n.h / 2 > maxY) maxY = n.y + n.h / 2;
  });
  const bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY);
  const uW = SLIDE_W - PPT_MARGIN * 2, uH = SLIDE_H - PPT_MARGIN * 2;
  let k = Math.min(uW / (bw * EMU_PX), uH / (bh * EMU_PX));
  k = Math.max(0.02, Math.min(k, 2));
  return { k, sz: 13 * k * 75, count: flat.length, bw, bh };
}
/* 找到「文字还能看清」的最深层级：优先挑字号 ≥2pt 的，实在没有再退到 ≥1pt。
   返回 { depth, count, sz, good } */
function pptProbeTrim(){
  const saved = viewDepth;
  let out = null;
  for(const target of [PPT_GOOD_SZ, PPT_MIN_SZ]){
    for(let d = maxDepthOf(root, 0) || 1; d >= 1; d--){
      viewDepth = d; render();
      const m = pptMeasure();
      if(m.sz >= target){ out = { depth: d, count: m.count, sz: m.sz, good: target === PPT_GOOD_SZ }; break; }
    }
    if(out) break;
  }
  viewDepth = saved; render();
  return out;
}
/* 生成「整张导图 → 一页幻灯片」。用的是当前屏幕上可见的节点（与 PNG / PDF 一致） */
let pptTextHidden = false;
let pptTrimDepth = 0;          // >0：本次导出只画到第 N 层
let pptStructureOnly = false;  // true：本次导出画全部节点但不带文字
let pptDrawn = 0;              // 本次实际画进幻灯片的节点数
function pptMapSlideXml(){
  pptTextHidden = false;
  const savedDepth = viewDepth;
  if(pptTrimDepth > 0){ viewDepth = pptTrimDepth; render(); }
  let xml;
  try{ xml = pptMapSlideBuild(); }
  finally{
    if(viewDepth !== savedDepth){ viewDepth = savedDepth; render(); }   // 还原屏幕上的样子
  }
  return xml;
}
function pptMapSlideBuild(){
  if(!flat || !flat.length) render();
  pptDrawn = flat.length;
  if(!flat.length) return pptSlideXml([{ text: (root && root.text) || '思维导图', lvl: 0, sz: 3200, b: 1,
    runs: root ? tsStyledRuns(root, 'text', 'node') : null }], []);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  flat.forEach(n => {
    if(n.x < minX) minX = n.x;
    if(n.x + (n.w || NODE_W) > maxX) maxX = n.x + (n.w || NODE_W);
    if(n.y - n.h / 2 < minY) minY = n.y - n.h / 2;
    if(n.y + n.h / 2 > maxY) maxY = n.y + n.h / 2;
  });
  const bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY);
  const uW = SLIDE_W - PPT_MARGIN * 2, uH = SLIDE_H - PPT_MARGIN * 2;
  let k = Math.min(uW / (bw * EMU_PX), uH / (bh * EMU_PX));
  k = Math.max(0.02, Math.min(k, 2));
  const offX = Math.round((SLIDE_W - bw * k * EMU_PX) / 2 - minX * k * EMU_PX);
  const offY = Math.round((SLIDE_H - bh * k * EMU_PX) / 2 - minY * k * EMU_PX);
  const X = px => Math.round(px * k * EMU_PX) + offX;
  const Y = px => Math.round(px * k * EMU_PX) + offY;
  const SZ = px => px * k * 75;                                 // px → sz(1/100 pt)，不设下限见下
  const LW = Math.max(9525, Math.round(1.6 * k * EMU_PX));
  const INS = Math.max(9144, Math.round(7 * k * EMU_PX));
  const ACC = hexOf(ACCENT_HEX[theme] || '#2f6fed');

  let shapes = '', id = 10;
  /* 先画连线，压在节点下面（被层级限制 / 搜索筛选截断的节点不画，否则会连到看不见的旧坐标上） */
  flat.forEach(n => {
    if(n.collapsed || n.__cut || n.__fcut || !n.children.length) return;
    let d = '';
    n.children.forEach(c => {
      const g = edgeGeom(n, c);                  // C3：端点随布局换边（父右中→子左中 / 父下中→子上中）
      d += '<a:moveTo><a:pt x="' + X(g.x1) + '" y="' + Y(g.y1) + '"/></a:moveTo>' +
           '<a:cubicBezTo><a:pt x="' + X(g.m1x) + '" y="' + Y(g.m1y) + '"/><a:pt x="' + X(g.m2x) + '" y="' + Y(g.m2y) + '"/>' +
           '<a:pt x="' + X(g.x2) + '" y="' + Y(g.y2) + '"/></a:cubicBezTo>';
    });
    shapes += pptEdgeShape(id++, d, hexOf(n.depth === 0 ? '#9db4e8' : (hlColorOf(n) || branchColor(n))), LW);
  });
  /* 再画节点。整图缩到一页时，字号会等比变小；一旦小到连 1pt 都不到，
     与其把字强行抬到 1pt 撑得满屏溢出，不如干脆不画文字 —— 保留纯色块的结构缩略图更干净。 */
  pptTextHidden = false;
  flat.forEach(n => {
    const hl = hlColorOf(n);                       // 高亮过的分支在 PPT 里也要看得出来
    const c = hl || branchColor(n);
    const fs = (n.depth === 0) ? 15 : (n.children.length ? 13.5 : 13);
    const raw = SZ(fs);
    const show = !pptStructureOnly && raw >= PPT_MIN_SZ;   // 不足 1pt 的字画出来只是黑点
    if(!show) pptTextHidden = true;
    const nw = n.w || NODE_W;
    /* N2：完成的节点在文字前加 ✅（和 N5 的语义图标同一位置、同一套做法）
       N3：链接再加一个 🔗 —— 整图缩到一页时画角标毫无意义，能留下的只有文字前缀。 */
    const lines = show ? estWrap((n.done === true ? '✅ ' : '') + ((markOf(n) || {}).ic ? (markOf(n).ic + ' ') : '') +
                                 (linkOf(n) ? '🔗 ' : '') + n.text, fs, nw - 34, nodeMaxLines(n)) : [];
    /* C2：只有真的在画文字时才带上备注（纯结构色块图里塞备注没意义，还会溢出形状） */
    const noteLines = (show && n.note) ? estWrap('备注：' + String(n.note).replace(/\s*\n\s*/g, '　'), fs * 0.8, nw - 34, 2) : null;
    let fill = 'FFFFFF', line = hexOf(mix(c, '#ffffff', .45)), font = '1F2328', bold = 0;
    if(n.depth === 0){ fill = ACC; line = ACC; font = 'FFFFFF'; bold = 1; }
    else if(n.depth === 1 || hl){ fill = hexOf(mix(c, '#ffffff', .90)); line = hexOf(c); bold = 1; }
    shapes += pptNodeShape(id++,
      X(n.x), Y(n.y - n.h / 2), Math.max(1, Math.round(nw * k * EMU_PX)), Math.max(1, Math.round(n.h * k * EMU_PX)),
      fill, line, LW,
      pptNodeText(lines, Math.max(100, Math.round(raw)), bold, font, INS, noteLines));
  });
  return PPT_XML + '<p:sld ' + PPT_NS + '>' + pptShapeTree(shapes) +
         '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
}
function pptMapSlides(){ return [{ file: 'slide1.xml', xml: pptMapSlideXml() }]; }

/* 文字版：封面 + 每个一级分支一页（其下多缩进层级） */
function pptOutlineSlides(tree){
  const slides = [];
  const topCount = tree.children.length;
  /* C2：备注在幻灯片正文里统一用这个小一号的灰行 */
  const notePara = (s, lvl) => ({
    text: '备注：' + String(s).replace(/\s*\n\s*/g, '　'),
    lvl: Math.min(4, lvl), b: 0, sz: 1150, color: '8A94A6'
  });
  /* N3：链接行与备注行同一套观感（小一号、灰字）。
     这里**不用 <a:hlink>**：slide 的关系文件在 pptxParts 里生成、rId 要在两个函数间来回对，
     为了「能点」把 rId 对错的风险引进来不划算 —— 地址原样印出来，抄走 / 粘走都能用。 */
  const linkPara = (s, lvl) => ({
    text: '🔗 ' + String(s).replace(/\s*\n\s*/g, '　'),
    lvl: Math.min(4, lvl), b: 0, sz: 1150, color: '2F6FED'
  });
  const coverBody = [{ text: '共 ' + totalNodes(tree) + ' 个节点 · ' + topCount + ' 个一级分支', lvl: 0, sz: 1800, color: '5A6472' }];
  /* N2：封面就把完成度报出来（一个勾都没有就不写，免得每份 PPT 都多一行 0/N） */
  const dsum = doneAll(tree);
  if(dsum.done){
    coverBody.push({ text: '已完成 ' + dsum.done + ' / ' + dsum.total + '（' +
                           Math.round(dsum.done / dsum.total * 100) + '%）',
                     lvl: 0, sz: 1600, color: '1D7A38' });
  }
  if(tree.note) coverBody.push(notePara(tree.note, 0));   // 中心主题自己的备注
  if(linkOut(tree)) coverBody.push(linkPara(linkOut(tree), 0));   // N3：中心主题自己的链接
  slides.push({
    file: 'slide1.xml',
    xml: pptSlideXml(
      [{ text: tree.text || '思维导图', lvl: 0, sz: 4000, b: 1, color: '1F2328',
         runs: tsStyledRuns(tree, 'text', 'node') }],
      coverBody
    )
  });
  if(!topCount) return slides;
  tree.children.forEach((br, i) => {
    const body = [];
    /* 一级分支的标题在 slide 标题上，它自己的备注得单独放进正文第一行，否则会丢 */
    if(br.note) body.push(notePara(br.note, 0));
    if(linkOut(br)) body.push(linkPara(linkOut(br), 0));     // N3
    /* N2：这一页的完成度先报一句 */
    const bds = doneStat(br);
    if(bds.done){
      body.push({ text: '完成度 ' + bds.done + '/' + bds.total + '（' + donePct(bds) + '%）',
                  lvl: 0, b: 0, sz: 1200, color: '1D7A38' });
    }
    (function w(n, d){
      n.children.forEach(c => {
        if(body.length >= 26) return;            // 一页放不下就截断，保持排版清爽
        body.push({
          text: (c.done === true ? '✅ ' : '') + c.text, lvl: Math.min(4, d), b: 0,
          sz: [2000, 1800, 1600, 1450, 1350][Math.min(4, d)],
          color: c.done === true ? '8A94A6' : ['1F2328','44546A','5A6472','5A6472','6B7789'][Math.min(4, d)],
          runs: tsPrefixedRuns(c.done === true ? '✅ ' : '', tsStyledRuns(c, 'text', 'node'))
        });
        /* C2：备注紧跟在本节点后面，小一号、再缩进一级、灰色 */
        if(c.note && body.length < 26) body.push(notePara(c.note, d + 1));
        /* N3：链接行跟在备注后面（一行最多 26 条，两个都挤进来时按这个顺序让位） */
        if(linkOut(c) && body.length < 26) body.push(linkPara(linkOut(c), d + 1));
        w(c, d + 1);
      });
    })(br, 0);
    slides.push({
      file: 'slide' + (i + 2) + '.xml',
      xml: pptSlideXml(
        [{ text: (i + 1) + '　' + (br.done === true ? '✅ ' : '') + br.text, lvl: 0, sz: 2800, b: 1, color: '1F2328',
           runs: tsPrefixedRuns((i + 1) + '　' + (br.done === true ? '✅ ' : ''), tsStyledRuns(br, 'text', 'node')) }],
        body.length ? body : [{ text: '（该分支暂无下级内容）', lvl: 0, sz: 1600, color: '8A94A6' }]
      )
    });
  });
  return slides;
}

function pptxParts(tree, slidesIn){
  const slides = slidesIn || pptOutlineSlides(tree);
  const parts = [];

  /* [Content_Types].xml */
  let ct = PPT_XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>' +
    '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>' +
    '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>' +
    '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>';
  slides.forEach(s => { ct += '<Override PartName="/ppt/slides/' + s.file + '" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>'; });
  ct += '</Types>';
  parts.push({ name: '[Content_Types].xml', data: ct });

  parts.push({ name: '_rels/.rels', data: PPT_XML +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>' +
    '</Relationships>' });

  /* presentation.xml */
  let sldIds = '';
  slides.forEach((s, i) => { sldIds += '<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 2) + '"/>'; });
  parts.push({ name: 'ppt/presentation.xml', data: PPT_XML + '<p:presentation ' + PPT_NS + ' saveSubsetFonts="1">' +
    '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>' +
    '<p:sldIdLst>' + sldIds + '</p:sldIdLst>' +
    '<p:sldSz cx="12192000" cy="6858000" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/>' +
    '</p:presentation>' });

  /* presentation 的关系：master + 每页 + theme */
  let presRels = PPT_XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>';
  slides.forEach((s, i) => {
    presRels += '<Relationship Id="rId' + (i + 2) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/' + s.file + '"/>';
  });
  presRels += '<Relationship Id="rId' + (slides.length + 2) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/></Relationships>';
  parts.push({ name: 'ppt/_rels/presentation.xml.rels', data: presRels });

  parts.push({ name: 'ppt/slideMasters/slideMaster1.xml', data: PPT_XML + '<p:sldMaster ' + PPT_NS + '>' +
    pptShapeTree('') +
    '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
    '<p:sldLayoutIdLst id="2147483649"><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>' +
    '</p:sldMaster>' });
  parts.push({ name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: PPT_XML +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>' +
    '</Relationships>' });

  parts.push({ name: 'ppt/slideLayouts/slideLayout1.xml', data: PPT_XML + '<p:sldLayout ' + PPT_NS + ' type="blank" preserve="1">' +
    pptShapeTree('') + '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>' });
  parts.push({ name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: PPT_XML +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>' +
    '</Relationships>' });

  parts.push({ name: 'ppt/theme/theme1.xml', data: pptTheme() });

  slides.forEach(s => {
    parts.push({ name: 'ppt/slides/' + s.file, data: s.xml });
    parts.push({ name: 'ppt/slides/_rels/' + s.file + '.rels', data: PPT_XML +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>' +
      '</Relationships>' });
  });
  return parts;
}
/* ====== PPT 导出 END ====== */
/* ====== 导出工具 END ====== */

