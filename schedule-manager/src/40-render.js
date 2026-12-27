function render(){
  tipHide();
  /* 每次渲染重算一次「谁在等我」的缓存（优先级加权项），避免排序时反复全表扫描 */
  ddClear();
  var eh='';
  [['personal','个人日程管理'],['team','团队日程管理']].forEach(function(o){
    eh+='<button data-act="entry" data-e="'+o[0]+'" class="'+(entry===o[0]?'on':'')+'">'+o[1]+'</button>';
  });
  document.getElementById('entry').innerHTML=eh;
  var nav=document.getElementById('nav'),h='';
  if(entry==='personal'){
    PERSONAL.forEach(function(o){h+='<button data-act="ptab" data-p="'+o[0]+'" class="'+(ptab===o[0]?'on':'')+'"'
      +(ptab===o[0]?' aria-current="page"':'')+'>'+o[1]+'</button>';});
  }else{
    TEAMTAB.forEach(function(o){h+='<button data-act="ttab" data-t="'+o[0]+'" class="'+(ttab===o[0]?'on':'')+'"'
      +(ttab===o[0]?' aria-current="page"':'')+'>'+o[1]+'</button>';});
  }
  h+='<button class="btn mini" data-act="report">周报 / 月报</button>';
  h+='<div class="sp"></div>';
  var tn=trashCount();
  if(tn)h+='<button class="btn mini" data-act="trash">回收站（'+tn+'）</button>';
  h+='<button class="btn mini" data-act="newtask">新建日程</button>';
  h+='<button class="btn mini" data-act="export">导出</button>';
  nav.innerHTML=h;
  /* ---------- 右上角全局「查看成员」：镜像当前视角；非本人时高亮 + 顶部提示条 ---------- */
  var vsel=document.getElementById('viewsel');
  if(vsel){
    var vc=vo(),vopts='';
    /* 以 me() 为基准标注「（我）」，而不是以当前视角，避免张伟被标成「我」 */
    S.members.forEach(function(m){vopts+='<option value="'+m.id+'"'+(m.id===vc?' selected':'')+'>'+esc(m.name)+(m.id===me()?'（我）':'')+'</option>';});
    vsel.innerHTML=vopts;
    var vwrap=document.getElementById('viewselwrap');
    if(vwrap)vwrap.className='viewsel'+(vc===me()?'':' viewing');
  }
  var vbar=document.getElementById('viewbar');
  if(vbar){
    if(vo()===me()){vbar.className='viewbar hide';vbar.innerHTML='';}
    else{
      vbar.className='viewbar';
      vbar.innerHTML='<span class="vbdot"></span>正在查看 <b>'+esc(memName(vo()))+'</b> 的日程 · 个人日程管理的全部功能已切到该成员'
        +'<button class="btn mini" data-act="viewsync">回到本人（'+esc(memName(me()))+'）</button>';
    }
  }
  var rb=document.getElementById('rbadge'),bell=rb?rb.parentNode:null;
  if(rb){
    var rn=remindOn()?remindNew(remindScope()).length:0;
    rb.textContent=rn>99?'99+':rn;
    rb.className='rdot'+(rn?'':' hide');
    if(bell)bell.style.display=remindOn()?'':'none';
  }
  /* 计时器顶栏徽标：与整页 render 同步一次（走时本身由 1 秒的轻量 tick 单独刷新） */
  tmSync();
  var f;
  if(qKeywords().length)f=vSearch;
  else if(entry==='personal')f={home:vHome,rmd:vRmd,day:vDay,week:vWeek,month:vMonth,year:vYear,cal:vCal,gantt:vGantt,chain:vChain,stats:vStats}[ptab];
  else f={overview:vTeam,export:vTeamExport}[ttab];
  document.getElementById('app').innerHTML=f();
  /* 批量操作条（P2-1）：勾了日程才浮出来；没勾选时连容器一起隐藏，不占版面 */
  var bbar=document.getElementById('batchbar');
  if(bbar){
    var bh=batchBarHtml();
    bbar.innerHTML=bh;
    bbar.className='bbarwrap'+(bh?'':' hide');
  }
  updateStatus();
  /* 依赖连线要等 DOM 落定后实测横条坐标才能画（P2-3）；找不到 .gscroll 时自己退出 */
  try { gDrawArrows(); } catch (e) { }
}

