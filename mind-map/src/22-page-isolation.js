/* =====================================================================
   多页面隔离：同时开好几个工具页面时，画布内容必须各存各的
   —— localStorage 是「同源共享」的，光靠它必然串味；
      所以给每个标签页发一个 id 存进 sessionStorage（sessionStorage 是按标签页隔离的），
      每个标签页在 localStorage 里各占一个存档槽，互不覆盖。
   ===================================================================== */
const TAB_KEY    = STORE_KEY + ':tab';        // sessionStorage：本标签页的 id
const SLOT_INDEX = STORE_KEY + ':slots';      // localStorage：所有槽的登记表 { id: {name, at, closed} }
const CLAIM_IDLE = 90 * 1000;                 // 别的标签页多久没心跳，才允许认领它的槽
const SLOT_TTL   = 7 * 24 * 3600 * 1000;      // 槽保留 7 天
const SLOT_MAX   = 24;                        // 最多留 24 个槽，防止无限膨胀
let slotId = '';

function slotKey(id){ return STORE_KEY + ':slot:' + id; }
function newId(){
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}
function readSlots(){
  try{ return JSON.parse(localStorage.getItem(SLOT_INDEX) || '{}') || {}; }catch(e){ return {}; }
}
function writeSlots(s){
  try{ localStorage.setItem(SLOT_INDEX, JSON.stringify(s)); }catch(e){}
}
/* 认领一个存档槽：
   1) 自己在 sessionStorage 里还有 id（＝本标签页刷新过）→ 继续用自己的槽
   2) 否则挑一个「别的标签页已经不用了」的槽继承 —— 优先刚被关闭的，其次是超时没心跳的
   3) 都不合适 → 开一个新槽（空白 */
function claimSlot(){
  let id = '';
  try{ id = sessionStorage.getItem(TAB_KEY) || ''; }catch(e){}
  const slots = readSlots();
  const now = Date.now();

  if(id && slots[id]){ slotId = id; touchSlot(); return; }
  if(!id) id = newId();

  /* 挑可继承的：显式关闭过的（closed）优先，其次心跳超时的；同类中取「最近一个」 */
  let best = null, bestScore = -1;
  Object.keys(slots).forEach(k => {
    const s = slots[k];
    if(!s) return;
    const okToTake = s.closed ? true : (now - (s.at || 0) > CLAIM_IDLE);
    if(!okToTake) return;
    const score = (s.closed ? 1e15 : 0) + (s.at || 0);
    if(score > bestScore){ bestScore = score; best = k; }
  });

  if(best){
    /* 继承那个槽的存档：把它的内容搬到我的槽里 */
    try{
      const old = localStorage.getItem(slotKey(best));
      if(old) localStorage.setItem(slotKey(id), old);
      localStorage.removeItem(slotKey(best));
    }catch(e){}
    delete slots[best];
  }
  slotId = id;
  try{ sessionStorage.setItem(TAB_KEY, id); }catch(e){}
  slots[id] = { name: '', at: now, closed: false };
  pruneSlots(slots);
  writeSlots(slots);
}
/* 心跳：告诉别的标签页「这个槽我还活着，别抢」 */
function touchSlot(){
  const slots = readSlots();
  if(!slots[slotId]) slots[slotId] = { name: '', at: Date.now(), closed: false };
  slots[slotId].at = Date.now();
  slots[slotId].closed = false;
  writeSlots(slots);
}
function nameSlot(name){
  const slots = readSlots();
  if(slots[slotId]){ slots[slotId].name = String(name || '').slice(0, 60); slots[slotId].at = Date.now(); writeSlots(slots); }
}
/* 清理过期 / 超量的槽 */
function pruneSlots(slots){
  const now = Date.now();
  Object.keys(slots).forEach(k => {
    const s = slots[k];
    if(!s || now - (s.at || 0) > SLOT_TTL){ dropSlot(slots, k); }
  });
  let keys = Object.keys(slots);
  if(keys.length > SLOT_MAX){
    keys.sort((a, b) => (slots[a].at || 0) - (slots[b].at || 0));
    keys.slice(0, keys.length - SLOT_MAX).forEach(k => {
      if(k === slotId) return;                       // 永远不要删自己
      dropSlot(slots, k);
    });
  }
}
/* 删槽要连它的历史快照一起删 —— 不然槽没了、快照还在，白占着本就紧张的空间 */
function dropSlot(slots, k){
  delete slots[k];
  try{ localStorage.removeItem(slotKey(k)); localStorage.removeItem(histKey(k)); }catch(e){}
}
/* 关页面时把自己的槽标记为「已关闭」，下次打开可以立刻继承（不用等 90 秒） */
function releaseSlot(){
  try{
    const slots = readSlots();
    if(slots[slotId]){ slots[slotId].closed = true; slots[slotId].at = Date.now(); writeSlots(slots); }
  }catch(e){}
}

