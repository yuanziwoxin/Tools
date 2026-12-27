/* ================= 主动提醒推送（P0-3）：浏览器桌面通知 =================
   与站内提醒弹窗是两条互不干扰的通道：
     1) 站内提醒：打开页面自动弹窗（S.remind.popup），只能在页内看到；
     2) 桌面通知：Notification API，页面开着时按轮询间隔主动把到期提醒推到系统通知中心。

   去重口径：rm.notifSent { 日程 id : 触发档位 }，只记录「已经推过哪个档位」。
     因此同一档位（同一个「提前 N 天」触发点）只推一次，档位升级（如提前 5 天 → 提前 1 天）才会再推一次；
     日程完成后自动退出提醒清单，也就不会再推。
   推送清单用 remindNew()（未在原站标记为「已知」的部分），所以站内点「已知」会同时止住桌面通知，不会两边重复打扰。

   权限策略：默认关闭，必须由用户显式勾选开关并向浏览器申请授权。
     浏览器要求授权通常要有用户手势（且多数浏览器在 file:// 下不支持 Notification），
     所以这里绝不自动弹授权框，只在提醒设置里提供按钮；取不到能力时全部静默降级，不影响其他功能。 */
var NOTIF_CAP=5;               /* 单轮最多推几条，避免一次性刷屏 */
var NOTIF_MS=30*60*1000;       /* 轮询间隔：30 分钟 */
var notifTimer=null;

function notifSupported(){
  try{return (typeof Notification!=='undefined')&&(typeof Notification.requestPermission==='function');}
  catch(e){return false;}
}
function notifPerm(){
  if(!notifSupported())return 'unsupported';
  try{return Notification.permission||'default';}catch(e){return 'denied';}
}
function notifOn(){return rmObj().notif===true;}
function notifReady(){return notifOn()&&notifSupported()&&notifPerm()==='granted';}
function notifOnlyPri(){return rmObj().notifPri===true;}
/* 只推 P1 / P2：避免在重要日程之外被低优先级的琐事刷屏（P3/P4 仍保留在站内提醒清单里） */
function notifFilter(list){
  if(!notifOnlyPri())return list;
  return list.filter(function(x){
    var lb=priLabel(x.t);
    return lb==='P1'||lb==='P2';
  });
}
function notifHead(t,r){
  if(r.left<=0)return '今天截止 · '+String(t.title||'');
  if(r.left===1)return '明天截止 · '+String(t.title||'');
  return '还剩 '+r.left+' 天 · '+String(t.title||'');
}
function notifBody(t,r){
  var bits=[];
  if(t.due)bits.push('截止 '+ymd(t.due));
  bits.push('完成度 '+(Math.round(+t.progress||0))+'%');
  var lb=priLabel(t);if(lb)bits.push(lb);
  bits.push('负责人 '+memName(t.owner));
  if(isOverdue(t))bits.push('已超时未完成');
  return bits.join(' · ');
}
/* 用「日程 id + 档位」做 tag：同档位重复推送时在通知中心里替换而不是堆积 */
function notifTag(t,r){return 'sched-'+String(t.id)+'-'+String(r.key);}
function notifAsk(done){
  if(!notifSupported()){toast('当前浏览器不支持桌面通知');if(done)done();return;}
  var settled=false;
  function once(p){if(settled)return;settled=true;notifApply(p,done);}
  try{
    var r=Notification.requestPermission(function(p){once(p);});
    /* 新版返回 Promise 且不再走回调；两种形态都接，靠 once 防重 */
    if(r&&typeof r.then==='function')r.then(function(p){once(p);},function(){});
  }catch(e){
    try{Notification.requestPermission(function(p){once(p);});}
    catch(e2){toast('无法申请通知权限，请改用受支持的浏览器打开');if(done)done();}
  }
}
function notifApply(p,done){
  var rm=rmObj();
  if(p==='granted'){
    rm.notif=true;save();
    toast('桌面通知已开启：页面开着时会按 '+Math.round(NOTIF_MS/60000)+' 分钟轮询推送到期提醒');
    notifStart();
  }else{
    rm.notif=false;save();
    toast(p==='denied'?'通知权限被拒绝，请在浏览器地址栏的站点设置里手动允许':'尚未授予通知权限');
  }
  if(done)done();
}
/* 单轮推送：返回本次实际推出的条数。任何异常都不应影响页面其余功能，故逐条 try。 */
function notifFire(list){
  if(!notifReady())return 0;
  var rm=rmObj();
  if(!rm.notifSent||typeof rm.notifSent!=='object')rm.notifSent={};
  var sent=rm.notifSent,n=0;
  for(var i=0;i<list.length;i++){
    if(n>=NOTIF_CAP)break;
    var it=list[i],t=it.t,r=it.r,key=String(t.id);
    if(+sent[key]===+r.key)continue;          /* 该档位已经推过 */
    try{
      var nn=new Notification(notifHead(t,r),{body:notifBody(t,r),tag:notifTag(t,r),renotify:false});
      nn.onclick=function(){try{window.focus();}catch(e){}try{this.close();}catch(e){}};
    }catch(e){continue;}
    sent[key]=+r.key;n++;
  }
  if(n)save();
  return n;
}
/* 一次「巡检」：取未标记已知的提醒，按过滤规则挑 P1/P2 后推送；同时在必要时启动轮询 */
function notifTick(){
  if(!notifReady())return 0;
  return notifFire(notifFilter(remindNew(remindScope())));
}
function notifStart(){
  if(notifTimer)return;
  notifTimer=setInterval(function(){try{notifTick();}catch(e){}},NOTIF_MS);
}
function notifStop(){if(notifTimer){clearInterval(notifTimer);notifTimer=null;}}
function notifTest(){
  if(!notifReady()){toast('尚未开启桌面通知，或浏览器权限未授予');return 0;}
  try{
    var nn=new Notification('日程管理 · 测试通知',{body:'这是一条测试通知，说明桌面推送已可用。',tag:'sched-test'});
    nn.onclick=function(){try{window.focus();}catch(e){}try{this.close();}catch(e){}};
    toast('已发送测试通知');return 1;
  }catch(e){toast('发送测试通知失败：'+(e&&e.message||e));return 0;}
}
