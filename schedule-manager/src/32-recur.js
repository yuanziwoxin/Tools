/* =====================================================================
   重复 / 周期日程
   设计：每条日程可带一个 recur 规则 {f:'none'|'d'|'w'|'m'|'y', step:1, end:'', cnt:0}
     · 数据存储只保存「锚点」（首次发生的 date / due）；
     · 视图层在「可见时间区间」内调用 recurExpand 把重复规则展开成具体的「发生实例」，
       每个实例是锚点的浅拷贝，date / due 按偏移平移（保持跨度），并带上 _anchor / _occ / _recur；
     · 点击实例 → 编辑整条系列（realId 把 "锚点@日期" 还原成锚点 id）；
     · 提醒 / 超时判定对「实例」生效（实例带着真实日期），锚点本身不重复打扰。
   这样既有"每天站会"这类能力，又不污染任务表、不破坏 依赖 / 回收站 / 导入 等既有逻辑。
   ===================================================================== */
function recurOn(t){var r=t&&t.recur;return (r&&r.f&&r.f!=='none')?r:null;}
function recurLabel(t){
  var r=recurOn(t);if(!r)return '';
  var m={d:'每天',w:'每周',m:'每月',y:'每年'};
  var s=(+r.step>1)?(r.step+m[r.f]):m[r.f];
  if(r.end)return s+' · 至 '+ymd(r.end).slice(5);
  if(r.cnt)return s+' · 共 '+r.cnt+' 次';
  return s;
}
/* 计算一条重复日程在 [from,to] 内的所有发生日期（含锚点当天） */
function recurDates(t,from,to){
  var r=recurOn(t);if(!r)return null;
  var A=ymd(t.date),s=Math.max(1,(+r.step||1)),out=[],cap=800;
  for(var k=0;k<4000 && out.length<=cap;k++){
    var occ;
    if(r.f==='d')occ=ds(addD(pd(A),k*s));
    else if(r.f==='w')occ=ds(addD(pd(A),k*7*s));
    else if(r.f==='m'||r.f==='y'){
      var yy=+A.slice(0,4),mo=+A.slice(5,7)-1;
      if(r.f==='y')yy+=k*s;else{mo+=k*s;}
      var y2=yy+Math.floor(mo/12),m2=((mo%12)+12)%12;
      var day=Math.min(+A.slice(8,10),new Date(y2,m2+1,0).getDate());
      occ=y2+'-'+pad2(m2+1)+'-'+pad2(day);
    }else break;
    if(occ>to)break;
    if(r.end && occ>ymd(r.end))break;
    if(r.cnt && k>=r.cnt)break;
    if(occ>=from)out.push(occ);
  }
  return out;
}
/* 单次发生被单独标记完成：勾掉「周一的站会」不应把整条系列从所有视图里抹掉，
   因此完成状态按发生日期记在 t.doneOcc（['YYYY-MM-DD', ...]），展开时再回写到该实例上。 */
function normDoneOcc(v){
  if(!Array.isArray(v))return [];
  var out={},arr=[];
  for(var i=0;i<v.length;i++){
    var d=ymd(v[i]);
    if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&!out[d]){out[d]=1;arr.push(d);}
  }
  return arr.sort();
}
function occDone(t,occ){
  var a=(t&&Array.isArray(t.doneOcc))?t.doneOcc:null;
  return !!(a&&a.indexOf(ymd(occ))>=0);
}
/* =====================================================================
   重复日程的「例外」（P1-②）
   之前编辑 / 删除一个发生实例 = 改或删整条系列，于是"这周三的例会顺延到周五"
   只能把整条系列删掉重建，历史 doneOcc 一并丢失 —— 这不是少个功能，
   而是一条会毁数据的绕行路径。
   例外一律挂在锚点上、与 doneOcc 同级，**不进 recur 规则**（规则仍然只描述规律）：
     skipOcc:['2026-10-15']                        该次不发生
     moveOcc:{'2026-10-15':{date,due}}             该次改期
     editOcc:{'2026-10-15':{title,note,est}}       该次改内容
   键始终是**原本的发生日期**，所以改期之后 doneOcc / skipOcc 仍能对上同一次。
   ===================================================================== */
