/* ---------- 全屏（连工具栏一起隐藏的真正沉浸） ---------- */
function fsEl(){ return document.documentElement; }
function fsActive(){
  return !!(document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement);
}
/* 「沉浸」= 真全屏，或用不了 API 时的降级模式：二者都把工具栏藏起来 */
function fsImmerse(){ return fsActive() || !!fsFallback; }
let fsTipTimer = 0, fsWasIn = false;
function fsTip(msg){
  const t = document.getElementById('fs-tip');
  if(!t) return;
  clearTimeout(fsTipTimer);
  if(!msg){ t.classList.remove('show'); return; }
  t.textContent = msg; t.classList.add('show');
  fsTipTimer = setTimeout(() => t.classList.remove('show'), 3200);
}
function fsSyncUI(){
  const immersive = fsImmerse();
  if(immersive && !fsWasIn) fsTip(tr('工具栏已隐藏 · 鼠标移到屏幕最顶端可唤出 · Esc / F 退出'));
  fsWasIn = immersive;
  if(immersive) fsEl().setAttribute('data-fs','1');
  else { fsEl().removeAttribute('data-fs'); headerEl.classList.remove('peek'); fsTip(false); }
  const b = document.getElementById('btn-fs');
  if(b){
    b.innerHTML = immersive ? tr('⛶ 退出全屏') : tr('⛶ 全屏');
    b.title = immersive ? tr('退出全屏（Esc / F11 / F）') : tr('全屏显示（F11 或 F）');
  }
  syncHeader();
}
function fsEnterFallback(msg){
  fsFallback = true; fsSyncUI();
  if(msg) toast(msg);
}
function toggleFullscreen(){
  const el = fsEl();
  /* 已在全屏 / 沉浸模式：退出 */
  if(fsImmerse()){
    if(fsFallback){ fsFallback = false; fsSyncUI(); return; }
    const x = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen;
    if(x){ try{ x.call(document); }catch(e){} }
    setTimeout(fsSyncUI, 120);          // 事件没触发时的兜底同步
    return;
  }
  const r = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
  if(!r){ fsEnterFallback(tr('这个环境不允许浏览器全屏，已隐藏工具栏进入沉浸模式；也可用系统 F11')); return; }
  try{
    const p = r.call(el);
    if(p && typeof p.then === 'function'){
      p.then(() => fsSyncUI())
       .catch(() => fsEnterFallback(tr('浏览器拒绝了全屏请求，已改为沉浸模式（工具栏已隐藏）')));
    }
    setTimeout(fsSyncUI, 150);
  }catch(e){ fsEnterFallback(tr('全屏切换失败，已改为沉浸模式（工具栏已隐藏）')); }
}
/* 全屏里把鼠标移到屏幕最顶端，工具栏滑下来；移开自动收回去 */
function fsAutoPeek(clientY){
  if(!fsImmerse()) return;
  if(clientY <= 8) headerEl.classList.add('peek');
  else if(headerEl.classList.contains('peek') && clientY > headerEl.offsetHeight + 24) headerEl.classList.remove('peek');
}
headerEl.addEventListener('mouseleave', () => { if(fsImmerse()) headerEl.classList.remove('peek'); });
['fullscreenchange','webkitfullscreenchange','msfullscreenchange'].forEach(t =>
  document.addEventListener(t, () => { fsSyncUI(); setTimeout(() => { syncHeader(); applyTransform(); }, 60); }));
document.getElementById('btn-fs').onclick   = () => toggleFullscreen();
(() => {
  const x = document.getElementById('fs-exit');
  if(x) x.onclick = () => toggleFullscreen();
})();

