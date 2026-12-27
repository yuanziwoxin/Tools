/* =====================================================================
   文档解析：把 Markdown / 文本 / 编号大纲 转成树
   ===================================================================== */
/* ====== 文档解析 BEGIN ====== */
const MAX_IMPORT_NODES = 900;

/* 去掉 Markdown 的行内标记 */
function stripInline(s){
  let x = String(s);
  x = x.replace(/!\[[^\]]*\]\([^)]*\)/g, '');            // 图片
  x = x.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');          // 链接
  x = x.replace(/`{1,3}([^`]*)`{1,3}/g, '$1');            // 行内代码
  /* 强调标记：`*…*` 照旧；`_…_` 要求两侧是词边界 —— 否则 `run_id` / `step_id`
     里那两个下划线会被当成一对斜体标记，中间的 `id` / `step` 直接被吃掉（变成 runid / stepid） */
  x = x.replace(/\*\*(.+?)\*\*/g, '$1');                        // 加粗 **…**
  x = x.replace(/(^|[^\w])__([^_]+?)__(?![\w])/g, '$1$2');      // 加粗 __…__
  x = x.replace(/\*([^*]+?)\*/g, '$1');                         // 斜体 *…*
  x = x.replace(/(^|[^\w])_([^_]+?)_(?![\w])/g, '$1$2');        // 斜体 _…_（单词中间的下划线不算）
  x = x.replace(/<[a-zA-Z/][^>]{0,60}>/g, '');            // 行内 HTML
  x = x.replace(/\\([\\`*_{}\[\]()#+\-.!])/g, '$1');      // Markdown 转义还原（1\.1 → 1.1）
  x = x.replace(/[ \t]{2,}/g, ' ');
  return x.trim();
}

/* 行首编号前缀：1. / 1.1.2 / 一、/ （二）/ 第3章 / 12) —— 不会误伤 “2026 年计划” 这类纯数字开头 */
const NUM_PREFIX =
  /^(?:(?:\d{1,3}(?:\.\d{1,3}){1,5}[.、)]?)|(?:\d{1,3}[、).])|(?:第\s*[0-9一二三四五六七八九十百]{1,4}\s*[章节篇部讲])|(?:[（(][0-9一二三四五六七八九十]{1,4}[）)])|(?:[一二三四五六七八九十]{1,3}[、.]))\s*/;
function stripNumber(s, keep){ return keep ? s : String(s).replace(NUM_PREFIX, '').trim(); }

/* ---------- Markdown 表格 → 缩进列表 ----------
   表格直接看是二维的，导成一维层级时按「首列当节点、其余列当子节点（列名：值）」最顺读。
   这里先把它改写成下面大纲解析器认得的缩进列表，导入文档和粘贴生成子树就共用一套逻辑了。 */
function splitTableRow(t){
  return t.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => stripInline(c));
}
function isTableSep(t){ return /^\|?[\s:\-|]+\|?$/.test(t.trim()) && /-/.test(t); }
function isTableLine(t){ return /^\|/.test(t) && t.indexOf('|', 1) >= 0; }
/* 「名称：说明」拆成两层：节点＝冒号前，子节点＝冒号后。
   半角冒号要求后面跟空格，且前半不能是协议名 / 不能以句末标点收尾，避免把 http://… 这类切开。 */
function splitColon(s){
  const x = String(s).trim();
  const m = /^(.{1,30}?)[：]\s*(.+)$/.exec(x) || /^(.{1,30}?)[:]\s+(.+)$/.exec(x);
  if(!m) return null;
  const a = m[1].trim(), b = m[2].trim();
  if(!a || !b) return null;
  if(/[，。！？；,.;!?]$/.test(a)) return null;
  if(/^(?:https?|ftp|mailto|file|data|tel)$/i.test(a)) return null;
  return [a, b];
}

/* 把节点裁剪到最大层级 */
function pruneTo(root, maxDepth){
  let cut = 0;
  (function walk(n, d){
    if(d >= maxDepth){
      n.children.forEach(c => { cut += 1 + totalNodes(c); });
      n.children = [];
      return;
    }
    n.children.forEach(c => walk(c, d + 1));
  })(root, 0);
  return cut;
}
function totalNodes(n){
  let c = 0;
  (function w(x){ x.children.forEach(k => { c++; w(k); }); })(n);
  return c;
}
function maxDepthOf(n, d){
  let m = d;
  n.children.forEach(c => { m = Math.max(m, maxDepthOf(c, d + 1)); });
  return m;
}

