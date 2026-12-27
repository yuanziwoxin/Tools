/* =====================================================================
   全局搜索 + 标签
   —— 搜索是「视图层过滤」而不是「数据层删除」：allTasks / myTasks 会先过一道 filt()，
      导出 / 导入 / 提醒判定等口径仍走 Raw 版本，避免搜索误影响存档与统计。
   —— 关键词按空格切分，全部命中才算匹配（AND）；命中范围含标题、标签、目标、成员、
      领域、阻塞原因与日期串。
   ===================================================================== */
var qstr='';
function qKeywords(){
  return String(qstr||'').toLowerCase().split(/\s+/).filter(function(x){return x;});
}
function setQ(v){
  v=String(v==null?'':v).trim();
  var changed=(v!==qstr);
  qstr=v;
  var box=document.getElementById('q');if(box&&box.value!==v)box.value=v;
  var x=document.getElementById('qx');if(x)x.className='qx'+(qstr?'':' hide');
  if(changed)render();
}
/* 子任务文本（一行拼平，供搜索命中） */
function subText(t){
  var a=(t&&t.items)?t.items:[],s=[];
  for(var i=0;i<a.length;i++)if(a[i]&&a[i].t!=null)s.push(String(a[i].t));
  return s.join(' ');
}
function qHay(t){
  /* 搜索覆盖补齐（P2-7）：备注 note 与子任务 items 以前都不在 haystack 里。
     后果是同一份数据两套结论 —— 「note:接口」能搜到，直接打「接口」却搜不到；
     子任务更是连字段语法都没有。这里一起并入全文。
     版本号里也要带上，否则改了备注缓存不失效，搜出来的还是旧的。 */
  var ver=JSON.stringify([t.title,t.date,t.due,t.goal,t.owner,t.progress,t.tags,t.note,subText(t)]);
  if(t._hayV!==ver){
    var dm=domOf(t.domain);
    t._hay=[t.title,tagsOf(t).join(' '),goalTitle(t.goal),memName(t.owner),dm.n,
      t.blockNote||'',ymd(t.date),ymd(t.due||t.date),ST[tState(t)].n,
      t.note||'',subText(t)].join(' ').toLowerCase();
    t._hayV=ver;
  }
  return t._hay;
}
/* 优先级专用语法（其余关键词仍走全文 AND 匹配）：
     p1 / p2 / p3 / p4                     按档位筛选
     imp:高 / imp:中 / imp:低 / imp:延后    按手填重要度筛选
   之所以用前缀而不是直接搜「高」，是因为「高」会命中大量无关正文。 */
var PRI_Q={p1:'P1',p2:'P2',p3:'P3',p4:'P4'};
var IMP_Q={'高':'high','中':'mid','低':'low','延后':'defer','不做':'defer',
  high:'high',mid:'mid',low:'low',defer:'defer',h:'high',m:'mid',l:'low',d:'defer'};
/* ---------- 搜索语法（P1-4） ----------
   在原有的「空格分隔 AND + p1–p4 + imp:高」之上补三类能力：
     1) 排除：任意条件前加 - 表示「必须不满足」，如 -完成 / -p1 / -dom:生活 / -date:2026-10；
     2) 字段限定：dom: / owner: / tag: / goal: / title: / note: / pri: / date: / due: / is:；
     3) 日期比较：date:>2026-10-01、due:<=2026-11-30、date:2026-10（前缀匹配）。
   —— 日期用字符串比较：YYYY-MM-DD 的字典序恰好等于时间序，因此零依赖也不需要 Date 解析。
   —— 带冒号但前缀不认识时（如正文里的 https://…）整串退回全文匹配，不会把普通正文误判成字段。 */
var FIELD_Q={dom:'dom',domain:'dom',领域:'dom',
  owner:'owner',own:'owner',member:'owner',who:'owner',负责人:'owner',成员:'owner',
  tag:'tag',tags:'tag',标签:'tag',
  goal:'goal',target:'goal',目标:'goal',
  title:'title',标题:'title',note:'note',desc:'note',备注:'note',
  pri:'pri',weight:'pri',优先级:'pri',
  date:'date',日期:'date',due:'due',deadline:'due',截止:'due'};
