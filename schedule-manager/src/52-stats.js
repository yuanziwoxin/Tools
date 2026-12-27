/* =====================================================================
   统计 / 趋势（P1-5）：完成率趋势 · 领域分布 · 剩余日程燃尽
   —— 全部用内联 SVG 现画，不引任何图表库，保持「单文件零依赖」的底线。

   口径说明（很重要）：
   v2.32（P1-①）起本工具会记录「完成时间」doneAt，因此：
     · 燃尽图优先按<b>真实完成时刻</b>递减；
     · 另有一张「真实完成轨迹」按完成时间分桶，并给出平均完成周期 / 准时率；
     · 没有 doneAt 的旧数据仍回落到「计划日 / 截止日」代理口径，
       **两套口径按条独立判断、不混算**，页面会显示覆盖率。
   上面那张「完成率趋势」维持按计划日分桶的存量口径（它回答的是
   "这批计划里的活现在完成了多少"，不是"什么时候完成的"），副标题已写明区别。
   ===================================================================== */
var statMode='month',statAnchor=null;
var STAT_N=8;                       /* 趋势图取几个周期 */
function statAnchorDate(){return statAnchor||new Date();}
function statPeriods(mode,anchor){
  var out=[],i;
  if(mode==='week'){
    var end=mon(anchor);
    for(i=STAT_N-1;i>=0;i--){
      var ws=addD(end,-7*i),we=addD(ws,6);
      out.push({label:String(ds(ws)).slice(5),from:ds(ws),to:ds(we),
        full:ds(ws)+' — '+ds(we)});
    }
  }else{
    var y=anchor.getFullYear(),m=anchor.getMonth();
    for(i=STAT_N-1;i>=0;i--){
      var f=new Date(y,m-i,1),e=new Date(f.getFullYear(),f.getMonth()+1,0);
      out.push({label:(f.getMonth()+1)+'月',from:ds(f),to:ds(e),
        full:f.getFullYear()+' 年 '+(f.getMonth()+1)+' 月'});
    }
  }
  return out;
}
function statIn(list,from,to){
  return list.filter(function(t){var d=ymd(t.date);return d>=from&&d<=to;});
}
/* ---------- 折线 / 面积图 ---------- */
function chartLine(data,opt){
  opt=opt||{};
  var w=opt.w||640,h=opt.h||210;
  var L=38,R=14,T=14,B=26;
  var iw=w-L-R,ih=h-T-B,n=data.length;
  var maxY=opt.max||100;
  var X=(function(){return function(i){return n<=1?(L+iw/2):(L+iw*i/(n-1));};})();
  function Y(v){return T+ih*(1-(Math.max(0,Math.min(maxY,v))/maxY));}
  var color=opt.color||'#378ADD';
  var s='<svg viewBox="0 0 '+w+' '+h+'" width="100%" height="'+h+'" class="chart">';
  /* 网格 + 纵轴刻度 */
  var gs=opt.grid||[0,25,50,75,100];
  for(var g=0;g<gs.length;g++){
    var gv=gs[g];
    if(gv>maxY)continue;
    s+='<line x1="'+L+'" y1="'+Y(gv)+'" x2="'+(w-R)+'" y2="'+Y(gv)+'" stroke="#EFEDE8" stroke-width="1"/>';
    s+='<text x="'+(L-6)+'" y="'+(Y(gv)+3.5)+'" text-anchor="end" font-size="9" fill="#888780">'+gv+(opt.unit||'%')+'</text>';
  }
  if(!n){
    s+='<text x="'+(w/2)+'" y="'+(h/2)+'" text-anchor="middle" font-size="12" fill="#888780">该区间暂无数据</text>';
    return s+'</svg>';
  }
  var pts=[],i2;
  for(i2=0;i2<n;i2++)pts.push(X(i2).toFixed(1)+','+Y(data[i2].v).toFixed(1));
  if(opt.area){
    var area='M'+X(0).toFixed(1)+','+Y(0).toFixed(1)+' L'+pts.join(' L')+' L'+X(n-1).toFixed(1)+','+Y(0).toFixed(1)+' Z';
    s+='<path d="'+area+'" fill="rgba(55,138,221,.10)" stroke="none"/>';
  }
  s+='<polyline points="'+pts.join(' ')+'" fill="none" stroke="'+color+'" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
  for(i2=0;i2<n;i2++){
    s+='<circle cx="'+X(i2).toFixed(1)+'" cy="'+Y(data[i2].v).toFixed(1)+'" r="3" fill="#fff" stroke="'+color+'" stroke-width="2">';
    s+='<title>'+esc(data[i2].tip||data[i2].label)+'</title></circle>';
  }
  /* 点太密时隔一个显示 x 轴标签 */
  var step=(n>10)?2:1;
  for(i2=0;i2<n;i2++){
    if(i2%step&&i2!==n-1)continue;
    s+='<text x="'+X(i2).toFixed(1)+'" y="'+(h-9)+'" text-anchor="middle" font-size="9" fill="#888780">'+esc(data[i2].label)+'</text>';
  }
  return s+'</svg>';
}
/* ---------- 双线图（实际 vs 理想）---------- */
function chartTwo(actual,ideal,labels,opt){
  opt=opt||{};
  var w=opt.w||640,h=opt.h||210;
  var L=38,R=14,T=14,B=26;
  var iw=w-L-R,ih=h-T-B,n=actual.length;
  var lo=opt.lo||0,hi=Math.max(1,opt.hi||Math.max.apply(null,actual.concat(ideal)));
  function X(i){return n<=1?(L+iw/2):(L+iw*i/(n-1));}
  function Y(v){return T+ih*(1-((Math.max(lo,Math.min(hi,v))-lo)/(hi-lo)));}
  var s='<svg viewBox="0 0 '+w+' '+h+'" width="100%" height="'+h+'" class="chart">';
  var gs=4,gv,i;
  for(i=0;i<=gs;i++){
    gv=Math.round(lo+(hi-lo)*i/gs);
    s+='<line x1="'+L+'" y1="'+Y(gv)+'" x2="'+(w-R)+'" y2="'+Y(gv)+'" stroke="#EFEDE8" stroke-width="1"/>';
    s+='<text x="'+(L-6)+'" y="'+(Y(gv)+3.5)+'" text-anchor="end" font-size="9" fill="#888780">'+gv+'</text>';
  }
  if(!n){
    s+='<text x="'+(w/2)+'" y="'+(h/2)+'" text-anchor="middle" font-size="12" fill="#888780">该区间暂无数据</text>';
    return s+'</svg>';
  }
  function poly(arr){var p=[];for(var k=0;k<arr.length;k++)p.push(X(k).toFixed(1)+','+Y(arr[k]).toFixed(1));return p.join(' ');}
  /* 理想线：虚线，走在底层 */
  s+='<polyline points="'+poly(ideal)+'" fill="none" stroke="#B4B2A9" stroke-width="1.6" stroke-dasharray="5 4"/>';
  s+='<polyline points="'+poly(actual)+'" fill="none" stroke="#378ADD" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
  for(i=0;i<n;i++){
    s+='<circle cx="'+X(i).toFixed(1)+'" cy="'+Y(actual[i]).toFixed(1)+'" r="2.6" fill="#fff" stroke="#378ADD" stroke-width="2">'
      +'<title>'+esc(labels[i])+'：剩余 '+actual[i]+' 项</title></circle>';
  }
  var step=(n>16)?3:(n>8?2:1);
  for(i=0;i<n;i++){
    if(i%step&&i!==n-1)continue;
    s+='<text x="'+X(i).toFixed(1)+'" y="'+(h-9)+'" text-anchor="middle" font-size="9" fill="#888780">'+esc(labels[i])+'</text>';
  }
  return s+'</svg>';
}
/* ---------- 环形图（领域分布）---------- 用 stroke-dasharray 画扇区，零依赖最省事 */
function chartDonut(slices,size){
  var cx=size/2,cy=size/2,R=size/2-16,SW=22;
  var total=0,i;
  for(i=0;i<slices.length;i++)total+=slices[i].v;
  var C=2*Math.PI*R;
  var s='<svg viewBox="0 0 '+size+' '+size+'" width="'+size+'" height="'+size+'" class="donut">';
  if(!total){
    s+='<circle cx="'+cx+'" cy="'+cy+'" r="'+R+'" fill="none" stroke="#EFEDE8" stroke-width="'+SW+'"/>';
    s+='<text x="'+cx+'" y="'+(cy+4)+'" text-anchor="middle" font-size="12" fill="#888780">暂无数据</text>';
    return s+'</svg>';
  }
  var off=0;
  for(i=0;i<slices.length;i++){
    var sl=slices[i];
    if(!sl.v)continue;
    var len=C*(sl.v/total);
    s+='<circle cx="'+cx+'" cy="'+cy+'" r="'+R+'" fill="none" stroke="'+sl.hex+'" stroke-width="'+SW+'"'
      +' stroke-dasharray="'+len.toFixed(2)+' '+(C-len).toFixed(2)+'" stroke-dashoffset="'+(-off).toFixed(2)+'"'
      +' transform="rotate(-90 '+cx+' '+cy+')"><title>'+esc(sl.n)+'：'+sl.v+' 项（'+Math.round(sl.v/total*100)+'%）</title></circle>';
    off+=len;
  }
  s+='<text x="'+cx+'" y="'+(cy-2)+'" text-anchor="middle" font-size="20" fill="#2C2C2A">'+total+'</text>';
  s+='<text x="'+cx+'" y="'+(cy+15)+'" text-anchor="middle" font-size="11" fill="#888780">项</text>';
  return s+'</svg>';
}
/* ---------- 燃尽数据 ----------
   工具不记录完成时间，这里用「截止日」作为完成时间的**代理**：
   某条已完成日程一旦到了它的截止日，就视为在那天被清掉；未完成的永远留在剩余里。
   于是 remaining(d) = 本期总数 − |{已完成 且 截止日 ≤ d}|，随时间单调下降，
   这就是一条形状正确的燃尽曲线。已标记「延后 / 不做」的项不进本期口径。 */