function statBar(s){
  return '<div class="metrics">'+
    '<div class="metric"><div class="lb">日程总数</div><div class="vl">'+s.total+'<small> 项</small></div></div>'+
    '<div class="metric"><div class="lb">已完成</div><div class="vl" style="color:#0F6E56">'+s.done+'<small> 项</small></div></div>'+
    '<div class="metric"><div class="lb">进行中</div><div class="vl" style="color:#185FA5">'+s.doing+'<small> 项</small></div></div>'+
    '<div class="metric"><div class="lb">未开始</div><div class="vl">'+s.pending+'<small> 项</small></div></div>'+
    '<div class="metric"><div class="lb">已超时</div><div class="vl" style="color:#A32D2D">'+s.overdue+'<small> 项</small></div></div>'+
    '<div class="metric"><div class="lb">完成率</div><div class="vl">'+s.rate+'<small> %</small></div></div>'+
    '<div class="metric"><div class="lb">预估 / 实际</div><div class="vl">'+s.est.toFixed(1)+'<small> / '+s.act.toFixed(1)+'h</small></div></div>'+
    '</div>';
}
/* 子任务计数徽标文字：已完成 / 总数（无子任务返回空串） */
function subCount(t){
  var it=t.items||[];
  if(!it.length)return '';
  var d=0;for(var i=0;i<it.length;i++)if(it[i].done)d++;
  return d+'/'+it.length;
}
/* 清单行内「子任务」原地展开块：勾选清单 + 备注，点击子项即切换完成（仅改子任务，不动父日程进度） */
function subExpandHtml(t){
  var it=t.items||[],h='<div class="texpand">';
  if(it.length){
    var d=0;for(var i=0;i<it.length;i++)if(it[i].done)d++;
    h+='<div class="texpt">子任务清单（'+d+'/'+it.length+'）</div>';
    for(var j=0;j<it.length;j++){
      var s=it[j];
      h+='<div class="subitem'+(s.done?' done':'')+'" data-act="ltsub" data-id="'+t.id+'" data-i="'+j+'" title="点击切换完成">';
      h+='<span class="ck'+(s.done?' on':'')+'">'+(s.done?'✓':'')+'</span><span class="tx'+(s.done?' done':'')+'">'+esc(s.t)+'</span></div>';
    }
  }else h+='<div class="texpt" style="color:#888780">暂无子任务</div>';
  if(t.note)h+='<div class="note">备注：'+esc(t.note)+'</div>';
  return h+'</div>';
}
/* ---------- 行内可调进度条（v2.41） ----------
   为什么需要：改一次完成度要"点开弹框 → 拖滑杆 → 保存 → 等它关掉"，三步；
   而清单里最常做的调整恰恰是"做到一半了，顺手把进度推一推"。所以进度条本身就是控件。

   两条硬约束（都来自数据层的既有规则，不是这里新加的）：
     1) 有子任务且「按子任务自动计算完成度」开着时，完成度由子任务实算，
        手动改会在归一化（normTask）时被覆盖 —— 这类行**锁定不可调**并说明原因，
        而不是让用户拖完之后眼看着数字自己弹回去。
     2) 重复日程的展开实例（id 带 @）写入会落到整条系列上，与"这一次"的语义冲突，
        同样不在这里改，提示去编辑弹框。
   写入一律走 setProgress()（完成度 / 完成时间的唯一写入点），状态与 doneAt 自动保持一致。 */
