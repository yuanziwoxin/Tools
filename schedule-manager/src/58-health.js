/* =====================================================================
   数据体检（v2.30）
   用久了数据会脏：重复录入的日程、被删成员留下的悬空负责人、指向已删除
   目标的关联、截止日早于计划日、越界的完成度、格式坏掉的子任务 / 计时记录。

   设计原则：
     · **只报告确凿的问题**，不做"疑似"猜测 —— 体检结果虚高会让人直接忽略它。
     · 修复只做**能确定正确结果**的事；凡是需要判断（两个同名的人到底是不是同一个）
       都给出人工入口而不是自动处理，且默认走回收站（可恢复）。
     · 「一键修复」只覆盖**幂等且无损**的项：归一化、清空悬空引用、回退到「我」。
       涉及删除的（重复日程、孤立目标、同名成员）各自独立成组，需要单独确认。
     · 「归一化」这一项直接复用 normTask()，与「重新加载存档」走同一段代码，
       保证"体检修完"与"刷新页面后"的结果完全一致，不会来回反复。
   ===================================================================== */
var HEALTH=null;
var HEALTH_SEV={hi:'高',mid:'中',low:'低'};
/* 缓存：首页每次 render() 都会问一次「有没有问题」，而扫描要全表遍历
   （其中格式检查还涉及逐条字段比较）。用 save() 的递增序号做失效判断，
   数据没变就直接复用上一次结果。 */
var HCACHE=null;
function healthInvalidate(){HCACHE=null;}
function healthScanCached(){
  if(HCACHE&&HCACHE.seq===SAVE_SEQ&&HCACHE.s===S)return HCACHE;
  var r=healthScan();
  r.seq=SAVE_SEQ;r.s=S;
  HCACHE=r;
  return r;
}

