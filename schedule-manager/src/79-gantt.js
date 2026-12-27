/* =====================================================================
   时间线 / 甘特图
   每条日程按「计划日 → 截止日」画成一条横条：
     · 拖动横条 = 整体顺延（保持跨度）；拖左右两端 = 只改计划日 / 只改截止日；
     · 今日有一条竖线；周末列有底色；颜色按领域，超时转红、完成转绿。

   v2.30 增强（原「静默丢数据」修复）：
     · 原实现 `list.slice(0,120)` 硬截断，但上方指标卡是 `stat(前 120 条)` 算的，
       却和「区间日程」显示的全量总数并排展示 —— 两个数字口径不同，
       300 条时会出现「区间日程 300 项 / 已完成 12 项 / 完成率 4%」这种自相矛盾的读数。
       现在：**统计一律按筛选后的全量计算**，渲染改为显式分页 + 分组，
       任何被折叠 / 分页挡住的条目都会写明条数，不再静默消失。
     · 新增「季度」粒度（原仅周 / 月）。
     · 新增领域筛选与分组（领域 / 负责人 / 目标，可折叠）。
   ===================================================================== */
var gMode='month',gSrc='',gDom='',gGroup='',gPage=1;
var gArrows=true;       /* 依赖连线开关（P2-3）：默认开，数据量大时可关掉 */
var gEdgeTotal=0;       /* 筛选后全量里存在的依赖边数（含因分页 / 折叠没画出来的） */
var GPAGE=100;          /* 每页 / 每组最多渲染的行数 */
var gOpen={};           /* 分组折叠状态：组名 → true 表示已收起 */
var gGroups=[];         /* 本次渲染的分组缓存，供 gtoggle 按下标取用 */
/* 'me' 档代表「当前查看成员」vo()：切换右上角成员后，时间线默认范围随之联动 */
function gSrcDefault(){return (entry==='team')?'all':'me';}
function gRange(){
  var c=cur;
  if(gMode==='week'){
    var m0=mon(c);
    return {from:ds(m0),to:ds(addD(m0,6)),label:ds(m0)+' — '+ds(addD(m0,6))};
  }
  if(gMode==='quarter'){
    var q=Math.floor(c.getMonth()/3),y=c.getFullYear();
    return {from:ds(new Date(y,q*3,1)),to:ds(new Date(y,q*3+3,0)),label:y+' 年 Q'+(q+1)};
  }
  var y2=c.getFullYear(),mo=c.getMonth();
  return {from:ds(new Date(y2,mo,1)),to:ds(new Date(y2,mo+1,0)),label:y2+' 年 '+(mo+1)+' 月'};
}
function gShift(n){
  if(gMode==='week')cur=addD(cur,7*n);
  else if(gMode==='quarter')cur=new Date(cur.getFullYear(),cur.getMonth()+3*n,1);
  else cur=new Date(cur.getFullYear(),cur.getMonth()+n,1);
  gPage=1;render();
}
function gBarColor(t){
  if(isOverdue(t))return '#E24B4A';
  if((+t.progress||0)>=100)return '#1D9E75';
  var dm=domOf(t.domain);
  return ((+t.progress||0)>0)?dm.hex:'#9C9A93';
}
function gPct(day,days){return (day*100/days);}
/* 筛选后的全量清单（不含任何渲染上限） */
function gList(){
  var r=gRange();
  var pool=(gSrc==='all')?allTasksRaw():myTasksRaw();
  var all=recurExpand(pool,r.from,r.to).filter(function(t){
    var s=ymd(t.date),e=ymd(t.due||t.date);
    if(e<r.from||s>r.to)return false;
    if(gDom&&t.domain!==gDom)return false;
    return true;
  });
  all.sort(function(a,b){
    var sa=ymd(a.date),sb=ymd(b.date);
    if(sa!==sb)return sa<sb?-1:1;
    return String(a.title)<String(b.title)?-1:1;
  });
  return all;
}
function gKeyOf(t){
  if(gGroup==='domain')return t.domain||'';
  if(gGroup==='owner')return t.owner||'';
  if(gGroup==='goal')return t.goal||'';
  return '';
}
function gNameOf(k){
  if(gGroup==='domain')return domOf(k).n;
  if(gGroup==='owner')return memName(k);
  if(gGroup==='goal')return k?(goalTitle(k)||'（目标已删除）'):'（未关联目标）';
  return String(k);
}
/* 一条横条行 */
function gRow(t,r,days){
  var s=ymd(t.date),e=ymd(t.due||t.date),p=+t.progress||0;
  /* 数据里可能出现截止日早于计划日（历史数据 / 手改），不夹紧的话横条宽度会算成负数 */
  if(e<s)e=s;
  var a=s<r.from?0:dayDiff(r.from,s);
  var b=e>r.to?days-1:dayDiff(r.from,e);
  if(b<a)b=a;
  var left=gPct(a,days),w=gPct(b-a+1,days);
  var dm=domOf(t.domain);
  var cutL=(s<r.from),cutR=(e>r.to);
  /* data-gid：依赖连线（P2-3）靠它在渲染后按 id 找回这一行的横条位置 */
  var h='<div class="grow" data-gid="'+esc(t.id)+'">';
  h+='<div class="gl"><div class="gname" data-act="edit" data-id="'+t.id+'"'+tip(t.title)+'>'+esc(t.title)+'</div>'
    +'<div class="gmeta">'+dm.n+(gSrc==='all'?' · '+esc(memName(t.owner)):'')+' · '+p+'% · 截止 '+esc(e.slice(5))+'</div></div>';
  h+='<div class="gt gtrack" data-days="'+days+'" data-from="'+r.from+'">';
  h+='<div class="gcolgrid">';
  for(var k=0;k<days;k++){
    var dd2=addDaysStr(r.from,k),dw2=pd(dd2).getDay();
    h+='<span class="'+((dw2===0||dw2===6)?'we':'')+'"></span>';
  }
  h+='</div>';
  var td=today();
  if(td>=r.from&&td<=r.to)h+='<div class="gtoday" style="left:'+(gPct(dayDiff(r.from,td)+0.5,days))+'%"></div>';
  h+='<div class="gbar" data-drag="gmove" data-id="'+t.id+'" style="left:'+left+'%;width:'+w+'%;background:'+gBarColor(t)+'"'
    +' title="'+esc(t.title)+'\n'+s+' → '+e+' · '+p+'%\n拖动整体顺延，拖两端改日期">';
  /* 拖拽把手对键盘不可用，标成 aria-hidden，免得读屏念出两个没有意义的"空元素"（P2-10） */
  h+='<i class="gh l" data-drag="gl" data-id="'+t.id+'" aria-hidden="true" title="拖动改计划日"></i>';
  h+='<span class="gb">'+(cutL?'‹ ':'')+esc(t.title)+(cutR?' ›':'')+' '+p+'%</span>';
  h+='<i class="gh r" data-drag="gr" data-id="'+t.id+'" aria-hidden="true" title="拖动改截止日"></i>';
  h+='</div></div></div>';
  return h;
}
/* ---------- 依赖连线（P2-3） ----------
   为什么不在生成 HTML 时直接画：横条位置是百分比，行高又由内容决定，
   服务端（这里是字符串拼接）阶段拿不到像素坐标。所以渲染完再量一次真实位置画 SVG。
   ——用「渲染后实测」而不是「假设行高固定」，窄屏换行时行高会变，写死必然错位。 */
