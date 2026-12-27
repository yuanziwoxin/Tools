/* =====================================================================
   v40 · 语言切换的运行期
   ===================================================================== */
const langBtn = document.getElementById('btn-lang');
if(langBtn) langBtn.onclick = () => toggleLang();

/* 静态文案不靠 data-i18n 标注，而是直接翻 DOM 文本节点 + 常见属性。
   全站 45 个按钮、14 张浮层的文案本来就散在 HTML 里，逐条加属性要动几百行；
   而词表已经是「中文 → 英文」，直接拿它当字典更省事，也不会漏。
   两条红线：
     ① **只翻界面**。用户内容容器（画布节点 / 大纲行 / 历史·工作区·步骤列表）一律跳过 ——
        否则一张图里恰好叫「删除」的节点会被当成按钮翻掉。
     ② 原文先存到节点上（__zh），切回中文时原样还原，**不做反向查表** ——
        反向查表遇到一词多义就会串（'标准' 既是字号也是宽度，'清除' 出现在四个面板里）。 */
const I18N_SKIP = '#nodes, #frames, #rlabels, #ts-preview, #fst-inline-preview, #dragghost, #print-notes, #meas, ' +
                  '#ol-body, #hs-list, #ws-list, #sp-list, #tpl-grid, #st-body, #bk-tip, ' +
                  '[data-i18n-html], textarea, script, style';
const I18N_ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];

