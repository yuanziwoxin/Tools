/* ================= 到期提醒：界面 ================= */
function rmdSeq(r){
  var h='<span class="rseq" title="跨度 '+r.span+' 天 · 触发点 '+r.offs.join(' / ')+' 天">';
  r.offs.forEach(function(o){
    var cls=(o===r.off)?'now':(o>r.off?'hit':'');
    h+='<i class="'+cls+'">'+o+'</i>';
  });
  return h+'</span>';
}
function rmdLeftText(r){
  if(r.left<=0)return '今天截止';
  if(r.left===1)return '明天截止';
  return '剩 '+r.left+' 天';
}
/* 整块背景随最紧急的一条走：今天=实心红块，明天=更浅一档，3 天内=暖黄 */
function rboxCls(left){
  if(left<=0)return 'urg';
  if(left<=1)return 'urglite';
  if(left<=3)return 'warn';
  return '';
}
function rmdRow(x,opt){
  opt=opt||{};
  var t=x.t,r=x.r,d=domOf(t.domain),p=+t.progress||0;
  var h='<div class="rline'+(r.lv?' lv'+r.lv:'')+dueCls(r)+'">';
  /* 第一行：紧急度 + 标题 + 操作按钮。「今天 / 明天截止」是同一款徽标，
     只有底色深浅不同（今天=深红白字、明天=浅红深字），字号与内边距完全一致；
     两档的时钟前都带脉冲圆点（圆点尺寸相同，只有颜色跟着底色走）。 */
  h+='<span class="rk l'+r.lv+dueCls(r)+'" title="剩余 '+r.left+' 天 · 跨度 '+r.span+' 天 · '
    +(r.gua?('临近兜底（剩余 ≤ '+r.off+' 天）'):('命中提前 '+r.off+' 天提醒点'))+'">'
    +((r.lv>=3&&dueKind(r)>=0)?'<i class="rpdot"></i>':'')+'⏰ '+rmdLeftText(r)+'</span>';
  h+='<span class="rt" data-act="edit" data-id="'+t.id+'"'+tip(t.title)+'>'+esc(t.title)+'</span>';
  /* 「稍后提醒」（P2-8）：已推迟的给出"推迟到几点 + 取消"，未推迟的给「稍后」入口。
     两种状态互斥地显示同一个位置，避免同时出现「稍后」和「已推迟」让人以为要点两次。 */
  var sn=remindSnoozed(t.id)?remindSnoozeUntil(t.id):0;
  h+='<span class="ops"><button class="btn mini" data-act="openday" data-d="'+ymd(t.date)+'">定位</button>';
  if(sn)h+='<button class="btn mini" data-act="unsnooze" data-id="'+t.id+'" title="取消推迟，立刻恢复提醒">已推迟至 '+esc(snoozeText(sn))+' ✕</button>';
  else h+='<button class="btn mini" data-act="snooze" data-id="'+t.id+'" title="推迟一段时间再提醒我">稍后</button>';
  h+='<button class="btn mini" data-act="ackr" data-id="'+t.id+'" data-k="'+r.off+'">知道了</button><button class="btn mini" data-act="edit" data-id="'+t.id+'">处理</button></span>';
  /* 第二行：元信息整行铺开，窄屏自动换行，不再和标题抢空间 */
  h+='<div class="rmeta">';
  h+='<span class="st '+ST[tState(t)].c+'">'+ST[tState(t)].n+'</span>';
  h+=domTag(t.domain);
  if(opt.owner)h+='<span class="owner">'+esc(memName(t.owner))+'</span>';
  h+='<span>计划 '+esc(ymd(t.date))+' · 截止 '+esc(r.due)+'</span>';
  /* 提醒清单里的进度条同样可就地调整（重复日程实例会自动锁定并说明原因） */
  h+=progBarHtml(t,'')+'<span data-pct="'+t.id+'">'+p+'%</span>';
  h+='<span>'+(t.actual||0)+'h / '+(t.est||0)+'h</span>';
  if(t.blocked)h+='<span class="st overdue">阻塞</span>';
  /* 「跨度 / 触发点」几个数字方块长度会变（1 位和 3 位数宽度不同），
     放中间会把后面的日期、进度、工时一起推着左右抖；挪到行末后，
     前面那些元素在每一行都能对齐，扫读时眼睛不用重新找位置。 */
  h+='<span>'+rmdSeq(r)+'</span>';
  h+='</div>';
  return h+'</div>';
}
function rmdGroup(title,items,cls,opt){
  if(!items.length)return '';
  var h='<div class="rgrp"><div class="rgrp-h">'+esc(title)+' <em>'+items.length+' 项</em></div>';
  h+='<div class="rbox '+(cls||'')+'">';
  for(var i=0;i<items.length;i++)h+=rmdRow(items[i],opt);
  return h+'</div></div>';
}
function rmdRules(){
  var ts=remindTiers();
  var h='<div class="rbox"><div style="font-size:12px;color:#5F5E5A;margin-bottom:6px">当前分级规则（跨度 = 截止日 − 计划日，取第一条命中的档位）</div>';
  ts.forEach(function(tr){
    h+='<div class="rline"><span class="rk off">'+esc(tr.name||'')+'</span>';
    h+='<span class="rt" style="cursor:default">跨度上限 '+(tr.max===null||tr.max===undefined?'不限':tr.max+' 天')+'</span>';
    h+='<span class="hours">提前 '+(tr.offs||[]).join(' / ')+' 天各提醒一次</span></div>';
  });
  var g=guaranteeDays();
  h+='<div class="rline"><span class="rk off" style="background:#185FA5">临近兜底</span>';
  h+='<span class="rt" style="cursor:default">'+(g===null?'未启用（只按分档触发）':'截止日 ≤ '+g+' 天')+'</span>';
  h+='<span class="hours">'+(g===null?'可在「提醒设置」里填阈值重新启用':'无论跨度多大，一律提醒（弥补分档盲区）')+'</span></div>';
  return h+'</div>';
}
function rmdHomeCard(owner){
  if(!remindOn())return '';
  var items=remindList(owner||me());
  /* 头部告警：今天 / 明天分两颗胶囊。原先合成一颗「N 项今天 / 明天截止」，
     看不出今天到底有几项——而"今天还得交几件"才是真正要抢的信息。 */
  var hot=0,tod=0,tmr=0,soon=0;
  items.forEach(function(x){
    var l=x.r.left;
    if(l<=1)hot++;
    if(l<=0)tod++;else if(l===1)tmr++;
    if(l<=3)soon++;
  });
  var h='<div class="card rmdurg"><h3>即将超时提醒';
  if(items.length){
    /* 三颗胶囊是同一款，只按底色深浅分档：今天最深、明天与 3 天内浅一档。
       文案不加前缀图标、也不做脉冲动画——任何一个附加差异都会让它们看起来不是同一款标签。 */
    if(tod)h+='<span class="rhot">'+tod+' 项今天截止</span>';
    if(tmr)h+='<span class="rhot soft">'+tmr+' 项明天截止</span>';
    if(!hot&&soon)h+='<span class="rhot soft">'+soon+' 项 3 天内截止</span>';
    h+='<span class="rcnt">共 '+items.length+' 项</span>';
  }
  h+='</h3><div class="sub">按「计划日 → 截止日」跨度自动分级，跨过提前提醒点即进入清单；清单按剩余天数升序，越靠前越紧急</div>';
  if(!items.length){h+='<div class="empty">该成员暂无进入提醒窗口的日程</div>';return h+'</div>';}
  var n=Math.min(items.length,6);
  h+='<div class="rbox '+rboxCls(items[0].r.left)+'">';
  for(var i=0;i<n;i++)h+=rmdRow(items[i],{});
  h+='</div>';
  if(items.length>n)h+='<div style="font-size:12px;color:#888780">另有 '+(items.length-n)+' 项，可进入「到期提醒」板块查看完整清单</div>';
  return h+'</div>';
}
function vRmd(){
  var scope=remindScope();
  var opt={owner:(scope==='all')};
  var h='<div class="hdrow"><h3>到期提醒</h3><div class="grow"></div>';
  h+='<button class="btn mini" data-act="rmdset">提醒设置</button>';
  h+='<button class="btn mini" data-act="ackall">全部标记已知</button></div>';
  if(!remindOn()){
    h+='<div class="note">提醒功能当前已关闭。可在「提醒设置」中重新开启。</div>'+rmdRules();
    return h;
  }
  var all=remindList(scope);
  var fresh=all.filter(function(x){return !remindAcked(x.t,x.r);});
  /* 今天与明天分开成组、分开计数：合成一档时看不出"今天到底几项"，
     而这正是决定先做哪件的信息。风格上今天=深红、明天=浅红，与行内徽标一致。 */
  var g1a=[],g1b=[],g2=[],g3=[],g4=[];
  all.forEach(function(x){
    if(x.r.left<=0)g1a.push(x);
    else if(x.r.left===1)g1b.push(x);
    else if(x.r.left<=3)g2.push(x);
    else if(x.r.left<=7)g3.push(x);
    else g4.push(x);
  });
  h+='<div class="metrics">'+
    '<div class="metric"><div class="lb">提醒中</div><div class="vl">'+all.length+'<small> 项</small></div></div>'+
    '<div class="metric"><div class="lb">未读提醒</div><div class="vl" style="color:#A32D2D">'+fresh.length+'<small> 项</small></div></div>'+
    '<div class="metric"><div class="lb">今天截止</div><div class="vl" style="color:#C0342F">'+g1a.length+'<small> 项</small></div></div>'+
    '<div class="metric"><div class="lb">明天截止</div><div class="vl" style="color:#B5392F">'+g1b.length+'<small> 项</small></div></div>'+
    '<div class="metric"><div class="lb">3 天内</div><div class="vl" style="color:#633806">'+g2.length+'<small> 项</small></div></div>'+
    '<div class="metric"><div class="lb">7 天内</div><div class="vl">'+g3.length+'<small> 项</small></div></div>'+
    '<div class="metric"><div class="lb">更早提醒</div><div class="vl">'+g4.length+'<small> 项</small></div></div>'+
    '</div>';
  h+='<div class="note">已完成与已过截止日的日程不进入提醒清单——后者请看各板块的「已超时未完成」。清单按剩余天数升序排列，越靠前越紧急。</div>';
  /* 被推迟的仍留在清单里（否则会"消失"，用户反而找不到），但要说清楚它们为什么安静 */
  var snz=all.filter(function(x){return remindSnoozed(x.t.id);});
  if(snz.length){
    h+='<div class="note" style="border-left-color:#185FA5">其中 <b>'+snz.length+'</b> 项已用「稍后」推迟，'
      +'到点会自动回到提醒里（首页徽标与桌面通知也会恢复）；现在它们仍列在下面，点「已推迟至 … ✕」可立即取消推迟。</div>';
  }
  if(!all.length)h+='<div class="empty">当前没有进入提醒窗口的日程</div>';
  h+=rmdGroup('今天到期',g1a,'urg',opt);
  h+=rmdGroup('明天到期',g1b,'urglite',opt);
  h+=rmdGroup('3 天内到期',g2,'warn',opt);
  h+=rmdGroup('7 天内到期',g3,'',opt);
  h+=rmdGroup('更早的提前提醒',g4,'',opt);
  h+='<div style="font-size:12px;color:#888780;margin:12px 0 2px">分级规则</div>';
  h+=rmdRules();
  return h;
}
function remindDlg(onlyNew){
  var scope=remindScope();
  var all=remindList(scope);
  var list=onlyNew?all.filter(function(x){return !remindAcked(x.t,x.r);}):all;
  var h='<h3>即将超时提醒</h3><div class="dsub">'+(onlyNew?'新触发的提醒':'当前提醒窗口内的全部日程')+' · 共 '+list.length+' 项</div>';
  if(!list.length)h+='<div class="empty">暂无提醒</div>';
  else{
    var n=Math.min(list.length,12);
    h+='<div class="rbox '+rboxCls(list[0].r.left)+'">';
    for(var i=0;i<n;i++)h+=rmdRow(list[i],{owner:scope==='all'});
    h+='</div>';
    if(list.length>n)h+='<div style="font-size:12px;color:#888780">另有 '+(list.length-n)+' 项，可在「到期提醒」板块查看</div>';
  }
  h+='<div class="dlg-ops" style="align-items:center"><button type="button" class="btn" data-act="rmdset">提醒设置</button>';
  h+='<span style="display:flex;gap:8px"><button type="button" class="btn" data-act="close">稍后处理</button>';
  if(entry==='personal')h+='<button type="button" class="btn primary" data-act="gormd">打开提醒板块</button>';
  else h+='<button type="button" class="btn primary" data-act="ackall">全部标记已知</button>';
  h+='</span></div>';
  dialog(h,'wide');
}
/* ---------- 稍后提醒弹框（P2-8） ---------- */
function snoozeDlg(id){
  var t=taskById(realId(id));
  var h='<h3>稍后提醒</h3><div class="dsub">'+esc(t?t.title:'该日程')+'</div>';
  h+='<div class="note">推迟期间这条提醒<b>不再出现在首页徽标、开页弹窗和桌面通知里</b>，'
    +'但它<b>一直列在「到期提醒」板块</b>（标着「已推迟至…」），到点后自动恢复——'
    +'不需要一直开着页面等。</div>';
  h+='<div class="fld"><label>推迟多久</label><div class="snoozebox">';
  SNOOZE_PRESETS.forEach(function(p){
    h+='<button type="button" class="btn mini" data-act="dosnooze" data-id="'+esc(id)+'" data-k="'+p.k+'">'+esc(p.n)+'</button>';
  });
  h+='</div></div>';
  h+='<div class="dlg-ops"><button type="button" class="btn" data-act="close">取消</button></div>';
  dialog(h);
}
/* ---------- 桌面通知设置面板（P0-3） ----------
   把权限状态直接摆出来，避免用户「勾了却没反应」：
   unsupported → 环境不支持（常见于浏览器对本地文件的限制），直接说明；
   denied      → 已被拒绝，只能去站点设置手动放开；
   default     → 尚未询问，给「申请通知权限」按钮（必须有用户手势才生效）；
   granted     → 已授权，给开关 + 只推 P1/P2 开关 + 测试通知按钮。 */