function gEdgeCount(list){
  var seen={},n=0;
  list.forEach(function(t){seen[t.id]=1;seen[realId(t.id)]=1;});
  list.forEach(function(t){
    (depsOf(t)||[]).forEach(function(d){
      if(d===t.id||d===realId(t.id))return;   /* 自依赖是脏数据，画出来只会误导 */
      if(seen[d])n++;
    });
  });
  return n;
}
function gDrawArrows(){
  var sc=document.querySelector('#app .gscroll');
  if(!sc)return 0;
  var old=sc.querySelector('svg.garrows');if(old&&old.parentNode)old.parentNode.removeChild(old);
  var note=document.getElementById('garnote');
  if(!gArrows){
    if(note){note.className='ggnote hide';note.innerHTML='';}
    return 0;
  }
  var ns=sc.querySelectorAll('.grow[data-gid]'),i,j,rows={};
  for(i=0;i<ns.length;i++)rows[ns[i].getAttribute('data-gid')]=ns[i];
  /* 找前置依赖所在的行：重复日程展开后实例 id 形如「锚点@日期」，
     依赖记的是锚点 id，所以两种形态都要认，同一次发生的实例优先。 */
  function findRow(depId,occ){
    if(!occ)return rows[depId]||null;
    return rows[depId+'@'+occ]||rows[depId]||null;
  }
  var sr=sc.getBoundingClientRect(),sl=sc.scrollLeft,stp=sc.scrollTop;
  function box(el){
    var r=el.getBoundingClientRect();
    return {l:r.left-sr.left+sl,t:r.top-sr.top+stp,r:r.right-sr.left+sl,b:r.bottom-sr.top+stp,h:r.height};
  }
  var edges=[];
  for(i=0;i<ns.length;i++){
    var el=ns[i],gid=el.getAttribute('data-gid');
    var at=gid.indexOf('@'),occ=(at>=0)?gid.slice(at+1):'',rid=realId(gid);
    var t=taskById(rid);if(!t)continue;
    var sb=el.querySelector('.gbar');if(!sb)continue;
    var sBox=box(sb);
    (depsOf(t)||[]).forEach(function(d){
      if(d===rid)return;
      var pe=findRow(d,occ);if(!pe||pe===el)return;
      var pb=pe.querySelector('.gbar');if(!pb)return;
      var pBox=box(pb);
      var pt=taskById(realId(pe.getAttribute('data-gid')));
      edges.push({
        px:pBox.r,py:pBox.t+pBox.h/2,
        sx:sBox.l,sy:sBox.t+sBox.h/2,
        blocked:!pt||(+pt.progress||0)<100,
        from:(pt?pt.title:d),to:t.title
      });
    });
  }
  /* 宽度取 scrollWidth（而不只是可视宽）：万一时间轴横向溢出，连线的右段不会因为画布太窄被切掉。
     高度同理取滚动内容高，否则只画到首屏高度，下面的行全没线。 */
  var W=Math.max(sc.clientWidth,sc.scrollWidth),H=Math.max(sc.scrollHeight,sc.clientHeight);
  var sv='<svg class="garrows" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg">';
  sv+='<defs>'
    +'<marker id="gah-b" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto" markerUnits="userSpaceOnUse">'
    +'<path d="M0,0 L6,3 L0,6 z" fill="#A32D2D"/></marker>'
    +'<marker id="gah-o" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto" markerUnits="userSpaceOnUse">'
    +'<path d="M0,0 L6,3 L0,6 z" fill="#9C9A93"/></marker>'
    +'</defs>';
  var gap=9;
  edges.forEach(function(e){
    var pts;
    if(e.sx-e.px>=gap*2){
      /* 常规：出 → 竖 → 进（两段横 + 一段竖） */
      pts=[[e.px,e.py],[e.px+gap,e.py],[e.px+gap,e.sy],[e.sx,e.sy]];
    }else{
      /* 后一条起点在前一条终点左侧（排期重叠 / 倒挂），从下方绕过去避免压住横条 */
      var my=Math.max(e.py,e.sy)+14;
      pts=[[e.px,e.py],[e.px+gap,e.py],[e.px+gap,my],[e.sx-gap,my],[e.sx-gap,e.sy],[e.sx,e.sy]];
    }
    var d='M'+pts.map(function(p){return Math.round(p[0]*10)/10+','+Math.round(p[1]*10)/10;}).join(' L');
    sv+='<path d="'+d+'" fill="none" stroke="'+(e.blocked?'#A32D2D':'#9C9A93')+'" stroke-width="1.4"'
      +' marker-end="url(#'+(e.blocked?'gah-b':'gah-o')+')"'+(e.blocked?'':' stroke-dasharray="4 3"')+'/>';
  });
  sv+='</svg>';
  sc.insertAdjacentHTML('beforeend',sv);
  if(note){
    var miss=gEdgeTotal-edges.length;
    if(miss>0){
      note.className='ggnote';
      note.innerHTML='依赖连线只画出了当前可见的 '+edges.length+' 条；另有 '+miss
        +' 条因为<b>分页 / 分组折叠</b>没画出来（切到「不分组」并翻页可看到）—— 依赖数据本身没丢。';
    }else if(edges.length){
      note.className='ggnote';
      note.innerHTML='已画出 '+edges.length+' 条依赖连线：<b style="color:#A32D2D">红色实线</b>＝前置还没完成，这条被卡着；灰色虚线＝前置已完成。';
    }else{
      note.className='ggnote hide';note.innerHTML='';
    }
  }
  return edges.length;
}
function vGantt(){
  if(!gSrc)gSrc=gSrcDefault();
  if(entry==='team'&&gSrc==='me')gSrc='all';
  var r=gRange(),days=dayDiff(r.from,r.to)+1;
  var list=gList();
  /* 统计按全量：避免「区间日程 300 / 已完成 12」这种两套口径并排的误读 */
  var s0=stat(list);
  gEdgeTotal=gEdgeCount(list);   /* 全量依赖边数：连线画不全时要如实说明，不能装作没有 */

  var h='<div class="hdrow"><h3>时间线</h3><div class="grow"></div>';
  h+='<div class="seg"><button type="button" data-act="gsetmode" data-m="week" class="'+(gMode==='week'?'on':'')+'">本周</button>'
    +'<button type="button" data-act="gsetmode" data-m="month" class="'+(gMode==='month'?'on':'')+'">本月</button>'
    +'<button type="button" data-act="gsetmode" data-m="quarter" class="'+(gMode==='quarter'?'on':'')+'">本季</button></div>';
  h+='<button class="btn mini" data-act="gshift" data-n="-1">上一段</button>'
    +'<button class="btn mini" data-act="gshift" data-n="1">下一段</button>'
    +'<button class="btn mini" data-act="today">回到今天</button>'
    +'<button class="btn mini'+(gArrows?' on':'')+'" data-act="garrows"'
    +' title="依赖连线：把「谁要等谁」画在横条之间">依赖'+(gArrows?'✓':'✕')+'</button>';
  if(entry==='team'){
    h+='<select id="gsrc" aria-label="时间线：按成员或小组筛选" style="width:auto;max-width:180px" title="按成员 / 小组筛选">';
    srcOptions().forEach(function(o){
      h+='<option value="'+o.id+'"'+(o.id===gSrc?' selected':'')+'>'+esc(o.name)+'</option>';
    });
    h+='</select>';
  }
  h+='<select id="gdom" aria-label="时间线：按领域筛选" style="width:auto;max-width:140px" title="按领域筛选">';
  h+='<option value=""'+(gDom===''?' selected':'')+'>全部领域</option>';
  (S.domains||[]).forEach(function(d){
    h+='<option value="'+esc(d.id)+'"'+(gDom===d.id?' selected':'')+'>'+esc(d.n)+'</option>';
  });
  h+='</select>';
  h+='<select id="ggroup" aria-label="时间线：按分组聚合展示" style="width:auto;max-width:150px" title="按分组聚合展示，分组可折叠">';
  [['','不分组'],['domain','按领域分组'],['owner','按负责人分组'],['goal','按目标分组']].forEach(function(o){
    h+='<option value="'+o[0]+'"'+(gGroup===o[0]?' selected':'')+'>'+o[1]+'</option>';
  });
  h+='</select>';
  h+='</div>';

  h+='<div class="metrics">'
    +'<div class="metric"><div class="lb">区间日程</div><div class="vl">'+list.length+'<small> 项</small></div></div>'
    +'<div class="metric"><div class="lb">已完成</div><div class="vl" style="color:#0F6E56">'+s0.done+'<small> 项</small></div></div>'
    +'<div class="metric"><div class="lb">进行中</div><div class="vl" style="color:#185FA5">'+s0.doing+'<small> 项</small></div></div>'
    +'<div class="metric"><div class="lb">已超时</div><div class="vl" style="color:#A32D2D">'+s0.overdue+'<small> 项</small></div></div>'
    +'<div class="metric"><div class="lb">完成率</div><div class="vl">'+s0.rate+'<small> %</small></div></div>'
    +'</div>';

  /* ---------- 分组：先算好分组清单 ---------- */
  gGroups=[];
  var body='',foot='';
  if(gGroup){
    var order=[],map={};
    list.forEach(function(t){
      var k=gKeyOf(t);
      if(map[k]===undefined){map[k]={k:k,name:gNameOf(k),list:[]};order.push(k);}
      map[k].list.push(t);
    });
    order.forEach(function(k){gGroups.push(map[k]);});
    gGroups.sort(function(a,b){return b.list.length-a.list.length;});
  }

  h+='<div class="card"><div class="hdrow" style="margin-bottom:2px"><h3>'+esc(r.label)+'</h3><div class="grow"></div>'
    +'<span style="font-size:12px;color:#888780">共 '+list.length+' 项'
    +(gDom?'（已筛选领域：'+esc(domOf(gDom).n)+'）':'')
    +(gGroup?'（已分 '+gGroups.length+' 组）':'')+'</span></div>';
  h+='<div class="sub">拖动横条可整体顺延（保持跨度），拖动<b>左端</b>改计划日、拖动<b>右端</b>改截止日；横条两端的 ‹ › 表示日程延伸到当前区间之外</div>';
  h+='<div class="gwrap"><div class="gscroll">';
  /* 表头 */
  h+='<div class="grow head"><div class="gl">日程 / 领域</div><div class="gt"><div class="gcolgrid">';
  for(var i=0;i<days;i++){
    var dd=addDaysStr(r.from,i),dw=pd(dd).getDay(),we=(dw===0||dw===6);
    h+='<span class="'+(we?'we':'')+'" style="text-align:center;'+(dd===today()?'color:#185FA5;font-weight:600':'')+'">'+(+dd.slice(8))+'</span>';
  }
  h+='</div></div></div>';

  if(!list.length){
    body='<div class="gempty">该时间区间内没有日程'
      +(gDom?'（当前已按领域筛选，可切回「全部领域」）':'')+'</div>';
  }else if(gGroup){
    /* ---------- 分组渲染：每组默认「条目多则收起」，绝不静默截断 ---------- */
    gGroups.forEach(function(grp,gi){
      var collapsed=(gOpen[grp.name]===undefined)?(grp.list.length>50):!!gOpen[grp.name];
      var gs=stat(grp.list);
      var capNote=grp.list.length>GPAGE;
      var show=collapsed?[]:grp.list.slice(0,GPAGE);
      body+='<div class="gghead" data-act="gtoggle" data-i="'+gi+'">'
        +'<span class="ggcar">'+(collapsed?'▸':'▾')+'</span>'
        +'<b>'+esc(grp.name)+'</b>'
        +'<span class="ggmeta">'+grp.list.length+' 项 · 完成 '+gs.done+' · 完成率 '+gs.rate+'%'
        +(gs.overdue?' · <i style="color:#A32D2D;font-style:normal">超时 '+gs.overdue+'</i>':'')+'</span>'
        +(collapsed?'<span class="ggfold">已收起，点击展开</span>':'')
        +'</div>';
      if(!collapsed){
        show.forEach(function(t){body+=gRow(t,r,days);});
        if(capNote)body+='<div class="ggnote">本组共 '+grp.list.length+' 项，为控制渲染仅显示前 '+GPAGE
          +' 项 —— 其余 '+(grp.list.length-GPAGE)+' 项未隐藏，请用上方<b>领域筛选</b>或切换<b>不分组分页</b>查看</div>';
      }
    });
  }else{
    /* ---------- 平铺分页：显式翻页，总数始终可见 ---------- */
    var total=list.length,pages=Math.max(1,Math.ceil(total/GPAGE));
    if(gPage<1)gPage=1;
    if(gPage>pages)gPage=pages;
    var from=(gPage-1)*GPAGE,slice=list.slice(from,from+GPAGE);
    slice.forEach(function(t){body+=gRow(t,r,days);});
    if(pages>1){
      foot='<div class="gpager"><button class="btn mini" data-act="gpage" data-n="'+(gPage-1)+'"'
        +(gPage<=1?' disabled':'')+'>上一页</button>'
        +'<span>第 '+gPage+' / '+pages+' 页 · 显示第 '+(from+1)+'–'+(from+slice.length)+' 项，共 '+total+' 项</span>'
        +'<button class="btn mini" data-act="gpage" data-n="'+(gPage+1)+'"'
        +(gPage>=pages?' disabled':'')+'>下一页</button></div>';
    }
  }
  h+=body;
  h+='</div>'+foot+'</div>';
  h+='<div class="ggnote hide" id="garnote"></div>';
  h+='<div class="legend" style="margin:12px 0 0"><span><i class="dot gray"></i>未开始</span><span><i class="dot blue"></i>进行中（按领域着色）</span>'
    +'<span><i class="dot green"></i>已完成</span><span><i class="dot red"></i>已超时</span>'
    +'<span style="color:#888780">竖线＝今天</span>'
    +(gArrows?'<span><i class="darr red"></i>依赖未完成（卡着）</span><span><i class="darr gray"></i>依赖已完成</span>':'')
    +'</div>';
  return h+'</div>';
}
/* ---------- 尺寸变化后重画连线（v2.39） ----------
   横条是百分比布局 + 行高由内容决定，所以窗口一变宽窄，之前量到的像素坐标就全失效了。
   防抖 150ms：拖窗口时不必每帧都把所有横条量一遍。
   只在时间线视图且滚动容器真的存在时才画，其它视图下这是个纯空转。 */
var gRzT=0;
function gOnResize(){
  if(gRzT)clearTimeout(gRzT);
  gRzT=setTimeout(function(){
    gRzT=0;
    try{
      if(ptab!=='gantt')return;
      if(!document.querySelector('#app .gscroll'))return;
      gDrawArrows();
    }catch(e){}
  },150);
}
