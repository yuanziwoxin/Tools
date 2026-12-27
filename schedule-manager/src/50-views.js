function yearHeat(y,list){
  var h='<div class="hmgrid">';
  for(var i=1;i<=12;i++){
    var k=y+'-'+pad2(i),ml=unitList(list,'month',k),s=stat(ml),d=dotsFor(ml,k,'month');
    h+='<div class="hc'+(d.rel==='current'?' cur':'')+'" data-act="openmonth" data-y="'+y+'" data-m="'+i+'" title="'+i+' 月：'+(ml.length?ml.length+' 项 · 完成率 '+s.rate+'%':'暂无日程')+'">';
    h+='<b>'+i+' 月</b><div class="dots">'+dotHtml(d.dots)+'</div>';
    h+='<em>'+(ml.length?ml.length+' 项 · '+s.rate+'%':'—')+'</em></div>';
  }
  return h+'</div>';
}
/* 首页当周分布：第 1 行只显示周几（一~日），第 2 行显示日期 + 进度点 + 项数；点击某天直接跳到当日明细 */
var WKCN=['一','二','三','四','五','六','日'];
function weekHeat(wk,list){
  var m0=mon(pd(wk)),tn=today(),h='<div class="wgrid">';
  h+='<div class="wrow">';
  for(var i=0;i<7;i++)h+='<div class="wcell wkname">'+WKCN[i]+'</div>';
  h+='</div><div class="wrow">';
  for(var j=0;j<7;j++){
    var dd=ds(addD(m0,j)),dl=unitList(list,'day',dd),s=stat(dl),d=dotsFor(dl,dd,'day');
    h+='<div class="wcell wc'+(dd===tn?' tod':'')+'" data-act="openday" data-d="'+dd+'" title="'+dd+'（周'+WKCN[j]+'）：'
      +(dl.length?dl.length+' 项 · 完成率 '+s.rate+'%':'暂无日程')+'">';
    h+='<span class="wdt">'+dd.slice(5)+'</span>';
    h+='<div class="dots">'+dotHtml(d.dots)+'</div>';
    h+='<em>'+(dl.length?dl.length+' 项':'—')+'</em></div>';
  }
  return h+'</div></div>';
}
/* 首页「当月全景」的本月日历：参照当年全景「全年 12 个月分布」的方块风格，
   但下钻到所选月份——每个日期下面放一排进度状态点（多个点一字排开）。 */
