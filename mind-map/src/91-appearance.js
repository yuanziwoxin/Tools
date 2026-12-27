/* ---------- 外观 / 层级 ---------- */
const depthSel   = document.getElementById('sel-depth');
const themeSel   = document.getElementById('sel-theme');
const bgSel      = document.getElementById('sel-bg');
const paletteSel = document.getElementById('sel-palette');
const fontSel    = document.getElementById('sel-font');
const fsSel      = document.getElementById('sel-fs');
const weightSel  = document.getElementById('sel-weight');
const nodewSel   = document.getElementById('sel-nodew');
const layoutSel  = document.getElementById('sel-layout');
depthSel.onchange   = () => setViewDepth(parseInt(depthSel.value, 10));
themeSel.onchange   = () => setTheme(themeSel.value);
bgSel.onchange      = () => setBg(bgSel.value);
paletteSel.onchange = () => setPalette(paletteSel.value);
if(fontSel)   fontSel.onchange   = () => setFont(fontSel.value);
if(fsSel)     fsSel.onchange     = () => setNodeFs(fsSel.value);
if(weightSel) weightSel.onchange = () => setNodeWeight(weightSel.value);
if(nodewSel)  nodewSel.onchange  = () => setNodeW(nodewSel.value);
if(layoutSel) layoutSel.onchange = () => setLayout(layoutSel.value);
const resetLookBtn = document.getElementById('btn-reset-look');
if(resetLookBtn) resetLookBtn.onclick = restoreDefaultLook;

/* 选完就把焦点放开：下拉选完仍然挂着焦点，之后鼠标在工具栏上滚滚轮，
   浏览器会当成"继续改这个下拉"，选项被悄悄改掉（主题莫名变成深色就是这么来的）。 */
[depthSel, themeSel, bgSel, paletteSel, fontSel, fsSel, weightSel, nodewSel, layoutSel]
  .forEach(s => { if(s) s.addEventListener('change', () => s.blur()); });

function syncPrefsUI(){
  depthSel.value = String(viewDepth);
  themeSel.value = theme;
  bgSel.value = bgStyle;
  paletteSel.value = paletteKey;
  if(fontSel)   fontSel.value   = fontKey;
  if(fsSel)     fsSel.value     = nodeFsKey;
  if(weightSel) weightSel.value = nodeWeightKey;
  if(nodewSel)  nodewSel.value  = nodeWKey;
  if(layoutSel) layoutSel.value = layoutMode;
  if(typeof tsSyncUI === 'function') tsSyncUI();
}
window.addEventListener('resize', () => { syncHeader(); applyTransform(); });