function progLockReason(t,id){
  if(id&&String(id).indexOf('@')>=0)return '这是重复日程的一次发生，整条系列的进度请在编辑弹框里调整';
  var sp=subProgress(t);
  if(autoPOn(t)&&sp!=null)return '完成度由子任务自动计算（当前 '+sp+'%）——先在编辑弹框里关闭「按子任务自动计算完成度」才能手调';
  return '';
}
/* extra：首页清单行要补 .pbar（宽度槽位不同）；锁定时带 .lock 出禁用光标与灰显 */
function progBarHtml(t,extra){
  var p=clamp(+t.progress||0,0,100),why=progLockReason(t,t.id),lk=!!why;
  var ttl=lk?why:'点击 / 拖动调整完成度（选中后 ← → 微调 5%，Home / End 到 0 / 100）';
  return '<span class="bar edit'+(extra||'')+(lk?' lock':'')+'" data-act="ltprg" data-id="'+t.id+'"'
    +' role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+p+'" aria-valuetext="'+p+'%"'
    +' aria-label="「'+esc(t.title)+'」完成度 '+p+'%" title="'+esc(ttl)+'">'
    +'<i class="'+(p>=100?'ok':'')+'" style="width:'+p+'%"></i></span>';
}
/* 子任务「进度」徽标：内嵌迷你进度条 + 完成数/总数 + 可展开箭头。
   点击它才展开子任务清单（见 tsub 事件），无论是否展开，主日程行布局完全一致。 */