function monthCal(key,list){
  var y=+key.slice(0,4),mo=+key.slice(5,7)-1;
  if(isNaN(y)||isNaN(mo))return '';
  var first=new Date(y,mo,1),lead=(first.getDay()+6)%7,days=new Date(y,mo+1,0).getDate();
  var wk=['一','二','三','四','五','六','日'],h='<div class="mcal">';
  wk.forEach(function(w){h+='<div class="mcal-w">'+w+'</div>';});
  for(var i=0;i<lead;i++)h+='<div class="mcal-c no"></div>';
  for(var d2=1;d2<=days;d2++){
    var dd=key+'-'+pad2(d2),dl=list.filter(function(t){return ymd(t.date)===dd;}),dot=dotsFor(dl,dd,'day');
    var cls='mcal-c'+(dd===today()?' today':'')+(dl.length?'':' no');
    h+='<div class="'+cls+'"'+(dl.length?' data-act="openday" data-d="'+dd+'" title="'+dd+'：'+(dl.length?dl.length+' 项':'暂无日程')+'"':'')+'><b>'+d2+'</b><div class="dots">'+dotHtml(dot.dots)+'</div></div>';
  }
  return h+'</div>';
}
function vHome(){
  homeInit();
  var all=homeList();
  /* 把重复日程在「首页可见窗口」内展开——窗口必须是四块面板时间范围的并集，
     否则早于 homeDate 的日程会被整体裁掉（当月 / 当年面板看得见、首页却看不见） */
  var hw=homeWindow();
  var allX=recurExpand(all,hw.from,hw.to);
  var td=today(),tm=td.slice(0,7),ty=td.slice(0,4),tw=ds(mon(new Date()));
  var cdl=unitList(allX,'day',homeDate),cwl=unitList(allX,'week',homeWeek),
      cml=unitList(allX,'month',homeMonth),cyl=unitList(allX,'year',homeYear);
  /* 「看谁」由右上角全局「查看成员」统一决定，首页不再自带成员下拉 */
  var h='<div class="hdrow"><h3>日程全景</h3><div class="grow"></div>';
  h+='<span class="vwho">当前成员：<b>'+esc(memName(vo()))+'</b>'+(vo()===me()?'（我）':'')+'</span>';
  h+='<button class="btn mini" data-act="export" data-dim="year" data-src="'+scopeSrc()+'">导出该成员日程</button></div>';
  /* v2.51：整段功能说明删除——一直放这里只会分散注意力，规则本身已由界面自解释 */
  h+=priLegendHtml();
  h+=legendHtml();
  h+=bkNudgeCard();
  /* 数据体检：只在确实扫出问题时出现，避免长期占位成为噪音 */
  try{h+=healthCard();}catch(e){}
  h+=rmdHomeCard(vo());
  h+='<div class="pstack">';
  /* 日期栏 */
  h+=homePane({kind:'date',accent:'#378ADD',dim:'day',key:homeDate,list:cdl,base:all,limit:10,
    title:homeDate+(homeDate===td?' · 今天':''),desc:'所选成员在这一天的日程',
    control:'<input type="date" id="hpdate" value="'+homeDate+'">',
    reset:'回到今天',isCur:(homeDate===td)});
  /* 周栏（排在当日之后）：给出 7 天分布条 + 整周清单 */
  var wkEnd=ds(addD(pd(homeWeek),6));
  h+=homePane({kind:'week',accent:'#BA7517',dim:'week',key:homeWeek,list:cwl,base:all,limit:10,wheat:true,
    title:homeWeek+' — '+wkEnd+(homeWeek===tw?' · 本周':''),desc:'这一整周七天的推进情况',
    control:'<button class="btn mini" data-act="hwshift" data-n="-7">上周</button>'
      +'<button class="btn mini" data-act="hwshift" data-n="7">下周</button>'
      +'<input type="date" id="hpweek" value="'+homeWeek+'">',
    reset:'回到本周',isCur:(homeWeek===tw)});
  /* 月份栏 */
  h+=homePane({kind:'month',accent:'#7F77DD',dim:'month',key:homeMonth,list:cml,base:all,limit:10,
    title:homeMonth+(homeMonth===tm?' · 本月':''),desc:'这一整月的推进情况',
    control:'<input type="month" id="hpmonth" value="'+homeMonth+'">',
    reset:'回到本月',isCur:(homeMonth===tm)});
  /* 年份栏 */
  var ys=allYears(all),inY='<select id="hpyear" style="width:auto;min-width:130px">';
  ys.forEach(function(y){inY+='<option value="'+y+'"'+(String(y)===homeYear?' selected':'')+'>'+y+' 年</option>';});
  if(ys.indexOf(+homeYear)<0)inY+='<option value="'+homeYear+'" selected>'+homeYear+' 年</option>';
  inY+='</select>';
  h+=homePane({kind:'year',accent:'#1D9E75',dim:'year',key:homeYear,list:cyl,base:all,limit:10,heat:true,
    title:homeYear+' 年'+(String(homeYear)===ty?' · 今年':''),desc:'全年 12 个月分布，点击月份可跳转日历',
    control:inY,reset:'回到今年',isCur:(String(homeYear)===ty)});
  h+='</div>';
  return h;
}
/* ---------- 全局搜索结果页（跨全部成员检索） ----------
   修复：个人视图下 myTasks() 仅含本人日程，导致搜「成员名」找不到他人任务；
   这里统一在全部成员里检索，并直接列出命中日程的具体信息（含负责人）。 */
