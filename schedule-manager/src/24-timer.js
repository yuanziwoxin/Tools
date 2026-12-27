/* =====================================================================
   轻量计时器（v2.30）
   目标：把「今天这条实际花了多久」从"事后凭记忆填数字"变成"按一下就自动累计"。

   设计取舍：
     · 运行态（正在给谁计时、从何时开始）存**独立键** TIMERKEY，不进业务数据 S。
       否则每次开始 / 停止都会改动业务快照，污染自动备份与导出内容。
     · 累计结果写回业务数据：任务的 actual（小时）+ timerDays（按天的小时数）。
       按天存而不是逐条存会话，是因为"整份数据"要受 localStorage 约 5MB 的限制，
       逐条存会长得很快；而周报 / 统计需要的正是"某天投入了多少"。
     · 会话时长按**墙钟**计算（基于 startedAt 时间戳），因此刷新页面、
       切走标签页后回来，走时都连续；单次会话上限 24 小时，
       避免忘关或系统时钟跳变算出天文数字。
   ===================================================================== */
var TMTICK=null;

function tmState(){
  try{
    var raw=lsGet(TIMERKEY);
    if(!raw)return null;
    var o=JSON.parse(raw);
    if(!o||!o.taskId||!isFinite(+o.startedAt))return null;
    return {taskId:String(o.taskId),startedAt:+o.startedAt};
  }catch(e){return null;}
}
function tmSave(st){lsSet(TIMERKEY,st?JSON.stringify({taskId:st.taskId,startedAt:st.startedAt}):'');}
function tmRunning(){return !!tmState();}
function tmElapsedMs(){
  var st=tmState();if(!st)return 0;
  var ms=Date.now()-st.startedAt;
  return ms>0?ms:0;
}
function tmFmt(ms){
  if(!ms||ms<0)ms=0;
  var s=Math.floor(ms/1000),h=Math.floor(s/3600),m=Math.floor((s%3600)/60);
  if(h)return h+' 小时 '+m+' 分';
  if(m)return m+' 分 '+(s%60)+' 秒';
  return (s%60)+' 秒';
}
/* 徽标用的紧凑格式：有小时显示 h:mm，否则 m:ss */
function tmFmtShort(ms){
  if(!ms||ms<0)ms=0;
  var s=Math.floor(ms/1000),h=Math.floor(s/3600),m=Math.floor((s%3600)/60);
  return h?(h+':'+pad2(m)):(m+':'+pad2(s%60));
}
/* 会话时长换算成小时：取整到 0.01，单次上限 24h */
function tmHours(ms){
  var h=(ms||0)/3600000;
  if(!isFinite(h)||h<=0)return 0;
  if(h>24)h=24;
  return Math.round(h*100)/100;
}
function tmStart(id){
  var t=taskById(id);
  if(!t){toast('未找到该日程');return false;}
  var st=tmState();
  if(st){
    if(st.taskId===id)return true;
    var other=taskById(st.taskId);
    toast('正在给「'+(other?other.title:'其他日程')+'」计时，请先停止');
    return false;
  }
  tmSave({taskId:id,startedAt:Date.now()});
  tmSync();render();
  toast('开始计时：'+t.title);
  return true;
}
/* 停止并把本次时长记入工时。silent=true 用于「换一条继续计时」等内部调用 */
function tmStop(silent){
  var st=tmState();if(!st)return null;
  var ms=tmElapsedMs(),h=tmHours(ms),endedAt=Date.now();
  var t=taskById(st.taskId);
  tmSave(null);
  if(!t){
    if(!silent)toast('该日程已被删除，本次计时已丢弃（未记入任何日程）');
    tmSync();render();return null;
  }
  var day=ds(new Date(st.startedAt));
  t.timerDays=normTimerDays(t.timerDays);
  t.timerDays[day]=Math.round(((+t.timerDays[day]||0)+h)*100)/100;
  t.actual=Math.round(((+t.actual||0)+h)*100)/100;
  t.lastTimer={s:st.startedAt,e:endedAt};
  save();tmSync();render();
  if(!silent)toast('已记入「'+t.title+'」：本次 '+h+' 小时 · 累计实际 '+t.actual+' 小时');
  return {taskId:t.id,hours:h,ms:ms};
}
function tmDiscard(){
  var st=tmState();if(!st)return;
  var t=taskById(st.taskId);
  tmSave(null);tmSync();render();
  toast('已放弃本次计时，未记入工时'+(t?'（'+t.title+'）':''));
}
/* 相关任务集合（计时面板的候选）：本人名下、未完成、未延后的「非重复」日程。
   重复日程不参与计时——工时会被记到锚点上，而锚点代表整条系列，语义不清。
   用 recurOn() 而不是直接读 t.recur.f：演示数据（seed）不经 normTask，
   t.recur 可能不存在，直接取属性会抛错。 */
