/* ================= 到期提醒：分级触发引擎 =================
   跨度 = 截止日 - 计划日（天）。按跨度分五档，每档配置各自的提前提醒触发点。
   边界采用「上档闭下档开」：>30 / 15-30 / 7-14 / 4-6 / 0-3，避免区间重叠。
   触发判定：剩余天数 left = 截止日 - 今天；当 left <= 某个触发点时该次提醒即生效，
   生效中的提醒取「已跨过的最大触发点」作为当前档位（即 offs 中 >= left 的最小值）。 */
var DEF_TIERS=[
  {max:3,     offs:[1],       name:'不足 4 天（0 - 3 天）'},
  {max:6,     offs:[2],       name:'4 - 6 天'},
  {max:14,    offs:[5,3,1],   name:'7 - 14 天'},
  {max:30,    offs:[10,5,2],  name:'15 - 30 天'},
  {max:null,  offs:[20,10,3], name:'超过 30 天'}
];
/* 临近截止兜底：无论跨度分档如何，只要截止日已 ≤ 阈值天数就必须提醒。
   弥补「按跨度分档」在中小跨度下的盲区——例如「上周开始、本周截止」的任务，
   跨度落在 7-14 天档（最大提前点仅 5 天），若剩余 6-7 天反而不会被提醒。
   该兜底只会增加提醒（绝不减少既有分档提醒）。

   阈值可配置（S.remind.gua），默认 2 天——7 天太宽，会把大量「还有一周」的日程
   提前变成提醒，反而稀释了「今天 / 明天截止」的紧急度；2 天只兜住真正临近的那批。
   null 表示关闭兜底，只按分档触发。 */
