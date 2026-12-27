/* =====================================================================
   依赖与阻塞链
   deps = 前置依赖（本日程要等这些日程完成后才能推进）。由此派生两种可视化：
     · 等待标记：有未完成的依赖 → 自动「等待中」，依赖全部完成后自动解除；
     · 阻塞链视图：我在等谁 / 谁在等我 / 循环依赖检测。
   手工勾选的「阻塞」标记与本模块互不覆盖，二者并列显示。
   ===================================================================== */
function waitTag(t){
  var p=depPending(t);
  if(!p.length)return '';
  return '<span class="wait" title="等待前置：'+esc(p.map(function(x){return x.title;}).join('、'))+'">等待 '+p.length+' 项</span>';
}
function depGraph(){
  var g={};
  S.tasks.forEach(function(t){
    g[t.id]=(t.deps||[]).filter(function(id){return id!==t.id&&!!taskById(id);});
  });
  return g;
}
function findCycles(){
  var g=depGraph(),color={},res={},out=[];
  function dfs(u,path){
    color[u]=1;path.push(u);
    var ns=g[u]||[];
    for(var i=0;i<ns.length;i++){
      var v=ns[i];
      if(color[v]===1){
        var idx=path.indexOf(v);
        if(idx>=0){
          var cyc=path.slice(idx);
          var key=cyc.slice().sort().join('>');
          if(!res[key]){res[key]=1;out.push(cyc.concat([v]));}
        }
      }else if(color[v]===undefined)dfs(v,path);
    }
    color[u]=2;path.pop();
  }
  var keys=Object.keys(g);
  for(var i=0;i<keys.length;i++)if(color[keys[i]]===undefined)dfs(keys[i],[]);
  return out;
}
function depRow(d){
  var st=ST[tState(d)],p=+d.progress||0;
  return '<div class="chdep"><span class="charrow">↳</span>'
    +'<span class="ttl" data-act="edit" data-id="'+d.id+'"'+tip(d.title)+'>'+esc(d.title)+'</span>'
    +'<span class="st '+st.c+'">'+st.n+'</span>'
    +'<span class="owner">'+esc(memName(d.owner))+'</span>'
    +'<span class="bar"><i style="width:'+clamp(p,0,100)+'%"></i></span><span class="hours">'+p+'%</span>'
    +'<span class="hours">截止 '+esc(ymd(d.due||d.date))+'</span>'
    +'<span class="ops"><button class="btn mini" data-act="edit" data-id="'+d.id+'">处理</button></span></div>';
}
function chainRow(t,pending){
  var st=ST[tState(t)],p=+t.progress||0;
  var h='<div class="chrow"><span class="st '+st.c+'">'+st.n+'</span>';
  h+='<span class="ttl" data-act="edit" data-id="'+t.id+'"'+tip(t.title)+'>'+esc(t.title)+'</span>';
  h+='<span class="wait">等待 '+pending.length+' 项</span>';
  h+='<span class="hours">'+p+'%</span>';
  h+='<span class="hours">截止 '+esc(ymd(t.due||t.date))+'</span>';
  h+='<span class="ops"><button class="btn mini" data-act="edit" data-id="'+t.id+'">编辑</button></span></div>';
  pending.forEach(function(d){h+=depRow(d);});
  return h;
}
function chainCard(title,sub,list,cls){
  var h='<div class="chcard'+(list.length?(cls?' '+cls:''):'')+'">';
  h+='<div class="hdrow" style="margin-bottom:4px"><h3 style="font-size:15px">'+esc(title)+'</h3><div class="grow"></div>'
    +'<span style="font-size:12px;color:#888780">'+list.length+' 项</span></div>';
  h+='<div class="sub" style="margin:2px 0 8px">'+esc(sub)+'</div>';
  if(!list.length)h+='<div class="empty">暂无</div>';
  list.forEach(function(t){h+=chainRow(t,depPending(t));});
  return h+'</div>';
}
/* ---------- 日程编辑里的「前置依赖」多选 ---------- */
function depSelectHtml(x){
  var sel=depsOf(x);
  var cands=S.tasks.filter(function(t){return !x.id||t.id!==x.id;});
  cands.sort(function(a,b){return ymd(a.date)<ymd(b.date)?1:-1;});
  if(!cands.length)return '<div class="empty">还没有可作为依赖的日程</div>';
  var more=cands.length>200;
  cands=cands.slice(0,200);
  var h='<select name="deps" multiple size="5" style="height:auto;min-height:98px">';
  cands.forEach(function(t){
    h+='<option value="'+t.id+'"'+(sel.indexOf(t.id)>=0?' selected':'')+'>'
      +esc(ymd(t.date)+' · '+t.title+' · '+memName(t.owner))+'</option>';
  });
  h+='</select>';
  h+='<div style="font-size:11.5px;color:#888780;margin-top:4px">按日期倒序共 '+cands.length+' 项可选'
    +(more?'（仅显示最近 200 项）':'')+'；依赖全部完成后「等待中」标记自动解除。</div>';
  return h;
}
function vChain(){
  var others=[],mine=[];
  /* 「我」= 当前查看成员：切换到别的成员后，这里也按该成员的口径分「他在等谁 / 谁在等他」 */
  var cur=vo(),selfLab=(cur===me()?'我':memName(cur));
  var all=S.tasks;
  all.forEach(function(t){
    var p=depPending(t);
    if(!p.length)return;
    if(t.owner===cur)mine.push(t);
    else{
      var hit=false;
      p.forEach(function(d){if(d.owner===cur)hit=true;});
      if(hit)others.push(t);
    }
  });
  var cyc=findCycles();
  var h='<div class="hdrow"><h3>阻塞链</h3><div class="grow"></div>'
    +'<button class="btn mini" data-act="export" data-dim="month">导出受影响范围</button></div>';
  h+='<div class="metrics">'
    +'<div class="metric"><div class="lb">'+esc(selfLab)+'在等待</div><div class="vl">'+mine.length+'<small> 项</small></div></div>'
    +'<div class="metric"><div class="lb">别人在等'+esc(selfLab)+'</div><div class="vl" style="color:#A32D2D">'+others.length+'<small> 项</small></div></div>'
    +'<div class="metric"><div class="lb">循环依赖</div><div class="vl" style="color:#A32D2D">'+cyc.length+'<small> 处</small></div></div>'
    +'<div class="metric"><div class="lb">手工阻塞标记</div><div class="vl">'+all.filter(function(t){return t.blocked;}).length+'<small> 项</small></div></div>'
    +'</div>';
  h+='<div class="note">「等待中」由<b>前置依赖</b>自动推导：在日程编辑里勾选「前置依赖」，'
    +'只要其中任意一项未完成，本日程就自动标记为等待中并进入下方清单；前置全部完成后自动解除。'
    +'这与手工勾选的「阻塞」互不覆盖，可同时使用。</div>';
  h+=chainCard(selfLab+'在等待的日程','这些日程被未完成的前置事项卡住，按下列顺序推进即可解锁',mine,'warn');
  h+=chainCard('别人在等'+selfLab,'下列他人的日程等待 '+selfLab+' 名下未完成的事项，是团队瓶颈',others,'warn');
  if(cyc.length){
    var ch='<div class="chcard warn"><div class="hdrow" style="margin-bottom:4px"><h3 style="font-size:15px">循环依赖</h3>'
      +'<div class="grow"></div><span style="font-size:12px;color:#888780">'+cyc.length+' 处</span></div>';
    ch+='<div class="sub" style="margin:2px 0 8px">下列依赖首尾相接形成闭环，会导致永远无法满足前置条件，建议解除其中一条</div>';
    cyc.forEach(function(c){
      var ids=c,parts=[];
      for(var i=0;i<ids.length;i++){
        var t=taskById(ids[i]);
        if(t)parts.push('<span class="ttl" style="flex:0 0 auto" data-act="edit" data-id="'+t.id+'">'+esc(t.title)+'</span>');
        else parts.push('<span class="hours">（已删除）</span>');
        if(i<ids.length-1)parts.push('<span class="charrow">→</span>');
      }
      ch+='<div class="chrow">'+parts.join('')+'</div>';
    });
    h+=ch+'</div>';
  }
  return h;
}
