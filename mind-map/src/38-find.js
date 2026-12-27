let findQuery = '', findHits = [], findIdx = -1, findFilter = false, findNoteHits = 0;

/* ---------- O2：搜索的三个开关 ----------
   把「搜索词 + 大小写 / 全词 / 正则」编译成一对函数：hit(文本) 和 replace(文本, 替换词)。
   正则写错了不抛给用户看堆栈 —— 只把输入框标红，然后按普通文字继续搜，
   这样「输错一个字就什么都搜不到」不会变成一个卡住人的死胡同。 */
let findCS = false, findWord = false, findRe = false, findReErr = false;
function isWordChar(ch){
  return ch !== undefined && ch !== '' && /[0-9A-Za-z_]/.test(ch);
}
function findCompile(qIn){
  const q = (qIn === undefined) ? findQuery : String(qIn == null ? '' : qIn).trim();
  findReErr = false;
  if(!q) return null;
  if(findRe){
    try{
      const re = new RegExp(q, findCS ? 'g' : 'gi');
      return {
        re: true,
        test(s){ re.lastIndex = 0; return re.test(String(s)); },
        replace(s, to){ re.lastIndex = 0; return String(s).replace(re, to); }   // $1 / $& 都能用
      };
    }catch(e){
      findReErr = true;                       // 非法正则 → 底下退化成字面量
    }
  }
  const needle = findCS ? q : q.toLowerCase();
  const word = findWord;
  return {
    re: false,
    test(s){
      const hay = findCS ? String(s) : String(s).toLowerCase();
      let i = 0;
      for(;;){
        const k = hay.indexOf(needle, i);
        if(k < 0) return false;
        const end = k + needle.length;
        if(!word || (!isWordChar(hay[k - 1]) && !isWordChar(hay[end]))) return true;
        i = end;
      }
    },
    replace(s, to){
      const str = String(s), hay = findCS ? str : str.toLowerCase();
      let out = '', i = 0;
      for(;;){
        const k = hay.indexOf(needle, i);
        if(k < 0){ out += str.slice(i); break; }
        const end = k + needle.length;
        if(word && (isWordChar(hay[k - 1]) || isWordChar(hay[end]))){ out += str.slice(i, end); i = end; continue; }
        out += str.slice(i, k) + to;
        i = end;
      }
      return out;
    }
  };
}
function findCompute(){
  findHits = []; findNoteHits = 0;
  const m = findCompile();
  (function w(n){
    const tHit = !!m && m.test(n.text);
    const nHit = !!m && !!n.note && m.test(String(n.note));
    n.__hit     = tHit;
    n.__hitNote = nHit && !tHit;
    n.__hasHit  = tHit || nHit;
    if(tHit || nHit){ findHits.push(n); if(!tHit) findNoteHits++; }
    n.children.forEach(c => { w(c); if(c.__hasHit) n.__hasHit = true; });
  })(root);
}
function findClearFlags(){
  (function w(n){
    n.__hit = false; n.__hitNote = false; n.__hasHit = false; n.__fcut = false;
    n.children.forEach(w);
  })(root);
}