/* 视图偏好：主题 / 画布底纹 / 分支配色 / 显示到第几层（0 = 全部） */
let theme = 'light', bgStyle = 'dots', paletteKey = 'vivid', viewDepth = 0, hintOn = true;
/* C3：布局方向（'mind' 左→右 / 'org' 上→下）。
   和主题、层级一样属于「看的方式」，所以放在偏好里一起存 —— 但**不进导图数据**：
   同一份图换个布局看，数据一个字节都不该变。
   声明放在这里（而不是布局函数的旁边）是为了让 normalizePrefs / savePrefs 不会有 TDZ 风险。 */
const LAYOUT_KEYS = /^(mind|org)$/;
let layoutMode = 'mind';
function isVert(){ return layoutMode === 'org'; }
/* 字体方案：clear = 英文 Segoe UI + 中文微软雅黑（默认）｜yahei = 中英统一雅黑｜deng = 等线
   hei = 黑体｜song = 宋体｜sys = 系统默认。界面 + 导出 PNG/Word/PPT 全部跟着变 */
let fontKey = 'clear';
/* 节点字号档位：s 小 / m 标准（默认） / l 大 / xl 特大 —— 除根节点外所有节点同字号 */
let nodeFsKey = 'm';
/* 节点字重方案：level = 层级区分（默认） / flat = 全部常规 / bold = 全部加粗 */
let nodeWeightKey = 'level';
/* 节点宽度档位：n 窄 / m 标准（默认） / w 宽 / x 超宽 / auto 自适应（按内容伸缩，最宽 420px） */
let nodeWKey = 'm';
/* v56：文字样式偏好。四级作用域里的 L1 全局 / L2 按类型，是「看的方式」，
   只经 savePrefs() 落 PREFS_KEY，绝不进 serialize() / 撤销栈 / 导出数据。
   声明放在这里与 layoutMode 同段，避免 normalizePrefs / savePrefs 的 TDZ。 */
let fontPref = { global: {}, node: {}, bd: {}, gb: {} };
/* ---------- v62：工具栏 A 方案「单行命令栏」的偏好数据 ----------
   HDR_CMDS 是全部 34 个命令按钮的唯一名册（id + 所属「⋯ 更多工具」分组），
   HDR_PRIMARY_DEFAULT 是默认常驻工具栏的 17 个（v70 按用户指定顺序）；用户在「自定义常用按钮」面板
   勾选 / 排序后写进 hdrPrimaryPref，随 savePrefs() 落 PREFS_KEY。
   与布局 / 语言一样是「看的方式」：不进 serialize()、不压撤销栈。
   9 个设置下拉（层级/布局/字体/字号/粗细/宽度/主题/背景/配色）不在此列 ——
   它们整体搬进了「⚙ 外观与视图」抽屉，不属于「常用按钮」的范畴。 */
