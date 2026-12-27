/* =====================================================================
   v62 顶栏：A 方案「单行命令栏」
   ---------------------------------------------------------------------
   顶栏只有一行：品牌 + 常驻命令按钮（用户自定义，默认 8 个）+ 右侧「⋯ / ⚙ / EN」。
   9 个设置下拉整体搬进「⚙ 外观与视图」抽屉；其余命令住进「⋯ 更多工具」面板
   （按功能分组 + 顶部筛选框 + 「自定义常用按钮」入口）。
   常驻按钮在当前宽度放不下时，从用户顺序的队尾开始逐个退回更多面板；
   每次重算都先 hdrAssign() 全量归位再量 —— 窗口拉宽后按钮自然回栏，
   v60.1 的教训（绝不按宽度缓存提前 return）继续有效。
   搬的是 DOM 节点不是克隆 —— id 唯一、事件监听不丢、getElementById 照常可用。
   jsdom 没有真实布局（scrollWidth 恒 0），收拢循环整体跳过，静态 DOM 保持默认。
   ===================================================================== */
const hdrBar   = document.getElementById('primary-bar');
const hdrRowEl = document.getElementById('hrow-main');
const hdrMoreBtn = document.getElementById('btn-more');
const hdrMorePanel = document.getElementById('morepanel');
/* 上次重算的「宽|语言|窄屏」签名，只作诊断记录，不是跳过重算的门闩 */
let hdrLastKey = '';
let hdrReTimer = 0;
/* 按偏好装配工具栏：勾选的常驻按钮按用户顺序进 #primary-bar，
   其余命令按名册顺序回到「⋯ 更多工具」里各自的分组。 */
function hdrAssign(){
  if(!hdrBar || !hdrMorePanel) return;
  hdrPrimaryPref = hdrNormPrimary(hdrPrimaryPref);
  /* 先按名册把全部命令按钮的引用抓到手 —— 命令池一旦 replaceChildren，
     按钮就脱离文档，getElementById 从此找不到它们（真浏览器与 jsdom 皆然），
     先清后找等于把 34 个按钮全部删掉。顺序绝不能反。 */
  const byId = {};
  HDR_CMDS.forEach(c => { byId[c.id] = document.getElementById(c.id); });
  hdrBar.replaceChildren();
  hdrPrimaryPref.forEach(id => {
    const el = byId[id];
    if(el) hdrBar.appendChild(el);
  });
  const inBar = new Set(hdrPrimaryPref);
  const pools = {};
  hdrMorePanel.querySelectorAll('.mp-items').forEach(box => {
    box.replaceChildren();
    pools[box.dataset.grp] = box;
  });
  HDR_CMDS.forEach(c => {
    if(inBar.has(c.id)) return;
    const el = byId[c.id];
    const pool = pools[c.grp];
    if(el && pool) pool.appendChild(el);
  });
}
/* 把栏里排最后的常驻按钮退回它所属的更多面板分组。 */
function hdrDemoteOne(){
  const kids = hdrBar.children;
  if(!kids.length) return false;
  const last = kids[kids.length - 1];
  const cmd = HDR_CMDS.find(c => c.id === last.id);
  if(!cmd) return false;
  const pool = hdrMorePanel.querySelector('.mp-items[data-grp="' + cmd.grp + '"]');
  if(!pool) return false;
  pool.appendChild(last);
  return true;
}
function hdrBalance(quiet){
  if(!hdrMoreBtn || !hdrMorePanel) return;
  const narrow = window.innerWidth <= 760;
  hdrLastKey = window.innerWidth + '|' + lang + '|' + narrow;
  hdrAssign();
  /* 收拢只在真浏览器里进行：jsdom 的 scrollWidth 恒 0 量不出溢出；
     窄屏走抽屉，栏里那几个常驻按钮怎么都放得下。 */
  if(narrow || !hdrRowEl || !(hdrRowEl.scrollWidth > hdrRowEl.clientWidth + 1)){
    hdrMoreBtn.setAttribute('aria-expanded', hdrMorePanel.classList.contains('open') ? 'true' : 'false');
    hdrQueueRecheck(quiet);
    return;
  }
  /* 溢出时从队尾开始退：队尾是用户排在最后的，最不心疼。
     退一个量一次 —— DOM 改动同步触发重排，scrollWidth 立刻反映新宽度。 */
  let guard = 0;
  while(guard++ < HDR_CMDS.length + 2 && hdrRowEl.scrollWidth > hdrRowEl.clientWidth + 1){
    if(!hdrDemoteOne()) break;
  }
  hdrMoreBtn.setAttribute('aria-expanded', hdrMorePanel.classList.contains('open') ? 'true' : 'false');
  hdrQueueRecheck(quiet);
}
/* 布局稳定后的幂等复核：不能只比较容器宽度 —— resize 事件常早于布局落地，
   那一帧量到的行宽属于中间态。无条件再算一次，quiet 让复核自己不再排队，
   收敛到一次为止。 */