function subBadgeHtml(t){
  var it=t.items||[];if(!it.length)return '';
  var d=0;for(var i=0;i<it.length;i++)if(it[i].done)d++;
  var pct=Math.round(d/it.length*100);
  var exp=taskExp[t.id]?' exp':'';
  return '<button class="subbadge'+exp+'" data-act="tsub" data-id="'+t.id+'" title="子任务进度 '+d+'/'+it.length+'（点击展开 / 收起）">'
    +'<i class="sbf" style="width:'+pct+'%"></i><span class="sbt">'+d+'/'+it.length+'</span><span class="sbc"></span></button>';
}
function taskRow(t,opt){
  opt=opt||{};
  var p=+t.progress||0,st=ST[tState(t)];
  var h='<div class="task" data-id="'+t.id+'">';
  h+=batchBoxHtml(t.id);        /* 批量选择框（P2-1）—— 每行唯一一个复选框 */
  h+=priBar(t);
  /* v2.47：去掉原先并排的「标记完成/取消」完成勾选框（.chk）。
     一行两个方框（蓝色=批量选择、绿色=标记完成）语义容易混淆，用户明确要求只留批量框。
     标记完成仍有入口：行内进度条（点到 100%）、编辑弹框的完成度、批量操作条的「完成」。
     因此这里只移除 UI 控件，不删 85-events.js 的 toggle 数据逻辑（doneOcc / doneAt /
     remindAck），底层能力与其它入口保持完整。 */
  h+='<span class="tline"><span class="ttl'+(p>=100?' done':'')+'" data-act="edit" data-id="'+t.id+'"'+tip(t.title)+'>'+esc(t.title)+'</span>'+(t._recur?'<span class="rtag" title="重复日程：'+esc(recurLabel(t))+'">🔁</span>':'')+tagHtml(t)+waitTag(t)+'</span>';
  h+=domTag(t.domain);
  h+='<span class="st '+st.c+'">'+st.n+'</span>';
  if(opt.owner)h+='<span class="owner">'+esc(memName(t.owner))+'</span>';
  h+=progBarHtml(t,'');                    /* 行内可调：点击 / 拖动直接改完成度 */
  h+='<span class="hours" data-pct="'+t.id+'">'+p+'%</span>';
  h+='<span class="hours">'+(t.actual?t.actual+'h':'—')+' / '+(t.est||0)+'h</span>';
  /* 提醒标签 + 阻塞徽标收进定宽区，空着也占位，保证右侧操作按钮每行都对齐 */
  h+='<span class="tflag">'+remindTag(t);
  if(t.blocked)h+='<span class="st overdue" title="'+esc(t.blockNote||'阻塞')+'">阻塞</span>';
  h+='</span>';
  /* 子任务进度徽标：定宽槽位，无子任务也占位，保证操作列对齐；点击原地展开 */
  h+='<span class="tsubslot">'+subBadgeHtml(t)+'</span>';
  /* 行内「副本」：克隆入口放在编辑弹框之外的第二个落点，免得每次复制都要先开弹框 */
  h+='<span class="ops"><button class="btn mini" data-act="edit" data-id="'+t.id+'">编辑</button>'
    +'<button class="btn mini" data-act="clone" data-id="'+t.id+'" title="复制为副本（换一天再做一遍）">副本</button>'
    +'<button class="btn mini danger" data-act="del" data-id="'+t.id+'">删</button></span>';
  /* 外层 .trow 包裹：先闭合内层 .task，再闭合 .trow（内层原本由 return 的 </div> 收尾，已被外层接管） */
  return '<div class="trow">'+h+(taskExp[t.id]?subExpandHtml(t):'')+'</div></div>';
}
function listByDomain(list,opt){
  var h='',ord=(S.domains||[]).map(function(d){return d.id;});
  for(var i=0;i<ord.length;i++){
    var g=list.filter(function(x){return x.domain===ord[i];});
    if(!g.length)continue;
    var s=stat(g);
    h+='<div class="grp"><div class="grp-h">'+domOf(ord[i]).n+' <em>'+g.length+' 项 · 完成 '+s.done+' · 完成率 '+s.rate+'%</em></div>';
    g=taskSort(g);
    for(var j=0;j<g.length;j++)h+=taskRow(g[j],opt);
    h+='</div>';
  }
  /* 归属到已删除领域（理论上不会发生，删除时已重指派）的日程，归入「其他」兜底分组，避免丢失 */
  var other=list.filter(function(x){return ord.indexOf(x.domain)<0;});
  if(other.length){
    var so=stat(other);
    h+='<div class="grp"><div class="grp-h">其他 <em>'+other.length+' 项 · 完成 '+so.done+' · 完成率 '+so.rate+'%</em></div>';
    other=taskSort(other);
    for(var j=0;j<other.length;j++)h+=taskRow(other[j],opt);
    h+='</div>';
  }
  if(!list.length)h+='<div class="empty">该时间范围内暂无日程</div>';
  return h;
}
function listByDay(list,opt){
  var h='',days={},order=[];
  list.forEach(function(t){var k=ymd(t.date);if(!days[k]){days[k]=[];order.push(k);}days[k].push(t);});
  order.sort();
  for(var i=0;i<order.length;i++){
    var g=days[order[i]],s=stat(g),rel=relUnit(order[i],'day');
    h+='<div class="grp"><div class="grp-h">'+order[i]+' '+['周日','周一','周二','周三','周四','周五','周六'][pd(order[i]).getDay()]+(rel==='current'?' · 今天':'')+' <em>'+g.length+' 项 · 完成率 '+s.rate+'%</em></div>';
    for(var j=0;j<g.length;j++)h+=taskRow(g[j],opt);
    h+='</div>';
  }
  if(!list.length)h+='<div class="empty">该时间范围内暂无日程</div>';
  return h;
}
/* 方案 A「本期截止 · 开始于更早」旁路区专用清单（v2.46）。
   和 listByDay 是同一套 .grp / .grp-h / taskRow，行内编辑 / 勾选 / 进度条交互完全一致，
   因此不需要任何新样式；差别只有两点：
     · 分组标题写明「开始」，避免这些过去日期被误读成"本期新加的日程"；
     · 分组头不再显示完成率 / 统计数字 —— 这块是只读旁路，
       任何数字都容易被当成主清单的口径，卡片副标题里统一说明即可。 */