function vSearch(){
  var ks=qKeywords();
  var raw=allTasksRaw();
  var res=raw.filter(matchQ);
  res.sort(function(a,b){
    var d=ymd(b.date).localeCompare(ymd(a.date));
    return d||(a.title||'').localeCompare(b.title||'');
  });
  var s=stat(res);
  var h='<div class="hdrow"><h3>搜索结果</h3><div class="grow"></div>';
  h+='<button class="btn mini" data-act="qclear">清除搜索</button></div>';
  h+='<div class="card"><div class="sub">关键词 <b>'+esc(qstr)+'</b> · 命中 <b>'+res.length+'</b> / '+raw.length+' 条日程（已跨全部成员检索）';
  if(ks.length>1)h+=' · 多个关键词为 AND 关系（空格分隔）';
  h+='</div>';
  if(!res.length){
    h+='<div class="empty">没有匹配的日程，换个关键词试试。可用：<b>p1</b>–<b>p4</b>、<b>imp:高</b>、<b>is:overdue</b>、<b>dom:工作</b>、<b>owner:张伟</b>、<b>date:&gt;2026-10-01</b>，或用 <b>-关键词</b> 排除</div>';
  }else{
    h+=statBar(s);
    res.forEach(function(t){h+=taskRow(t,{owner:true});});
  }
  h+='</div>';
  h+=qSavePanelHtml();
  return h;
}
function addBar(date){
  var h='<div class="card"><div class="quick">';
  h+='<input type="text" id="qt" placeholder="快速添加日程，回车即可">';
  h+='<select id="qd" style="width:auto;min-width:110px"><option value="work">工作</option><option value="study">学习</option><option value="life">生活</option></select>';
  h+='<input type="date" id="qdate" value="'+(date||today())+'" style="width:auto">';
  h+='<button class="btn primary" data-act="quickadd">添加</button></div></div>';
  return h;
}
/* =====================================================================
   方案 A：本期截止旁路区（v2.46）
   背景：所有时间维度（当日 / 当周 / 当月 / 当年 / 日历 / 导出分组）一律以
   「计划开始日 t.date」为唯一归期，due 不参与"是否落在本期"的筛选，
   于是「上月开始、本月截止」的日程在截止月的主清单里是看不到的。
   这里补一块**只读旁路**，把 due 落在本期、但 date 不在本期的日程列出来。

   三条硬约束（方案 A 的核心，后续改动不能破）：
     1) 结果绝不并入视图的 list —— stat() / 完成率 / 工时 / 导出 / 甘特全部不受影响；
     2) 不能用视图已展开的 list 来筛 —— recurExpandRaw 按 date 裁窗口，
        这类跨期日程在取数阶段就被丢掉了，必须从 myTasks() 重新算一遍；
     3) 重复日程按「发生实例」各自的 due 判定，并沿用同一套 makeOcc 合成规则，
       这样例外（skipOcc / moveOcc / editOcc）和单次完成（doneOcc）不会两处解释不一。
   ===================================================================== */
function dueAsideList(base,from,to){
  from=ymd(from);to=ymd(to);
  if(!base||!base.length)return [];
  var out=[];
  for(var i=0;i<base.length;i++){
    var t=base[i];
    if(!recurOn(t)){
      var sd=ymd(t.date||''),dd=ymd(t.due||'');
      /* 开始日已在本期 → 主清单里已经有了，旁路区不重复显示 */
      if(dd&&dd>=from&&dd<=to&&(sd<from||sd>to))out.push(t);
      continue;
    }
    /* 重复：每次发生的 due 都不同，从锚点日展开到 to 逐个判断。
       以锚点日为起点循环次数最少，也不会像"从很早年份起算"那样
       撞上 recurDates 的 4000 次 / 800 条上限。 */
    var occs=recurDates(t,ymd(t.date),to)||[];
    for(var j=0;j<occs.length;j++){
      var k=occs[j];
      if(occSkipped(t,k))continue;
      var o=makeOcc(t,k);
      var osd=ymd(o.date||''),odd=ymd(o.due||'');
      if(!odd||odd<from||odd>to)continue;
      if(osd>=from&&osd<=to)continue;
      out.push(o);
    }
  }
  return out;
}
function dueAsideCard(base,from,to,label){
  var items=dueAsideList(base,from,to);
  /* 没有跨期截止项时完全不占位，视图与旧版逐像素一致 */
  if(!items.length)return '';
  var h='<div class="card" id="dueaside"><h3>本期截止 · 开始于更早</h3>';
  h+='<div class="sub">共 <b>'+items.length+'</b> 项的截止日在'+esc(label)
    +'，但计划开始日在更早的周期。归期仍按开始日，<b>不计入上方统计、不重复导出</b>；这里只作为查看入口。</div>';
  h+=listByAside(taskSort(items));
  return h+'</div>';
}

