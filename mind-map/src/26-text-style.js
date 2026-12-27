/* ================= v56：文字样式统一模型 =================
   层级：L1 全局（fontPref.global）→ L2 按类型（fontPref[kind]）→ L3 单对象（obj.font）
         → L4 行内片段（obj.rich[i]，P2 起产生）。越靠后优先级越高。
   n.text 永远是纯字符串，rich 只是「可选的第二份样式索引」；两者拼接不恒等就丢弃 rich，
   宁可丢样式不可丢字。样式白名单只有 6 个键，绝不收任意 hex / 字体族 / 绝对 px。   */
const TS_COLOR_HEX = { blue:'#2563eb', red:'#dc2626', green:'#059669', amber:'#d97706' };
const TS_C_KEYS = /^(ink|blue|red|green|amber)$/;
const TS_FS_MIN = -2, TS_FS_MAX = 3;
function tsNorm(v){
  const o = {};
  if(!v || typeof v !== 'object') return o;
  if(typeof v.fs === 'number' && isFinite(v.fs)){
    const fs = Math.max(TS_FS_MIN, Math.min(TS_FS_MAX, Math.round(v.fs)));
    if(fs) o.fs = fs;
  }
  ['b','i','u','s'].forEach(k => { if(v[k] === 1 || v[k] === true) o[k] = 1; });
  if(typeof v.c === 'string' && TS_C_KEYS.test(v.c) && v.c !== 'ink') o.c = v.c;
  return o;
}
function tsHas(st){ return !!st && Object.keys(st).length > 0; }
function tsMerge(a, b){
  const r = Object.assign({}, a || {}), q = tsNorm(b);
  Object.keys(q).forEach(k => r[k] = q[k]);
  return r;
}
function tsPrefNorm(p){
  const q = (p && typeof p === 'object') ? p : {};
  return { global: tsNorm(q.global), node: tsNorm(q.node), bd: tsNorm(q.bd), gb: tsNorm(q.gb) };
}
function tsRichNorm(src, plain){
  if(!Array.isArray(src) || !src.length || src.length > 200) return null;
  let joined = ''; const out = [];
  for(const r of src){
    if(!r || typeof r.t !== 'string' || !r.t) continue;
    const one = tsNorm(r); one.t = r.t;
    joined += r.t; out.push(one);
  }
  return (joined === String(plain == null ? '' : plain) && out.length) ? out : null;
}
function tsRichHasStyle(rs){ return rs.some(r => Object.keys(r).some(k => k !== 't')); }
function plainText(o, key){ return String((o && o[key] != null) ? o[key] : ''); }
function tsOf(kind, obj){ return tsMerge(tsMerge(fontPref.global, fontPref[kind] || {}), obj && obj.font); }
/* 文字的唯一出口：屏幕 / PNG / SVG / Word / PPT 全部走它。
   没有 rich 时返回单片段，保持纯文本快路径（既有 textContent 断言一行不破）。 */
function textRunsOf(o, key, kind){
  const plain = plainText(o, key), base = tsOf(kind, o), rich = o && o.rich;
  if(Array.isArray(rich) && rich.length && rich.map(r => r.t).join('') === plain)
    return rich.map(r => ({ t: r.t, st: tsMerge(base, r) }));
  return [{ t: plain, st: base }];
}
function runStyle(st){
  let s = '';
  if(st && st.fs) s += 'font-size:' + (100 + st.fs * 10) + '%;';
  if(st && st.b)  s += 'font-weight:700;';
  if(st && st.i)  s += 'font-style:italic;';
  const dec = [];
  if(st && st.u) dec.push('underline');
  if(st && st.s) dec.push('line-through');
  if(dec.length) s += 'text-decoration:' + dec.join(' ') + ';';
  const hex = tsColorHex(st, '');      // 屏幕与 PNG / SVG / Word / PPT 共用同一个颜色出口
  if(hex) s += 'color:' + hex + ';';
  return s;
}
/* v59：屏幕与三路图形导出共用的「这段节点文字带不带样式」判定。
   走 textRunsOf 而不是直接看 n.font / n.rich —— 全局与按类型偏好也要算进来。 */
function tsStyledNode(n){
  if(!n) return false;
  try{ return textRunsOf(n, 'text', 'node').some(r => tsHas(r.st)); }catch(e){ return false; }
}
/* 带样式：给足 24 行（比任何正常节点文字都长），等于不截断；
   无样式：保持原来的 4 行 / 有图 2 行，导出字节与既有断言完全不变。 */