const HDR_CMDS = [
  { id: 'btn-import',     grp: 'file'   },
  { id: 'btn-new',        grp: 'file'   },
  { id: 'btn-tpl',        grp: 'file'   },
  { id: 'btn-open',       grp: 'file'   },
  { id: 'btn-export',     grp: 'file'   },
  { id: 'btn-print',      grp: 'file'   },
  { id: 'btn-bak',        grp: 'data'   },
  { id: 'btn-outline',    grp: 'data'   },
  { id: 'btn-stats',      grp: 'data'   },
  { id: 'btn-help',       grp: 'data'   },
  { id: 'btn-fontstyle',  grp: 'data'   },
  { id: 'btn-hist',       grp: 'panels' },
  { id: 'btn-ws',         grp: 'panels' },
  { id: 'btn-steps',      grp: 'panels' },
  { id: 'btn-hint',       grp: 'panels' },
  { id: 'btn-fs',         grp: 'panels' },
  { id: 'btn-add',        grp: 'edit'   },
  { id: 'btn-sib',        grp: 'edit'   },
  { id: 'btn-edit',       grp: 'edit'   },
  { id: 'btn-up',         grp: 'edit'   },
  { id: 'btn-down',       grp: 'edit'   },
  { id: 'btn-delkids',    grp: 'edit'   },
  { id: 'btn-del',        grp: 'edit'   },
  { id: 'btn-undo',       grp: 'edit'   },
  { id: 'btn-redo',       grp: 'edit'   },
  { id: 'btn-expand',     grp: 'view'   },
  { id: 'btn-collapse',   grp: 'view'   },
  { id: 'btn-find',       grp: 'view'   },
  { id: 'btn-fit',        grp: 'view'   },
  { id: 'btn-100',        grp: 'view'   },
  { id: 'btn-zoom-out',   grp: 'view'   },
  { id: 'btn-zoom-in',    grp: 'view'   },
  { id: 'btn-reset-look', grp: 'look'   },
  { id: 'btn-clear',      grp: 'look'   }
];
/* v70：用户指定的 17 个默认常驻按钮，顺序即工具栏从左到右的顺序。 */
const HDR_PRIMARY_DEFAULT = ['btn-import','btn-new','btn-open','btn-export','btn-sib','btn-add',
  'btn-del','btn-undo','btn-redo','btn-bak','btn-expand','btn-collapse','btn-fit','btn-100',
  'btn-find','btn-outline','btn-fs'];
/* v70 迁移基线：v62–v69 的旧 8 个默认值。存档里恰好是这一组 = 从没自定义过 → 整体升级到新默认；
   只要用户动过（名单不同）就原样保留，绝不覆盖用户自定义。 */
const HDR_PRIMARY_LEGACY = ['btn-import','btn-new','btn-open','btn-export','btn-find','btn-add','btn-undo','btn-redo'];
let hdrPrimaryPref = HDR_PRIMARY_DEFAULT.slice();
/* 名册净化：只认 HDR_CMDS 里登记过的 id、去重、保序。localStorage / 旧偏好文件 /
   手改过的 JSON 都不许把脏 id 带进工具栏。声明在 normalizePrefs 之前，无 TDZ。 */
function hdrNormPrimary(list){
  const ok = new Set(HDR_CMDS.map(c => c.id));
  const out = [];
  (Array.isArray(list) ? list : []).forEach(id => {
    if(ok.has(id) && out.indexOf(id) < 0) out.push(id);
  });
  return out;
}
/* v70：老存档升级。只有「名单恰好等于旧 8 个默认」才替换成新 17 个；
   用户自定义过的（哪怕只是调了顺序）一律保留。空名单走新默认。 */
function hdrMigratePrimary(list){
  const n = hdrNormPrimary(list);
  if(!n.length) return HDR_PRIMARY_DEFAULT.slice();
  if(n.length === HDR_PRIMARY_LEGACY.length &&
     HDR_PRIMARY_LEGACY.every((id, i) => n[i] === id)) return HDR_PRIMARY_DEFAULT.slice();
  return n;
}