function listByAside(list){
  var h='',days={},order=[];
  list.forEach(function(t){var k=ymd(t.date);if(!days[k]){days[k]=[];order.push(k);}days[k].push(t);});
  order.sort();
  for(var i=0;i<order.length;i++){
    var g=taskSort(days[order[i]]);
    h+='<div class="grp"><div class="grp-h">开始 '+order[i]+' '
      +['周日','周一','周二','周三','周四','周五','周六'][pd(order[i]).getDay()]
      +' <em>'+g.length+' 项 · 截止日在本期</em></div>';
    for(var j=0;j<g.length;j++)h+=taskRow(g[j]);
    h+='</div>';
  }
  if(!list.length)h+='<div class="empty">本期暂无「开始于更早、截止在本期」的日程</div>';
  return h;
}
function overdueCard(list){
  var b=list.filter(isOverdue);
  if(!b.length)return '';
  var h='<div class="card"><h3>已超时未完成</h3><div class="sub">截止日期已过仍未完成，共 '+b.length+' 项</div>';
  for(var i=0;i<b.length;i++)h+='<div class="task" data-id="'+b[i].id+'">'+batchBoxHtml(b[i].id)+'<span class="ttl" data-act="edit" data-id="'+b[i].id+'"'+tip(b[i].title)+'>'+esc(b[i].title)+'</span><span class="hours">截止 '+esc(b[i].due)+'</span><span class="hours">'+(b[i].progress||0)+'%</span><span class="ops"><button class="btn mini" data-act="edit" data-id="'+b[i].id+'">处理</button></span></div>';
  return h+'</div>';
}
function homeInit(){
  /* 「看谁」由全局 vo() 决定，首页不再维护自己的成员状态 */
  if(!homeDate||!/^\d{4}-\d{2}-\d{2}$/.test(homeDate))homeDate=today();
  /* 周锚点统一归一到周一，避免同一周出现多个 key 造成统计口径不一致 */
  if(!homeWeek||!/^\d{4}-\d{2}-\d{2}$/.test(homeWeek))homeWeek=ds(mon(new Date()));
  else homeWeek=ds(mon(pd(homeWeek)));
  if(!homeMonth||!/^\d{4}-\d{2}$/.test(homeMonth))homeMonth=today().slice(0,7);
  if(!homeYear||!/^\d{4}$/.test(homeYear))homeYear=today().slice(0,4);
}
function homeList(){return S.tasks.filter(function(t){return t.owner===vo();});}
/* 首页四块面板的「可见窗口」= 当日 / 当周 / 当月 / 当年 四者时间范围的并集。
   此前这里写死成 [homeDate, homeYear-12-31]，于是：
     · 当月面板漏掉 homeDate 之前的所有日程（如 10/12 打开 → 10/01–10/11 的日程全部消失）；
     · 当年面板同样只显示 homeDate 之后的部分；
     · 若 homeYear 被切到早于 homeDate 的年份，窗口 from > to，四块面板直接全空。
   取并集后各面板各自再用 unitList 精确裁剪，互不干扰。 */
function homeWindow(){
  var parts=[homeDate,homeWeek,ds(addD(pd(homeWeek),6))];
  var mkey=String(homeMonth||'');
  if(/^\d{4}-\d{2}$/.test(mkey)){
    var yy=+mkey.slice(0,4),mo=+mkey.slice(5,7);
    if(mo>=1&&mo<=12)parts.push(mkey+'-01',ds(new Date(yy,mo,0)));
  }
  var ykey=String(homeYear||'');
  if(/^\d{4}$/.test(ykey))parts.push(ykey+'-01-01',ykey+'-12-31');
  var f=parts[0],t=parts[0];
  for(var i=1;i<parts.length;i++){if(parts[i]<f)f=parts[i];if(parts[i]>t)t=parts[i];}
  return {from:f,to:t};
}
/* v2.48：单块首页面板自己的时间范围。homeWindow() 是四块的并集（用于重复日程展开），
   而「本期截止」旁路判定必须逐块用自己的 [from,to]，不能用并集——否则当日面板
   会把本月其它日子截止的日程也算进来。归一化规则与 homeWindow / 四个时间视图一致。 */