function nodeMaxLines(n){ return tsStyledNode(n) ? 24 : (n.img ? 2 : 4); }
function renderRuns(el, o, key, kind){
  if(!el) return;
  const runs = textRunsOf(o, key, kind);
  if(runs.length === 1 && !tsHas(runs[0].st)){ el.textContent = runs[0].t; return; }
  el.textContent = '';
  for(const r of runs){
    const sp = document.createElement('span');
    sp.textContent = r.t;                       // 逐片段写文本，绝不拼接 HTML（XSS）
    const css = runStyle(r.st);
    if(css) sp.setAttribute('style', css);
    el.appendChild(sp);
  }
}
function tsColorHex(st, fallback){ return (st && st.c && TS_COLOR_HEX[st.c]) ? TS_COLOR_HEX[st.c] : fallback; }
function tsFontSize(st, basePx){ return Math.round(basePx * (1 + ((st && st.fs) || 0) * 0.1) * 100) / 100; }
function tsFontWeight(st, baseFw){ return (st && st.b) ? 700 : baseFw; }

/* ---- v56 导出端：文字与样式的唯一桥 ----
   P1 只有「整段样式」（单片段），P2 起 obj.rich 会产生多片段；下面的 helper 从一开始就
   按「行 x 片段」建模，P2 不需要重写任何输出函数。
   tsIsPlain() 为真时各导出端必须沿用原来的 wrapText / svgWrap / estWrap 结果，
   保证默认无样式的导图导出字节级不变（既有断言一行不破）。 */
function tsIsPlain(runs){ return runs.length === 1 && !tsHas(runs[0].st); }
function tsStyledRuns(o, key, kind){
  const rs = textRunsOf(o, key, kind);
  return tsIsPlain(rs) ? null : rs;
}
/* 整段样式（P1）：多片段时退回对象/类型合并样式，至少不丢观感 */
function tsWhole(o, key, kind){
  const rs = textRunsOf(o, key, kind);
  return tsIsPlain(rs) ? null : (rs.length === 1 ? rs[0].st : tsOf(kind, o));
}
/* 大纲导出里的编号 / 打勾前缀不属于文字本体，样式片段要接在它后面 */
function tsPrefixedRuns(prefix, runs){
  return runs ? (prefix ? [{ t: prefix, st: {} }] : []).concat(runs) : null;
}
function tsFlow(runs, maxW, maxLines, measure, plainLines){
  if(tsIsPlain(runs)) return plainLines.map(l => [{ t: String(l), st: {} }]);
  const out = [[]]; let lineW = 0;
  const put = (st, s) => { if(s) out[out.length - 1].push({ t: s, st }); };
  for(const r of runs){
    let cur = '';
    for(const ch of r.t){
      const cw = measure(ch, r.st);
      if(lineW + cw > maxW && lineW > 0){ put(r.st, cur); cur = ''; out.push([]); lineW = 0; }
      cur += ch; lineW += cw;
    }
    put(r.st, cur);
  }
  if(out.length > maxLines){
    out.length = maxLines;
    const last = out[maxLines - 1];
    if(last.length) last[last.length - 1].t = last[last.length - 1].t.replace(/.$/, '\u2026');
    else last.push({ t: '\u2026', st: {} });
  }
  return out;
}
function tsPngFont(st, fs, fw){ return tsFontWeight(st, fw) + ' ' + tsFontSize(st, fs) + 'px ' + uiFontStack(); }
/* 有些环境（含测试桩）拿不到 2d 上下文的实测宽度 —— 退回估算，绝不因样式导出崩页 */
function tsMeasureW(ctx, text, fs){
  const m = (ctx && typeof ctx.measureText === 'function') ? ctx.measureText(text) : null;
  return (m && typeof m.width === 'number' && isFinite(m.width)) ? m.width : estTextW(text, fs || 11.5);
}
function tsSvgStyle(st, fs, fw, fill){
  if(!tsHas(st)) return '';
  let a = '';
  if(st.fs) a += 'font-size:' + svgNum(tsFontSize(st, fs)) + 'px;';
  if(st.b)  a += 'font-weight:700;';
  if(st.i)  a += 'font-style:italic;';
  const dec = [];
  if(st.u) dec.push('underline');
  if(st.s) dec.push('line-through');
  if(dec.length) a += 'text-decoration:' + dec.join(' ') + ';';
  if(st.c)  a += 'fill:' + tsColorHex(st, fill) + ';';
  return a;
}
/* Word：无样式返回 null，让调用方保持原来的 rPr 字符串；有样式才追加白名单属性。
   追加在 base 之后 —— OOXML 里后出现的同名属性生效，既有「完成态 / 超链接」观感不丢。 */