/*
 * 解析主体。
 * 识别四种结构（按优先级）：Markdown 标题 → 缩进/编号列表 → 编号大纲 → 逐行文本兜底。
 * 代码块（``` 或 ~~~ 包裹）内部一律跳过，避免把源码当成正文。
 */
/* N2：Markdown 的完成态往返。
   写出时在标题行**末尾**加 ` ✅` —— 不破坏 `#` 标题结构（整篇大纲还是标题树），
   GitHub / Obsidian / Typora 里也一眼看得见。（不用 `- [x]` 开头：那要求把整篇
   标题大纲改成列表项，会把既有的「按 # 层级回读」这条往返路径整个推翻。）
   回读时四种写法都认：行首 `[x]` / 行尾 `[x]` / 行首 ✅ / 行尾 ✅；
   未勾的 `[ ]` 只摘掉方括号、不算完成，别家清单导进来标题才干净。 */
/* N3：从「整行就是一个 Markdown 链接」里摘出文字与地址。
   只认整行（前面不许有多余内容），并且**只收 linkKind 认得出的 url** ——
   否则 `javascript:alert(1)` 之流会被堂而皇之地当成链接导进来。
   地址里的空格 / 括号要写成 `<地址>`，这里两种写法都认。 */
function splitLinkMark(raw){
  const s = String(raw == null ? '' : raw).trim();
  const m = /^\[([^\]]*)\]\(\s*(?:<([^>]*)>|([^)\s]+))\s*\)(.*)$/.exec(s);
  if(!m) return { text: s, link: '' };
  const u = linkNorm(m[2] || m[3] || '');
  if(linkKind(u) !== 'url') return { text: s, link: '' };
  const t = String(m[1] || '').trim(), rest = String(m[4] || '').trim();
  return { text: rest ? (t + ' ' + rest) : t, link: u };
}
function splitDoneMark(raw){
  let t = String(raw == null ? '' : raw).trim();
  let done = false, m;
  if((m = /^\[([ xX])\]\s*/.exec(t))){ if(m[1].toLowerCase() === 'x') done = true; t = t.slice(m[0].length).trim(); }
  if(/^[✅✔☑]\s*/.test(t)){ done = true; t = t.replace(/^[✅✔☑]\s*/, '').trim(); }
  if((m = /\s*\[([ xX])\]$/.exec(t))){ if(m[1].toLowerCase() === 'x') done = true; t = t.slice(0, m.index).trim(); }
  if(/[✅✔☑]$/.test(t)){ done = true; t = t.replace(/\s*[✅✔☑]$/, '').trim(); }
  return { text: t, done };
}

/* 第 37 轮：箭头流程文本 —— 「A / ↓ / B」里箭头**独占一行**的那些行。
   判定：整行 trim 之后只剩「箭头字符 + 空白」，且至少含一个箭头字符。
     收  ：↓ ⇓ ⬇ ⏬ → ⇒ ➜ ➔ ➡ ⟶ ↔ ↕ ⇔（重复也收：↓↓↓ / → →）
           以及 ASCII 的 -> --> => ==>（先归一成一个箭头再走同一条判定）
     不收：|（表格）、v / V（字母）、---（分隔线，前面那条分支早就 return 了）、
           行内箭头「温度 ↓」「A → B」
   **为什么限定「整行」**：节点名字里本来就可能带箭头（「温度 ↓」「耗时 → 3s」），
   只有整行都是箭头时才敢当分隔符处理 —— 宁可漏，不可抢。
   ASCII 箭头归一这一步是必要的：`-[-=]*>` 这种写法在流程图文本里太常见，
   不归一就得再写一遍「整行只剩箭头」的规则，两条规则分开必然会在某天走岔。 */