function homeRange(kind){
  if(kind==='date')return {from:homeDate,to:homeDate,label:'本日'};
  if(kind==='week')return {from:homeWeek,to:ds(addD(pd(homeWeek),6)),label:'本周'};
  if(kind==='month'){
    var m=String(homeMonth||'');
    if(/^\d{4}-\d{2}$/.test(m)){
      var y=+m.slice(0,4),mo=+m.slice(5,7);
      if(mo>=1&&mo<=12)return {from:m+'-01',to:ds(new Date(y,mo,0)),label:'本月'};
    }
    var t0=pd(today());
    return {from:ds(new Date(t0.getFullYear(),t0.getMonth(),1)),
      to:ds(new Date(t0.getFullYear(),t0.getMonth()+1,0)),label:'本月'};
  }
  var yk=/^\d{4}$/.test(String(homeYear||''))?String(homeYear):today().slice(0,4);
  return {from:yk+'-01-01',to:yk+'-12-31',label:'本年'};
}
function unitList(list,dim,u){
  var s=String(u);
  return list.filter(function(t){
    var d=ymd(t.date);
    if(dim==='day')return d===s;
    /* week：传入的是周一，取这一周的 7 个自然日 */
    if(dim==='week'){
      var from=ds(mon(pd(s))),to=ds(addD(mon(pd(s)),6));
      return d>=from&&d<=to;
    }
    if(dim==='month')return d.slice(0,7)===s;
    return d.slice(0,4)===s;
  });
}
function pstatGrid(s){
  return '<div class="pstat">'+
    '<div><b>'+s.total+'</b><span>总数</span></div>'+
    '<div><b style="color:#0F6E56">'+s.done+'</b><span>已完成</span></div>'+
    '<div><b style="color:#185FA5">'+s.doing+'</b><span>进行中</span></div>'+
    '<div><b>'+s.pending+'</b><span>未开始</span></div>'+
    '<div><b style="color:#A32D2D">'+s.overdue+'</b><span>已超时</span></div>'+
    '<div><b>'+s.rate+'%</b><span>完成率</span></div>'+
    '<div><b>'+s.est.toFixed(1)+'</b><span>预估 h</span></div>'+
    '<div><b>'+s.act.toFixed(1)+'</b><span>实际 h</span></div>'+
    '</div>';
}
/* 首页单块面板（整宽）：头部 → 左侧「统计 + 分布」/ 右侧「完整日程清单」 */
function homePane(o){
  var s=stat(o.list),un=o.list.filter(function(t){return (+t.progress||0)<100;}).length;
  var h='<div class="pane" style="border-top:3px solid '+o.accent+'">';
  h+='<div class="phead"><div><div class="pt">'+esc(o.title)+'</div><div class="psub">'+esc(o.desc)+'</div></div>';
  h+='<div class="pctl">'+o.control;
  /* 「回到当日/本周/本月/今年」常驻显示：偏离当前周期时高亮为快捷跳转按钮，
     已在当前周期时禁用并提示，让位置固定、随时可点，不必先离开再回来 */
  if(o.reset){
    var ctip={date:'已在今天',week:'已在本周',month:'已在本月',year:'已在今年'}[o.kind]||'已在当前周期';
    h+='<button class="btn mini'+(o.isCur?'':' qjump')+'" data-act="hreset" data-k="'+o.kind+'"'
      +(o.isCur?' disabled aria-disabled="true" title="'+ctip+'"'
              :' title="点击回到'+esc(o.reset.replace(/^回到/,''))+'"')+'>'+o.reset+'</button>';
  }
  h+='<button class="btn mini" data-act="exportrange" data-dim="'+o.dim+'" data-unit="'+o.key+'" data-src="'+scopeSrc()+'">导出</button>';
  h+='</div></div><div class="pbody"><div class="pgrid">';
  h+='<div class="paside"><div class="slabel" style="margin-top:0">统计概览</div>'+pstatGrid(s);
  var db=domainBars(o.list);
  if(db)h+='<div class="slabel">领域分布</div>'+db;
  if(o.wheat)h+='<div class="slabel">本周 7 天分布</div>'+weekHeat(String(o.key),o.list);
  if(o.kind==='month')h+='<div class="slabel">本月日历</div>'+monthCal(o.key,o.list);
  if(o.heat)h+='<div class="slabel">全年 12 个月分布</div>'+yearHeat(String(o.key),o.list);
  h+='</div>';
  h+='<div class="pmain"><div class="slabel" style="margin-top:0">日程清单 · 共 '+o.list.length+' 项'
    +(un?' · <b style="color:#A32D2D;font-weight:600">未完成 '+un+' 项</b>':'')+' · 未完成置顶，已超时最前，其余按 P1 → P4</div>';
  h+=paneList(o.list,o.kind,o.limit||10);
  h+=homeAsideHtml(o.kind,o.base||homeList(),o.limit||10);
  h+='</div>';
  return h+'</div></div></div>';
}
/* v2.48 方案 A 延伸到首页：主清单（按开始日归期）在前，
   「截止日在本期、开始日不在本期」的旁路清单在后。
   · 取数必须走 dueAsideList(base,...)，base 是**原始**任务集，不能用已按 date
     裁过窗口的 o.list —— 跨期日程在取数阶段就不在了（v2.46 同源约束）。
   · 样式全部复用现有 .slabel / .plist / .prow / paneRow，零新增 CSS；
     没有命中时返回空串，首页 HTML 与旧版逐字节相同。
   · 上方统计、完成率、未完成数、导出按钮一概不动，副标题里如实写明。
   单独成函数是为了让回归能精确取出「插入的那一段」，从而证明其余 HTML 一字未动。 */
