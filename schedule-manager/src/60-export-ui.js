/* 「本人」这一档始终代表「当前查看成员」vo()：
   个人入口下它就是当前视角；团队入口下如需看真正的自己，另选「成员 · 我」即可。 */
function selfScopeName(){
  return (vo()===me())?('本人（'+memName(me())+'）'):('当前查看成员（'+memName(vo())+'）');
}
/* 当前个人范围的导出 src：本人走 'me' 档（标签更自然），查看他人时精确到成员 id */
function scopeSrc(){return (vo()===me())?'me':'m:'+vo();}
function srcOptions(){
  var opts=[{id:'me',name:selfScopeName()}];
  S.groups.forEach(function(g){opts.push({id:'g:'+g,name:'小组 · '+g});});
  S.members.forEach(function(mm){if(mm.id!==vo())opts.push({id:'m:'+mm.id,name:'成员 · '+mm.name});});
  opts.push({id:'all',name:'全部成员'});
  return opts;
}
/* 导出是否跟随当前搜索结果（P2-6，v2.37）
   默认**不**跟随 —— 导出原本就被设计成"永远基于完整数据"，那是有理由的：
   顶部搜索框是个临时筛选器，误让导出少一半数据，比多导出一半危险得多。
   所以做成显式选项，而且只在真的有搜索词时才出现（没有搜索词时这个开关毫无意义）。 */