function burnData(list,from,to){
  var days=[],d=from,guard=0;
  while(d<=to&&guard<420){days.push(d);d=ds(addD(pd(d),1));guard++;}
  var N=list.length;
  return days.map(function(dd){
    var done=0;
    for(var i=0;i<list.length;i++){
      var t=list[i];
      if((+t.progress||0)<100)continue;
      /* 真实口径（P1-①）：有完成时间就用完成时间；没有 doneAt 的旧数据
         才回落到「截止日」这个代理。两者按条独立判断，不把推算混进真实里。 */
      var d0=doneIsReal(t)?String(t.doneAt).slice(0,10):ymd(t.due||t.date);
      if(d0<=dd)done++;
    }
    return {d:dd,v:N-done};
  });
}
/* ---------- 真实完成口径（P1-①） ----------
   三条派生指标只有拿到 doneAt 之后才可能存在，且**只统计有真实完成时间**的条目，
   缺失的一律不参与，避免又变成"半推算"。页面同步显示覆盖率，
   让用户知道这些数字目前覆盖了多少数据、什么时候才够代表整体。 */
function doneCoverage(list){
  var done=0,real=0;
  list.forEach(function(t){
    if((+t.progress||0)<100)return;
    done++;if(doneIsReal(t))real++;
  });
  return {done:done,real:real,pct:done?Math.round(real/done*100):0};
}
function doneQuality(list){
  var n=0,sum=0,onTime=0,lateN=0,lateSum=0;
  list.forEach(function(t){
    if((+t.progress||0)<100||!doneIsReal(t))return;
    var dDone=String(t.doneAt).slice(0,10);
    var cyc=Math.round((pd(dDone)-pd(ymd(t.date)))/86400000);
    if(cyc<0)cyc=0;
    n++;sum+=cyc;
    var due=ymd(t.due||t.date);
    if(dDone<=due)onTime++;
    else{lateN++;lateSum+=Math.max(0,Math.round((pd(dDone)-pd(due))/86400000));}
  });
  return {n:n,avg:n?Math.round(sum/n*10)/10:0,onTime:onTime,
    rate:n?Math.round(onTime/n*100):0,
    late:lateN,lateAvg:lateN?Math.round(lateSum/lateN*10)/10:0};
}
/* 真实完成轨迹：按「完成时间」分桶（缺失时回落到计划日，并在 tip 里标明真实条数） */
function doneTrend(ps,base){
  return ps.map(function(p){
    var n=0,realN=0;
    base.forEach(function(t){
      if((+t.progress||0)<100)return;
      var d=doneDateOf(t);
      if(d>=p.from&&d<=p.to){n++;if(doneIsReal(t))realN++;}
    });
    return {label:p.label,v:n,real:realN,
      tip:p.full+'：完成 '+n+' 项'+(n?('（其中 '+realN+' 项有真实完成时间）'):'')};
  });
}
/* ---------- 工时准确度（P2-5） ----------
   est / actual 两条数据早就有了，周报环比也在用，但统计页此前没有一张图讲工时 ——
   而「预估 vs 实际」恰恰是最能暴露排期能力的数据：完成率永远好看，偏差不会撒谎。

   两条口径上的取舍，写在这里避免以后被"顺手改坏"：
     1) 只统计**已完成**的条目。进行中的 actual 还在涨，把它算进来得到的偏差
        只说明"还没做完"，不说明"估得准不准"。
     2) 整体偏差用**总量口径** (Σ实际-Σ预估)/Σ预估，而不是逐条偏差再平均。
        后者会让"预估 0.5h 实际 2h（+300%）"这类小任务主导全局，
        而真正吃掉工期的是几个大任务。 */