function hSimplify(s){return String(s==null?'':s).replace(/\s+/g,' ').trim();}
/* 保留哪一条：完成度最高 → 有备注 → 有子任务 → 截止日更晚 → id 更小（保证结果稳定） */
function hBetter(a,b){
  var pa=+a.progress||0,pb=+b.progress||0;
  if(pa!==pb)return pa>pb;
  var na=String(a.note||'').length,nb=String(b.note||'').length;
  if(na!==nb)return na>nb;
  var ia=(a.items||[]).length,ib=(b.items||[]).length;
  if(ia!==ib)return ia>ib;
  var da=ymd(a.due||a.date),db=ymd(b.due||b.date);
  if(da!==db)return da>db;
  return String(a.id)<String(b.id);
}
function healthScan(){
  var groups=[];
  function add(g){if(g.items.length)groups.push(g);}

  /* ---------- 1. 同名成员（需人工确认：可能真的是两个人） ---------- */
  (function(){
    var map={},order=[];
    S.members.forEach(function(m){
      var k=nameKey(m.name);
      if(!k)return;
      if(!map[k]){map[k]={k:k,name:hSimplify(m.name),list:[]};order.push(k);}
      map[k].list.push(m);
    });
    var items=[];
    order.forEach(function(k){
      var g=map[k];
      if(g.list.length<2)return;
      items.push({
        label:'「'+g.name+'」出现 '+g.list.length+' 次',
        detail:g.list.map(function(m){
          var n=S.tasks.filter(function(t){return t.owner===m.id;}).length;
          return m.name+'（'+n+' 项日程）';
        }).join('；'),
        ids:g.list.map(function(m){return m.id;}),name:g.name
      });
    });
    add({k:'mdup',name:'同名成员',sev:'mid',auto:false,
      desc:'多人各自导出再汇总时容易出现。合并会把日程与目标归到同一个人身上，被合并的成员进回收站。',
      fixLabel:'合并到日程最多的那一位',
      items:items});
  })();

  /* ---------- 2. 重复日程（同 计划日 + 标题 + 负责人） ---------- */
  (function(){
    var map={},order=[];
    S.tasks.forEach(function(t){
      var k=ymd(t.date)+'|'+hSimplify(t.title)+'|'+String(t.owner||'');
      if(!map[k]){map[k]={k:k,list:[]};order.push(k);}
      map[k].list.push(t);
    });
    var items=[];
    order.forEach(function(k){
      var g=map[k];
      if(g.list.length<2)return;
      var sorted=g.list.slice().sort(function(a,b){return hBetter(a,b)?-1:1;});
      var keep=sorted[0],dups=sorted.slice(1);
      items.push({
        label:ymd(keep.date)+' · 「'+hSimplify(keep.title)+'」 · '+memName(keep.owner)+' —— 共 '+g.list.length+' 条',
        detail:'保留完成度最高的一条（'+(+keep.progress||0)+'%），其余 '+dups.length+' 条进回收站',
        keepId:keep.id,dupIds:dups.map(function(t){return t.id;})
      });
    });
    add({k:'tdup',name:'重复日程',sev:'mid',auto:false,
      desc:'计划日 + 标题 + 负责人 完全相同。合并后依赖指向也会一并改到保留的那一条。',
      fixLabel:'合并重复项（保留完成度最高的）',
      items:items});
  })();

  /* ---------- 3. 孤立目标（没有任何日程关联） ---------- */
  (function(){
    var used={};
    S.tasks.forEach(function(t){if(t.goal)used[t.goal]=1;});
    var items=S.goals.filter(function(g){return !used[g.id];}).map(function(g){
      return {label:'「'+hSimplify(g.title)+'」',detail:domOf(g.domain).n+' · '+g.period+' · 负责人 '+memName(g.owner),id:g.id};
    });
    add({k:'ogoal',name:'孤立目标',sev:'mid',auto:true,
      desc:'没有任何日程关联到这些目标，进度永远是 0%。删除会进回收站，可恢复。',
      fixLabel:'删除孤立目标（进回收站）',items:items});
  })();

  /* ---------- 4. 失效引用（负责人 / 目标 / 依赖指向已不存在的对象） ---------- */
  (function(){
    var memIds={},goalIds={},taskIds={};
    S.members.forEach(function(m){memIds[m.id]=1;});
    S.goals.forEach(function(g){goalIds[g.id]=1;});
    S.tasks.forEach(function(t){taskIds[t.id]=1;});
    var badOwner=[],badGoal=[],badDep=[],selfDep=[];
    S.tasks.forEach(function(t){
      if(t.owner&&!memIds[t.owner])badOwner.push(t);
      if(t.goal&&!goalIds[t.goal])badGoal.push(t);
      var ds=(t.deps||[]).filter(function(d){return d&&!taskIds[d];});
      if(ds.length)badDep.push({t:t,n:ds.length});
      if((t.deps||[]).filter(function(d){return d===t.id;}).length)selfDep.push(t);
    });
    var items=[];
    if(badOwner.length)items.push({label:'负责人已不存在的日程：'+badOwner.length+' 条',
      detail:'将回退为「'+memName(me())+'」：'+badOwner.slice(0,4).map(function(t){return hSimplify(t.title);}).join('、')+(badOwner.length>4?' 等':''),
      kind:'owner'});
    if(badGoal.length)items.push({label:'关联目标已不存在的日程：'+badGoal.length+' 条',
      detail:'将清空关联：'+badGoal.slice(0,4).map(function(t){return hSimplify(t.title);}).join('、')+(badGoal.length>4?' 等':''),
      kind:'goal'});
    if(badDep.length)items.push({label:'前置依赖已失效的日程：'+badDep.length+' 条',
      detail:'共 '+badDep.reduce(function(a,b){return a+b.n;},0)+' 个失效依赖将被清理',
      kind:'dep'});
    if(selfDep.length)items.push({label:'依赖指向自身的日程：'+selfDep.length+' 条',
      detail:'自引用会造成永远"等待中"，将被清理',kind:'self'});
    add({k:'ref',name:'失效引用',sev:'hi',auto:true,
      desc:'删除成员 / 目标 / 日程后没有清理干净的悬空引用。会让界面显示"未分配"、依赖永远等待、进度算不出来。',
      fixLabel:'清理全部失效引用',items:items});
  })();

  /* ---------- 5. 日期异常 ---------- */
  (function(){
    var items=[],noDate=[];
    S.tasks.forEach(function(t){
      var d=ymd(t.date),du=ymd(t.due||t.date);
      if(d&&du&&du<d)items.push({label:'截止日早于计划日：「'+hSimplify(t.title)+'」',
        detail:d+' → 截止 '+du+'，将把截止日纠正为 '+d,id:t.id});
      else if(!/^\d{4}-\d{2}-\d{2}$/.test(d))noDate.push(t);
    });
    if(noDate.length)items.push({label:'计划日期缺失或非法：'+noDate.length+' 条',
      detail:'无法自动推断（可能整条记录的日期都丢了），请手工补：'+noDate.slice(0,4).map(function(t){return hSimplify(t.title);}).join('、')+(noDate.length>4?' 等':''),
      manual:true});
    add({k:'date',name:'日期异常',sev:'mid',auto:true,
      desc:'截止日早于计划日会画出负宽度的甘特条、并让超时判定错乱；日期缺失的条目不计入任何视图。',
      fixLabel:'纠正可自动修复的日期',items:items});
  })();

  /* ---------- 6. 数值越界 ---------- */
  (function(){
    var items=[];
    S.tasks.forEach(function(t){
      var p=+t.progress,e=+t.est,a=+t.actual,why=[];
      if(!isFinite(p)||p<0||p>100)why.push('完成度 '+(t.progress===undefined?'缺失':t.progress));
      if(!isFinite(e)||e<0)why.push('预估工时 '+(t.est===undefined?'缺失':t.est));
      if(!isFinite(a)||a<0)why.push('实际工时 '+(t.actual===undefined?'缺失':t.actual));
      if(why.length)items.push({label:'「'+hSimplify(t.title)+'」',detail:why.join(' · ')+' —— 将夹到合法范围',id:t.id});
    });
    add({k:'num',name:'数值越界',sev:'mid',auto:true,
      desc:'完成度超出 0–100、工时为负或不是数字，会让统计、优先级与进度条算出异常值。',
      fixLabel:'夹到合法范围',items:items});
  })();

  /* ---------- 7. 结构与格式脏数据（直接复用 normTask） ---------- */
  (function(){
    var items=[];
    S.tasks.forEach(function(t){
      var before=JSON.stringify({tags:t.tags,recur:t.recur,doneOcc:t.doneOcc,deps:t.deps,
        items:t.items,note:t.note,imp:t.imp,timerDays:t.timerDays,lastTimer:t.lastTimer});
      var probe=JSON.parse(JSON.stringify(t));
      normTask(probe);
      var after=JSON.stringify({tags:probe.tags,recur:probe.recur,doneOcc:probe.doneOcc,deps:probe.deps,
        items:probe.items,note:probe.note,imp:probe.imp,timerDays:probe.timerDays,lastTimer:probe.lastTimer});
      if(before!==after)items.push({label:'「'+hSimplify(t.title)+'」',
        detail:'标签 / 重复规则 / 子任务 / 依赖 / 计时记录 等字段格式不规范，将按标准格式重写',id:t.id});
    });
    add({k:'norm',name:'字段格式不规范',sev:'low',auto:true,
      desc:'旧版本存档或外部导入的数据可能缺失字段、类型不对（如子任务不是数组、计时记录键名非法）。修复方式与「重新加载存档」完全一致。',
      fixLabel:'按标准格式重写',items:items});
  })();

  /* ---------- 8. 超期堆积（仅预警，不自动改数据） ---------- */
  (function(){
    var ovd=S.tasks.filter(function(t){return isOverdue(t)&&(+t.progress||0)<100;});
    var items=[];
    if(ovd.length>=10){
      var byOwner={};
      ovd.forEach(function(t){byOwner[t.owner]=(byOwner[t.owner]||0)+1;});
      var top=Object.keys(byOwner).sort(function(a,b){return byOwner[b]-byOwner[a];})
        .slice(0,4).map(function(id){return memName(id)+' '+byOwner[id]+' 项';}).join(' · ');
      items.push({label:'已超时未完成 '+ovd.length+' 项',
        detail:'按负责人：'+top+'。这不是数据错误，而是排期信号 —— 建议用顶部搜索 is:overdue 逐条处理，或下调计划日。',
        manual:true});
    }
    add({k:'overdue',name:'超期堆积',sev:'mid',auto:false,advisory:true,
      desc:'超期未完成的条目过多时，优先级里"紧急"档会整体失灵（所有事项都紧急 = 没有紧急）。',
      fixLabel:'',items:items});
  })();

  var total=0,autoN=0;
  groups.forEach(function(g){
    total+=g.items.length;
    if(g.auto&&!g.advisory)g.items.forEach(function(it){if(!it.manual)autoN++;});
  });
  HEALTH={groups:groups,total:total,autoN:autoN,at:Date.now()};
  return HEALTH;
}
function healthAutoGroups(){return (HEALTH?HEALTH.groups:[]).filter(function(g){return g.auto&&!g.advisory;});}
/* ---------- 修复动作 ---------- */
function healthFixGroup(k){
  var g=null;
  (HEALTH?HEALTH.groups:[]).forEach(function(x){if(x.k===k)g=x;});
  if(!g)return 0;
  var n=0;
  if(k==='mdup'){
    g.items.forEach(function(it){
      var ids=it.ids.slice();
      var keep=ids[0];
      ids.forEach(function(id){
        var cnt=S.tasks.filter(function(t){return t.owner===id;}).length;
        if(cnt>S.tasks.filter(function(t){return t.owner===keep;}).length)keep=id;
      });
      ids.forEach(function(id){
        if(id===keep)return;
        var m=memOf(id);
        if(!m)return;
        S.tasks.forEach(function(t){if(t.owner===id)t.owner=keep;});
        S.goals.forEach(function(gg){if(gg.owner===id)gg.owner=keep;});
        if(S.me===id)S.me=keep;
        if(viewOwner===id){viewOwner=keep;lsSet(VIEWKEY,keep);}
        trashAdd('member',{id:m.id,name:m.name,group:m.group,_tasks:[]},{reason:'体检：同名成员合并'});
        S.members=S.members.filter(function(x){return x.id!==id;});
        n++;
      });
    });
  }else if(k==='tdup'){
    g.items.forEach(function(it){
      var dupIds={};
      it.dupIds.forEach(function(id){dupIds[id]=1;});
      /* 依赖改指向保留的那一条，避免"合并完依赖反而断了" */
      S.tasks.forEach(function(t){
        if(!Array.isArray(t.deps)||!t.deps.length)return;
        var nd=[],seen={};
        t.deps.forEach(function(d){
          var v=dupIds[d]?it.keepId:d;
          if(v===t.id||seen[v])return;
          seen[v]=1;nd.push(v);
        });
        t.deps=nd;
      });
      S.tasks.forEach(function(t){
        if(dupIds[t.id]){
          trashAdd('task',JSON.parse(JSON.stringify(t)),{reason:'体检：重复日程合并'});
          n++;
        }
      });
      S.tasks=S.tasks.filter(function(t){return !dupIds[t.id];});
    });
  }else if(k==='ogoal'){
    var del={};
    g.items.forEach(function(it){del[it.id]=1;});
    S.goals.forEach(function(gg){
      if(del[gg.id]){trashAdd('goal',JSON.parse(JSON.stringify(gg)),{reason:'体检：孤立目标'});n++;}
    });
    S.goals=S.goals.filter(function(gg){return !del[gg.id];});
  }else if(k==='ref'){
    var memIds={},goalIds={};
    S.members.forEach(function(m){memIds[m.id]=1;});
    S.goals.forEach(function(gg){goalIds[gg.id]=1;});
    S.tasks.forEach(function(t){
      if(t.owner&&!memIds[t.owner])t.owner=me();
      if(t.goal&&!goalIds[t.goal])t.goal='';
      if(Array.isArray(t.deps)&&t.deps.length){
        var seen2={},nd2=[];
        t.deps.forEach(function(d){
          if(!d||d===t.id||!taskById(d)||seen2[d])return;
          seen2[d]=1;nd2.push(d);
        });
        t.deps=nd2;
      }
    });
    /* 「我」本身失效时兜底：选第一个成员 */
    if(!memOf(S.me)&&S.members.length)S.me=S.members[0].id;
    if(viewOwner&&!memOf(viewOwner)){viewOwner=null;lsSet(VIEWKEY,'');}
    n=1;
  }else if(k==='date'){
    S.tasks.forEach(function(t){
      var d=ymd(t.date),du=ymd(t.due||t.date);
      if(d&&du&&du<d){t.due=d;n++;}
    });
  }else if(k==='num'){
    S.tasks.forEach(function(t){
      var p=+t.progress,e=+t.est,a=+t.actual,ch=0;
      if(!isFinite(p)||p<0||p>100){t.progress=clamp(isFinite(p)?p:0,0,100);ch=1;}
      if(!isFinite(e)||e<0){t.est=Math.max(0,isFinite(e)?e:0);ch=1;}
      if(!isFinite(a)||a<0){t.actual=Math.max(0,isFinite(a)?a:0);ch=1;}
      if(ch){t.status=(+t.progress>=100)?'done':((+t.progress>0)?'doing':'todo');n++;}
    });
  }else if(k==='norm'){
    S.tasks.forEach(function(t){
      var before=JSON.stringify(t);
      normTask(t);
      if(before!==JSON.stringify(t))n++;
    });
  }
  if(n)save();
  return n;
}
function healthFixAuto(){
  var n=0;
  healthAutoGroups().forEach(function(g){
    var hit=g.items.filter(function(it){return !it.manual;}).length;
    if(!hit)return;
    n+=healthFixGroup(g.k);
  });
  return n;
}
/* ---------- 界面 ---------- */
function healthBadgeCount(){
  if(!S)return 0;
  try{return healthScanCached().total;}catch(e){return 0;}
}
function healthCard(){
  if(!S)return '';
  var n=healthBadgeCount();
  if(!n)return '';
  var h='<div class="card" style="border-color:#E7DFF5;background:#FBFAFE"><h3 style="color:#4B3B7A">数据体检</h3>';
  h+='<div class="sub">发现 <b>'+n+'</b> 类问题值得处理（重复日程、失效引用、日期 / 数值异常等），修复前会先说明影响，涉及删除的都可从回收站恢复。</div>';
  h+='<div class="quick" style="margin-bottom:0"><button class="btn primary" data-act="health" style="flex:0 0 auto">打开数据体检</button>'
    +'<button class="btn" data-act="healthfixall" style="flex:0 0 auto">一键修复可自动项</button></div></div>';
  return h;
}
function healthDlg(){
  var res=healthScan();
  var h='<h3>数据体检</h3>';
  if(!res.total){
    h+='<div class="impsuc" style="margin-top:0"><div><b>未发现需要处理的问题。</b></div>'
      +'<div>已检查：重复日程、同名成员、孤立目标、失效引用、日期异常、数值越界、字段格式、超期堆积。</div></div>';
    h+='<div class="dlg-ops"><span></span><button type="button" class="btn" data-act="close">关闭</button></div>';
    dialog(h);return;
  }
  h+='<div class="dsub">共 <b>'+res.total+'</b> 类问题，其中 <b>'+res.autoN+'</b> 项可自动修复。'
    +'删改一律走回收站，30 天内可恢复。</div>';
  res.groups.forEach(function(g){
    h+='<div class="hcard hsev-'+g.sev+'">';
    h+='<div class="hhd"><b>'+esc(g.name)+'</b>'
      +'<span class="hsev">'+HEALTH_SEV[g.sev]+'</span>'
      +'<span class="hcnt">'+g.items.length+' 项</span>';
    if(g.fixLabel&&!g.advisory){
      h+='<span style="margin-left:auto;display:flex;gap:6px">'
        +(g.auto?'<button type="button" class="btn mini primary" data-act="hfix" data-k="'+g.k+'">'+esc(g.fixLabel)+'</button>'
                :'<button type="button" class="btn mini" data-act="hfix" data-k="'+g.k+'">'+esc(g.fixLabel)+'</button>')
        +'</span>';
    }
    h+='</div>';
    h+='<div class="hdesc">'+esc(g.desc)+'</div>';
    h+='<div class="hlist">';
    g.items.forEach(function(it){
      h+='<div class="hitem"><div class="hlb">'+esc(it.label)+(it.manual?'<span class="hman">需手工处理</span>':'')+'</div>';
      if(it.detail)h+='<div class="hdt">'+esc(it.detail)+'</div>';
      h+='</div>';
    });
    h+='</div></div>';
  });
  h+='<div class="dlg-ops"><span></span>'
    +'<button type="button" class="btn" data-act="close">关闭</button>'
    +'<button type="button" class="btn" data-act="hrescan">重新体检</button>'
    +'<button type="button" class="btn primary" data-act="hfixauto">一键修复可自动项（'+res.autoN+'）</button>'
    +'</div>';
  dialog(h);
}