const headerEl   = document.querySelector('header');
/* fsFallback：浏览器不允许真·全屏时的「沉浸模式」标记（只隐藏工具栏，不调 Fullscreen API） */
var fsFallback = false;
const stage      = document.getElementById('stage');
const viewport   = document.getElementById('viewport');
const svg        = document.getElementById('edges');
const nodesLayer = document.getElementById('nodes');
const ctxMenu    = document.getElementById('ctx');
const toastEl    = document.getElementById('toast');
const selInfo    = document.getElementById('selinfo');
const docNameEl  = document.getElementById('docname');

let root = null, flat = [], scale = 1, tx = 0, ty = 0;
let selected = null, editing = null, undoStack = [], redoStack = [], sourceName = '';
let expFmt = '';                     // O4：上次用过的导出格式（data-fmt 值），下次打开面板标出来
/* 第 37 轮（2026-10-20 修正）：箭头流程文本的两种落点 —— 平级子树（默认）/ 串成链。
   false = 平级（箭头行删掉、各步骤并列）；true = 串成链（「A ↓ B」把 B 挂成 A 的子节点）。
   做成粘性偏好：导入面板的复选框写它、粘贴路径也读它，所以粘贴「两种都支持、默认平级」。 */
let arrowChainPref = false;
/* B6：多选集合。selected 仍是「主节点」（工具栏 / 右键 / F2 作用在它身上），
   selectedSet 记全部选中的节点；单选时它就只有一个元素。 */
let selectedSet = new Set();
/* A6：导出范围。放在这里是故意的 —— 自动备份（bkWriteNow）比下面的导出函数先执行到，
   提前声明可以避免它在「导出选中分支」期间读到未初始化的变量。 */
let exportScopeSel = false;   // 导出面板上「仅导出选中分支」是否勾选
let exportScoping  = false;   // 正在用临时根导出（此时 root 是副本，自动备份必须让路）

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- N5：节点语义图标 ----------
   只放固定的一小套（重点 / 风险 / 待确认 / 完成 / 已定稿）。
   存的是 key 而不是 emoji 本身：改图标、改叫法时数据不用跟着迁移，也能挡住手改 JSON 塞进来的乱码。 */
const MARKS = [
  { key: 'star', ic: '⭐', label: '重点' },
  { key: 'warn', ic: '❗', label: '风险' },
  { key: 'q',    ic: '❓', label: '待确认' },
  { key: 'done', ic: '✅', label: '完成' },
  { key: 'lock', ic: '🔒', label: '已定稿' },
];
const MARK_BY = {};
MARKS.forEach(m => { MARK_BY[m.key] = m; });
/* 认不出来的一律当「没标记」，不写进数据、也不画角标 */
function markKey(k){ return (k && MARK_BY[k]) ? k : null; }
function markOf(n){ return (n && n.mark && MARK_BY[n.mark]) || null; }

/* ---------- N2：节点完成态 ----------
   字段只有一个 `done`，**true 才写进数据**（和 note / mark / color 一个口径），
   所以老数据读进来、存回去、导出去，形状与 v27 完全一致。
   「进度」**不存**：它按「自己的全部下级」现算（口径与 totalNodes 一致，不含自己）。
   为什么派生 —— 存的进度会撒谎：勾了某个子节点，父节点存的那个百分比不会自己更新，
   除非每次改动都向上逐级重算（漏一处就永久错），而现算永远和事实一致，也省掉一次数据迁移。 */
function doneStat(n){
  let done = 0, total = 0;
  /* P2：概要主题是标注、不是任务 —— 它（和它下面挂的东西）不算进分支完成度 */
  (function w(x){ x.children.forEach(k => { if(k.sum) return; total++; if(k.done === true) done++; w(k); }); })(n);
  return { done, total };
}
function donePct(s){ return s.total ? Math.round(s.done / s.total * 100) : 0; }
