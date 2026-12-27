/* ==== v2 scripts start ==== */
/* ---------- P0 / R03：精度安全模式 ---------- */
function preciseNumsOn() {
  if (typeof document === 'undefined') return false;
  const el = document.getElementById('preciseNums');
  return !!(el && el.checked);
}
/*
 * 一次线性扫描 JSON 文本，找出：
 *   - 重复键（JSON.parse 会静默以后者覆盖前者）
 *   - 超精度数字字面量（>2^53 或有效数字 >15，JSON.parse 会改写数值）
 * 只解析「结构 token」，字符串内容整段跳过，因此不会把字符串里的数字/括号误判。
 * bigSpans 供「精度安全模式」把裸数字改写为字符串以保留原文。
 */
function scanJsonRisks(text) {
  const dups = [], bigs = [], bigSpans = [];
  if (typeof text !== 'string' || !text.length || text.length > 2000000) return { dups: dups, bigs: bigs, bigSpans: bigSpans };
  const n = text.length;
  let i = 0, line = 1, col = 1;
  const frames = [];   // {type:'obj'|'arr', keys, idx}
  const chain = [];    // 与 frames 等长，记录该层当前键名 / 数组下标
  function adv(k) {
    for (let j = 0; j < k; j++) { if (text[i + j] === '\n') { line++; col = 1; } else col++; }
    i += k;
  }
  function curPath(extra, forDup) {
    const arr = forDup ? chain.slice(0, -1) : chain;
    const segs = [];
    for (let k = 0; k < arr.length; k++) {
      const s = arr[k];
      if (s == null) continue;
      segs.push(s.charAt(0) === '[' ? s : (segs.length ? '.' + s : s));
    }
    let p = segs.join('');
    if (extra != null) p = p ? p + '.' + extra : extra;
    return p || '(root)';
  }
  function readString() {
    const start = i, sl = line, sc = col;
    adv(1);
    let buf = '';
    while (i < n) {
      const c = text[i];
      if (c === '"') { adv(1); break; }
      if (c === '\\' && i + 1 < n) { buf += c + text[i + 1]; adv(2); continue; }
      buf += c; adv(1);
    }
    let val = buf;
    try { val = JSON.parse('"' + buf + '"'); } catch (e) {}
    return { start: start, end: i, raw: text.slice(start, i), val: val, line: sl, col: sc };
  }
  while (i < n) {
    const c = text[i];
    if (/\s/.test(c) || c === '\uFEFF') { adv(1); continue; }
    if (c === '{' || c === '[') {
      frames.push({ type: c === '{' ? 'obj' : 'arr', keys: Object.create(null), idx: 0 });
      chain.push(null);
      adv(1); continue;
    }
    if (c === '}' || c === ']') { frames.pop(); chain.pop(); adv(1); continue; }
    if (c === ',' || c === ':') { adv(1); continue; }
    if (c === "'") {
      adv(1);
      while (i < n) {
        if (text[i] === '\\' && i + 1 < n) { adv(2); continue; }
        if (text[i] === "'") { adv(1); break; }
        adv(1);
      }
      continue;
    }
    if (c === '"') {
      const s = readString();
      let j = i; while (j < n && /\s/.test(text[j])) j++;
      const top = frames[frames.length - 1];
      if (text[j] === ':') {
        if (top && top.type === 'obj') {
          if (top.keys[s.val]) dups.push({ key: s.val, path: curPath(s.val, true), line: s.line, col: s.col });
          else top.keys[s.val] = 1;
          chain[chain.length - 1] = s.val;
        }
      } else if (top && top.type === 'arr') {
        chain[chain.length - 1] = '[' + (top.idx++) + ']';
      }
      continue;
    }
    if (c === '-' || (c >= '0' && c <= '9')) {
      const start = i, sl = line, sc = col;
      let j = i + 1;
      while (j < n && /[\d.eE+\-]/.test(text[j])) j++;
      const raw = text.slice(start, j);
      adv(j - start);
      const isIntLike = !/[.eE]/.test(raw);
      const digits = raw.replace(/[^0-9]/g, '').replace(/^0+/, '');
      const numVal = Number(raw);
      const unsafe = !Number.isFinite(numVal) ||
        (Number.isInteger(numVal) && !Number.isSafeInteger(numVal)) ||
        (!isIntLike && digits.length > 15);
      if (unsafe) {
        bigs.push({ raw: raw, line: sl, col: sc, approx: String(Number(raw)) });
        bigSpans.push({ start: start, end: j, raw: raw });
      }
      const top = frames[frames.length - 1];
      if (top && top.type === 'arr') chain[chain.length - 1] = '[' + (top.idx++) + ']';
      continue;
    }
    // true / false / null 等标识符
    const m = /^(true|false|null|NaN|Infinity)/.exec(text.slice(i, i + 12));
    if (m) {
      adv(m[0].length);
      const top = frames[frames.length - 1];
      if (top && top.type === 'arr') chain[chain.length - 1] = '[' + (top.idx++) + ']';
      continue;
    }
    adv(1);
  }
  return { dups: dups, bigs: bigs, bigSpans: bigSpans };
}
function quoteBigNumbers(text, spans) {
  let out = '', last = 0;
  for (const s of spans) { out += text.slice(last, s.start) + '"' + s.raw + '"'; last = s.end; }
  return out + text.slice(last);
}