function vDay(){
  var d=ds(cur),base=myTasks(),list=recurExpand(base,d,d),s=stat(list);
  var h='<div class="hdrow"><h3>'+d+' '+['周日','周一','周二','周三','周四','周五','周六'][cur.getDay()]+(d===today()?' · 今天':'')+'</h3><div class="grow"></div>';
  h+='<button class="btn mini" data-act="calview">在日历中查看</button>';
  h+='<button class="btn mini" data-act="shift" data-n="-1">前一天</button><button class="btn mini" data-act="shift" data-n="1">后一天</button><button class="btn mini" data-act="today">回到今天</button><button class="btn mini" data-act="exportrange" data-dim="day" data-unit="'+d+'">导出本日</button></div>';
  h+=statBar(s)+addBar(today());
  h+='<div class="card"><h3>当日日程</h3><div class="sub">按领域分组，状态由完成度推导；截止日期已过且未完成即标记为已超时</div>'+listByDomain(list)+'</div>';
  h+=dueAsideCard(base,d,d,'本日');
  h+=overdueCard(list);
  /* 今日目标：周 / 月 / 季度目标只要覆盖当天即视为「今日在推进」，年目标过粗故不在此列 */
  var gday=goalsForRange(d,d,vo(),['week','month','quarter']);
  h+=goalSection('今日目标',gday,{period:'week',start:ds(mon(pd(d))),end:ds(addD(mon(pd(d)),6))});
  return h;
}
function vWeek(){
  var m=mon(cur),wf=ds(m),wt=ds(addD(m,6));
  var base=myTasks(),list=recurExpand(base,wf,wt);
  var s=stat(list);
  /* 注意：这里直接用 wf / wt 两个端点，不要再写成数组后取 [0] / [6]——
     数组只有两个元素时下标 6 是 undefined，标题会渲染成「2026-10-12 — undefined」 */
  var h='<div class="hdrow"><h3>'+wf+' — '+wt+'</h3><div class="grow"></div>';
  h+='<button class="btn mini" data-act="shift" data-n="-7">上一周</button><button class="btn mini" data-act="shift" data-n="7">下一周</button><button class="btn mini" data-act="today">回到本周</button><button class="btn mini" data-act="exportrange" data-dim="week" data-unit="'+wf+'">导出本周</button></div>';
  h+=statBar(s)+addBar(today());
  h+='<div class="card"><h3>当周日程</h3><div class="sub">共 '+list.length+' 项安排</div>'+listByDay(list)+'</div>';
  h+=dueAsideCard(base,wf,wt,'本周');
  var gwk=goalsForRange(wf,wt,vo(),['week','month','quarter']);
  h+=goalSection('本周目标',gwk,{period:'week',start:wf,end:wt});
  return h;
}
function vMonth(){
  var y=cur.getFullYear(),mo=cur.getMonth(),first=new Date(y,mo,1),last=new Date(y,mo+1,0);
  var key=y+'-'+pad2(mo+1);
  var mc=ds(first),ml=ds(last);
  var base=myTasks(),list=recurExpand(base,mc,ml),s=stat(list);
  var h='<div class="hdrow"><h3>'+y+' 年 '+(mo+1)+' 月</h3><div class="grow"></div>';
  h+='<button class="btn mini" data-act="shiftm" data-n="-1">上一月</button><button class="btn mini" data-act="shiftm" data-n="1">下一月</button><button class="btn mini" data-act="today">回到本月</button><button class="btn mini" data-act="exportrange" data-dim="month" data-unit="'+key+'">导出本月</button></div>';
  h+=statBar(s)+addBar(today());
  h+='<div class="card"><h3>当月日程</h3><div class="sub">'+first.getDate()+' — '+last.getDate()+' 日</div>'+listByDay(list)+'</div>';
  h+=dueAsideCard(base,mc,ml,'本月');
  var gmo=goalsForRange(mc,ml,vo(),['month','quarter','year']);
  h+=goalSection('本月目标',gmo,{period:'month',start:mc,end:ml});
  return h;
}
/* ---------- 目标体系落地（P0-2）：「本期目标」卡片 ----------
   日 / 周 / 月 / 年四视图共用一套卡片：
     1) 目标区间 [start,end] 与当前视图窗口有交集 → 视为「本期」；
     2) 进度 = 关联日程的平均完成度（只统计锚点日程，重复日程不按次数放大）；
     3) 「关联日程」按钮下钻到该目标名下的全部日程（弹窗，可直接点开编辑）。
   opt 用于给「新建目标」预置周期与时间范围，让它随当前视图的粒度走。 */