const ARROW_CHARS = '\u2193\u21d3\u2b07\u23ec\u2192\u21d2\u2794\u279c\u27a1\u27f6\u2194\u2195\u21d4';
const ARROW_ONLY_RE = new RegExp('^[' + ARROW_CHARS + '\\s]+$');
const ARROW_HAS_RE  = new RegExp('[' + ARROW_CHARS + ']');
function isArrowLine(t){
  const s = String(t == null ? '' : t);
  const norm = s.replace(/[-=]+>/g, '\u2193');      // -> --> => ==> → ↓
  /* 整行只剩「箭头字符 + 空白」，且至少含一个真箭头（`-` `=` 单独一行不算）。
     空串天然过不了这两关（`[...]+` 至少要吃一个字符），所以不必再单独判一次空；
     调用方给的本来就是 trim 过的行，这里也不必再 trim 一遍 —— 反证里把这两句
     分别删掉都测不出差别，留着只会让人以为它们被谁守着。 */
  if(!ARROW_ONLY_RE.test(norm)) return false;
  return ARROW_HAS_RE.test(norm);
}

function parseDoc(raw, opts){
  opts = opts || {};
  const maxDepth = opts.maxDepth || 99;
  const keepNum  = opts.keepNum !== false;
  const root = { text: opts.rootName || tr('文档大纲'), children: [] };
  const rawText = String(raw).replace(/\r\n?/g, '\n');
  const srcText = rawText;
  const colonSplit = !!opts.colonSplit;                // 「名称：说明」拆成两层（粘贴生成子树时用）
  /* 第 37 轮：箭头串联开关。关掉 = 只把箭头行删掉、步骤平级（导入面板那个复选框）。
     注意「箭头行不落成节点」是**无条件**的，不受这个开关管 —— 一个名字叫「↓」的节点永远是垃圾。 */
  const arrowChain = !!opts.arrowChain;            // 第 37 轮修正：默认 false（平级），仅显式 true 才串成链
  /* 表格在改写后已经变成列表了，识别模式要单独看原文，否则会显示成「列表缩进」 */
  const hasTable = rawText.split('\n').filter(l => /^\s*\|.+\|\s*$/.test(l)).length >= 2;
  // 文档里是否存在 Markdown 标题？有标题时默认只取结构，否则正文列表会把导图撑爆
  const hasHeadings = /(^|\n)#{1,6}\s+\S/.test(srcText);
  const includeList = !!opts.includeList;

  const heads = [{ level: -1, depth: 0, node: root }];   // 标题栈（level 归一化前的原始级别）
  let bullets = [];                                      // 列表栈 {indent, node}
  let nums = [];                                         // 编号栈 {level, node}：局部有效，换标题即重置
  let inCode = false, count = 0, sawHeading = false, sawBullet = false, sawNumber = false, sawArrow = false;
  /* C2：Markdown 备注回填用 —— noteTarget 是「最后一个落成的节点」，noteLine 是正在追加的备注 */
  let noteLine = null, noteTarget = null;
  /* v68：`> 导图：{json}` 私有元数据的收集器。节点级字段（外框/概要/分组/编号）
     就地挂 noteTarget；整图级的分组框定义与联系线攒到这里，收尾时挂到结果根。 */
  const mmGroups = [], mmLinks = [];
  /* 第 37 轮：箭头串联用 —— lastNode 是「上一个落成的**主**节点」，lastDepth 是它的层数。
     之所以要单独记一份而不去问 parent.children.length：链的落点必须精确到**那一个节点**，
     而冒号子节点（colonSplit）和表格列也会调 push，它们**不算**主节点、
     不能当下一个链节的父（「名称：说明」里的「说明」下面再挂流程，读起来是错的）。 */
  let lastNode = null, lastDepth = 0;
  let arrowTo = null;                                 // 待串联的目标 { node, depth }，吃一次即清
  /* N3：本行是不是「整行就是一个 Markdown 链接」。
     **必须在 stripInline 之前判** —— 它会把 `[文字](url)` 压成「文字」，等它跑完链接就找不回来了。
     所以这里先剥掉行首的列表 / 标题 / 引用标记，对剩下的原文判一次，命中就把链接暂存到 rowLink，
     由 push() 落成节点时挂上。这样标题 / 列表 / 编号 / 表格 / 兜底五条分支都自动覆盖，
     不用每条各写一遍（也就不会漏）。 */
  let rowLink = '';

  const stat = { created: 0, cutDepth: 0, cutCount: false };
  /* depth 只在「主节点」落成时才传 —— 它同时是「更新 lastNode / lastDepth」的信号。
     冒号子节点、表格列不传，于是链的落点不会被它们顶掉。 */
  const push = (parent, node, depth) => {
    if(count >= MAX_IMPORT_NODES){ stat.cutCount = true; return false; }
    /* N2：完成标记在**落成节点这一个点上**摘掉 —— 标题 / 编号 / 列表 / 表格 / 兜底
       五条分支都从这里过，不用每条各写一遍（也就不会漏）。 */
    if(rowLink){ node.link = rowLink; rowLink = ''; }
    if(typeof node.text === 'string'){
      /* 兜底：没走 stripInline 的分支（比如表格单元格）在这里再摘一次 */
      const lm = splitLinkMark(node.text);
      if(lm.link) node.link = lm.link;
      node.text = lm.text;
      const dm = splitDoneMark(node.text);
      if(dm.done) node.done = true;
      if(dm.text) node.text = dm.text;
    }
    parent.children.push(node);
    count++; stat.created++;
    if(typeof depth === 'number'){ lastNode = node; lastDepth = depth; }
    noteTarget = node;
    return true;
  };
  /* 第 37 轮：箭头串联 —— 把「本来的父」换成箭头前面那个内容节点。
     四个内容分支各问一次，**用完即清**：只吃紧跟其后的那一个内容节点，
     所以 `A ↓ B ↓ C` 是 A>B>C，而 `A ↓ B` 之后的 `C` 仍按原本的缩进 / 编号规则走。
     标题分支**不问它**（# 的层级语义强于箭头，不让箭头推翻标题）。 */
  function chainParent(){
    if(!arrowTo) return null;
    const a = arrowTo; arrowTo = null;
    return a;
  }

  /* 表格块：行是一行一行进来的，但「表头 / 分隔行 / 数据行」只有整块看才分得清，
     所以先攒着，碰到非表格行（或整篇结束）再一次性建成节点。
     落成层级时按「首列当节点、其余列当子节点（列名：值）」，最顺读。 */
  let tbl = null;
  function flushTable(){
    if(!tbl) return;
    const block = tbl; tbl = null;
    let head = null, body = block;
    if(block.length >= 2 && isTableSep(block[1])){ head = splitTableRow(block[0]); body = block.slice(2); }
    else if(isTableSep(block[0])){ body = block.slice(1); }                 // 没有表头的表格
    const top = heads[heads.length - 1];
    body.forEach(row => {
      const cells = splitTableRow(row).map(c => String(c).trim());
      let lead = -1;
      for(let k = 0; k < cells.length; k++){ if(cells[k]){ lead = k; break; } }   // 首列空就顺延到第一个有内容的格
      if(lead < 0) return;                                                        // 整行都空
      if(top.depth + 1 > maxDepth){ stat.cutDepth++; return; }
      const node = { text: cells[lead], children: [] };
      if(!push(top.node, node)) return;
      cells.forEach((c, k) => {
        if(k === lead || !c) return;
        const label = (head && head[k]) ? String(head[k]).trim() : '';
        push(node, { text: label ? label + '：' + c : c, children: [] });
      });
    });
    bullets = []; nums = [];
    /* 表格不是「流程」：出表格就把**待串联**那个箭头丢掉，
       否则「A ↓ <表格> 下一步」里的「下一步」会被挂到 A 底下。
       lastNode 不用清 —— 表格的 push 本来就不传 depth，它没被表格动过。 */
    arrowTo = null;
  }

  srcText.split('\n').forEach(rawLine => {
    if(stat.cutCount) return;
    const line = rawLine.replace(/\t/g, '  ');
    const t = line.trim();
    /* N3：行首标记剥掉之后再判「整行是不是一个链接」（见上面 rowLink 的说明）。
       放在这里是因为后面好几条分支会直接 return，重置必须赶在任何 return 之前。 */
    rowLink = '';
    /* 行首的列表 / 编号 / 标题 / 引用标记剥掉之后的原文。
       链接、箭头两条判定都用它 —— 只剥一次，免得两处规则将来走岔。 */
    const bare = t.replace(/^[-*+]\s+/, '').replace(/^\d+[.)、]\s+/, '')
                  .replace(/^#{1,6}\s+/, '').replace(/^>\s?/, '');
    {
      const lm0 = splitLinkMark(bare);
      if(lm0.link) rowLink = lm0.link;
    }

    if(/^\s*(```|~~~)/.test(line)){ flushTable(); inCode = !inCode; bullets = []; return; }   // 代码块开关
    if(inCode) return;
    if(isTableLine(t)){ (tbl = tbl || []).push(t); return; }
    flushTable();
    if(!t){ bullets = []; return; }
    if(/^([-*_])\s*\1\s*\1[\s\-*_]*$/.test(t)) return;                          // 分隔线
    if(/^<!--/.test(t)) return;
    if(/^#{1,6}\s*$/.test(t)) return;                                           // 空标题行

    /* v68：本工具导出的 `> 导图：{json}` 私有元数据行（外框 / 概要 / 分组 / 编号 / 联系）。
       必须放在 noteLine 判定之前 —— 备注续行会把后面所有 `> ` 行吞成备注正文，
       元数据行若落在备注后面就不能被吃掉。只有合法 JSON 且带已知键才认，
       用户随手写的 `> 导图：聊聊` 照旧走原来的引用行路径，一个字都不改。
       节点级字段就地挂 noteTarget（最后落成的节点），整图级字段攒进收集器。 */
    const mmM = /^>\s*导图[：:]\s?(.*)$/.exec(t);
    if(mmM){
      const mm = mmIsMeta(mmM[1]);
      if(mm){ mmApplyDocMeta(mm, { node: noteTarget, groups: mmGroups, links: mmLinks }); return; }
    }

    /* C2：本工具导出的 Markdown 会把备注写成 `> 备注：…` 引用块。
       这里把它读回上一节点的 note，保证「导出 → 再导入」备注不丢。
       紧接着的 `> 续行` 也算同一条备注。 */
    if(noteLine){
      if(/^>\s?/.test(t)){
        noteLine.note += '\n' + t.replace(/^>\s?/, '').trim();
        return;
      }
      noteLine = null;                                                          // 引用块结束
    }
    const noteM = /^>\s*(?:备注|注)[：:]\s?(.*)$/.exec(t);
    if(noteM){
      if(noteTarget){ noteTarget.note = noteM[1].trim(); noteLine = noteTarget; return; }
      noteLine = null;                                                          // 没有可挂的目标 → 按普通行处理
    }
    /* N3：本机路径的链接行（`> 链接：D:\资料\x.pdf`），与备注同一条路回读。
       linkKind 在这里再挡一道：导入的文件是别人给的，不能因为写了「链接：」就照单全收。 */
    const linkM = /^>\s*(?:链接|链接地址)[：:]\s?(.*)$/.exec(t);
    if(linkM){
      const lv = linkNorm(linkM[1]);
      if(noteTarget && lv && linkKind(lv) !== 'bad'){ noteTarget.link = lv; return; }
    }

    /* 第 37 轮：箭头行（↓ / → / --> 独占一行）。
       放在备注 / 链接回读**之后** —— 否则 `> 备注：见 ↓ 下方` 这种行里的箭头会被抢走。
       它做两件事，第二件才受开关管：
         ① 一律不落成节点（一个名字叫「↓」的节点永远是垃圾，跟开关无关）
         ② 记住「下一个内容节点要挂在 lastNode 下面」（arrowChain 关掉就不记）
       判 `bare` 而不是 `t`：`- ↓`、`1. ↓`、`# ↓` 这种「带标记的箭头行」同样只是分隔符，
       走 bare 才能把它们一并收进来（否则它们会掉进列表 / 编号分支，变成一个叫「↓」的节点）。
       「连续几个箭头只降一级」是**自动**的：两个箭头之间不会有内容行，`lastNode` 不变，
       所以再赋一次值结果也是同一个 —— 不需要 `!arrowTo` 那道判断（反证证明它是死代码）。 */
    if(isArrowLine(bare)){
      sawArrow = true;
      if(arrowChain && lastNode) arrowTo = { node: lastNode, depth: lastDepth };
      return;
    }

    const indent = line.length - line.replace(/^\s+/, '').length;
    let m;

    /* 1) Markdown 标题 # ## ### …… */
    if((m = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(t))){
      const lv = m[1].length;
      while(heads.length > 1 && heads[heads.length - 1].level >= lv) heads.pop();
      const top = heads[heads.length - 1];
      const txt = stripNumber(stripInline(m[2]), keepNum);
      if(!txt) return;
      const node = { text: txt, children: [] };
      if(top.depth + 1 > maxDepth){ stat.cutDepth++; return; }
      /* 第 37 轮：标题分支**不问** chainParent() —— # 的个数已经把层级说死了，
         箭头不该推翻它（`# A / ↓ / # B` 就是两个平级标题，不是 B 挂在 A 下）。 */
      if(!push(top.node, node, top.depth + 1)) return;
      heads.push({ level: lv, depth: top.depth + 1, node: node });
      bullets = []; nums = [];                           // 换标题 → 编号序列重新开始
      sawHeading = true;
      return;
    }

    /* 2) 编号大纲：1. / 1.1 / 1.1.1 —— 段数决定层级。
          注意：编号栈是「局部」的，始终以最近的标题（无标题时就是根）为父，
          否则正文里顺手写的一串 1./2./3. 会把导图顶出上百个一级分支。
          （单点编号后必须有标点，避免把 “2026 年计划” 误判成编号） */
    const numM = /^(\d{1,3}(?:\.\d{1,3})+)(?:[、.)])?\s+(.+)$/.exec(t) ||
                 /^(\d{1,3})[.)、]\s+(.+)$/.exec(t);
    if(numM){
      const lv = numM[1].split('.').length;
      while(nums.length && nums[nums.length - 1].level >= lv) nums.pop();
      const top = heads[heads.length - 1];
      let parentNode = nums.length ? nums[nums.length - 1].node : top.node;
      let parentDepth = nums.length ? nums[nums.length - 1].depth : top.depth;
      /* 第 37 轮：编号分支参与串联 —— 链父恰好就是上一个编号节点，
         深度也正好 +1，与编号栈算出来的完全一致，不会打架。 */
      const chN = chainParent();
      if(chN){ parentNode = chN.node; parentDepth = chN.depth; }
      const txt = stripInline(keepNum ? t : numM[2]);
      if(!txt) return;
      const node = { text: txt, children: [] };
      if(parentDepth + 1 > maxDepth){ stat.cutDepth++; return; }
      if(!push(parentNode, node, parentDepth + 1)) return;
      nums.push({ level: lv, depth: parentDepth + 1, node: node });
      bullets = [{ indent: indent, depth: parentDepth + 1, node: node }];   // 后续缩进列表可挂在它下面
      sawNumber = true;
      return;
    }

    /* 3) 中文大纲：第一章 / 一、/ （一）—— 也按层级压栈（很多中文文档没有 # 标题） */
    let zhLevel = 0, zhBody = null, zm;
    if((zm = /^第\s*[0-9一二三四五六七八九十百]{1,4}\s*[章节篇部讲][、.:\s]*(.*)$/.exec(t)))        { zhLevel = 1; zhBody = zm[1]; }
    else if((zm = /^[（(][0-9一二三四五六七八九十]{1,4}[）)][、.:\s]*(.*)$/.exec(t)))                 { zhLevel = 2; zhBody = zm[1]; }
    else if((zm = /^[一二三四五六七八九十]{1,3}[、.]\s*(.*)$/.exec(t)))                              { zhLevel = 2; zhBody = zm[1]; }
    if(zhLevel){
      while(heads.length > 1 && heads[heads.length - 1].level >= zhLevel) heads.pop();
      const top = heads[heads.length - 1];
      const txt = stripInline(keepNum ? t : zhBody);
      if(!txt) return;
      const node = { text: txt, children: [] };
      if(top.depth + 1 > maxDepth){ stat.cutDepth++; return; }
      /* 同样是「标题性质」的一支（第一章 / 一、），层级由章节号说死，不参与串联 */
      if(!push(top.node, node, top.depth + 1)) return;
      heads.push({ level: zhLevel, depth: top.depth + 1, node: node });
      bullets = []; nums = [];
      sawNumber = true;
      return;
    }

    /* 4) 列表项：- * + • ① (1) —— 用缩进决定父子；有标题的文档默认跳过，避免正文细节撑爆导图 */
    if((m = /^(?:[-*+•·]|[\u2460-\u2473]|[（(]\d{1,3}[）)])\s+(.+)$/.exec(t))){
      if(hasHeadings && !includeList) return;
      // 勾选“保留编号”时取整行（含行首编号），否则只取列表符号之后的内容
      const srcTxt = keepNum ? t.replace(/^(?:[-*+•·]|[\u2460-\u2473])\s+/, '') : m[1];
      const txt = stripInline(srcTxt);
      if(!txt) return;
      while(bullets.length && bullets[bullets.length - 1].indent >= indent) bullets.pop();
      let parentNode = bullets.length ? bullets[bullets.length - 1].node : heads[heads.length - 1].node;
      let parentDepth = (bullets.length ? bullets[bullets.length - 1].depth : heads[heads.length - 1].depth);
      /* 第 37 轮：列表分支参与串联。缩进栈照原样压（用**原** indent，不掺箭头），
         这样箭头只影响这一个节点的落点，后面没有箭头跟着的项仍按缩进各归各位。 */
      const chB = chainParent();
      if(chB){ parentNode = chB.node; parentDepth = chB.depth; }
      const cm = colonSplit ? splitColon(txt) : null;
      const node = { text: cm ? cm[0] : txt, children: [] };
      if(parentDepth + 1 > maxDepth){ stat.cutDepth++; return; }
      if(!push(parentNode, node, parentDepth + 1)) return;
      if(cm) push(node, { text: cm[1], children: [] });
      bullets.push({ indent: indent, depth: parentDepth + 1, node: node });
      sawBullet = true;
      return;
    }

    /* 5) 兜底：只有在整篇文档都没有标题/列表/编号结构时，才把普通行逐条收成节点，
          否则正文段落会把导图撑爆 —— 有结构的文档只取结构。 */
    if(sawHeading || sawBullet || sawNumber) return;
    let txt = stripInline(t.replace(/^>\s?/, ''));
    if(!txt) return;
    if(txt.length > 80) txt = txt.slice(0, 80) + '…';
    const top = heads[heads.length - 1];
    /* 第 37 轮：逐行文本这一支是箭头流程的主战场 —— 它本来**完全不看缩进**
       （永远挂在根下），所以箭头是这里唯一的层级来源，`A ↓ B` 只能靠它变父子。 */
    let parentNode = top.node, parentDepth = top.depth;
    const chF = chainParent();
    if(chF){ parentNode = chF.node; parentDepth = chF.depth; }
    if(parentDepth + 1 > maxDepth){ stat.cutDepth++; return; }
    const cm = colonSplit ? splitColon(txt) : null;
    const node = { text: cm ? cm[0] : txt, children: [] };
    push(parentNode, node, parentDepth + 1);
    if(cm) push(node, { text: cm[1], children: [] });
    bullets = [];
  });
  flushTable();                                   // 收尾：结尾正好是表格的情况
  /* v68：把攒下的分组框定义 / 联系线挂到解析结果根。
     只有真的读到过元数据才多长字段，普通文档的 parseDoc 结果与 v67 一字不差。 */
  if(mmGroups.length) root.groups = mmGroups;
  const mmL = mmNormLinks(mmLinks);
  if(mmL.length) root.links = mmL;

  if(!sawHeading && sawNumber && heads.length > 1){ /* 编号大纲已建好 */ }

  return {
    tree: root,
    /* 第 37 轮：「箭头流程」优先级最低 —— 只有既没标题、没表格、没编号、没列表，
       又真的见过箭头时才叫它（有列表又有箭头仍是「列表缩进」，不抢它的名分）。 */
    mode: tr(sawHeading ? 'Markdown 标题' : (hasTable ? '表格' : (sawNumber ? '编号大纲' : (sawBullet ? '列表缩进' : (arrowChain && sawArrow ? '箭头流程' : '逐行文本'))))),
    created: stat.created,
    cutDepth: stat.cutDepth,
    cutCount: stat.cutCount,
    maxDepth: maxDepthOf(root, 0)
  };
}
/* ====== 文档解析 END ====== */