/* ---------- 搜索条（Ctrl+F）---------- */
const findBarEl  = document.getElementById('findbar');
const findInput  = document.getElementById('find-input');
const findCntEl  = document.getElementById('find-cnt');
const findOnlyEl = document.getElementById('find-only');
const findReplEl = document.getElementById('find-repl');
function findUpdateCnt(){
  const n = findHits.length;
  if(!n){ findCntEl.textContent = tr('无匹配'); findCntEl.title = ''; return; }
  findCntEl.textContent = (findIdx + 1) + ' / ' + n + (findNoteHits ? trf(' · 备注 {n}', { n: findNoteHits }) : '');
  findCntEl.title = findNoteHits
    ? trf('标题命中 {a} 个，仅备注命中 {b} 个（青色虚线框）', { a: n - findNoteHits, b: findNoteHits })
    : trf('标题命中 {a} 个', { a: n });
}
/* O2：把三个开关的状态刷到按钮上；正则写错时把输入框标红并给一句人话 */
function findSyncOpts(){
  const b = id => document.getElementById(id);
  const cs = b('find-cs'), wd = b('find-word'), re = b('find-re');
  if(cs) cs.classList.toggle('on', findCS);
  if(re) re.classList.toggle('on', findRe);
  if(wd){
    wd.classList.toggle('on', findWord && !findRe);
    wd.disabled = findRe;                     // 正则模式下「全词」没有意义，置灰说明白
    wd.title = findRe ? tr('正则模式下不需要「全词」：直接在表达式里写 \\b 或边界') :
                        tr('全词匹配：前后不能再接字母 / 数字 / 下划线');
  }
  const err = b('find-err'), inp = b('find-input');
  if(err) err.textContent = findReErr ? tr('正则写错了，已按普通文字搜索') : '';
  if(inp) inp.classList.toggle('bad', !!findReErr);
  if(re) re.title = findRe ? tr('正则表达式：已开启（替换框里可用 $1 引用分组）')
                           : tr('正则表达式：如 ^\\d+\\.\\s* 去掉行首编号；替换框里可用 $1 引用分组');
}
function findGo(d){
  if(!findHits.length) return;
  findIdx += d;
  if(findIdx >= findHits.length) findIdx = 0;
  if(findIdx < 0) findIdx = findHits.length - 1;
  const n = findHits[findIdx];
  /* 命中项可能在折叠的分支里、也可能被「只看到第 N 层」挡住 —— 跳转前先把路打通 */
  let p = n.parent;
  while(p){ p.collapsed = false; p = p.parent; }
  if(viewDepth > 0 && n.depth > viewDepth){ setViewDepth(0); if(typeof syncPrefsUI === 'function') syncPrefsUI(); }
  selected = n;
  render();
  selectNode(n);
  ensureVisible(n);
  findUpdateCnt();
}
function findRun(q){
  findQuery = String(q || '').trim();
  findIdx = -1;
  if(!findQuery){
    findHits = []; findClearFlags(); render();
    findCntEl.textContent = '—';
    findSyncOpts();
    return;
  }
  findCompute();
  findSyncOpts();
  /* O3：有命中就直接交给 findGo —— 它内部本来就会 render() + 定位 + 刷计数；
     旧写法在它之前又全量渲了一遍，那一次的结果立刻被下一次覆盖，纯属白渲。
     只有「一个都没命中」这条分支才需要自己 render（把上一次的高亮和淡出清掉）。 */
  if(findHits.length) findGo(1);
  else {
    render(); findUpdateCnt();
    toast(trf('没有找到「{q}」{r}', { q: findQuery, r: findReErr ? tr('（正则写错了，已按普通文字搜）') : '' }));
  }
}
/* O2：切换某个开关后就地重搜一次 —— 用户不用再动键盘 */
function findToggleOpt(which){
  if(which === 'cs')   findCS   = !findCS;
  if(which === 'word') findWord = !findWord;
  if(which === 're')   findRe   = !findRe;
  findSyncOpts();
  if(findQuery) findRun(findQuery); else findSyncOpts();
}
function findSetFilter(v){
  findFilter = !!v;
  if(findOnlyEl) findOnlyEl.checked = findFilter;
  render();
}

/* ---------- A7：把搜索命中的节点批量改名 ----------
   只动当前命中集里的节点；整批只压一次 undo，所以 Ctrl+Z 能把这次替换一起撤回。
   O2 之后，替换和搜索共用 findCompile() 的同一条口径（大小写 / 全词 / 正则一致），
   保留这个函数名是因为老的调用点和历史反证脚本都认它。 */