function goalCard(g){
  var rel=goalRelTasks(g.id),gp=stat(rel),gd=domOf(g.domain);
  var lbl={year:'年度',quarter:'季度',month:'月度',week:'周'}[g.period]||'';
  var h='<div class="goal"><div class="g1"><b>'+esc(g.title)+'</b>';
  h+='<span>'+lbl+' · '+gd.n+' · '+gp.done+'/'+rel.length+' 项</span></div>';
  h+='<div class="rbar"><i style="width:'+gp.avg+'%;background:'+gd.hex+'"></i></div>';
  h+='<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:12px;color:#5F5E5A"><span>平均完成度 '+gp.avg+'%</span>';
  h+='<span><button class="btn mini" data-act="goalrel" data-id="'+g.id+'">关联日程</button> ';
  h+='<button class="btn mini" data-act="editgoal" data-id="'+g.id+'">编辑</button> ';
  h+='<button class="btn mini danger" data-act="delgoal" data-id="'+g.id+'">删除</button></span></div></div>';
  return h;
}
function goalSection(title,goals,opt){
  var h='<div class="card"><div class="hdrow"><h3>'+title+'</h3><div class="grow"></div>';
  h+='<button class="btn mini" data-act="newgoal"';
  if(opt&&opt.y)h+=' data-y="'+opt.y+'"';
  if(opt&&opt.period)h+=' data-period="'+opt.period+'"';
  if(opt&&opt.start)h+=' data-start="'+opt.start+'"';
  if(opt&&opt.end)h+=' data-end="'+opt.end+'"';
  h+='>新建目标</button></div>';
  h+='<div class="sub">进度由关联日程的平均完成度自动汇总，可在日程编辑里关联所属目标</div>';
  if(!goals.length)h+='<div class="empty">本期暂无目标，点右上角「新建目标」添加</div>';
  goals.forEach(function(g){h+=goalCard(g);});
  h+='</div>';
  return h;
}
function vYear(){
  var y=cur.getFullYear(),base=myTasks(),list=recurExpand(base,y+'-01-01',y+'-12-31'),s=stat(list);
  var h='<div class="hdrow"><h3>'+y+' 年</h3><div class="grow"></div>';
  h+='<button class="btn mini" data-act="shifty" data-n="-1">上一年</button><button class="btn mini" data-act="shifty" data-n="1">下一年</button><button class="btn mini" data-act="today">回到今年</button><button class="btn mini" data-act="exportrange" data-dim="year" data-unit="'+y+'">导出本年</button></div>';
  h+=statBar(s);
  h+='<div class="card"><h3>各月完成情况</h3><div class="sub">点击月份卡可跳转到日历板块查看</div><div class="grid mgrid">';
  for(var i=1;i<=12;i++){
    var k=y+'-'+pad2(i),ml=list.filter(function(t){return ymd(t.date).slice(0,7)===k;});
    var ms=stat(ml),dm=dotsFor(ml,k,'month');
    h+='<div class="cell" data-act="openmonth" data-y="'+y+'" data-m="'+i+'"><div class="ch"><span>'+i+' 月</span>'+(dm.rel==='current'?ringSvg():'')+'</div><div class="dots">'+dotHtml(dm.dots)+'</div><div class="cd">'+ml.length+' 项 · '+(ml.length?ms.rate+'%':'—')+'</div></div>';
  }
  h+='</div></div>';
  h+='<div class="card"><h3>当年日程</h3><div class="sub">按日期正序，共 '+list.length+' 项</div>'+listByDay(list)+'</div>';
  h+=dueAsideCard(base,y+'-01-01',y+'-12-31','本年');
  /* 本年目标：改为「区间与本年度有交集」而不是只认 period==='year'，
     这样季度 / 月度 / 周目标也能在这里落地显示（此前这类目标完全没有视图） */
  var goals=goalsForRange(y+'-01-01',y+'-12-31',vo());
  h+=goalSection('本年目标',goals,{y:y});
  return h;
}