function homeAsideHtml(kind,base,limit){
  var rg=homeRange(kind),items=dueAsideList(base,rg.from,rg.to);
  if(!items.length)return '';
  var h='<div class="slabel haside" data-aside="'+kind+'">本期截止 · 开始于更早 · 共 '+items.length
    +' 项（按开始日归期，不计入上方统计与导出）</div>';
  /* 只给一个独立的展开状态键：列结构必须与同一块面板的主清单**完全一致**。
     早期版本曾在这里强制显示「计划日期」列，宽屏看不出差别，但窄屏 .prow 会换行，
     当日面板的旁路行因此比主清单行高出整整一行（真机 51px vs 79.4px）——
     这恰恰违背了「保持原有样式」。这些日程开始于更早这一点由上面的标题说明。 */
  return h+paneList(items,kind,limit||10,{expKey:'aside_'+kind});
}
function domainBars(list){
  var h='',any=false;
  (S.domains||[]).forEach(function(k){
    var g=list.filter(function(t){return (t.domain||((S.domains&&S.domains[0]&&S.domains[0].id)||'work'))===k.id;});
    if(!g.length)return;
    any=true;var s=stat(g);
    h+='<div class="dbar"><span class="nm">'+esc(k.n)+'</span><span class="rbar"><i style="width:'+s.rate+'%;background:'+k.hex+'"></i></span><span class="vv">'+g.length+' 项 · '+s.rate+'%</span></div>';
  });
  return any?h:'';
}
/* 首页清单排序：未完成在前（其中已超时最前）→ 优先级档位 → 得分 → 截止日；已完成在后按计划日升序
   具体规则统一在 taskSort（35-priority.js）里，各视图共用一套顺序 */