var DEF_GUARANTEE=2, GUA_MIN=0, GUA_MAX=365;
/* 归一化阈值：留空 / 非数字 / 负数 → null（关闭兜底）；数字取整后夹到 [0,365]。 */
function normGua(v){
  if(v===null||v===undefined||v==='')return null;
  var n=Math.round(+v);
  if(isNaN(n)||n<GUA_MIN)return null;
  if(n>GUA_MAX)return GUA_MAX;
  return n;
}
function guaranteeDays(){
  var rm=(S&&S.remind&&typeof S.remind==='object')?S.remind:null;
  if(!rm||rm.gua===undefined)return DEF_GUARANTEE;
  return normGua(rm.gua);
}
function defRemind(){return {on:true,popup:true,notif:false,notifPri:false,notifSent:{},tiers:JSON.parse(JSON.stringify(DEF_TIERS)),ack:{},gua:DEF_GUARANTEE};}
function rmObj(){
  if(!S.remind||typeof S.remind!=='object')S.remind=defRemind();
  if(typeof S.remind.on!=='boolean')S.remind.on=true;
  if(typeof S.remind.popup!=='boolean')S.remind.popup=true;
  if(!S.remind.tiers||!S.remind.tiers.length)S.remind.tiers=JSON.parse(JSON.stringify(DEF_TIERS));
  if(!S.remind.ack||typeof S.remind.ack!=='object')S.remind.ack={};
  /* 临近兜底阈值：存量数据没有这个字段（当时是硬编码 7），按新的默认 2 天走 */
  S.remind.gua=normGua(S.remind.gua===undefined?DEF_GUARANTEE:S.remind.gua);
  /* 主动提醒推送（P0-3）：默认关闭，需用户勾选并授权；notifSent 记录「已推过哪个档位」去重 */
  if(typeof S.remind.notif!=='boolean')S.remind.notif=false;
  if(typeof S.remind.notifPri!=='boolean')S.remind.notifPri=false;
  if(!S.remind.notifSent||typeof S.remind.notifSent!=='object')S.remind.notifSent={};
  return S.remind;
}
function remindOn(){return !!(S&&S.remind&&S.remind.on!==false);}
function remindTiers(){
  var c=(S&&S.remind&&S.remind.tiers&&S.remind.tiers.length)?S.remind.tiers:DEF_TIERS;
  return c;
}
function dayDiff(a,b){
  var x=pd(ymd(a||today())),y=pd(ymd(b||today()));
  return Math.round((y.getTime()-x.getTime())/86400000);
}
function spanOf(t){
  var raw=ymd(t.date),d=(raw&&raw!=='undefined')?raw:today();
  var u=ymd(t.due)||d;
  return Math.max(0,dayDiff(d,u));
}
function tierFor(span){
  var ts=remindTiers(),i;
  for(i=0;i<ts.length;i++){
    var m=ts[i].max;
    if(m===null||m===undefined||m==='')return ts[i];
    if(span<=+m)return ts[i];
  }
  return ts[ts.length-1];
}
function remindInfo(t){
  var due=ymd(t.due||t.date||'');
  if(!due)return {act:false,nodue:true};
  var left=dayDiff(today(),due),p=+t.progress||0;
  if(p>=100)return {act:false,done:true,due:due,left:left};
  if(left<0)return {act:false,over:true,due:due,left:left};
  var span=spanOf(t),tr=tierFor(span);
  var offs=[];
  (tr.offs||[]).forEach(function(o){var n=+o;if(!isNaN(n)&&n>=0)offs.push(n);});
  offs.sort(function(a,b){return b-a;});
  if(!offs.length)return {act:false,due:due,left:left,span:span,offs:offs,tier:tr};
  var hit=null;
  for(var i=0;i<offs.length;i++){if(left<=offs[i])hit=offs[i];}
  /* 临近截止兜底：分档未命中但剩余天数已 ≤ 阈值（且未过期），一律提醒。
     命中兜底时打 gua 标记，界面据此说明来源，而不是含糊地说"命中提前 N 天提醒点"。 */
  var gua=false,g=guaranteeDays();
  if(hit===null && g!==null && left>=0 && left<=g){hit=g;gua=true;}
  if(hit===null)return {act:false,due:due,left:left,span:span,offs:offs,tier:tr};
  var lv=(left<=1)?3:(left<=3?2:1);
  return {act:true,due:due,left:left,span:span,offs:offs,tier:tr,off:hit,lv:lv,key:hit,gua:gua};
}
function remindScope(){
  return (entry==='team')?'all':'me';
}
function remindList(scope){
  var base=(scope==='all')?allTasks():((scope==='me')?myTasks():S.tasks.filter(function(t){return t.owner===scope;}));
  /* 把重复日程在「未来 120 天」内展开：每个发生实例都是独立的到期提醒，锚点本身不再重复打扰 */
  var exp=recurExpand(base, today(), ds(addD(pd(today()),120)));
  /* 非重复日程：提醒按「截止日」判定，计划日可能早已过去（如上周开始、本周截止）。
     recurExpand 默认按 plan date 过滤，会把这类任务的截止日窗口漏掉，这里按截止日补回。
     （只补非重复任务；重复日程的实例由 recurExpand 按发生日生成，无需补。） */
  var winTo=ds(addD(pd(today()),120)), seen={};
  exp.forEach(function(o){seen[o._anchor||o.id]=1;});
  base.forEach(function(t){
    if(seen[t.id]||recurOn(t))return;
    var d=ymd(t.due||t.date||'');
    if(d && d>=ymd(today()) && d<=winTo)exp.push(t);
  });
  var out=[];
  for(var i=0;i<exp.length;i++){
    var r=remindInfo(exp[i]);
    if(r.act)out.push({t:exp[i],r:r});
  }
  out.sort(function(a,b){
    if(a.r.left!==b.r.left)return a.r.left-b.r.left;
    /* 同一截止日（left 相同即 due 相同）：高优先级必须排在前面。
       此前只按计划日升序，一条上周开始但毫不重要的 P3 任务会把今天该先做的
       P1 任务挤到后面；统一用 cmpPri（档位 → 得分），与首页清单 / taskSort 同口径。
       同档同分再按计划日升序，最后用 id 决胜保证顺序稳定。 */
    var cp=cmpPri(a.t,b.t);
    if(cp)return cp;
    var da=String(a.t.date||''),db=String(b.t.date||'');
    if(da!==db)return da<db?-1:1;
    return String(a.t.id||'')<String(b.t.id||'')?-1:(String(a.t.id||'')>String(b.t.id||'')?1:0);
  });
  return out;
}
function remindAcked(t,r){
  var rm=rmObj();
  return rm.ack[t.id]!==undefined && +rm.ack[t.id]===+r.key;
}
function remindNew(scope){
  /* 「稍后提醒」过的也要压住：这一份清单同时供首页徽标、开页弹窗和桌面通知使用，
     所以只在 remindNew 这一个出口过滤，三处就一起安静下来，不必各自记一套。 */
  return remindList(scope).filter(function(x){return !remindAcked(x.t,x.r)&&!remindSnoozed(x.t.id);});
}
/* ---------- 稍后提醒 / snooze（P2-8） ----------
   原来的「知道了 / 稍后处理」其实只是关掉弹窗，没有任何延后语义：
   点了之后这条提醒要么靠档位升级才再出现（可能好几天），要么就再也不出现。
   这里补一个真正的时间戳：snooze[日程 id] = 到这个时刻之前不再打扰。

   为什么记时间戳而不是记"推迟了几次"：时间戳到期即自动恢复，不需要定时器，
   页面关掉再打开也照样准；记次数则必须靠定时器驱动，关页就失效。 */