function normSkipOcc(v){
  if(!Array.isArray(v))return [];
  var out={},arr=[];
  for(var i=0;i<v.length;i++){
    var d=ymd(v[i]);
    if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&!out[d]){out[d]=1;arr.push(d);}
  }
  return arr.sort();
}
function normMoveOcc(v){
  var o={};
  if(!v||typeof v!=='object'||Array.isArray(v))return o;
  Object.keys(v).forEach(function(k){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(k))return;
    var m=v[k];
    if(!m||typeof m!=='object')return;
    var d=ymd(m.date);
    /* 没有合法目标日期的例外直接丢弃：留着会让这"一次"在展开时无处可去 */
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return;
    var due=ymd(m.due||m.date);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(due)||due<d)due=d;
    o[k]={date:d,due:due};
  });
  return o;
}
function normEditOcc(v){
  var o={};
  if(!v||typeof v!=='object'||Array.isArray(v))return o;
  Object.keys(v).forEach(function(k){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(k))return;
    var e=v[k];
    if(!e||typeof e!=='object')return;
    var r={};
    if(typeof e.title==='string'&&e.title.trim())r.title=e.title.trim().slice(0,120);
    if(typeof e.note==='string')r.note=e.note.slice(0,500);
    if(e.est!=null&&isFinite(+e.est))r.est=Math.max(0,+e.est);
    if(e.progress!=null&&isFinite(+e.progress))r.progress=clamp(Math.round(+e.progress),0,100);
    if(!Object.keys(r).length)return;
    o[k]=r;
  });
  return o;
}
function occSkipped(t,occ){
  var a=(t&&Array.isArray(t.skipOcc))?t.skipOcc:null;
  return !!(a&&a.indexOf(ymd(occ))>=0);
}
/* 这一"次"如果不加任何例外，**按规律本来**会在哪天发生。
   判断"用户是否真的改了时间"必须跟它比，而不是跟锚点的日期比。 */
function occNatural(t,occ){
  occ=ymd(occ);
  var delta=Math.round((pd(occ).getTime()-pd(t.date).getTime())/86400000);
  return {date:occ,due:ds(addD(pd(t.due||t.date),delta))};
}
/* 某一次发生"现在长什么样"：用于弹框回填与实例展示（改期 / 改内容后的合成结果） */
function occView(t,occ){
  occ=ymd(occ);
  var nat=occNatural(t,occ);
  var o={date:nat.date,due:nat.due,title:t.title,note:t.note||'',est:+t.est||0,progress:+t.progress||0};
  var mv=(t.moveOcc&&t.moveOcc[occ]);
  if(mv){o.date=mv.date;o.due=mv.due;o._moved=true;}
  var ed=(t.editOcc&&t.editOcc[occ]);
  if(ed){
    if(ed.title)o.title=ed.title;
    if(ed.note!=null)o.note=ed.note;
    if(ed.est!=null)o.est=+ed.est||0;
    if(ed.progress!=null)o.progress=+ed.progress||0;
    o._edited=true;
  }
  /* 「这一次已单独勾掉」也算这一次的完成度。以前 occView 只认 editOcc，
     于是从清单里点开一条已完成的发生，弹框滑杆显示 0% —— 显示与数据自相矛盾。 */
  if(occDone(t,occ)){o.progress=100;o._occDone=true;}
  return o;
}
/* ---------- 展开缓存（P2-9） ----------
   实测（480 条日程、其中 80 条重复）：把全部 Tab 渲染一轮会调用 recurExpand 19 次、
   累计约 500 ms，其中 **15 次是完全相同的区间与入参** —— 最夸张的一条（提醒用的
   120 天窗口）被重复算了 11 遍。缓存要成立，得同时解决三件事：
     1) 失效：key 带 SAVE_SEQ。save() 每次自增，任何数据变更（含 P1-② 的例外、
        P1-③ 的子任务联动）都会让缓存整体作废，不存在读到旧展开的可能。
     2) 入参指纹：同一区间可能来自不同视角（myTasks / allTasks / 只含重复的 raw），
        必须把"这批入参是谁"算进 key，否则团队视角会错拿个人视角的结果。
        用「长度 + 两个不同基数的哈希」，碰撞概率可忽略。
     3) 出参隔离：交出去的是**新数组**（调用方会 sort / filter / push，不能把缓存数组
        本身交出去），但数组里是**共享的对象** —— 起初这里做的是逐个浅拷贝，实测下来
        拷贝占了完整展开开销的 87%（1033 条、18.5ms vs 直算 21.3ms），缓存几乎白做，
        提速只有 1.1 倍。改成共享对象后提速约 70 倍。
        共享成立的前提（已全库审计，见下）：展开实例是派生数据，**调用方不得改它的
        业务字段**。全库对任务对象的写入要么落在锚点上（拖拽 / 行内勾选 / 计时都走
        taskById，而 taskById 用 realId 回落到 S.tasks 里的锚点），要么是 qHay 写的
        _hay / _hayV —— 那是按对象自身字段算的幂等派生缓存，共享反而更省。
        真要改数据就改锚点；实例上的任何业务字段改动都不会被 save() 存下来。 */