function i18nDom(){
  /* ① 整段 HTML（句子中间夹 <b> / <br> 的那些，按词条拆开翻会断句） */
  for(const el of document.querySelectorAll('[data-i18n-html]')){
    if(el.__zhHtml === undefined) el.__zhHtml = el.innerHTML;
    if(isEn()){
      const k = el.getAttribute('data-i18n-html');
      if(EN_HTML[k] !== undefined) el.innerHTML = EN_HTML[k];
    }else{
      el.innerHTML = el.__zhHtml;
    }
  }
  /* ② 文本节点 + 属性：先收集再改，避免边走边改 */
  const w = document.createTreeWalker(document.body,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(n){
        if(n.nodeType === 1 && n.matches(I18N_SKIP)) return NodeFilter.FILTER_REJECT;
        if(n.nodeType === 3 && !n.nodeValue.trim()) return NodeFilter.FILTER_SKIP;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
  const nodes = [];
  for(let n = w.nextNode(); n; n = w.nextNode()) nodes.push(n);

  for(const n of nodes){
    if(n.nodeType === 3){
      if(isEn()){
        const raw = n.nodeValue;
        const m = raw.match(/^([\s﻿]*)([\s\S]*?)([\s﻿]*)$/);
        const key = m ? m[2] : raw;
        if(!key || EN[key] === undefined) continue;
        n.__zh = raw;                       // 只在真的翻过时留底，没翻过的别记
        n.nodeValue = m[1] + EN[key] + m[3];
      }else if(n.__zh !== undefined){
        n.nodeValue = n.__zh;
        n.__zh = undefined;
      }
    }else{
      for(const a of I18N_ATTRS){
        const v = n.getAttribute(a);
        if(!v) continue;
        if(!n.__zhAttr) n.__zhAttr = {};
        /* 只在「当前值确实是词表里的中文原文」时才留底 —— 值若已经是被 JS 翻过的英文，
           记下来会让切回中文时还原成英文。 */
        if(n.__zhAttr[a] === undefined && EN[v] !== undefined) n.__zhAttr[a] = v;
        const src = n.__zhAttr[a] === undefined ? v : n.__zhAttr[a];
        if(EN[src] !== undefined) n.setAttribute(a, isEn() ? EN[src] : src);
      }
    }
  }
  /* ③ 被跳过的那批容器**自己身上**的属性还是要翻。
     跳过是为了别把用户内容（节点文字、大纲行、粘贴原文）当成界面文案，
     可 #ol-body 的 aria-label、textarea 的 placeholder 都是正经界面文案，不能被连带放弃。
     这里只翻元素自身属性，不进子树。 */
  for(const el of document.querySelectorAll(I18N_SKIP)){
    for(const a of I18N_ATTRS){
      const v = el.getAttribute(a);
      if(!v || EN[v] === undefined) continue;
      if(!el.__zhAttr) el.__zhAttr = {};
      if(el.__zhAttr[a] === undefined) el.__zhAttr[a] = v;
      el.setAttribute(a, isEn() ? EN[el.__zhAttr[a]] : el.__zhAttr[a]);
    }
  }
}

/* 切语言的总开关。三条：翻静态 DOM → 让动态区域按新语言重画 → 记住这次选择。
   注意：**画布上用户自己的节点不动**（那是用户内容，不是界面文案）。 */
function applyLang(v, persist){
  lang = LANG_OK.test(String(v || '')) ? v : 'zh';
  document.documentElement.setAttribute('lang', langTag());

  const h1 = document.querySelector('header h1');
  if(h1) h1.textContent = appName();
  if(langBtn){
    langBtn.textContent = isEn() ? '中文' : 'EN';          // 显示的是「点一下会变成什么」
    langBtn.title = isEn() ? tr('切换到中文') : '切换到 English';
    langBtn.setAttribute('aria-label', langBtn.title);
  }
  i18nDom();
  hdrLastKey = ''; hdrBalance();   /* v62：译名长度变了，单行的可用宽度要重算 */

  /* 全新用户刚打开就切语言：此刻画布上那句「中心主题」还是内置骨架的一部分，不是用户写的东西。
     只在「一点没动过」的状态下才把它跟着语言换掉 —— 撤销栈空（没改过任何东西）+ 只有一个节点
     + 没备注 / 链接 / 标记。用户一旦动过手，节点文字就是用户内容，一律不碰。
     （不做这一步的话，国际用户第一次切到英文会看到画布上孤零零一句中文。） */
  if(root && undoStack.length === 0 && !redoStack.length && !root.children.length &&
     (root.text === '中心主题' || root.text === 'Central topic') &&
     !root.note && !root.link && !root.mark){
    root.text = tr('中心主题');
  }

  /* 动态区域：这些是 render* 现拼的字符串，静态翻译够不着，得重画一遍 */
  if(root){
    syncTitle();
    render();
    refreshBar();
    syncEmptyTip();
    renderTplGrid();
    if(outlineOpen) renderOutline();
    if(statsEl.classList.contains('show')) renderStats();
    if(histEl.classList.contains('show')) renderHist();
    if(wsEl.classList.contains('show')) renderWs();
    if(stepsEl.classList.contains('show')) renderSteps();
    if(helpEl.classList.contains('show')){
      /* 快捷键面板靠 data-built 只构建一次，换语言必须让它重来一遍 */
      const hp = document.getElementById('hp-body'); if(hp) hp.removeAttribute('data-built');
      renderHelp();
    }
    if(bulkEl.classList.contains('show')) syncBulkCounts();
    if(exportEl.classList.contains('show')) exportScopeSyncUI();
    if(bpanelEl.classList.contains('show')) bkUpdateUI();
    if(findBarEl.classList.contains('show')) findUpdateCnt();
    if(fontstyleEl.classList.contains('show')) tsSyncUI();
  }
  /* 启动那一次不写盘：prefs 是「用户选过的偏好」，不是「打开过」的痕迹 */
  if(persist !== false) savePrefs();
}
function toggleLang(){ applyLang(isEn() ? 'zh' : 'en'); }

/* ---------- 启动 ---------- */
/* 先认领本标签页专属的存档槽，再读存档 —— 顺序不能反，否则会读到别的页面的内容 */
claimSlot();
const __prefs = loadPrefs();
if(__prefs){
  theme = __prefs.theme || 'light';
  bgStyle = __prefs.bgStyle || __prefs.bg || 'dots';
  paletteKey = (PALETTES[__prefs.paletteKey] || PALETTES[__prefs.palette]) ? (__prefs.paletteKey || __prefs.palette) : 'vivid';
  viewDepth = __prefs.viewDepth || 0;
  layoutMode = LAYOUT_KEYS.test(__prefs.layoutMode || '') ? __prefs.layoutMode : 'mind';
  hintOn = (__prefs.hintOn === undefined) ? true : !!__prefs.hintOn;
  saveViaDialog = (__prefs.saveViaDialog === undefined) ? true : !!__prefs.saveViaDialog;
  fontKey = __prefs.fontKey || 'clear';
  nodeFsKey = __prefs.nodeFsKey || 'm';
  nodeWeightKey = __prefs.nodeWeightKey || 'level';
  nodeWKey = __prefs.nodeWKey || 'm';
  fontPref = tsPrefNorm(__prefs.fontStyle);
  expFmt = __prefs.expFmt || '';
  arrowChainPref = !!__prefs.arrowChain;          // 第 37 轮修正：默认 false（平级），勾过才 true
  lang = LANG_OK.test(__prefs.lang || '') ? __prefs.lang : 'zh';
  /* v62：常驻按钮名单（已在 normalizePrefs 里净化过）；
     v71：导出件带来的显式名单原样用（含空名单）；本机偏好里的空名单仍走新默认 */
  const __hpPref = hdrNormPrimary(__prefs.hdrPrimary);
  hdrPrimaryPref = (__prefs.hdrPrimaryExplicit || __hpPref.length) ? __hpPref : HDR_PRIMARY_DEFAULT.slice();
}
applyPrefs(); syncPrefsUI();
/* v50：导出件里内联的原图先灌回本源 —— 之后任何放大 / 导出都直接命中内存，
   不用等 IndexedDB 事务落地，也不会因为「对方从没插过图」而丢图。 */
imgBootInline(IMG_DATA);
const __savedTree = loadSaved();
root = build(__savedTree || localizeTree(DATA), 0);
syncHeader();
render();
fitWidth();
refreshBar();
/* v40：语言必须在第一帧画完之后再落 —— 它要翻 DOM、还要让各动态区域重画一遍 */
applyLang(lang, false);
if(!__savedTree && !root.children.length) openWelcome();
else if(__savedTree) toast(tr('已载入上次编辑的导图'));
syncTitle();
bkInit();   // 恢复上次的备份目录句柄（需要权限时会在面板里提示「恢复」）

/* 多页面隔离的配套：心跳 + 关页面时释放槽，让下一个页面能立刻继承 */
setInterval(touchSlot, 10000);
window.addEventListener('beforeunload', releaseSlot);
window.addEventListener('pagehide', releaseSlot);
document.addEventListener('visibilitychange', () => { if(!document.hidden) touchSlot(); });
/* v50：保守回收没有任何存档 / 快照 / 当前画布引用的原图。本次会话写过的永不删，
   浏览器不给用 IndexedDB 时连定时器都不排 —— 启动路径零异步。 */
if(imgIdbOk()) setTimeout(() => { imgGc().catch(() => {}); }, 8000);
/* v61：启动几何稳定化。三个时机都走带尺寸校验的 geomStableRecheck()，
   不设一次性门闩 —— 早到的那次若尺寸还没变就什么都不做，晚到的仍能兜住；
   renderSoon() 自身按帧合并，重复调用也只会补渲一次。
   window.load 覆盖图片 / 样式 / 布局全落地；document.fonts.ready 覆盖字体度量晚到；
   250ms 兜底覆盖「load 已过」或某张坏图把 load 挂住的情况。 */
window.addEventListener('load', geomStableRecheck, { once:true });
if(document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function')
  document.fonts.ready.then(geomStableRecheck).catch(() => {});
setTimeout(geomStableRecheck, 250);
</script>