function hdrQueueRecheck(quiet){
  if(quiet) return;
  clearTimeout(hdrReTimer);
  hdrReTimer = setTimeout(() => {
    hdrReTimer = 0;
    hdrLastKey = '';
    hdrBalance(true);
  }, 80);
}
if(hdrMoreBtn){
  hdrMoreBtn.onclick = e => {
    e.stopPropagation();
    /* 打开时清掉上次的筛选词，别让用户对着一个被过滤得只剩两项的面板发愣 */
    if(!hdrMorePanel.classList.contains('open')) mpFilterApply('');
    const mpf = document.getElementById('mp-filter');
    if(mpf) mpf.value = '';
    const open = hdrMorePanel.classList.toggle('open');
    hdrMoreBtn.setAttribute('aria-expanded', String(open));
  };
  document.addEventListener('click', e => {
    if(!hdrMorePanel.classList.contains('open')) return;
    if(hdrMorePanel.contains(e.target) || hdrMoreBtn.contains(e.target)) return;
    hdrMorePanel.classList.remove('open');
    hdrMoreBtn.setAttribute('aria-expanded', 'false');
  });
  /* 点了面板里的任何一个命令按钮，面板顺手收起 —— 命令已执行，菜单不必挡视线 */
  hdrMorePanel.addEventListener('click', e => {
    if(!e.target.closest('.mp-items .btn')) return;
    hdrMorePanel.classList.remove('open');
    hdrMoreBtn.setAttribute('aria-expanded', 'false');
  });
  /* resize 事件可能早于布局稳定：innerWidth 已是新值、容器 clientWidth 还是旧的，
     量出来的可用宽偏小会多退几个按钮，而且之后没有第二个 resize 来自愈。
     ResizeObserver 在容器宽度真正落地后再校准一次；只认宽度变化，
     免得自己搬按钮引起的高度变化把回调无限勾起来。jsdom 没有它就整段跳过。 */
  if(typeof ResizeObserver === 'function' && hdrRowEl){
    const hdrNav = hdrRowEl.parentNode;
    let hdrROW = 0, hdrROQueued = false;
    new ResizeObserver(entries => {
      const w = Math.round(entries[0].contentRect.width);
      if(w === hdrROW) return;
      hdrROW = w;
      if(hdrROQueued) return;
      hdrROQueued = true;
      requestAnimationFrame(() => {
        hdrROQueued = false;
        hdrLastKey = '';
        syncHeader();
      });
    }).observe(hdrNav);
  }
}
/* 「⋯ 更多工具」顶部的筛选框：44 个命令不再要求一眼扫完，打字即过滤 */
function mpFilterApply(qIn){
  if(!hdrMorePanel) return;
  const q = String(qIn || '').trim().toLowerCase();
  hdrMorePanel.querySelectorAll('.mp-items').forEach(box => {
    let vis = 0;
    Array.from(box.children).forEach(b => {
      const hit = !q || (b.textContent || '').toLowerCase().indexOf(q) >= 0;
      b.hidden = !hit;
      if(hit) vis++;
    });
    const grp = box.closest('.mp-grp');
    if(grp) grp.hidden = vis === 0;
  });
}
const mpFilterEl = document.getElementById('mp-filter');
if(mpFilterEl) mpFilterEl.addEventListener('input', () => mpFilterApply(mpFilterEl.value));

/* ---------- v62：「⚙ 外观与视图」抽屉 ---------- */
const setDrawerEl = document.getElementById('setdrawer');
function openSetDrawer(){ setDrawerEl.classList.add('show'); dlgOpenEl(setDrawerEl); }
function closeSetDrawer(){ setDrawerEl.classList.remove('show'); dlgCloseEl(setDrawerEl); }
const hdrCogBtn = document.getElementById('btn-cog');
if(hdrCogBtn) hdrCogBtn.onclick = e => { e.stopPropagation(); openSetDrawer(); };
const sdCloseBtn = document.getElementById('sd-close');
if(sdCloseBtn) sdCloseBtn.onclick = closeSetDrawer;
const sdOkBtn = document.getElementById('sd-ok');
if(sdOkBtn) sdOkBtn.onclick = closeSetDrawer;

/* ---------- v62：「自定义常用按钮」面板 ----------
   打开时把当前偏好复制进工作副本 hcWork，勾选 / 上下移都在副本上进行，
   点「完成」才写回 hdrPrimaryPref 并落盘；取消 / ✕ / Esc 直接丢掉改动。 */
const hcEl = document.getElementById('hcpanel');
let hcWork = [];
/* v62.1：顺序可见化 —— 列表不再按名册固定顺序渲染，而是
   「已勾选的按 hcWork 先后排前面（带序号徽章）→ 未勾选的按名册顺序排后面」。
   这样点 ↑↓ 行会真的挪动、序号跟着变；flashId 是刚被移动 / 勾选的那行，
   重绘后给它闪光反馈并滚到可视位置，用户一眼就知道「调整生效了」。 */