var RE_MEMO={},RE_MEMO_N=0,RE_MEMO_MAX=48,RE_HITS=0,RE_MISS=0;
function reSig(list){
  var h1=0,h2=0,i,j;
  for(i=0;i<list.length;i++){
    var s=String(list[i]&&list[i].id||'');
    for(j=0;j<s.length;j++){var c=s.charCodeAt(j);h1=(h1*31+c)>>>0;h2=(h2*131+c+7)>>>0;}
  }
  return list.length+'#'+h1.toString(36)+'#'+h2.toString(36);
}
function recurExpand(baseList,from,to){
  from=ymd(from);to=ymd(to);
  if(!baseList||!baseList.length)return [];
  var mkey=from+'~'+to+'~'+SAVE_SEQ+'~'+reSig(baseList);
  if(RE_MEMO[mkey]){RE_HITS++;return RE_MEMO[mkey].slice();}
  RE_MISS++;
  var out=recurExpandRaw(baseList,from,to);
  if(RE_MEMO_N>=RE_MEMO_MAX){RE_MEMO={};RE_MEMO_N=0;}
  RE_MEMO[mkey]=out;RE_MEMO_N++;
  return out.slice();
}
/* 由「锚点 + 原始发生日」合成一个完整的展开实例。
   recurExpandRaw（按计划日归期）与 dueAsideList（按截止日的旁路清单）共用这一套
   合成规则，免得两处对「例外 / 单次完成 / doneAt」的解释出现分歧。 */
function makeOcc(t,k){
  var o=Object.assign({},t),v=occView(t,k);
  o.date=v.date;o.due=v.due;
  if(v._moved)o._moved=true;
  /* 改的是内容而不是规律：只覆盖这几个字段，其余仍跟整条系列 */
  if(v._edited){
    o.title=v.title;o.note=v.note;o.est=v.est;
    if(v.progress!=null){o.progress=v.progress;o.status=v.progress>=100?'done':(v.progress>0?'doing':'todo');}
    o._edited=true;
  }
  o._anchor=t.id;o._occ=k;o._recur=t.recur;o.id=t.id+'@'+k;
  /* 这一次已单独勾掉 → 实例呈现为已完成，但整条系列（锚点）的完成度不动 */
  if(occDone(t,k)&&(+o.progress||0)<100){
    o.progress=100;o.status='done';o._occDone=true;
    if(!o.actual)o.actual=+o.est||0;
  }
  /* 这一次完成的**真实时刻**存在并行映射 doneOccAt 里（P1-①），
     锚点自身的 doneAt 属于整条系列，不能挪到单次实例上。 */
  if(occDone(t,k))o.doneAt=(t.doneOccAt&&t.doneOccAt[k])?isoLocal(t.doneOccAt[k]):null;
  return o;
}
function recurExpandRaw(baseList,from,to){
  /* 有「例外」之后，展开窗口必须比可见区间宽一点：某次发生被挪到区间外
     （或从区间外挪进来）时，只在 [from,to] 里展开就会把它整个漏掉。
     ±31 天足够覆盖"顺延几天"这类真实用法，额外开销是常数级而非随区间线性增长。 */
  var padFrom=ds(addD(pd(from),-31)),padTo=ds(addD(pd(to),31));
  var out=[];
  for(var i=0;i<baseList.length;i++){
    var t=baseList[i],occ=recurDates(t,padFrom,padTo);
    if(!occ){
      if(ymd(t.date)>=from && ymd(t.date)<=to)out.push(t);
      continue;
    }
    for(var j=0;j<occ.length;j++){
      var k=occ[j];
      /* 跳过这一次：这一"次"根本不发生 */
      if(occSkipped(t,k))continue;
      var o=makeOcc(t,k);
      /* 有效日期落在可见区间之外就不该出现（改期之后可能跑到窗口外） */
      if(o.date<from||o.date>to)continue;
      out.push(o);
    }
  }
  return out;
}
/* 把"锚点@日期"这类实例 id 还原成锚点 id（编辑 / 删除 / 依赖都以系列为单位） */
function realId(id){return (id&&String(id).indexOf('@')>=0)?String(id).split('@')[0]:id;}
/* 受搜索过滤、并按可见区间展开后的「个人 / 全员」取数入口（视图统一走它） */
function myTasksX(from,to){return recurExpand(myTasks(),from,to);}
function allTasksX(from,to){return recurExpand(allTasks(),from,to);}