function paneSort(list){return taskSort(list);}
/* showDate：月 / 年跨度下才显示具体计划日期；当日栏所有日程都是同一天，不必重复显示。
   同一块面板内该值恒定，因此不会造成行与行之间的错位。 */
function paneRow(t,showDate){
  var st=ST[tState(t)],p=+t.progress||0,done=p>=100;
  var due=ymd(t.due||t.date);
  var h='<div class="prow">';
  h+=batchBoxHtml(t.id);        /* 批量选择框（P2-1） */
  h+=priBar(t);
  h+='<span class="pstate"><span class="st '+st.c+'">'+st.n+'</span></span>';
  h+='<span class="pt2wrap"><span class="pt2'+(done?' done':'')+'" data-act="edit" data-id="'+t.id+'"'+tip(t.title)+'>'+esc(t.title)+'</span>'+(t._recur?'<span class="rtag" title="重复日程：'+esc(recurLabel(t))+'">🔁</span>':'')+tagHtml(t)+waitTag(t)+'</span>';
  h+='<span class="pdom">'+domTag(t.domain)+'</span>';
  if(showDate)h+='<span class="pdate" title="计划日期 '+esc(ymd(t.date))+'">计划 '+esc(ymd(t.date).slice(5))+'</span>';
  h+='<span class="pdue" title="截止日期 '+esc(due)+'">截止 '+esc(due.slice(5))+'</span>';
  h+=progBarHtml(t,' pbar');               /* 行内可调：与首页清单同一套交互 */
  h+='<span class="ppct" data-pct="'+t.id+'">'+p+'%</span>';
  /* 提醒标签 + 阻塞徽标收进定宽区，空着也占位，保证右侧操作按钮每行都对齐 */
  h+='<span class="ptag">'+remindTag(t);
  if(t.blocked)h+='<span class="st overdue"'+tip(t.blockNote||'阻塞')+'>阻塞</span>';
  h+='</span>';
  /* 子任务进度徽标：定宽槽位，无子任务也占位；点击原地展开 */
  h+='<span class="psub">'+subBadgeHtml(t)+'</span>';
  h+='<span class="ops"><button class="btn mini" data-act="openday" data-d="'+ymd(t.date)+'">定位</button><button class="btn mini" data-act="edit" data-id="'+t.id+'">'+(done?'查看':'处理')+'</button></span>';
  /* 外层 .trow 包裹：先闭合内层 .prow，再闭合 .trow */
  return '<div class="trow">'+h+(taskExp[t.id]?subExpandHtml(t):'')+'</div></div>';
}
/* opt 是 v2.48 首页旁路清单用的可选项（不传时行为与旧版逐字节一致）：
     expKey  —— 独立的展开状态键，避免「展开主清单」把旁路清单也一起撑开；
     showDate—— 覆盖计划日期列的显示（仅供特殊调用；首页旁路刻意不用，见 homeAsideHtml）。 */
function paneList(list,kind,limit,opt){
  opt=opt||{};
  limit=limit||10;
  var arr=paneSort(list);
  if(!arr.length)return '<div class="empty">该时间范围内暂无日程</div>';
  /* week / month / year 跨度下才有必要显示具体计划日期；当日栏所有日程都是同一天 */
  var showDate=opt.showDate!==undefined?!!opt.showDate:(kind==='week'||kind==='month'||kind==='year');
  var ek=opt.expKey||kind;
  var open=!!homeExp[ek],n=open?arr.length:Math.min(arr.length,limit);
  var h='<div class="plist">',i;
  for(i=0;i<n;i++)h+=paneRow(arr[i],showDate);
  h+='</div>';
  if(arr.length>limit){
    h+='<div class="pexp"><button class="btn mini" data-act="hexp" data-k="'+ek+'">'
      +(open?('收起（共 '+arr.length+' 项）'):('展开全部 '+arr.length+' 项'))+'</button></div>';
  }
  return h;
}