function replaceCI(text, q, to){
  const m = findCompile(q);
  return m ? m.replace(text, to) : String(text);
}
function findReplaceAll(repl){
  if(editing) commitEdit();
  const q = findQuery;
  if(!q){ toast(tr('先在左边输入要找什么，再点替换')); return 0; }
  if(!findHits.length){ toast(tr('没有命中节点，没什么可替换的')); return 0; }
  /* O2：正则写错时不做「按字面量替换」这种半吊子事 —— 直接说清并停手 */
  findCompile();
  if(findRe && findReErr){
    toastErr(tr('正则写错了，没法替换'), tr('检查一下括号 / 反斜杠是否配对，改对再点「替换全部」'));
    return 0;
  }
  const to = String(repl == null ? (findReplEl ? findReplEl.value : '') : repl);
  /* 先算清要改哪些，一个都不用改就别污染撤销栈 */
  const plan = [];
  findHits.slice().forEach(n => {
    const after = replaceCI(n.text, q, to);
    if(after !== n.text) plan.push([n, after]);
  });
  if(!plan.length){
    toast(findNoteHits ? tr('命中的都在备注里，替换只改节点标题') : tr('命中节点里没有可替换的内容'));
    return 0;
  }
  pushUndo(trf('批量替换 {n} 处', { n: plan.length }));
  let drop1 = 0;
  plan.forEach(p => { if(tsTextChanged(p[0], p[1])) drop1++; });
  if(drop1) toast(trf('有 {n} 个节点的行内样式随文字改动被清除', { n: drop1 }));
  save();
  /* 重算命中：换成新词以后，原来的命中可能已经不再命中了（这里不弹「没有找到」） */
  findQuery = q; findIdx = -1;
  findCompute(); render();
  if(findHits.length) findGo(1); else findUpdateCnt();
  toast(trf('已替换 {n} 个节点：{a}{b}，Ctrl+Z 可撤回{c}', {
          n: plan.length, a: clip(q, 10),
          b: to ? ' → ' + clip(to, 10) : tr('（删掉）'),
          c: findNoteHits ? trf('（另有 {k} 个只在备注里命中，未改动）', { k: findNoteHits }) : '' }));
  return plan.length;
}
function openFind(){
  findBarEl.classList.add('show');
  findInput.value = findQuery;
  findSyncOpts();
  findInput.focus(); findInput.select();
}
function closeFind(){
  findBarEl.classList.remove('show');
  cancelFindInput();                   // O3：把排队中的那次「边打边搜」撤掉，别在关掉之后又搜一次
  if(findQuery) findRun('');           // 顺手清掉高亮，别把画面留成半透明
}
/* O3：边打边搜合并到下一帧。
   手速快的时候一秒能敲十几次，每次都全量重排纯属浪费；同一帧里只认最后一次输入。
   取 value 必须放在 rAF 回调里 —— 提前取会拿到按键前的旧值。 */
let findInputRaf = 0;
function cancelFindInput(){
  if(!findInputRaf) return;
  cafCall(findInputRaf); findInputRaf = 0;
}
findInput.addEventListener('input', () => {
  if(findInputRaf) return;                       // 本帧已经排过队了
  findInputRaf = rafCall(() => {
    findInputRaf = 0;
    if(!findBarEl.classList.contains('show')) return;   // 这期间搜索条被关掉了，这次输入作废
    findRun(findInput.value);
  });
});
findInput.addEventListener('keydown', e => {
  e.stopPropagation();
  if(e.key === 'Enter'){ e.preventDefault(); findGo(e.shiftKey ? -1 : 1); }
  else if(e.key === 'Escape'){ e.preventDefault(); closeFind(); }
});
document.getElementById('find-prev').onclick  = () => findGo(-1);
document.getElementById('find-next').onclick  = () => findGo(1);
document.getElementById('find-close').onclick = closeFind;
findOnlyEl.addEventListener('change', () => findSetFilter(findOnlyEl.checked));
/* O2：三个匹配开关 */
document.getElementById('find-cs').onclick   = () => findToggleOpt('cs');
document.getElementById('find-word').onclick = () => findToggleOpt('word');
document.getElementById('find-re').onclick   = () => findToggleOpt('re');
findSyncOpts();                              // 启动时先把开关状态刷到按钮上
/* A7 的替换：按钮 + 在「替换为」框里按回车（Esc / 上下键不接管，交给浏览器和搜索框） */
document.getElementById('find-repl-do').onclick = () => findReplaceAll(findReplEl.value);
findReplEl.addEventListener('keydown', e => {
  e.stopPropagation();                       // 别让这里的字母触发画布快捷键（比如 f / t）
  if(e.key === 'Enter'){ e.preventDefault(); findReplaceAll(findReplEl.value); }
  else if(e.key === 'Escape'){ e.preventDefault(); closeFind(); }
});

/* ---------- N6：批量文本工具 ----------
   A7 的「查找替换」只解决「同一段字换成另一段」；整理导入脏数据时真正高频的是
   加前后缀、去行首编号、去首尾空白、全半角统一，以及把一个长标题拆成子节点 / 把几条并成一条。
   作用范围二选一：搜索命中集（findHits）或画布多选集（selectedSet）—— 入口早就铺好了，这里补动作。
   整批只压一个撤销点，Ctrl+Z 一次全撤回；口径与 O1 一致：只改节点标题，绝不动备注。 */