var NOTIF_PERM_CN={granted:'已授予',denied:'已被拒绝',default:'尚未询问',unsupported:'浏览器不支持'};
function notifPanelHtml(rm){
  var p=notifPerm(),mins=Math.round(NOTIF_MS/60000),h='';
  h+='<div class="fld"><label style="display:flex;align-items:center;gap:7px;cursor:pointer">';
  h+='<input type="checkbox" name="rnotif"'+(rm.notif?' checked':'')+' style="width:auto">启用桌面通知（推到系统通知中心）</label>';
  h+='<div style="font-size:12px;color:#5F5E5A;margin-top:6px">当前权限：<b>'+(NOTIF_PERM_CN[p]||p)+'</b>';
  if(p==='granted')h+=(rm.notif?' · 开关已打开，页面开着时每 '+mins+' 分钟巡检一次':' · 勾上左侧开关即可启用');
  else if(p==='denied')h+=' · 浏览器已拒绝，需到地址栏左侧的站点设置里手动允许';
  else if(p==='unsupported')h+=' · 当前环境不支持桌面通知（多数浏览器对本地文件有限制），站内提醒弹窗不受影响';
  else h+=' · 点下方按钮向浏览器申请权限';
  h+='</div>';
  h+='<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">';
  if(p!=='granted'&&p!=='unsupported')h+='<button type="button" class="btn mini" data-act="notifask">申请通知权限</button>';
  if(p==='granted')h+='<button type="button" class="btn mini" data-act="notiftest">发一条测试通知</button>';
  h+='</div>';
  if(p==='granted'){
    h+='<div style="margin-top:9px"><label style="display:flex;align-items:center;gap:7px;cursor:pointer">';
    h+='<input type="checkbox" name="rnotifpri"'+(rm.notifPri?' checked':'')+' style="width:auto">只推送重要且紧急的日程（P1 / P2）</label></div>';
    h+='<div style="font-size:11px;color:#888780;margin-top:4px">推送清单取「未标记为已知」的提醒，单轮最多 '
      +NOTIF_CAP+' 条；同一档位只推一次，档位升级（如提前 5 天 → 提前 1 天）才会再推。</div>';
  }
  h+='</div>';
  return h;
}
function remindSetDlg(){
  var rm=rmObj(),ts=remindTiers(),g=guaranteeDays();
  var h='<h3>提醒设置</h3><div class="dsub">按「计划日 → 截止日」的跨度分档，每档可单独设置提前提醒点；另设临近兜底：截止日 ≤ '+(g===null?'（未启用）':g+' 天')+'一律提醒</div><form id="rf" novalidate>';
  h+='<div class="fld"><label style="display:flex;align-items:center;gap:7px;cursor:pointer"><input type="checkbox" name="ron"'+(rm.on?' checked':'')+' style="width:auto">启用到期提醒</label></div>';
  h+='<div class="fld"><label style="display:flex;align-items:center;gap:7px;cursor:pointer"><input type="checkbox" name="rpop"'+(rm.popup?' checked':'')+' style="width:auto">打开页面时自动弹出新提醒</label></div>';
  h+=notifPanelHtml(rm);
  h+='<div class="fld"><label>分级规则（跨度 = 截止日 − 计划日）</label>';
  for(var i=0;i<ts.length;i++){
    var tr=ts[i];
    h+='<div class="tier"><div class="tn" style="margin-bottom:7px">'+esc(tr.name||('第 '+(i+1)+' 档'))+'</div><div class="tg2">';
    h+='<div><label style="font-size:11px">跨度上限（天，留空=不限）</label><input type="text" name="mx'+i+'" value="'+(tr.max===null||tr.max===undefined?'':tr.max)+'"></div>';
    h+='<div><label style="font-size:11px">提前提醒点（天，逗号分隔）</label><input type="text" name="of'+i+'" value="'+esc((tr.offs||[]).join(','))+'"></div>';
    h+='</div></div>';
  }
  h+='</div>';
  /* 临近兜底阈值：分档是按「跨度」算的，会漏掉「开始得早、截止得近」的日程，
     这条兜底就是补那个盲区。做成可配置是因为「多近算临近」因人而异——
     默认 2 天只兜住真正临近的那批，7 天会把大量还有一周的日程提前变成提醒，稀释紧急度。 */
  h+='<div class="fld"><label>临近兜底阈值（天）</label>';
  h+='<input type="text" name="rgua" value="'+(g===null?'':g)+'" style="max-width:140px">';
  h+='<div style="font-size:11px;color:#888780;margin-top:5px">无论跨度落在哪一档，'
    +'剩余天数 ≤ 该值就一定提醒。填 0 表示只在「今天截止」时兜底；<b>留空 = 不启用兜底</b>，只按上面的分档触发。</div></div>';
  h+='<div class="dlg-ops"><button type="button" class="btn" data-act="rmdreset">恢复默认</button>';
  h+='<span style="display:flex;gap:8px"><button type="button" class="btn" data-act="close">取消</button><button type="button" class="btn primary" data-act="savermd">保存</button></span></div></form>';
  dialog(h);
}
function saveRemindForm(f){
  var d=formVals(f),rm=rmObj(),src=remindTiers(),ts=[],i=0;
  while(d['mx'+i]!==undefined||d['of'+i]!==undefined){
    var mx=String(d['mx'+i]==null?'':d['mx'+i]).trim();
    var raw=String(d['of'+i]==null?'':d['of'+i]).trim();
    var arr=raw.split(/[,，;；\s]+/).filter(function(x){return x!=='';}).map(function(x){return Math.max(0,Math.round(num(x)));});
    arr.sort(function(a,b){return b-a;});
    if(!arr.length){alert('第 '+(i+1)+' 档至少要填写一个提前提醒点');return;}
    if(mx!==''&&isNaN(num(mx))){alert('第 '+(i+1)+' 档的跨度上限不是有效数字');return;}
    ts.push({max:(mx===''?null:Math.max(0,Math.round(num(mx)))),offs:arr,name:(src[i]&&src[i].name)||('第 '+(i+1)+' 档')});
    i++;
  }
  if(!ts.length){alert('至少保留一档规则');return;}
  for(var k=0;k<ts.length;k++){
    if(ts[k].max===null&&k<ts.length-1){alert('只有最后一档的跨度上限可以留空（表示不限）');return;}
  }
  ts.sort(function(a,b){if(a.max===null)return 1;if(b.max===null)return -1;return a.max-b.max;});
  /* 临近兜底阈值：留空 / 非数字 → null（关闭）；合法数字夹到 [0,365] */
  var gRaw=String(d.rgua==null?'':d.rgua).trim(),gNew=normGua(gRaw);
  if(gRaw!==''&&gNew===null){alert('临近兜底阈值请填 0 - '+GUA_MAX+' 之间的整数，或留空表示不启用兜底');return;}
  var before=JSON.stringify(src),gOld=guaranteeDays();
  rm.on=!!d.ron;rm.popup=!!d.rpop;rm.tiers=ts;
  rm.gua=gNew;
  /* 桌面通知（P0-3）：开关先如实记录用户意图，真正能否推送由 notifPerm() 决定 */
  rm.notif=!!d.rnotif;rm.notifPri=!!d.rnotifpri;
  /* 分档或兜底阈值变了，旧的「已知」档位不再对应新规则，清空让提醒按新规则重新出现 */
  var changed=(JSON.stringify(ts)!==before)||(gNew!==gOld);
  if(changed)rm.ack={};
  save();close();render();
  toast(changed?'提醒设置已保存，提醒按新规则重新计算':'提醒设置已保存');
  if(rm.notif){
    if(notifPerm()==='granted'){
      notifStart();
      setTimeout(function(){try{notifTick();}catch(e){}},200);
    }else if(notifPerm()!=='unsupported'){
      /* 借「保存」这次用户手势顺手把系统授权申请发出去，用户不必再点一次 */
      setTimeout(function(){notifAsk(function(){render();});},120);
    }
  }else notifStop();
}