function allYears(list){
  var set={};
  list.forEach(function(t){set[ymd(t.date).slice(0,4)]=1;});
  set[today().slice(0,4)]=1;
  var ys=Object.keys(set).map(Number).sort(function(a,b){return a-b;});
  if(ys.length){
    for(var i=ys[0]-yearPad.back;i<ys[0];i++)set[i]=1;
    for(var j=ys[ys.length-1]+1;j<=ys[ys.length-1]+yearPad.fwd;j++)set[j]=1;
  }
  return Object.keys(set).map(Number).sort(function(a,b){return a-b;});
}
function vCal(){
  var list=myTasks();
  var h='<div class="hdrow"><h3>日历</h3><div class="grow"></div>'+calCrumbs()+'</div>';
  if(calLevel==='years')h+=vCalYears(list);
  else if(calLevel==='months')h+=vCalMonths(list);
  else h+=vCalDays(list);
  return h;
}
function calCrumbs(){
  var h='<div class="crumb" style="margin:0;flex:1">';
  h+='<button data-act="calback" data-lv="years">年份总览</button>';
  if(calLevel!=='years'){
    h+='<span>›</span><button data-act="calback" data-lv="months" data-y="'+calY+'">'+calY+' 年</button>';
  }
  if(calLevel==='days'){
    h+='<span>›</span><button data-act="calback" data-lv="days" data-y="'+calY+'" data-m="'+calM+'">'+calM+' 月</button>';
  }
  if(selDay)h+='<span>›</span><b>'+selDay+'</b>';
  return h+'</div>';
}
function vCalYears(list){
  var ys=allYears(list);
  /* 先把重复日程在整个年份区间内展开再按年分组：
     若只按锚点的年份过滤，跨年重复（如 12 月起每周一次）的发生实例会整年消失，
     与「当年日程」视图对不上。 */
  var ex=ys.length?recurExpand(list,ys[0]+'-01-01',ys[ys.length-1]+'-12-31'):[];
  var bucket={};
  ex.forEach(function(t){var u=ymd(t.date).slice(0,4);(bucket[u]=bucket[u]||[]).push(t);});
  var h='<div class="card"><h3>年份总览</h3><div class="sub">点击进入该年查看 12 个月全景与日程明细</div>'+legendHtml()+'<div class="grid ygrid">';
  ys.forEach(function(y){
    var u=String(y),yl=bucket[u]||[];
    var d=dotsFor(yl,u,'year'),s=stat(yl);
    h+='<div class="cell'+(yl.length?'':' nodata')+'" data-act="openyear" data-y="'+y+'"><div class="ch"><span>'+y+' 年</span>'+(d.rel==='current'?ringSvg():'')+'</div><div class="dots">'+dotHtml(d.dots)+'</div><div class="cd">'+(yl.length?yl.length+' 项 · 完成 '+s.done+' · '+s.rate+'%':'暂无日程')+'</div></div>';
  });
  h+='</div><div style="margin-top:12px;display:flex;gap:8px"><button class="btn mini" data-act="padyear" data-n="back">向前补 5 年</button><button class="btn mini" data-act="padyear" data-n="fwd">向后补 5 年</button></div></div>';
  h+='<div class="card"><div class="hdrow"><h3>全量导出</h3><div class="grow"></div><button class="btn mini" data-act="export" data-dim="year">导出全部年份</button></div><div class="sub" style="margin:0">选择「导出全部年份」可一次性导出所有年份的日程，也可自定义选择某几个年份，支持 Markdown 与 Excel</div></div>';
  return h;
}
function vCalMonths(list){
  var y=calY;
  /* 同上：先在该年区间内展开（含跨年重复的发生实例），再落到具体月份 */
  var yl=recurExpand(list,y+'-01-01',y+'-12-31').filter(function(t){
    return ymd(t.date).slice(0,4)===String(y);
  }),s=stat(yl);
  var h='<div class="card"><h3>'+y+' 年 日程全景</h3><div class="sub">点击进入某月查看当月日历</div>'+legendHtml()+'<div class="grid mgrid">';
  for(var i=1;i<=12;i++){
    var k=y+'-'+pad2(i),ml=yl.filter(function(t){return unitOf(t,'month')===k;});
    var d=dotsFor(ml,k,'month'),ms=stat(ml);
    var cls='cell'+(ml.length?'':' nodata');
    h+='<div class="'+cls+'" data-act="openmonth" data-m="'+i+'"><div class="ch"><span>'+i+' 月</span>'+(d.rel==='current'?ringSvg():'')+'</div><div class="dots">'+dotHtml(d.dots)+'</div><div class="cd">'+(ml.length?ml.length+' 项 · '+ms.rate+'%':'暂无日程')+'</div></div>';
  }
  h+='</div><div style="margin-top:12px;display:flex;gap:8px"><button class="btn mini" data-act="exportrange" data-dim="year" data-unit="'+y+'">导出本年 Markdown / Excel</button></div></div>';
  h+=statBar(s);
  h+='<div class="card"><h3>'+y+' 年日程明细</h3><div class="sub">共 '+yl.length+' 项，按月分组</div>';
  for(var m=1;m<=12;m++){
    var kk=y+'-'+pad2(m),ml2=yl.filter(function(t){return unitOf(t,'month')===kk;});
    if(!ml2.length)continue;
    var ms2=stat(ml2);
    h+='<div class="grp"><div class="grp-h">'+m+' 月 <em>'+ml2.length+' 项 · 完成 '+ms2.done+' · 完成率 '+ms2.rate+'% · 超时 '+ms2.overdue+'</em></div>';
    ml2.forEach(function(t){h+=taskRow(t);});
    h+='</div>';
  }
  if(!yl.length)h+='<div class="empty">'+y+' 年暂无日程</div>';
  return h+'</div>';
}
function vCalDays(list){
  var y=calY,m=calM,k=y+'-'+pad2(m);
  var mc=ds(new Date(y,m-1,1)),ml0=ds(new Date(y,m,0));
  /* 同理：不能先按锚点所在月份过滤，否则 10/05 起每周一次的实例在 11 月会全部消失 */
  var ml=recurExpand(list,mc,ml0).filter(function(t){return ymd(t.date).slice(0,7)===k;}),s=stat(ml);
  var first=new Date(y,m-1,1),lead=(first.getDay()+6)%7,days=new Date(y,m,0).getDate();
  var h='<div class="card"><h3>'+y+' 年 '+m+' 月</h3><div class="sub">点击日期查看当日日程；把某条日程<b>拖到另一天</b>即可改期（自动保持原有跨度）</div>'+legendHtml();
  h+='<div class="grid dgrid">';
  ['一','二','三','四','五','六','日'].forEach(function(w){h+='<div style="font-size:12px;color:#888780;text-align:center;padding-bottom:2px">'+w+'</div>';});
  for(var i=0;i<lead;i++)h+='<div></div>';
  for(var d2=1;d2<=days;d2++){
    var dd=y+'-'+pad2(m)+'-'+pad2(d2),dl=ml.filter(function(t){return ymd(t.date)===dd;});
    var dot=dotsFor(dl,dd,'day'),cls='cell dcell';
    if(((lead+d2-1)%7)>=5)cls+=' we';
    if(dd===today())cls+=' today';
    if(selDay===dd)cls+=' sel';
    var dc=stat(dl);
    h+='<div class="'+cls+'" data-act="openday" data-d="'+dd+'" data-dropday="'+dd+'"><div class="ch"><span class="dn">'+d2+'</span>'+(dot.rel==='current'?ringSvg():'')+'</div>';
    h+='<div class="dots">'+dotHtml(dot.dots)+'</div>';
    /* 每条日程一个小条：点击打开编辑，拖到另一天即可改期 */
    var cpl=paneSort(dl),cn=Math.min(cpl.length,3);
    for(var cq=0;cq<cn;cq++){
      var ct=cpl[cq],cst=tState(ct);
      h+='<span class="citem '+cst+'" data-act="edit" data-drag="date" data-id="'+ct.id+'"'
        +' title="'+esc(ct.title)+' · '+(+ct.progress||0)+'%（拖动到别的日期即可改期）">'+esc(ct.title)+'</span>';
    }
    if(cpl.length>cn)h+='<div class="cmore" data-act="openday" data-d="'+dd+'">+'+(cpl.length-cn)+' 项</div>';
    h+='<div class="cd">'+(dl.length?dl.length+' 项 · '+dc.rate+'%':'')+'</div></div>';
  }
  h+='</div><div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">';
  h+='<button class="btn mini" data-act="exportrange" data-dim="month" data-unit="'+k+'">导出本月</button>';
  h+='<button class="btn mini" data-act="addday" data-d="'+k+'-01">在本月新建日程</button>';
  h+='</div></div>';
  var sl=selDay?ml.filter(function(t){return ymd(t.date)===selDay;}):null;
  if(selDay){
    var ss=stat(sl);
    h+='<div class="card"><div class="hdrow"><h3>'+selDay+' 日程</h3><div class="grow"></div><button class="btn mini" data-act="exportrange" data-dim="day" data-unit="'+selDay+'">导出当日</button></div>';
    h+='<div class="sub">共 '+sl.length+' 项 · 完成 '+ss.done+' · 完成率 '+ss.rate+'%</div>'+listByDomain(sl)+'</div>';
  }
  h+=statBar(s);
  h+='<div class="card"><h3>'+m+' 月日程明细</h3><div class="sub">共 '+ml.length+' 项</div>'+listByDay(ml)+'</div>';
  return h;
}