var DATE_F={date:1,due:1};
function fieldText(t,f){
  /* 领域凭证里存的是领域 id（domOf 返回的对象不带 id），所以这里直接用 t.domain，
     让「dom:工作」按中文名命中、「dom:work」按 id 命中 */
  if(f==='dom'){var d=domOf(t.domain);return String(d.n)+' '+String(t.domain||'');}
  if(f==='owner')return memName(t.owner)+' '+String(t.owner||'');
  if(f==='tag')return tagsOf(t).join(' ');
  if(f==='goal')return goalTitle(t.goal);
  if(f==='date')return ymd(t.date);
  if(f==='due')return ymd(t.due||t.date);
  if(f==='title')return String(t.title||'');
  if(f==='note')return String(t.note||'')+' '+String(t.blockNote||'');
  if(f==='pri')return priLabel(t)+' '+impOf(t)+' '+(IMP[impOf(t)]?IMP[impOf(t)].n:'');
  return '';
}
function matchField(t,f,body){
  body=String(body==null?'':body).trim();
  if(DATE_F[f]){
    var cur=String(fieldText(t,f)||'');
    if(!cur||!body)return false;
    var mm=/^(>=|<=|>|<|=)/.exec(body);
    if(!mm)return cur.indexOf(body)===0;          /* 无运算符 → 前缀匹配 */
    var op=mm[1],v=body.slice(op.length).trim();
    if(!v)return false;
    if(op==='=')return cur===v;
    if(op==='>')return cur>v;
    if(op==='>=')return cur>=v;
    if(op==='<')return cur<v;
    return cur<=v;
  }
  if(!body)return false;
  /* 负责人特殊处理：内部 id 只做全等匹配，不能当子串（否则搜 owner:m1 会连带命中 m10 / m12，
     成员一多必然踩到）；姓名仍支持子串（「owner:张」能命中「张伟」）。 */
  if(f==='owner'){
    if(String(t.owner||'')===body)return true;
    var nm=String(memName(t.owner)||'');
    return nm.toLowerCase().indexOf(body.toLowerCase())>=0;
  }
  return String(fieldText(t,f)||'').toLowerCase().indexOf(body.toLowerCase())>=0;
}
/* 状态筛选 is:xxx —— 这些状态原本就散落在各处靠 UI 手势查看，统一成语法后可组合进任意条件 */
function matchIs(t,w){
  var p=+t.progress||0;
  if(w==='done')return p>=100;
  if(w==='doing')return p>0&&p<100&&!isOverdue(t);
  if(w==='pending')return p===0&&!isOverdue(t);
  if(w==='overdue')return isOverdue(t);
  if(w==='blocked')return !!t.blocked||depBlocked(t);
  if(w==='wait')return depBlocked(t);
  if(w==='dep')return depsOf(t).length>0;
  if(w==='recur')return recurOn(t);
  if(w==='defer')return isDefer(t);
  return false;
}
/* 单个肯定条件的判定入口（不含取反） */
function matchPos(t,k,hay){
  if(PRI_Q[k])return priLabel(t).toLowerCase()===k;
  if(k.indexOf('imp:')===0){var w=k.slice(4);return impOf(t)===(IMP_Q[w]||normImp(w));}
  var ci=k.indexOf(':');
  if(ci>0){
    var f=String(k.slice(0,ci)).toLowerCase(),b=k.slice(ci+1);
    if(f==='is')return matchIs(t,String(b).toLowerCase());
    if(FIELD_Q[f])return matchField(t,FIELD_Q[f],b);
    /* 前缀不认识 → 整串退回全文匹配 */
  }
  return hay.indexOf(k)>=0;
}
function matchTerm(t,k,hay){
  if(k.charAt(0)==='-'){
    var body=k.slice(1);
    if(!body)return true;                          /* 单独的「-」不构成条件 */
    return !matchPos(t,body,hay);
  }
  return matchPos(t,k,hay);
}
function matchQ(t){
  var ks=qKeywords();
  if(!ks.length)return true;
  var hay=qHay(t);
  for(var i=0;i<ks.length;i++)if(!matchTerm(t,ks[i],hay))return false;
  return true;
}
function filt(list){
  if(!qKeywords().length)return list;
  var out=[];
  for(var i=0;i<list.length;i++)if(matchQ(list[i]))out.push(list[i]);
  return out;
}
function qCount(list){
  if(!qKeywords().length)return 0;
  var n=0;for(var i=0;i<list.length;i++)if(matchQ(list[i]))n++;
  return n;
}
/* ---------- 已保存的搜索（P1-4） ----------
   存 localStorage 的独立键，不进业务数据 S：这是个人使用习惯，
   不该被「导出 / 导入 / 备份快照 / 数据 JSON」带着走，也不该污染团队数据合并。 */