function estAcc(list){
  var items=[],i;
  for(i=0;i<list.length;i++){
    var t=list[i];
    if((+t.progress||0)<100)continue;
    var e=+t.est||0,a=+t.actual||0;
    if(e<=0)continue;                    /* 没填预估就谈不上"估得准不准"，不计入样本 */
    items.push({t:t,est:e,act:a,d:a-e,ratio:a/e});
  }
  var s={n:items.length,est:0,act:0,diff:0,over:0,severe:0,under:0,on:0,
    biasPct:null,avgRatio:null,underRate:0,overRate:0};
  for(i=0;i<items.length;i++){
    var x=items[i];
    s.est+=x.est;s.act+=x.act;s.diff+=x.d;
    /* 分桶阈值取预估的相对比例：0.5h 差 1h 和 8h 差 1h 不是一回事 */
    if(x.d>x.est*0.5)s.severe++;
    else if(x.d>x.est*0.1)s.over++;
    else if(x.d<-x.est*0.1)s.under++;
    else s.on++;
  }
  if(s.n){
    s.biasPct=Math.round(s.diff/s.est*1000)/10;
    s.avgRatio=Math.round(s.act/s.est*100)/100;
    s.underRate=Math.round(s.under/s.n*100);
    s.overRate=Math.round((s.over+s.severe)/s.n*100);
  }
  items.sort(function(a,b){return Math.abs(b.d)-Math.abs(a.d);});
  s.top=items.slice(0,8);
  return s;
}
function accBars(items){
  if(!items.length)return '<div class="empty" style="padding:10px 0">暂无可分析的条目</div>';
  var mx=1,i;
  for(i=0;i<items.length;i++)mx=Math.max(mx,Math.abs(items[i].d));
  var h='<div class="accwrap"><div class="acchead"><span>日程（预估 → 实际）</span>'
    +'<span class="accb">比预估省 ← · → 比预估多</span><span class="accv">偏差</span></div>';
  for(i=0;i<items.length;i++){
    var x=items[i],pos=x.d>=0;
    var w=Math.round(Math.abs(x.d)/mx*50*10)/10;
    h+='<div class="accrow">'
      +'<span class="accn" title="'+esc(x.t.title)+'\n预估 '+x.est+'h · 实际 '+x.act+'h">'+esc(x.t.title)+'</span>'
      +'<span class="accbar"><i class="'+(pos?'over':'under')+'" style="'+(pos?'left':'right')+':50%;width:'+w+'%"></i></span>'
      +'<span class="accv '+(pos?'over':'under')+'" title="预估 '+x.est+'h，实际 '+x.act+'h">'
      +(pos?'+':'')+(Math.round(x.d*10)/10)+'h</span></div>';
  }
  return h+'</div>';
}
function vStats(){
  var anchor=statAnchorDate();
  var ps=statPeriods(statMode,anchor);
  var curP=ps[ps.length-1];
  var span={from:ps[0].from,to:ps[ps.length-1].to};
  /* 重复日程按发生率展开，趋势与燃尽才会把每周 / 每月的实例算进来 */
  var base=recurExpand(myTasks(),span.from,span.to);
  var all=stat(base);
  var who=memName(vo());
  var unitName=(statMode==='week')?'周':'月';

  var h='<div class="hdrow"><h3>统计 / 趋势</h3><div class="grow"></div>';
  h+='<button class="btn mini'+(statMode==='week'?' primary':'')+'" data-act="statmode" data-m="week">近 '+STAT_N+' 周</button>';
  h+='<button class="btn mini'+(statMode==='month'?' primary':'')+'" data-act="statmode" data-m="month">近 '+STAT_N+' 个月</button>';
  h+='<button class="btn mini" data-act="statshift" data-n="-1">前一'+unitName+'</button>';
  h+='<button class="btn mini" data-act="statshift" data-n="1">后一'+unitName+'</button>';
  h+='<button class="btn mini" data-act="stattoday">回到本期</button></div>';
  /* 完成时间覆盖率：旧存档没有 doneAt，真实口径只能逐步覆盖，必须让用户看见 */
  var cov=doneCoverage(base),q=doneQuality(base);
  h+='<div class="note">当前统计<b>'+esc(who)+'</b>在 <b>'+span.from+' — '+span.to+'</b> 区间的日程；'
    +'按<b>'+unitName+'</b>聚合。'
    +'口径：本工具<b>自 v2.32 起记录「完成时间」</b>，下面的燃尽与完成轨迹优先用<b>真实完成时刻</b>；'
    +'已完成条目中<b>'+cov.pct+'%（'+cov.real+'/'+cov.done+'）</b>已带完成时间，'
    +'其余仍按计划日 / 截止日推算<b>且不与真实数据混算</b>。'
    +(statAnchor?'（已切换时间轴，点「回到本期」可复位）':'')+'</div>';
  h+=statBar(all);

  /* 1. 完成率趋势 */
  var trend=ps.map(function(p){
    var l=statIn(base,p.from,p.to),s=stat(l);
    return {label:p.label,v:l.length?s.rate:0,total:l.length,
      tip:p.full+'：'+(l.length?(l.length+' 项 · 完成 '+s.done+' · '+s.rate+'%'):'无日程')};
  });
  h+='<div class="card"><h3>完成率趋势</h3><div class="sub">每个点 = 一'+unitName+'的完成率（已完成的项数 ÷ 该'+unitName+'日程总数）；无日程的'+unitName+'计 0%，鼠标悬停可看明细</div>';
  h+= '<div class="chartbox">'+chartLine(trend,{area:true})+'</div>';
  h+='</div>';

  /* 1b. 真实完成轨迹与完成质量（P1-①）：
     上面那张「完成率趋势」是按<b>计划日</b>分桶的存量口径，会把"10/1 计划、10/20 才做完"
     记到 10 月初头上；这张按<b>完成时间</b>分桶，画的是完成动作真实发生在哪一'+unitName+'。 */
  var dt=doneTrend(ps,base);
  h+='<div class="card"><h3>真实完成轨迹</h3>'
    +'<div class="sub">每个点 = 一'+unitName+'<b>实际完成</b>的项数（按完成时间分桶）；'
    +'与上面的完成率趋势不同，这里记的是<b>完成动作真实发生在哪一'+unitName+'</b>，'
    +'不再把延后做完的事算回它最初计划的那段时间</div>';
  h+='<div class="chartbox">'+chartLine(dt,{area:true,color:'#1D9E75'})+'</div>';
  h+='<div class="metrics" style="margin-top:10px">'
    +'<div class="metric"><div class="lb">平均完成周期</div><div class="vl">'+(q.n?q.avg+'<small> 天</small>':'—<small> 暂无</small>')+'</div></div>'
    +'<div class="metric"><div class="lb">准时率</div><div class="vl" style="color:'+(q.n&&q.rate>=80?'#0F6E56':(q.n?'#854F0B':''))+'">'
      +(q.n?q.rate+'<small> %</small>':'—<small> 暂无</small>')+'</div></div>'
    +'<div class="metric"><div class="lb">超期完成</div><div class="vl">'
      +(q.n?(q.late+'<small> 项</small>'):'—<small> 暂无</small>')+'</div></div>'
    +'<div class="metric"><div class="lb">完成时间覆盖</div><div class="vl">'
      +(cov.done?(cov.pct+'<small> %</small>'):'—<small> 暂无</small>')+'</div></div>'
    +'</div>';
  h+='<div style="font-size:11px;color:#888780;margin-top:6px">'
    +'平均完成周期 = 计划日 → 完成日的天数；准时率 = 完成时间不晚于截止日的比例；'
    +'超期完成'+(q.late?('平均拖了 <b>'+q.lateAvg+'</b> 天'):'为 0')+'。'
    +'这三项<b>只统计有真实完成时间的 '+q.n+' 条</b>，缺失的旧数据不参与，因此不会掺入推算值。'
    +(cov.pct<100?'　提示：旧数据在勾成完成时不会自动补记完成时间，覆盖率会随后续完成操作逐步上升。':'')
    +'</div>';
  h+='</div>';

  /* 2. 领域分布 */
  var byDom={},order=[];
  S.domains.forEach(function(d){order.push(d.id);byDom[d.id]={v:0,done:0};});
  base.forEach(function(t){
    var k=t.domain||'other';
    if(!byDom[k]){byDom[k]={v:0,done:0};order.push(k);}
    byDom[k].v++;
    if((+t.progress||0)>=100)byDom[k].done++;
  });
  var slices=[],legend='';
  order.forEach(function(k){
    var o=byDom[k],d=domOf(k),nm=o.v;
    slices.push({n:d.n,v:nm,hex:d.hex});
    legend+='<div class="lgrow"><i style="background:'+d.hex+'"></i><span class="lgn">'+esc(d.n)+'</span>'
      +'<span class="lgv">'+nm+' 项 · 完成 '+o.done+'</span>'
      +'<span class="lgr">'+(all.total?Math.round(nm/all.total*100):0)+'%</span></div>';
  });
  h+='<div class="card"><h3>领域分布</h3><div class="sub">区间内 '+all.total+' 项日程按领域拆分；外圈比例 = 该领域日程数占比</div>';
  h+='<div class="donutwrap"><div class="donutbox">'+chartDonut(slices,180)+'</div><div class="lgbox">'+legend+'</div></div>';
  h+='</div>';

  /* 3. 工时准确度（P2-5） */
  var acc=estAcc(base);
  h+='<div class="card"><h3>工时准确度 · 预估 vs 实际</h3>';
  if(!acc.n){
    h+='<div class="sub">区间内还没有「已完成且填了预估工时」的日程 —— 完成几项之后这里会开始有数据。</div>';
    h+='<div class="empty" style="padding:16px 0">暂无样本</div>';
  }else{
    h+='<div class="sub">样本 = 区间内<b>已完成</b>且填了预估工时的 <b>'+acc.n+'</b> 项；'
      +'进行中的不计入（实际工时还在涨，算偏差没有意义）</div>';
    h+='<div class="metrics">'
      +'<div class="metric"><div class="lb">总预估 / 实际</div><div class="vl">'
        +(Math.round(acc.est*10)/10)+'<small> / '+(Math.round(acc.act*10)/10)+'h</small></div></div>'
      +'<div class="metric"><div class="lb">整体偏差</div><div class="vl" style="color:'
        +(acc.biasPct>10?'#A32D2D':(acc.biasPct<-10?'#0F6E56':''))+'">'
        +(acc.biasPct>0?'+':'')+acc.biasPct+'<small> %</small></div></div>'
      +'<div class="metric"><div class="lb">低估率（超预估）</div><div class="vl">'+acc.overRate+'<small> %</small></div></div>'
      +'<div class="metric"><div class="lb">严重超（&gt;50%）</div><div class="vl" style="color:'+(acc.severe?'#A32D2D':'')+'">'
        +acc.severe+'<small> 项</small></div></div>'
      +'<div class="metric"><div class="lb">比预估省</div><div class="vl" style="color:#0F6E56">'+acc.under+'<small> 项</small></div></div>'
      +'</div>';
    h+='<div class="chartbox" style="padding:0;border:0;background:none">'+accBars(acc.top)+'</div>';
    h+='<div style="font-size:11px;color:#888780;margin-top:6px">'
      +'整体偏差 = (Σ实际 − Σ预估) ÷ Σ预估，按<b>总量</b>算而不是逐条平均'
      +'—— 否则「预估 0.5h 实际 2h」这类小任务会以 +300% 主导全局，而真正吃掉工期的是几个大任务。'
      +'实际工时是 1 倍 = 刚好；图上只列偏差最大的 '+acc.top.length+' 项（共 '+acc.n+' 项样本）。'
      +(acc.avgRatio&&acc.avgRatio>1.2?'　<b style="color:#A32D2D">当前整体低估明显</b>，下次排期建议按 '+acc.avgRatio+' 倍系数上浮。':'')
      +'</div>';
  }
  h+='</div>';

  /* 3. 燃尽图：只看最后一期（本周 / 本月）；已标记「延后 / 不做」的不计入本期口径 */
  var clist=statIn(base,curP.from,curP.to).filter(function(t){return !isDefer(t);});
  var cs=stat(clist);
  var bd=burnData(clist,curP.from,curP.to);
  var labels=bd.map(function(x){return String(x.d).slice(5);});
  var actual=bd.map(function(x){return x.v;});
  /* 理想线：从今天所在那天的剩余量线性降到期末 0；今天不在区间内时直接全程线性 */
  var tn=today(),ti=-1,i3;
  for(i3=0;i3<bd.length;i3++)if(bd[i3].d===tn)ti=i3;
  var start=(ti>=0)?ti:0;
  var startV=(ti>=0)?bd[ti].v:(bd.length?bd[0].v:0);
  var ideal=bd.map(function(x,i4){
    if(i4<start)return startV;
    if(bd.length-1===start)return 0;
    return Math.round(startV*(1-(i4-start)/(bd.length-1-start)));
  });
  h+='<div class="card"><h3>剩余日程燃尽 · '+esc(curP.full)+'</h3>';
  var ccov=doneCoverage(clist);
  h+='<div class="sub">本期 '+clist.length+' 项 · 已完成 '+cs.done+' · 尚未完成 <b>'+(clist.length-cs.done)+'</b> 项；'
    +'蓝线 = 剩余量（已完成项按<b>真实完成时间</b>递减，无完成时间的才用截止日代理），灰虚线 = 从今天起匀速清零的理想线</div>';
  h+='<div class="chartbox">'+chartTwo(actual,ideal,labels,{hi:Math.max(1,clist.length)})+'</div>';
  h+='<div style="font-size:11px;color:#888780;margin-top:6px">说明：已完成的日程优先按<b>记录下来'
    +'的完成时间</b>从剩余量里移除（本期 '+ccov.real+'/'+ccov.done+' 条有真实完成时间）；'
    +'没有完成时间的旧数据才回落到「在截止日完成」这个代理，两者<b>按条独立判断、不混算</b>，'
    +'所以提前完成与拖到最后一天完成的曲线不再长得一样。'
    +'已标记「延后 / 不做」的日程不计入本期。</div>';
  h+='</div>';
  return h;
}