function vTeam(){
  var wk=[],m=mon(cur);
  for(var i=0;i<7;i++)wk.push(ds(addD(m,i)));
  var all=recurExpand(allTasks(),wk[0],wk[6]).filter(function(t){return wk.indexOf(ymd(t.date))>=0;});
  var h='<div class="hdrow"><h3>团队概览 · '+wk[0]+' — '+wk[6]+'</h3><div class="grow"></div>';
  h+='<button class="btn mini" data-act="shift" data-n="-7">上一周</button><button class="btn mini" data-act="shift" data-n="7">下一周</button><button class="btn mini" data-act="today">回到本周</button></div>';
  h+=statBar(stat(all));
  h+='<div class="note">团队数据来自与个人日程同一个数据源，仅按负责人重新聚合，无需成员额外填报。协作方式：成员各自导出 JSON 发给你，用右上角「导入」合并即可。</div>';
  var groups={};S.members.forEach(function(mem){(groups[mem.group||'未分组']=groups[mem.group||'未分组']||[]).push(mem);});
  for(var gn in groups){
    var ms=groups[gn],gt=[];ms.forEach(function(mem){gt=gt.concat(all.filter(function(t){return t.owner===mem.id;}));});
    var gs=stat(gt);
    h+='<div class="card"><h3>'+esc(gn)+'</h3><div class="sub">'+ms.length+' 人 · 本周 '+gt.length+' 项 · 完成 '+gs.done+' · 完成率 '+gs.rate+'% · 超时 '+gs.overdue+'</div>';
    ms.forEach(function(mem){
      var mt=all.filter(function(t){return t.owner===mem.id;}),p=stat(mt);
      var blocked=mt.filter(function(t){return t.blocked;}).length;
      h+='<div class="mem" data-act="drill" data-id="'+mem.id+'"><div class="av">'+esc(mem.name.slice(0,1))+'</div>';
      h+='<div style="flex:1;min-width:0"><div style="font-size:13px">'+esc(mem.name)+(mem.id===me()?'（我）':'')+' · '+mt.length+' 项</div>';
      h+='<div class="bar" style="width:100%;margin-top:4px"><i class="'+(p.rate>=100?'ok':'')+'" style="width:'+p.rate+'%;background:'+(p.overdue?'#E24B4A':(p.rate>=100?'#1D9E75':'#378ADD'))+'"></i></div></div>';
      h+=(blocked?'<span class="st overdue">'+blocked+' 阻塞</span>':'')+(p.overdue?'<span class="st overdue">'+p.overdue+' 超时</span>':'');
      h+='<span class="pct">'+p.rate+'%</span></div>';
      if(drill===mem.id){
        h+='<div style="background:#F7F6F3;border-radius:8px;padding:8px 12px;margin:4px 0 8px">';
        if(!mt.length)h+='<div class="empty">本周无日程</div>';
        mt.forEach(function(t){h+=taskRow(t);});
        h+='<button class="btn mini" data-act="addday" data-d="'+ds(cur)+'" data-owner="'+mem.id+'" style="margin-top:6px">为该成员加日程</button></div>';
      }
    });
    h+='</div>';
  }
  return h;
}
function vTeamExport(){
  var h='<div class="card"><h3>团队导出</h3><div class="sub">支持全量或自定义选择年 / 月 / 日维度，导出 Markdown 或 Excel（.xlsx）</div>';
  h+='<div class="metrics">';
  var ys=allYears(allTasks());
  h+='<div class="metric"><div class="lb">覆盖年份</div><div class="vl">'+(ys.length?ys[0]+'–'+ys[ys.length-1]:'—')+'</div></div>';
  h+='<div class="metric"><div class="lb">日程总量</div><div class="vl">'+allTasks().length+'<small> 项</small></div></div>';
  h+='<div class="metric"><div class="lb">成员数</div><div class="vl">'+S.members.length+'<small> 人</small></div></div>';
  h+='<div class="metric"><div class="lb">小组数</div><div class="vl">'+(S.groups.length||1)+'<small> 个</small></div></div>';
  h+='</div>';
  h+='<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-act="export" data-dim="year">按年导出</button><button class="btn primary" data-act="export" data-dim="month">按月导出</button><button class="btn primary" data-act="export" data-dim="day">按日导出</button></div></div>';
  h+='<div class="card"><h3>团队周报 / 月报</h3><div class="sub">按周期自动汇总：概览、已完成、进行中、超时阻塞、下期计划</div>';
  h+='<div class="note" style="margin:0 0 12px">生成结果是 Markdown：可直接粘贴到日报系统，也能下载 .md 文件留档。'
    +'个人入口下同样可用（顶部「周报 / 月报」按钮），默认统计本人；这里默认统计<b>全部成员</b>。</div>';
  h+='<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-act="report">生成周报 / 月报</button></div></div>';
  h+='<div class="card"><h3>导出说明</h3><div class="sub">各维度导出的内容差异</div>';
  h+='<div class="note" style="margin:0">按年：每个年份一个章节（Excel 中为一个工作表），含该年统计与全部日程明细。<br>按月：细化到每个月。<br>按日：细化到每一天，适合做日报或对账。<br>两种格式均可选「全量」或自定义勾选具体的时间单元。</div></div>';
  return h;
}

