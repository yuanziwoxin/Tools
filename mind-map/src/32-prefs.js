function prefsSnapshot(){
  return { theme, bgStyle, paletteKey, viewDepth, layoutMode, hintOn, saveViaDialog,
    fontKey, nodeFsKey, nodeWeightKey, nodeWKey, expFmt, arrowChain: arrowChainPref,
    fontStyle: fontPref, hdrPrimary: hdrPrimaryPref, lang };
}
function savePrefs(){
  try{ localStorage.setItem(PREFS_KEY, JSON.stringify(prefsSnapshot())); }catch(e){}
}
/* 偏好归一化：补全缺省值 + 把历史遗留的取值映射成当前有效的选项。
   放在 loadPrefs 出口统一处理 —— 任何来源（localStorage / 导出 HTML 上的属性）都走同一套规则。 */
const FONT_KEYS = /^(clear|yahei|deng|hei|song|sys)$/;
const FS_KEYS = /^(s|m|l|xl)$/, WEIGHT_KEYS = /^(level|flat|bold)$/, W_KEYS = /^(n|m|w|x|auto)$/;
function normalizePrefs(p){
  if(!p) return p;
  if(p.fontKey === 'pingfang') p.fontKey = 'clear';   // 旧选项：与默认观感相同，已并入默认
  if(p.fontKey === 'system')   p.fontKey = 'sys';     // 旧选项改名
  if(!FONT_KEYS.test(p.fontKey || ''))   p.fontKey = 'clear';
  p.nodeFsKey     = p.nodeFsKey || p.fs || 'm';
  if(!FS_KEYS.test(p.nodeFsKey))         p.nodeFsKey = 'm';
  p.nodeWeightKey = p.nodeWeightKey || p.weight || 'level';
  if(!WEIGHT_KEYS.test(p.nodeWeightKey)) p.nodeWeightKey = 'level';
  p.nodeWKey = p.nodeWKey || p.nw || 'm';
  if(!W_KEYS.test(p.nodeWKey)) p.nodeWKey = 'm';
  /* C3：布局是「看的方式」，和主题一样属于偏好 —— 老存档里没有这个字段就走默认的左右布局 */
  if(!LAYOUT_KEYS.test(p.layoutMode || '')) p.layoutMode = 'mind';
  /* v40：语言同样只是偏好，不进 serialize()，也不压撤销栈 */
  if(!LANG_OK.test(p.lang || '')) p.lang = 'zh';
  /* v56：文字样式偏好走同一套净化，外部 JSON / 旧存档 / 导出 HTML 属性都不许带进脏值 */
  p.fontStyle = tsPrefNorm(p.fontStyle);
  /* v62：常驻按钮名单同样净化 —— 只认名册里的 id、去重、保序；
     v70：恰好是旧 8 个默认的升到新 17 个，自定义过的保持原样；
     v71：导出件里的名单是用户勾选的原样快照（hdrPrimaryExplicit），跳过迁移，别把故意选的旧 8 个升成 17 个 */
  p.hdrPrimary = p.hdrPrimaryExplicit ? hdrNormPrimary(p.hdrPrimary) : hdrMigratePrimary(p.hdrPrimary);
  return p;
}
function loadPrefs(){
  try{
    const s = localStorage.getItem(PREFS_KEY);
    if(s) return normalizePrefs(JSON.parse(s));
  }catch(e){}
  /* 导出的 HTML 里 <html> 上带着这些属性，作为缺省来源（换了一台机器也保留外观） */
  const d = document.documentElement.dataset;
  /* v72：新导出件带着整份偏好快照。它优先于零散的老属性；坏属性当没带，
     退回老通道；本机 localStorage 里选过的偏好仍然最优先。 */
  const __snap = (function(){
    if(d.prefs === undefined) return null;
    try{
      const p = JSON.parse(decodeURIComponent(d.prefs));
      return (p && typeof p === 'object' && !Array.isArray(p)) ? p : null;
    }catch(e){ return null; }
  })();
  if(__snap){
    /* 快照里的名单是用户勾选过的原样，跳过 v70「老 8 个 → 新 17 个」的迁移 */
    if(Array.isArray(__snap.hdrPrimary)) __snap.hdrPrimaryExplicit = true;
    return normalizePrefs(__snap);
  }
  /* v71：常用按钮名单也随导出件走。解析失败当没带，绝不把坏属性变成「一个都不勾」 */
  const __hpPref = (function(){
    if(d.hdrprimary === undefined) return null;
    try{
      const a = JSON.parse(decodeURIComponent(d.hdrprimary));
      return Array.isArray(a) ? hdrNormPrimary(a) : null;
    }catch(e){ return null; }
  })();
  if(d.theme || d.bg || d.palette || __hpPref) return normalizePrefs({ theme: d.theme, bgStyle: d.bg, paletteKey: d.palette, viewDepth: 0,
    layoutMode: d.layout || 'mind',
    hintOn: d.hint !== 'off', fontKey: d.font || 'clear', nodeFsKey: d.nodefs || 'm', nodeWeightKey: d.weight || 'level',
    nodeWKey: d.nodew || 'm',
    fontStyle: d.fontstyle ? (function(){ try{ return JSON.parse(decodeURIComponent(d.fontstyle)); }catch(e){ return null; } })() : null,
    hdrPrimary: __hpPref, hdrPrimaryExplicit: !!__hpPref });
  return null;
}
function applyPrefs(){
  const d = document.documentElement;
  d.setAttribute('data-theme', theme);
  d.setAttribute('data-bg', bgStyle);
  d.setAttribute('data-palette', paletteKey);
  d.setAttribute('data-viewdepth', viewDepth);
  d.setAttribute('data-layout', layoutMode);          // C3：导出成独立 HTML 时布局也带着走
  /* 布局类名挂在 body 上（CSS 里 body.layout-org .node .toggle 要用它） */
  if(document.body) document.body.classList.toggle('layout-org', layoutMode === 'org');
  d.setAttribute('data-hint', hintOn ? 'on' : 'off');
  d.setAttribute('data-font', fontKey || 'clear');   // 导出成独立 HTML 时会带着走
  /* 字号 / 字重：同样写进 <html> 属性，导出的 HTML 打开就是同一套排版 */
  d.setAttribute('data-nodefs', nodeFsKey || 'm');
  d.setAttribute('data-weight', nodeWeightKey || 'level');
  d.setAttribute('data-nodew', nodeWKey || 'm');
  /* v56：独立 HTML 导出时偏好随 <html> 属性走（encodeURIComponent 避开属性里的引号） */
  d.setAttribute('data-fontstyle', encodeURIComponent(JSON.stringify(fontPref)));
  /* 布局用的列宽跟着走：auto 档由 render 按实测宽度算，这里给个兜底值 */
  NODE_W = NODE_W_PRESETS[nodeWKey] || 260;
  const cb = document.getElementById('e-saveas');
  if(cb) cb.checked = !!saveViaDialog;
  document.documentElement.style.colorScheme = (theme === 'dark') ? 'dark' : 'light';
  applyHint();
}
/* 左下角使用指南：收起后只剩一个「?」小圆点，鼠标移过去会临时展开 */
function applyHint(){
  const h = document.getElementById('hint');
  if(h){
    h.classList.toggle('collapsed', !hintOn);
    if(hintOn) h.classList.remove('locked');   // v59：重新展开时清掉收起锁
  }
  const b = document.getElementById('btn-hint');
  if(b){
    b.textContent = hintOn ? tr('隐藏指南') : tr('指南');
    b.title = hintOn ? tr('隐藏左下角使用指南') : tr('显示左下角使用指南（也可以把鼠标移到左下角的 ? 上）');
  }
}
function setHint(on){
  hintOn = !!on;
  savePrefs();
  applyHint();
}
function setViewDepth(v){
  if(editing) commitEdit();
  viewDepth = Math.max(0, Math.min(8, v | 0));
  clearCutOpen();                        // 换层级了，之前单独点开的那些支重新按新层级来
  if(viewDepth > 0){
    /* 只收起深层节点，而不是把它们的 collapsed 改成 true —— 数据不被改动 */
    (function w(n){ if(n.depth < viewDepth) n.collapsed = false; n.children.forEach(w); })(root);
  }else{
    clearTrunkCollapse();                // 选「全部」＝ 不限制层级，旧版主干留下的折叠一并放开
  }
  applyPrefs(); savePrefs(); render(); fitWidth(); refreshBar();
  if(typeof syncPrefsUI === 'function') syncPrefsUI();   // 由 UI 之外触发时（如点 trunc 圆点）也要同步下拉框
}

/* ---------- C4-3：历史版本（本机快照时间线） ----------
   只靠 Ctrl+Z 有个致命缺口：撤销栈在内存里，一关页面就没了。
   所以另外在 localStorage 里留一串「历史快照」—— 按槽隔离（跟主存档一样），
   最多 HIST_MAX 份环形覆盖，两次之间至少隔 HIST_GAP，内容没变就不记。
   一条铁律：**历史写不进去时静默放弃，绝不打扰用户，更不影响主存档** ——
   它是锦上添花，主存档才是命根子。 */
