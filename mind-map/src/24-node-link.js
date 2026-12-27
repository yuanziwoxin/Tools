/* ============ N3：节点链接 ============
   节点上挂一个「跳出去」的目标：网页 URL 或本机文件路径。
   三条口径必须**同一套函数**判出来，否则会出现「能挂不能开 / 能开不能导出 / 导出的是坏链接」：
     ① 存：只存规范化后的字符串，空串＝没挂（老数据形状不变）；
     ② 开：url 开新窗口；本机路径**复制**（浏览器根本不允许网页跳 file://，硬跳只会静默失败）；
     ③ 导出：只给 url 写真链接 href；本机路径一律写成文本附注 —— 写成 href 反而得到点了没反应的坏链接。
   安全底线：`javascript:` / `data:` 这类能执行脚本的协议**一律不认**。
   导出的独立 HTML 是要发出去给别人双击打开的，一个 `javascript:` 链接就是现成的 XSS。 */
const LINK_MAX = 2000;
function linkNorm(v){
  const s = String(v == null ? '' : v).trim();
  if(!s) return '';
  return s.length > LINK_MAX ? s.slice(0, LINK_MAX) : s;
}
/* 'url' = 浏览器能跳；'path' = 本机文件 / 目录（只能复制）；'bad' = 危险或认不出的协议（不存、不导、不开） */
function linkKind(v){
  const s = String(v == null ? '' : v).trim();
  if(!s) return '';
  if(/^(https?|ftps?|mailto|tel|sms):/i.test(s)) return 'url';
  /* 盘符必须**先于**协议判：否则 `D:\资料\x.pdf` 会被当成一种叫 `D:` 的协议，
     直接落到「不认」那一档 —— 而本机路径恰恰是这一功能的一半用途。 */
  if(/^[a-z]:[\\/]/i.test(s)) return 'path';               // C:\ 或 C:/
  /* 剩下的「单冒号」一律不认（file: javascript: data: vbscript: …）。
     注意这里刻意**不许冒号前带点** —— 带点的是 `a.com:8080` 这种域名加端口，不是协议。 */
  if(/^[a-z][a-z0-9+-]*:/i.test(s)) return 'bad';
  if(/^(\/\/|\/|~[\\/])/.test(s)) return 'path';           // //server/share、/Users/…、~/…
  /* 裸域名（可带端口 / 路径）→ 补 https:// */
  if(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(:\d{1,5})?(\/.*)?$/i.test(s)) return 'url';
  if(s.indexOf('\\') >= 0 || s.indexOf('/') >= 0) return 'path';      // 含斜杠 → 相对路径
  if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return 'url';  // 裸邮箱 → 补 mailto:
  return 'path';                                          // 剩下的当路径：复制总比什么都不做强
}
/* 真正能塞进 href / window.open 的字符串；不是 url 的一律给空串 */
function linkHref(v){
  const s = linkNorm(v);
  if(linkKind(s) !== 'url') return '';
  if(/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
  if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return 'mailto:' + s;
  return 'https://' + s;
}
function linkOf(n){ return linkNorm(n && n.link); }
/* 能**印出来给人看**的那个地址：危险协议一律给空串。
   凡是走「文本附注」的导出（Markdown 的 > 链接：、Word 的灰字行、PPT 的链接行、打印清单）
   都必须过这一道 —— 否则 UI 上挡住了，导出又从后门漏出去。 */
function linkOut(n){
  const v = linkOf(n);
  return (v && linkKind(v) !== 'bad') ? v : '';
}
/* 链环图标：内联 SVG，不依赖字体（PNG / SVG 那边是手画的同一枚图形，三处形状一致） */
const LINK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7L11.5 5"/>' +
  '<path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12.5 19"/></svg>';
/* 全图口径：所有挂了链接的节点（导图顺序）—— 导出与统计都从这里取，不各自走一遍树 */
function linkedNodes(tree){
  const out = [];
  (function w(n){ if(linkOf(n)) out.push(n); n.children.forEach(w); })(tree || root);
  return out;
}

/* 全图口径（**含**根节点自己）—— 导出摘要用；画布上的 doneStat 是「只数下级」 */
function doneAll(tree){
  let done = 0, total = 0;
  (function w(x){ total++; if(x.done === true) done++; x.children.forEach(w); })(tree);
  return { done, total };
}