function tsDocxRPr(st, base, sz){
  if(!tsHas(st)) return null;
  const c = tsColorHex(st, ''), s2 = Math.max(8, Math.round(sz * (1 + (st.fs || 0) * 0.1)));
  return base + (st.b ? '<w:b/>' : '') + (st.i ? '<w:i/>' : '') +
         (st.u ? '<w:u w:val="single"/>' : '') + (st.s ? '<w:strike/>' : '') +
         (c ? '<w:color w:val="' + c.slice(1).toUpperCase() + '"/>' : '') +
         '<w:sz w:val="' + s2 + '"/><w:szCs w:val="' + s2 + '"/>';
}
function tsPptRPr(st, p){
  const sz = Math.max(100, Math.round((p.sz || 1800) * (1 + (st.fs || 0) * 0.1)));
  const color = tsColorHex(st, p.color || '1F2328').replace('#', '').toUpperCase();
  return '<a:rPr lang="zh-CN" altLang="en-US" sz="' + sz + '" b="' + ((p.b || st.b) ? 1 : 0) +
         '"' + (st.i ? ' i="1"' : '') + (st.u ? ' u="sng"' : (st.s ? ' u="sngStrike"' : '')) +
         ' dirty="0"><a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill></a:rPr>';
}
/* ---- v57 P2：行内片段的读写 ----
   rich 里只存「片段相对增量」，绝不存合并后的样子 —— 否则用户后来改全局字号，
   旧片段会把当时的样式冻住，L1/L2 就再也调不动它了。 */
function tsSameSt(a, b){
  return ['b','i','u','s','fs','c'].every(k => (a && a[k] || 0) === (b && b[k] || 0));
}
function tsRawRuns(o, key){
  const plain = plainText(o, key);
  const rs = (o && Array.isArray(o.rich)) ? tsRichNorm(o.rich, plain) : null;
  return rs || [{ t: plain }];
}
/* 把 [a,b) 的字符样式按 mut 改掉，重折成片段；返回新的 rich（无样式则删掉字段）。 */
function tsApplyRange(o, key, a, b, mut){
  const plain = plainText(o, key), len = plain.length;
  a = Math.max(0, Math.min(len, Math.floor(Number(a) || 0)));
  b = Math.max(a, Math.min(len, Math.floor(Number(b) || 0)));
  if(b <= a || !mut) return null;
  const styles = [];
  for(const r of tsRawRuns(o, key)){
    const st = tsNorm(r);
    for(let i = 0; i < r.t.length && styles.length < len; i++) styles.push(Object.assign({}, st));
  }
  for(let i = a; i < b && i < len; i++){
    const one = Object.assign({}, styles[i] || {});
    mut(one);
    styles[i] = tsNorm(one);
  }
  const out = [];
  for(let i = 0; i < len; i++){
    const st = styles[i] || {};
    if(out.length && tsSameSt(out[out.length - 1], st)) out[out.length - 1].t += plain[i];
    else { const one = Object.assign({}, st); one.t = plain[i]; out.push(one); }
  }
  if(!tsRichHasStyle(out)) delete o.rich;
  else o.rich = out;
  return o.rich || null;
}
/* 选区里出现过的样式（合并后），给浮选工具栏点亮按钮用 */
function tsStyleAt(o, key, kind, a, b){
  const runs = textRunsOf(o, key, kind), out = {};
  let pos = 0;
  for(const r of runs){
    for(let i = 0; i < r.t.length; i++, pos++){
      if(pos >= a && pos < b)
        ['b','i','u','s','fs','c'].forEach(k => { if(r.st[k]) out[k] = r.st[k]; });
    }
  }
  return out;
}
/* 文字被外部入口改掉时，rich 拼接必然不再恒等 —— 主动丢弃，宁可丢样式不可丢字。
   返回是否真的丢了样式，供调用方给一句可见提示。 */
function tsTextChanged(n, text){
  if(!n) return false;
  const had = tsRichHasStyle(tsRawRuns(n, 'text'));
  n.text = text;
  if(had || n.rich) delete n.rich;
  return had;
}
/* ---- v58 P3：降级导出的可见提示 ----
   Markdown / OPML / XMind / Excel / 复制为文本都只有纯文字通道，装不下行内片段。
   静默丢样式最难被发现，所以只在「导图里真的有样式」时给一句 toast，
   并且在导出面板上给这四种格式挂「纯文字」角标（用户点之前就看得见）。 */
const TS_LOSSY = /^(md|opml|xmind|xlsx|copytext)$/;
function tsHasAnyRich(t){
  if(!t) return false;
  let found = false;
  (function w(n){
    if(found || !n) return;
    if(tsRichHasStyle(tsRawRuns(n, 'text')) || (n.bd && tsRichHasStyle(tsRawRuns(n.bd, 't')))){
      found = true; return;
    }
    (n.children || []).forEach(w);
  })(t);
  if(found) return true;
  if((t.groups || []).some(g => tsRichHasStyle(tsRawRuns(g, 't')))) return true;
  if((t.links  || []).some(l => tsRichHasStyle(tsRawRuns(l, 't')))) return true;
  return false;
}
function tsLossyWarn(fmt){
  if(!TS_LOSSY.test(String(fmt || ''))) return false;
  if(!tsHasAnyRich(root)) return false;
  toast(tr('该格式只导出纯文字，行内样式不会保留；要保住样式请用 JSON / 独立网页 / Word / PPT / PNG / SVG'));
  return true;
}
/* ================= v56 模型结束 ================= */