var SNOOZE_PRESETS=[
  {k:'30',n:'30 分钟后'},
  {k:'60',n:'1 小时后'},
  {k:'120',n:'2 小时后'},
  {k:'tomorrow',n:'明天 9:00'}
];
function rmSnooze(){
  var rm=rmObj();
  if(!rm.snooze||typeof rm.snooze!=='object'||Array.isArray(rm.snooze))rm.snooze={};
  return rm.snooze;
}
/* 过期的条目顺手清掉：这张表会随使用不断累加，不清理会无限增长 */
function snoozePurge(s){
  var now=Date.now(),o={},n=0;
  for(var k in s){if(+s[k]>now){o[k]=+s[k];n++;}}
  return o;
}
function remindSnoozed(id){
  var s=rmSnooze();
  return (+s[id]||0)>Date.now();
}
function remindSnoozeUntil(id){return +rmSnooze()[id]||0;}
function remindSnooze(id,k){
  var rm=rmObj(),s=rmSnooze(),ms;
  if(k==='tomorrow'){
    var d=new Date();d.setDate(d.getDate()+1);d.setHours(9,0,0,0);ms=d.getTime();
  }else{
    var m=Math.round(+k||0);
    if(m<=0)return 0;
    ms=Date.now()+m*60000;
  }
  s[id]=ms;
  /* purge 只保留「还没到期」的条目；刚写进去的这条必然未到期，所以会原样留下 */
  rm.snooze=snoozePurge(s);
  save();
  return ms;
}
function remindUnsnooze(id){
  var rm=rmObj(),s=rmSnooze();
  if(s[id]===undefined)return false;
  delete s[id];rm.snooze=snoozePurge(s);save();
  return true;
}
function snoozeText(ms){
  ms=+ms||0;
  if(!ms)return '';
  var d=new Date(ms),now=new Date();
  var hh=('0'+d.getHours()).slice(-2),mi=('0'+d.getMinutes()).slice(-2);
  var sameDay=(d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth()&&d.getDate()===now.getDate());
  var tomo=(function(){var t=new Date(now.getTime()+86400000);
    return d.getFullYear()===t.getFullYear()&&d.getMonth()===t.getMonth()&&d.getDate()===t.getDate();})();
  return (sameDay?'':(tomo?'明天 ':(d.getMonth()+1)+'/'+d.getDate()+' '))+hh+':'+mi;
}
function remindAck(id,key){
  var rm=rmObj();
  if(key===undefined||key===null)delete rm.ack[id];else rm.ack[id]=+key;
  save();
}
/* 把当前提醒窗口内的日程全部记为「已读当前档位」；档位变化时会自动再次提醒 */
function remindAckAll(scope){
  var rm=rmObj(),n=0;
  remindList(scope||remindScope()).forEach(function(x){
    if(+rm.ack[x.t.id]!==+x.r.key){rm.ack[x.t.id]=+x.r.key;n++;}
  });
  save();return n;
}
/* 清空已读记录，使当前所有提醒重新变为未读 */
function remindClearAck(){
  var rm=rmObj();rm.ack={};save();
}
/* 到期临近度：0 = 今天截止，1 = 明天截止，-1 = 其他。
   今天与明天同属最紧急档 lv3，但紧迫程度并不同，原先两者的徽标完全一样，
   一眼分不出「今天必须交」还是「还有明天」。这里给它们各自一个 dt 后缀，
   由 CSS 做一层区分——但**只改背景色的深浅**：字号、字重、内边距、圆角、
   阴影全部共用，今天 = 深红底白字、明天 = 浅红底深红字，
   因此只要文案等长，两颗徽标的宽高逐像素相同，不会一个显大一个显小。 */
function dueKind(r){
  var l=(r&&typeof r.left==='number')?r.left:-1;
  /* 先挡掉"缺字段 / 已过期"（哨兵 -1）再判 0/1——
     写成 (l<=0)?0:… 会把哨兵 -1 也当成本天，正是这里踩过的坑 */
  if(l<0)return -1;
  return (l===0)?0:((l===1)?1:-1);
}
function dueCls(r){
  var k=dueKind(r);
  return k<0?'':' dt'+k;
}
function remindTag(t){
  if(!remindOn())return '';
  var r=remindInfo(t);
  if(!r.act)return '';
  var lb=(r.left<=0)?'今天截止':(r.left===1?'明天截止':'剩 '+r.left+' 天');
  var why='跨度 '+r.span+' 天 · '+(r.gua?('临近兜底（剩余 ≤ '+r.off+' 天）'):('命中提前 '+r.off+' 天提醒点'));
  /* 时钟前的脉冲圆点：今天 / 明天都给（dueKind>=0），3 天内及更远的不给 */
  return '<span class="rk l'+r.lv+dueCls(r)+'" title="'+why+'">'
    +((r.lv>=3&&dueKind(r)>=0)?'<i class="rpdot"></i>':'')+'⏰ '+lb+'</span>';
}