var expQ=false;
function expQOn(){return expQ&&qKeywords().length>0;}
function pickList(dim,unit){
  /* 已指定时间单元时（从「导出本日/本月…」进来），自定义模式也要给出可勾选的范围，
     否则勾选区会显示「暂无可选项」而点不了确认 */
  if(unit){
    var u=String(unit);
    if(dim==='year')return [u.slice(0,4)];
    if(dim==='month')return [u.slice(0,7)];
    if(dim==='week'){
      var m0=mon(pd(u)),wk=[];
      for(var w=0;w<7;w++)wk.push(ds(addD(m0,w)));
      return wk;
    }
    return [u.slice(0,10)];
  }
  /* 默认不受搜索过滤影响：否则在搜索状态下会漏掉可导出的时间单元。
     但用户一旦显式选了「跟随搜索结果」，这里就必须同步收窄 —— 不然会出现
     "勾选框里有 12 月，但 12 月一条都没命中"这种自相矛盾的界面。 */
  var list=(entry==='team')?allTasksRaw():myTasksRaw();
  if(expQOn())list=list.filter(matchQ);
  var set={};
  list.forEach(function(t){set[unitOf(t,dim)]=1;});
  if(dim==='year')set[today().slice(0,4)]=1;
  if(dim==='month')set[today().slice(0,7)]=1;
  return Object.keys(set).sort();
}
function exportDlg(dim,unit,src){
  /* 每次打开都回到「完整数据」：这个开关是临时的，忘了复位会让下一次导出莫名其妙少数据 */
  expQ=false;
  var opts=srcOptions();
  var def=src||(entry==='team'?'all':'me');
  if(src&&!opts.filter(function(o){return o.id===src;})[0])opts.push({id:src,name:'成员 · '+memName(String(src).replace(/^m:/,''))});
  var h='<h3>导出日程</h3><div class="dsub">支持 Markdown 与 Excel，可全量或自定义选择</div><form id="ef">';
  h+='<div class="fld"><label>聚合维度</label><div class="seg" id="dimseg">';
  [['year','按年'],['month','按月'],['day','按日']].forEach(function(o){
    h+='<button type="button" data-act="setdim" data-d="'+o[0]+'" class="'+((dim||'year')===o[0]?'on':'')+'">'+o[1]+'</button>';
  });
  h+='</div><input type="hidden" name="dim" id="dimv" value="'+(dim||'year')+'"></div>';
  h+='<div class="fld"><label>数据范围</label><select name="src">';
  opts.forEach(function(o){
    var dis=(entry==='personal'&&!src&&o.id!=='me')?' disabled':'';
    h+='<option value="'+o.id+'"'+(o.id===def?' selected':'')+dis+'>'+esc(o.name)+'</option>';
  });
  h+='</select></div>';
  /* 「跟随搜索结果」（P2-6）：只在真的有搜索词时才出现这个开关——
     没有搜索词时它无从跟随，摆在那里只会让人以为导出被悄悄筛过。 */
  if(qKeywords().length){
    h+='<div class="fld"><label>搜索结果</label><div class="seg" id="qseg">';
    h+='<button type="button" data-act="setqscope" data-q="all" class="'+(!expQ?'on':'')+'">完整数据（默认）</button>'
      +'<button type="button" data-act="setqscope" data-q="q" class="'+(expQ?'on':'')+'">只导出当前筛选结果</button>';
    h+='</div><input type="hidden" name="qscope" id="qscopev" value="'+(expQ?'q':'all')+'">'
      +'<div style="font-size:11.5px;color:#888780;margin-top:5px">当前搜索词：<b>'+esc(qstr)+'</b>　'
      +'选「只导出当前筛选结果」时只输出命中的条目，并在文件里写明筛选条件，'
      +'方便核对"这份表到底筛了什么"。搜索是<b>跨全部成员</b>的，'
      +'想和页面结果逐条一致就把上面的数据范围选成<b>全部成员</b>。</div></div>';
  }
  h+='<div class="fld"><label>时间范围</label><div class="seg" id="modeseg">';
  h+='<button type="button" data-act="setmode" data-m="all" class="on">全量</button><button type="button" data-act="setmode" data-m="custom">自定义选择</button>';
  h+='</div><input type="hidden" name="mode" id="modev" value="all"></div>';
  h+='<div class="fld" id="pickwrap" style="display:none"><label>勾选要导出的时间单元</label><div class="pick" id="picklist"></div>';
  h+='<div style="margin-top:6px;display:flex;gap:8px"><button type="button" class="btn mini" data-act="pickall">全选</button><button type="button" class="btn mini" data-act="picknone">清空</button></div></div>';
  h+='<div class="fld"><label>导出格式</label><div class="seg" id="fmtseg">';
  h+='<button type="button" data-act="setfmt" data-f="xlsx" class="on">Excel (.xlsx)</button><button type="button" data-act="setfmt" data-f="md" >Markdown (.md)</button><button type="button" data-act="setfmt" data-f="json">数据 JSON（备份 / 恢复）</button>';
  h+='</div><input type="hidden" name="fmt" id="fmtv" value="xlsx">'
    +'<div id="fmtnote" style="font-size:11.5px;color:#888780;margin-top:5px">Excel：一个「概览」表 + 每个时间单元一个明细表，可直接交给领导或用 WPS 打开。</div></div>';
  /* 日历订阅 .ics（P1-④）：与上面三种格式不是同一类东西（那三种给人看，这个给日历软件消费），
     所以单独放一行，不受「聚合维度 / 时间单元」影响 —— 日历里本来就是按日程本身排列的。 */
  h+='<div class="fld"><label>日历订阅（.ics）</label>'
    +'<button type="button" class="btn" data-act="doics" style="flex:0 0 auto">导出日历文件（.ics）</button>'
    +'<div style="font-size:11.5px;color:#888780;margin-top:5px">'
    +'生成的 .ics 双击即可导入<b>系统日历 / Outlook / Google Calendar</b>，也可放到静态目录做订阅链接。'
    +'重复日程按 <code>RRULE</code> 输出<b>单条</b>事件（不展开成几百条），被跳过 / 已单独完成的发生用 <code>EXDATE</code> 排除。'
    +'工具内的提醒只在页面开着时有效，<b>日历提醒不受此限制</b>。</div></div>';
  if(unit)h+='<input type="hidden" name="preset" value="'+esc(unit)+'">';
  h+='<div class="dlg-ops"><button type="button" class="btn" data-act="close">取消</button><button type="button" class="btn primary" data-act="doexport">生成文件</button></div></form>';
  dialog(h);
  renderPick();
}
function renderPick(){
  var wrap=document.getElementById('pickwrap');if(!wrap)return;
  var mode=document.getElementById('modev').value;
  wrap.style.display=mode==='custom'?'':'none';
  if(mode!=='custom')return;
  var dim=document.getElementById('dimv').value;
  var pre=document.querySelector('#ef [name=preset]');
  var units=pickList(dim,pre?pre.value:null);
  if(!units||!units.length){document.getElementById('picklist').innerHTML='<div class="empty">暂无可选项</div>';return;}
  var h='<div class="hd">共 '+units.length+' 个单元</div>';
  units.forEach(function(u){
    h+='<label><input type="checkbox" name="u" value="'+u+'" checked>'+esc(unitLabel(u,dim))+'</label>';
  });
  document.getElementById('picklist').innerHTML=h;
}
function subExportText(t){
  /* 子任务合并成单行（✓=已完成 / ○=未完成，用 ；分隔），既满足「合并到一个字段」，又保证 Excel 与 Markdown 单元格都合法、可往返。
     备注不进该列（与「只合并子任务」的要求一致，备注仅在弹框与行内展开里展示）。 */
  var it=t.items||[],parts=[];
  for(var i=0;i<it.length;i++)parts.push((it[i].done?'✓':'○')+it[i].t);
  return parts.join('；');
}
function gatherRow(t){
  /* 完成时间（P1-①）：真实完成时刻，导出后可回环导入；没有就留空（旧数据本就是推算口径） */
  return [ymd(t.date),domOf(t.domain).n,priLabel(t),t.title,memName(t.owner),ST[tState(t)].n,(t.progress||0)+'%',
    doneAtText(t.doneAt),t.est||0,t.actual||0,ymd(t.due||t.date),goalTitle(t.goal),t.blocked?(t.blockNote||'是'):'',subExportText(t),recurLabel(t)];
}
var EXPORT_HEAD=['计划日期','领域','优先级','日程标题','负责人','状态','完成度','完成时间','预估工时(h)','实际工时(h)','截止日期','所属目标','阻塞原因','子任务','重复'];
function collectExport(dim,units,src){
  /* 导出永远基于完整数据（Raw），避免顶部搜索框意外影响导出内容 */
  var list=allTasksRaw();
  if(src==='me')list=list.filter(function(t){return t.owner===vo();});
  else if(src==='all')list=list.slice();
  else if(src.indexOf('m:')===0)list=list.filter(function(t){return t.owner===src.slice(2);});
  else if(src.indexOf('g:')===0){
    var g=src.slice(2),ids={};
    S.members.forEach(function(mm){if((mm.group||'未分组')===g)ids[mm.id]=1;});
    list=list.filter(function(t){return ids[t.owner];});
  }
  if(expQOn())list=list.filter(matchQ);
  var groups={},order=[];
  list.forEach(function(t){
    var u=unitOf(t,dim);
    if(units&&units.indexOf(u)<0)return;
    if(!groups[u]){groups[u]=[];order.push(u);}
    groups[u].push(t);
  });
  order.sort();
  return order.map(function(u){return {unit:u,tasks:groups[u]};});
}
function srcName(src){
  if(src==='me')return selfScopeName();
  if(src==='all')return '全部成员';
  if(src.indexOf('m:')===0)return '成员 · '+memName(src.slice(2));
  if(src.indexOf('g:')===0)return '小组 · '+src.slice(2);
  return src;
}
