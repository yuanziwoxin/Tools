/* ====== PNG 绘制 BEGIN ====== */
const FONT_STACK_FALLBACK = 'system-ui,-apple-system,"Segoe UI","Microsoft YaHei","PingFang SC","Hiragino Sans GB",Arial,sans-serif';
/* 取页面当前正在用的字体栈：切换「字体」方案时，导出的 PNG 也跟着变 */
function uiFontStack(){
  try{
    const f = getComputedStyle(document.body).fontFamily;
    if(f && f !== 'var(--font-ui)') return f;
  }catch(e){}
  return FONT_STACK_FALLBACK;
}
/* 读根节点上 CSS 变量的 px 值 —— 导出的 PNG 字号必须跟屏幕上完全一致 */
function cssPx(name, dft){
  try{
    const n = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
    if(n > 0) return n;
  }catch(e){}
  return dft;
}
function pngFontSize(depth){
  return depth === 0 ? cssPx('--node-fs-root', 15.5) : cssPx('--node-fs', 13.5);
}
function pngFontWeight(depth, hasKids){
  const mode = document.documentElement.getAttribute('data-weight') || 'level';
  if(mode === 'flat') return '400';
  if(mode === 'bold') return '700';
  return (depth === 0 || hasKids) ? '700' : '400';
}
function wrapText(ctx, text, maxW, maxLines){
  const lines = []; let cur = '';
  for(const ch of String(text)){
    if(cur && ctx.measureText(cur + ch).width > maxW){ lines.push(cur); cur = ch; }
    else cur += ch;
  }
  if(cur) lines.push(cur);
  if(lines.length > maxLines){
    lines.length = maxLines;
    lines[maxLines - 1] = lines[maxLines - 1].replace(/.$/, '…');
  }
  return lines;
}
function roundRectPath(ctx, x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
/* N9：分组框。与 paintBdFrames 只差两处：圆角 18（对得上 .gbf）、标题在**左下角外侧**
   （单节点框的标题在左上 —— 两者同框时不叠在一起）。批量填/描走一条 path 复用，
   和屏幕上「一行一个 div」不是一回事，但几何同源（都来自 groupRect）。 */
function paintGbFrames(ctx, frames){
  if(!frames || !frames.length) return;
  ctx.save();
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 2.6;
  frames.forEach(f => {
    ctx.strokeStyle = frameEdge(f.col);
    ctx.fillStyle = hexA(f.col, FRAME_FILL_GB);
    roundRectPath(ctx, f.x, f.y, f.w, f.h, 18);
    ctx.fill(); ctx.stroke();
    if(f.title){
      ctx.setLineDash([]);
      const st = (f.runs && f.runs.length === 1) ? f.runs[0].st : (f.runs ? tsOf('gb', null) : null);
      const fs = tsFontSize(st, 11.5), tw = estTextW(f.title, fs), bw = tw + 16, bh = 19;
      const bx = f.x + (f.w - bw) / 2, by = f.y + 1;     // 框内顶部居中（与 .gbft 同一处）
      ctx.fillStyle = '#ffffff';
      roundRectPath(ctx, bx, by, bw, bh, 9); ctx.fill();
      ctx.strokeStyle = hexA(f.col, 0.55); ctx.lineWidth = 1;
      roundRectPath(ctx, bx, by, bw, bh, 9); ctx.stroke();
      ctx.textBaseline = 'middle';
      let px = bx + 8;
      (f.runs || [{ t: f.title, st: {} }]).forEach(r => {
        ctx.font = tsPngFont(r.st, 11.5, '700');
        ctx.fillStyle = tsColorHex(r.st, frameEdge(f.col));
        ctx.fillText(r.t, px, by + bh / 2 + .5);
        px += tsMeasureW(ctx, r.t, tsFontSize(r.st, 11.5));
      });
      ctx.setLineDash([6, 4]); ctx.lineWidth = 2.6;
    }
  });
  ctx.restore();
}
/* N8：外框画在最底层（与屏幕上同一个层次：框 → 连线 → 节点）。
   frames: [{x,y,w,h,col,title}] —— 坐标已含整体偏移，title 为空就只画框不画标题。 */
function paintBdFrames(ctx, frames){
  if(!frames || !frames.length) return;
  ctx.save();
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 2.4;
  frames.forEach(f => {
    ctx.strokeStyle = frameEdge(f.col);
    ctx.fillStyle = hexA(f.col, FRAME_FILL_BD);
    roundRectPath(ctx, f.x, f.y, f.w, f.h, 16);
    ctx.fill(); ctx.stroke();
    if(f.title){
      ctx.setLineDash([]);
      const st = (f.runs && f.runs.length === 1) ? f.runs[0].st : (f.runs ? tsOf('bd', null) : null);
      const fs = tsFontSize(st, 11.5), tw = estTextW(f.title, fs), bw = tw + 16, bh = 19;
      const bx = f.x + 12, by = f.y - 11;
      ctx.fillStyle = '#ffffff';
      roundRectPath(ctx, bx, by, bw, bh, 9); ctx.fill();
      ctx.strokeStyle = hexA(f.col, 0.55); ctx.lineWidth = 1;
      roundRectPath(ctx, bx, by, bw, bh, 9); ctx.stroke();
      ctx.textBaseline = 'middle';
      let px = bx + 8;
      (f.runs || [{ t: f.title, st: {} }]).forEach(r => {
        ctx.font = tsPngFont(r.st, 11.5, '700');
        ctx.fillStyle = tsColorHex(r.st, frameEdge(f.col));
        ctx.fillText(r.t, px, by + bh / 2 + .5);
        px += tsMeasureW(ctx, r.t, tsFontSize(r.st, 11.5));
      });
      ctx.setLineDash([6, 4]); ctx.lineWidth = 2.4;
    }
  });
  ctx.restore();
}
/* N11：联系 —— canvas 版（与屏幕同一条几何：linkExportGeom）
   标签画成白底药丸，和屏幕上那颗一致；没写说明的就不画（屏幕上那也只是弱化提示）。 */
function paintLinkPaths(ctx, list){
  if(!list || !list.length) return;
  ctx.save();
  ctx.globalAlpha = 1;                       // 原来 0.85 会把加深的颜色又冲淡
  ctx.strokeStyle = RLK_COLOR;
  ctx.lineWidth = RLK_W;
  ctx.lineCap = 'round';
  list.forEach(o => {
    const g = o.g;
    ctx.setLineDash(linkDashArr(g));         // 与屏幕同一条虚线（7 实 5 空；短线头画实线）
    ctx.beginPath();
    ctx.moveTo(g.p1.x, g.p1.y);
    ctx.bezierCurveTo(g.m1.x, g.m1.y, g.m2.x, g.m2.y, g.p2.x, g.p2.y);
    ctx.stroke();
  });
  ctx.setLineDash([]);                       // 箭头是实心的，别继承虚线
  ctx.globalAlpha = 1;
  ctx.fillStyle = RLK_COLOR;
  list.forEach(o => {
    const g = o.g;
    const AL = clamp((g.len || 40) * 0.28, 5.5, 10), AW = AL * 0.5;
    const a = Math.atan2(g.p2.y - g.m2.y, g.p2.x - g.m2.x);
    ctx.beginPath();
    ctx.moveTo(g.p2.x, g.p2.y);
    ctx.lineTo(g.p2.x - Math.cos(a) * AL + Math.sin(a) * AW, g.p2.y - Math.sin(a) * AL - Math.cos(a) * AW);
    ctx.lineTo(g.p2.x - Math.cos(a) * AL - Math.sin(a) * AW, g.p2.y - Math.sin(a) * AL + Math.cos(a) * AW);
    ctx.closePath(); ctx.fill();
  });
  /* 标签最后画，压在自己的曲线之上 */
  ctx.globalAlpha = 1;
  list.forEach(o => {
    const t = (o.lk && o.lk.t) || '';
    if(!t) return;
    const g = o.g, la = o.la || g.mid, fs = 11.5;
    const lrs = textRunsOf(o.lk, 't', 'node');
    const tw = lrs.reduce((s, r) => s + estTextW(r.t, tsFontSize(r.st, fs)), 0), bw = tw + 16, bh = 19;
    const bx = la.x - bw / 2, by = la.y - bh / 2;
    ctx.fillStyle = '#ffffff';
    roundRectPath(ctx, bx, by, bw, bh, 8); ctx.fill();
    ctx.strokeStyle = RLK_COLOR; ctx.lineWidth = 1; ctx.globalAlpha = 0.55;
    roundRectPath(ctx, bx, by, bw, bh, 8); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'middle';
    let lpx = bx + 8;
    lrs.forEach(r => {
      ctx.fillStyle = tsColorHex(r.st, RLK_COLOR);
      ctx.font = tsPngFont(r.st, fs, 700);
      ctx.fillText(r.t, lpx, by + bh / 2 + .5);
      lpx += tsMeasureW(ctx, r.t, tsFontSize(r.st, fs));
    });
  });
  ctx.restore();
}
/* P2：概要素的导出几何。与屏幕上的 sumPaths() 同一份口径（同一个 __br），
   只是这里把纵向偏移 oy 折进去 —— PNG / SVG 都从这里取，不会画成两个样。 */
function sumExportGeom(oy){
  const dy = oy || 0;
  const out = [];
  flat.forEach(s => {
    if(!s.sum || !s.__br) return;
    const b = s.__br;
    if(b.vert){
      out.push({ vert: true, x1: b.x1, x2: b.x2, y: b.y + dy, mid: b.mid,
                 sx: s.x, sy: s.y + dy - (s.h || MIN_H) / 2 });
    }else{
      out.push({ vert: false, x: b.x, y1: b.y1 + dy, y2: b.y2 + dy, mid: b.mid + dy,
                 sx: s.x, sy: s.y + dy });
    }
  });
  return out;
}
/* 括线（canvas 版）：与屏幕上同一条折线，只是 canvas 得自己 moveTo / lineTo */
function paintSumPaths(ctx, sums){
  if(!sums || !sums.length) return;
  ctx.save();
  ctx.strokeStyle = SUM_COLOR;
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  sums.forEach(b => {
    if(b.vert){
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y - 6); ctx.lineTo(b.x1, b.y); ctx.lineTo(b.x2, b.y); ctx.lineTo(b.x2, b.y - 6);
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(b.mid, b.y); ctx.lineTo(b.mid, b.sy); ctx.stroke();
    }else{
      ctx.beginPath();
      ctx.moveTo(b.x - 6, b.y1); ctx.lineTo(b.x, b.y1); ctx.lineTo(b.x, b.y2); ctx.lineTo(b.x - 6, b.y2);
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(b.x, b.mid); ctx.lineTo(b.sx, b.mid); ctx.stroke();
    }
  });
  ctx.restore();
}
/* nodes: [{x,y,h,text,depth,color,bg,hasKids,kids:[{x,y}]}] —— 坐标已含整体偏移 */
function paintPng(ctx, nodes, nodeW, gframes, frames, sums, rlinks){
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 1.7;
  paintGbFrames(ctx, gframes);               // N9：分组框在最外（背景中的背景）
  paintBdFrames(ctx, frames);                // N8：外框（连线与节点之下）
  paintSumPaths(ctx, sums);                  // P2：括线（同样在连线之下）
  paintLinkPaths(ctx, rlinks);               // N11：联系（节点之下、连线之上）
  const W = n => n.w || nodeW;              // 「宽度=自适应」时每个节点按自己的实测宽度画
  nodes.forEach(n => {
    (n.kids || []).forEach(k => {
      const g = edgeGeom(n, k);                 // C3：与屏幕上同一条曲线（方向跟着布局走）
      ctx.strokeStyle = n.color; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.bezierCurveTo(g.m1x, g.m1y, g.m2x, g.m2y, g.x2, g.y2); ctx.stroke();
    });
  });
  ctx.globalAlpha = 1;
  nodes.forEach(n => {
    const x = n.x, y = n.y - n.h / 2, w = W(n), h = n.h;
    /* P2：概要是药丸形 —— 圆角取半个高度（与屏幕上 .node.sum 的 999px 等效），
       并且不再画左边 4px 色条：整圈描边已经是分支色了，色条只会让胶囊破个口。 */
    const rr = n.sum ? h / 2 : 9;
    const tx = x + (n.sum ? 20 : 14);
    ctx.fillStyle = n.bg || '#ffffff';
    roundRectPath(ctx, x, y, w, h, rr); ctx.fill();
    if(!n.sum){
      ctx.save(); roundRectPath(ctx, x, y, w, h, rr); ctx.clip();
      ctx.fillStyle = n.color; ctx.fillRect(x, y, 4, h);
      ctx.restore();
    }
    /* 框线跟着分支色走（原来是死值 #e3e8ef，导出来几乎看不见） */
    ctx.strokeStyle = n.bd || '#c2cddf'; ctx.lineWidth = 1.4;
    roundRectPath(ctx, x + .7, y + .7, w - 1.4, h - 1.4, Math.max(1, rr - .7)); ctx.stroke();
    /* N12：缩略图画在卡片里（与屏幕上 .thumb 同一份几何：上 8、左右 12、高 96）。
       有图时文字从图下面开始排、最多两行 —— 与 CSS 的 -webkit-line-clamp:2 对齐。 */
    if(n.img && n.imgEl){
      const tb = imgThumbBox(x, y + h / 2, w, h);
      ctx.save();
      roundRectPath(ctx, tb.x, tb.y, tb.w, tb.h, 6); ctx.clip();
      const sc = Math.min(tb.w / n.img.w, tb.h / n.img.h);
      const dw = Math.max(1, n.img.w * sc), dh = Math.max(1, n.img.h * sc);
      try{
        ctx.drawImage(n.imgEl, tb.x + (tb.w - dw) / 2, tb.y + (tb.h - dh) / 2, dw, dh);
      }catch(e){}
      ctx.restore();
      ctx.strokeStyle = '#d7dee9'; ctx.lineWidth = 1;
      roundRectPath(ctx, tb.x + .5, tb.y + .5, tb.w - 1, tb.h - 1, 6); ctx.stroke();
    }
    /* 字号 / 字重都从页面的 CSS 变量读，跟屏幕上的节点一模一样 —— 不会出现"屏幕一个样、图片又一个样" */
    const fs = pngFontSize(n.depth), fw = pngFontWeight(n.depth, n.hasKids);
    const baseFill = n.depth === 0 ? '#ffffff' : '#1f2328';
    ctx.font = fw + ' ' + fs + 'px ' + uiFontStack();
    ctx.fillStyle = baseFill;
    const hasImg = !!n.img, maxW = w - (n.sum ? 40 : 28), maxLines = nodeMaxLines(n);
    /* v56：有样式时按片段折行；无样式时仍是原来的 wrapText 结果，导出字节不变 */
    const nRuns = textRunsOf(n, 'text', 'node');
    const plainLines = wrapText(ctx, n.text, maxW, maxLines);
    const lines = tsFlow(nRuns, maxW, maxLines, (ch, st) => {
      ctx.font = tsPngFont(st, fs, fw);
      return tsMeasureW(ctx, ch, tsFontSize(st, fs));
    }, plainLines);
    const lh = fs * 1.35;
    /* 有图：文字压在缩略图下面（顶部对齐）；没图：还是垂直居中 —— 与屏幕上同一套排版 */
    let ty = hasImg
      ? (y + IMG_PAD_Y + IMG_THUMB_H + IMG_GAP + lh / 2)
      : (n.y - (lines.length - 1) * lh / 2);
    lines.forEach(line => {
      let px = tx, lw = 0;
      line.forEach(r => {
        ctx.font = tsPngFont(r.st, fs, fw);
        ctx.fillStyle = tsColorHex(r.st, baseFill);
        ctx.fillText(r.t, px, ty);
        const rw = tsMeasureW(ctx, r.t, tsFontSize(r.st, fs));
        px += rw; lw += rw;
        /* u / s：canvas 没有 text-decoration，按实测宽度补线（与屏幕 span 同观感） */
        if(r.st && (r.st.u || r.st.s)){
          ctx.save(); ctx.globalAlpha = .8; ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1;
          const yy = r.st.u ? (ty + fs * .45) : (ty - fs * .05);
          ctx.beginPath(); ctx.moveTo(px - rw, yy); ctx.lineTo(px, yy); ctx.stroke(); ctx.restore();
        }
      });
      /* N2：完成的节点在每一行文字上画一条删除线（canvas 没有 text-decoration，
         所以按 measureText 的真实宽度自己画，长短和字一样齐） */
      if(n.done === true){
        ctx.save();
        ctx.globalAlpha = .55;
        ctx.strokeStyle = baseFill;
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + lw, ty); ctx.stroke();
        ctx.restore();
      }
      ty += lh;
    });
    /* C2：有备注的节点，右上角打一个编号角标；编号对应图片下方的备注清单
       N3：右上角现在也放链接角标，两者同时出现时编号往左让 23px（与屏幕上同一个让法） */
    if(n.note){
      const cx = x + w - (linkOf(n) ? 23 : 0), cy = y - 2;
      ctx.beginPath(); ctx.arc(cx, cy, 8.6, 0, Math.PI * 2);
      ctx.fillStyle = n.color || '#2f6fed'; ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px ' + uiFontStack();
      const prevAlign = ctx.textAlign; ctx.textAlign = 'center';
      ctx.fillText(String(n.note), cx, cy + .5);
      ctx.textAlign = prevAlign;
    }
    /* N5：语义图标画在「左上角」（备注编号占着右上角），与画布上是同一套位置关系 */
    if(n.mark){
      const bx = x - 8, by = y - 8;
      ctx.fillStyle = '#ffffff';
      roundRectPath(ctx, bx, by, 19, 19, 5); ctx.fill();
      ctx.strokeStyle = n.bd || '#c2cddf'; ctx.lineWidth = 1.2;
      roundRectPath(ctx, bx + .6, by + .6, 17.8, 17.8, 5); ctx.stroke();
      const pa = ctx.textAlign, pb = ctx.textBaseline;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '11px ' + uiFontStack();
      ctx.fillText(n.mark, bx + 9.5, by + 10.5);
      ctx.textAlign = pa; ctx.textBaseline = pb;
    }
    /* N2：完成态的对勾徽标在「右下角」（备注编号右上、语义图标左上、截断提示左下，
       画布上是同一个位置关系；颜色也是同一支绿） */
    if(n.done === true){
      const cx = x + w, cy = y + h;
      ctx.beginPath(); ctx.arc(cx, cy, 8.6, 0, Math.PI * 2);
      ctx.fillStyle = '#2ea44f'; ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 3.7, cy + .1); ctx.lineTo(cx - 1.0, cy + 2.9); ctx.lineTo(cx + 3.9, cy - 2.6);
      ctx.stroke();
      ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    }
    /* N3：链接角标在右上角（与屏幕同一个角、同一支蓝）。
       链环是手画的两条弧，不依赖字体 —— 换台机器、换个系统也不会变成豆腐块。 */
    if(linkOf(n)){
      const bx = x + w - 8, by = y - 8;
      ctx.save();
      ctx.fillStyle = '#2f6fed';
      roundRectPath(ctx, bx, by, 17, 17, 5); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
      linkArcs(bx, by).forEach(a => { ctx.beginPath(); ctx.arc(a.cx, a.cy, a.r, a.a1, a.a2); ctx.stroke(); });
      ctx.restore();
    }
  });
}
/* C2：图片 / 矢量图下方的备注清单。返回实际占用的高度（没有备注就是 0） */
function paintNoteLegend(ctx, notes, x0, y0, maxW){
  if(!notes.length) return 0;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#8a94a6'; ctx.font = 'bold 12px ' + uiFontStack();
  ctx.fillText('备注', x0, y0 + 6);
  const lh = 19;
  notes.forEach((n, i) => {
    const y = y0 + 30 + i * lh;
    ctx.fillStyle = '#2f6fed'; ctx.font = 'bold 12.5px ' + uiFontStack();
    ctx.fillText(String(i + 1) + '.', x0, y);
    ctx.fillStyle = '#44546a'; ctx.font = '12.5px ' + uiFontStack();
    const raw = notePath(n) + '：' + String(n.note).replace(/\s*\n\s*/g, '　');
    ctx.fillText(wrapText(ctx, raw, maxW, 1)[0] || raw, x0 + 22, y);
  });
  return 30 + notes.length * lh + 8;
}
/* N3：链环图标的两条弧（画在 17×17 的小方块里）。
   PNG / SVG 都从这一份几何算 —— 改图标只改这里，两处不会画成两个样。 */
function linkArcs(bx, by){
  const r = 3.1, a0 = Math.PI / 4, gap = 0.52;
  const c1 = [bx + 6.4, by + 10.6], c2 = [bx + 10.6, by + 6.4];
  const pt = (c, a) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
  const mk = (c, base) => {
    const a1 = base + gap, a2 = base - gap + Math.PI * 2;
    const p1 = pt(c, a1), p2 = pt(c, a2);
    return { cx: c[0], cy: c[1], r, a1, a2, sx: p1[0], sy: p1[1], ex: p2[0], ey: p2[1] };
  };
  return [mk(c1, a0), mk(c2, a0 + Math.PI)];
}
/* ====== PNG 绘制 END ====== */