function tmCandidates(){
  var list=myTasksRaw().filter(function(t){
    return (+t.progress||0)<100&&!isDefer(t)&&!recurOn(t);
  });
  list.sort(function(a,b){
    var sa=ymd(a.date),sb=ymd(b.date);
    if(sa!==sb)return sa<sb?-1:1;
    return String(a.title)<String(b.title)?-1:1;
  });
  return list;
}
function tmDayList(t){
  var td=normTimerDays(t.timerDays),out=[];
  for(var k in td)out.push({d:k,h:td[k]});
  out.sort(function(a,b){return a.d<b.d?1:-1;});
  return out;
}
/* 本周（周一为首日）计时投入合计 */
function tmWeekTotal(list){
  var m=mon(new Date()),days=[],h=0;
  for(var i=0;i<7;i++)days.push(ds(addD(m,i)));
  (list||allTasksRaw()).forEach(function(t){
    var td=normTimerDays(t.timerDays);
    for(var k in td)if(days.indexOf(k)>=0)h+=td[k];
  });
  return Math.round(h*100)/100;
}
/* 顶栏徽标：只改两个 DOM 节点，不触发整页 render（每秒钟跑一次必须足够便宜） */
function tmSync(){
  var b=document.getElementById('tmbadge'),btn=document.getElementById('tmbtn');
  var st=tmState();
  /* 面板开着时同步刷新大号走时（若面板未渲染则自然跳过） */
  var ck=document.getElementById('tmclock');
  if(ck&&st)ck.textContent=tmFmt(tmElapsedMs());
  if(!b||!btn)return;
  if(st){
    var t=taskById(st.taskId);
    b.textContent=tmFmtShort(tmElapsedMs());
    b.className='tmbadge';
    btn.className='btn bell on';
    btn.title='正在计时：'+(t?t.title:'（日程已删除，停止时会自动丢弃）')+' · 点击打开计时面板';
  }else{
    b.textContent='';
    b.className='tmbadge hide';
    btn.className='btn bell';
    btn.title='开始 / 停止计时：本次时长会自动累加到该日程的「实际工时」';
  }
}
function tmTick(){if(tmRunning())tmSync();}
function tmStartTick(){if(TMTICK)return;TMTICK=setInterval(tmTick,1000);}

/* ---------- 计时面板 ---------- */
var tmQ='';
function tmCandHtml(){
  var kw=tmQ.trim().toLowerCase();
  var list=tmCandidates().filter(function(t){
    if(!kw)return true;
    return (String(t.title)+' '+tagsOf(t).join(' ')+' '+domOf(t.domain).n).toLowerCase().indexOf(kw)>=0;
  });
  var st=tmState();
  if(!list.length)return '<div class="empty" style="padding:10px 0">没有匹配的未完成日程</div>';
  var shown=list.slice(0,50),h='';
  shown.forEach(function(t){
    var running=(st&&st.taskId===t.id);
    h+='<div class="tmrow'+(running?' on':'')+'">'
      +'<div style="flex:1;min-width:0">'
      +'<div class="tmt">'+esc(t.title)+'</div>'
      +'<div class="tmm">'+esc(domOf(t.domain).n)+' · '+ymd(t.date)+' · 进度 '+(+t.progress||0)+'% · 实际 '+((+t.actual||0))+'h</div>'
      +'</div>'
      +'<button type="button" class="btn mini '+(running?'':'primary')+'" data-act="tmstart" data-id="'+t.id+'">'
      +(running?'重新开始':'开始计时')+'</button>'
      +'</div>';
  });
  if(list.length>50)h+='<div class="tmnote">共 '+list.length+' 条候选，仅显示前 50 条 —— 用上方输入框缩小范围</div>';
  return h;
}
function tmRefreshCands(){
  var el=document.getElementById('tmcands');
  if(el)el.innerHTML=tmCandHtml();
}
function timerDlg(){
  dlgKind='timer';
  var st=tmState(),t=st?taskById(st.taskId):null;
  var h='<h3>工时计时</h3>';
  h+='<div class="sub">按一下开始，停止时本次时长会自动累加到该日程的「实际工时」，并按天记入计时记录</div>';

  if(st){
    h+='<div class="tmrun">';
    h+='<div class="tmrunh">'+tickDot()+'<b>正在计时</b><span>开始于 '+new Date(st.startedAt).toLocaleString('zh-CN')+'</span></div>';
    h+='<div class="tmrunt">'+(t?esc(t.title):'（该日程已被删除）')+'</div>';
    h+='<div class="tmclock" id="tmclock">'+tmFmt(tmElapsedMs())+'</div>';
    h+='<div style="display:flex;gap:8px;margin-top:10px">'
      +'<button type="button" class="btn primary" data-act="tmstop">停止并记入工时</button>'
      +'<button type="button" class="btn danger" data-act="tmdiscard">放弃本次</button>'
      +'</div></div>';
  }else{
    h+='<div class="fld"><label>选择要计时的日程（本人名下未完成的日程）</label>'
      +'<input type="text" id="tmsrch" placeholder="输入标题 / 标签 / 领域筛选" value="'+esc(tmQ)+'" autocomplete="off"></div>';
    h+='<div id="tmcands" class="tmlist">'+tmCandHtml()+'</div>';
  }

  h+='<div class="tmstat"><span>本周计时投入</span><b>'+tmWeekTotal()+' 小时</b>'
    +'<span style="margin-left:14px">已记录计时的日程</span><b>'+allTasksRaw().filter(function(x){return Object.keys(normTimerDays(x.timerDays)).length;}).length+' 条</b></div>';
  h+='<div class="tmnote">说明：计时按开始 / 停止的墙钟时间计算，刷新页面或切走标签页后回来都会连续累计；单次会话上限 24 小时。'
    +'计时记录不写入业务快照以外的位置，会随「导出数据 JSON」一并保存。</div>';
  h+='<div class="dlg-ops"><span></span><button type="button" class="btn" data-act="close">关闭</button></div>';
  dialog(h);
}
function tickDot(){return '<i class="tmdot"></i>';}