function hcPaint(flashId){
  const list = document.getElementById('hc-list');
  if(!list) return;
  list.replaceChildren();
  const rank = new Map(hcWork.map((id, i) => [id, i + 1]));   /* id → 工具栏位置（1 起） */
  /* 行序 = hcWork 本身（用户排的先后）→ 再接未勾选的（按名册序）。
     不能按名册序过滤勾选行 —— 那样徽章数字会乱跳（v62.1 反证咬过）。 */
  const order = hcWork.filter(id => rank.has(id) && HDR_CMDS.some(c => c.id === id))
    .concat(HDR_CMDS.filter(c => !rank.has(c.id)).map(c => c.id));
  order.forEach(id => {
    const c = HDR_CMDS.find(x => x.id === id);
    const btn = document.getElementById(c.id);
    const pos = rank.get(id) || 0;
    const row = document.createElement('div');
    row.className = 'hc-row';
    row.dataset.cmd = c.id;
    if(!pos) row.classList.add('hc-off');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = pos > 0;
    cb.setAttribute('aria-label', tr('常驻工具栏') + '：' + (btn ? btn.textContent : c.id));
    /* 序号徽章：数字 = 这颗按钮在常驻栏里的先后位置，点 ↑↓ 立刻变化 */
    const no = document.createElement('span');
    no.className = 'hc-no';
    no.textContent = pos ? String(pos) : '';
    const lb = document.createElement('span');
    lb.className = 'hc-lb';
    lb.textContent = btn ? btn.textContent : c.id;
    const up = document.createElement('button');
    up.type = 'button'; up.className = 'btn icon hc-mv'; up.textContent = '↑';
    up.title = tr('上移'); up.setAttribute('aria-label', tr('上移'));
    const dn = document.createElement('button');
    dn.type = 'button'; dn.className = 'btn icon hc-mv'; dn.textContent = '↓';
    dn.title = tr('下移'); dn.setAttribute('aria-label', tr('下移'));
    if(!pos){ up.disabled = true; dn.disabled = true; }
    else{
      up.disabled = pos === 1;                  /* 已经是第一个，置灰代替「点了没反应」 */
      dn.disabled = pos === hcWork.length;      /* 已经是最后一个 */
    }
    up.onclick = () => {
      const i = hcWork.indexOf(c.id);
      if(i > 0){ [hcWork[i - 1], hcWork[i]] = [hcWork[i], hcWork[i - 1]]; hcPaint(c.id); }
    };
    dn.onclick = () => {
      const i = hcWork.indexOf(c.id);
      if(i >= 0 && i < hcWork.length - 1){ [hcWork[i], hcWork[i + 1]] = [hcWork[i + 1], hcWork[i]]; hcPaint(c.id); }
    };
    cb.onchange = () => {
      if(cb.checked) hcWork.push(c.id);
      else hcWork = hcWork.filter(x => x !== c.id);
      hcPaint(c.id);   /* 勾 / 取消也让那行跳到新分区并闪光 */
    };
    row.appendChild(cb); row.appendChild(no); row.appendChild(lb); row.appendChild(up); row.appendChild(dn);
    list.appendChild(row);
  });
  if(flashId){
    const el = list.querySelector('[data-cmd="' + flashId + '"]');
    if(el){
      el.classList.add('hc-flash');
      setTimeout(() => el.classList.remove('hc-flash'), 760);
      if(el.scrollIntoView) el.scrollIntoView({ block:'nearest' });   /* jsdom 没有这个方法，守一下 */
    }
  }
}
function hcOpen(){
  hcWork = hdrNormPrimary(hdrPrimaryPref);
  hcPaint();
  hcEl.classList.add('show');
  dlgOpenEl(hcEl);
}
function hcClose(){ hcEl.classList.remove('show'); dlgCloseEl(hcEl); }
function hcApply(){
  hdrPrimaryPref = hdrNormPrimary(hcWork);
  savePrefs();
  hdrBalance();
  hcClose();
  toast(tr('工具栏已更新'), tr('没勾的按钮都在「⋯ 更多工具」里，随时可以再调'));
}
const hccBtn = document.getElementById('btn-hcc');
if(hccBtn) hccBtn.onclick = e => { e.stopPropagation(); hcOpen(); };
const hccCloseBtn = document.getElementById('hcc-close');
if(hccCloseBtn) hccCloseBtn.onclick = hcClose;
const hccCancelBtn = document.getElementById('hcc-cancel');
if(hccCancelBtn) hccCancelBtn.onclick = hcClose;
const hccOkBtn = document.getElementById('hcc-ok');
if(hccOkBtn) hccOkBtn.onclick = hcApply;
const hccResetBtn = document.getElementById('hcc-reset');
if(hccResetBtn) hccResetBtn.onclick = () => { hcWork = HDR_PRIMARY_DEFAULT.slice(); hcPaint(); };

function syncHeader(){
  hdrBalance();   /* v62：先按真实宽度把放不下的常驻按钮退回更多面板，再量顶栏高度 */
  /* 全屏（含沉浸模式）时画布顶到最上面，工具栏让位 */
  stage.style.top = ((typeof fsImmerse === 'function' && fsImmerse()) ? 0 : headerEl.offsetHeight) + 'px';
}