var QSAVEKEY='sched-mgr-qsaves';
var QSAVE_MAX=30;
function qSaves(){
  try{
    var arr=JSON.parse(lsGet(QSAVEKEY)||'[]');
    if(!Array.isArray(arr))return [];
    return arr.filter(function(x){return x&&typeof x.q==='string'&&x.q;})
      .map(function(x){return {id:String(x.id||uid()),name:String(x.name||'').trim()||String(x.q).slice(0,16),q:String(x.q)};});
  }catch(e){return [];}
}
function qSavesWrite(arr){try{lsSet(QSAVEKEY,JSON.stringify(arr.slice(0,QSAVE_MAX)));}catch(e){}return arr;}
function qSaveAdd(name,q){
  q=String(q==null?'':q).trim();
  if(!q)return null;
  var arr=qSaves(),i;
  for(i=0;i<arr.length;i++)if(arr[i].q===q)return arr[i];      /* 同一套条件不重复存 */
  var nm=String(name==null?'':name).replace(/\s+/g,' ').trim().slice(0,20)||q.slice(0,16);
  var it={id:uid(),name:nm,q:q};
  arr.push(it);
  if(arr.length>QSAVE_MAX)arr=arr.slice(arr.length-QSAVE_MAX);  /* 超限丢最早的 */
  qSavesWrite(arr);
  return it;
}
function qSaveDel(id){qSavesWrite(qSaves().filter(function(x){return x.id!==id;}));}
function qSaveDlg(){
  var h='<h3>保存当前搜索</h3><div class="dsub">保存后在搜索结果页点一下就能复用这套条件</div><form id="f" novalidate>';
  h+='<div class="fld"><label>名称（≤20 字，留空则用搜索词本身）</label><input type="text" name="name" maxlength="20" value="'+esc(String(qstr||'').slice(0,20))+'" placeholder="如：本月待跟进"></div>';
  h+='<div class="fld"><label>搜索条件（不可改）</label><input type="text" name="q" value="'+esc(qstr)+'" readonly></div>';
  h+='<div class="dlg-ops"><span></span><span style="display:flex;gap:8px">';
  h+='<button type="button" class="btn" data-act="close">取消</button><button type="button" class="btn primary" data-act="doqsave">保存</button></span></div></form>';
  dialog(h);
}
function qSyntaxHtml(){
  return '<div class="note" style="margin:10px 0 0"><b>搜索语法</b>'
    +' · 空格分隔多个条件（AND）'
    +' · 前缀 <b>-</b> 排除：<b>-完成</b>、<b>-p1</b>、<b>-dom:生活</b>'
    +' · 字段：<b>dom:</b> 领域（也认 <b>领域:</b>）/ <b>owner:</b> 负责人 / <b>tag:</b> 标签 / <b>goal:</b> 目标 / <b>title:</b> / <b>note:</b> / <b>pri:</b> 档位（也认中文前缀）'
    +' · 日期比较：<b>date:&gt;2026-10-01</b>、<b>due:&lt;=2026-11-30</b>、<b>date:2026-10</b>（前缀）'
    +' · 状态：<b>is:done / doing / pending / overdue / blocked / wait / recur / defer / dep</b>'
    +' · 优先级：<b>p1</b>–<b>p4</b>、<b>imp:高</b></div>';
}
function qSavePanelHtml(){
  var arr=qSaves();
  var h='<div class="card"><div class="hdrow"><h3>已保存的搜索</h3><div class="grow"></div>';
  if(qKeywords().length)h+='<button class="btn mini" data-act="qsave">保存当前搜索</button>';
  h+='</div>';
  if(!arr.length){
    h+='<div class="empty">还没有保存过。搜到好用的条件后点「保存当前搜索」，下次一键复用。</div>';
  }else{
    h+='<div class="note" style="margin:0 0 10px">点名称一键填入，<b>×</b> 删除；存在本机，不随数据导出。</div>';
    h+='<div class="qsaves">';
    arr.forEach(function(x){
      h+='<span class="qsv'+(x.q===qstr?' on':'')+'">';
      h+='<button class="qsn" data-act="quse" data-v="'+esc(x.q)+'" title="'+esc(x.q)+'">'+esc(x.name)+'</button>';
      h+='<button class="qsd" data-act="qsdel" data-id="'+x.id+'" title="删除这条保存">×</button></span>';
    });
    h+='</div>';
  }
  h+=qSyntaxHtml();
  h+='</div>';
  return h;
}
/* ---------- 标签 ---------- */
function tagsOf(t){return Array.isArray(t.tags)?t.tags:normTags(t.tags);}
function tagHtml(t){
  var tg=tagsOf(t);
  if(!tg.length)return '';
  var h='<span class="tgw">';
  for(var i=0;i<tg.length;i++){
    h+='<span class="tgchip" data-act="qtag" data-v="'+esc(tg[i])+'" title="筛选标签：'+esc(tg[i])+'">#'+esc(tg[i])+'</span>';
  }
  return h+'</span>';
}
