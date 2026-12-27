/* ---------- 弹框的无障碍基础（P2-10） ----------
   三件事，缺一件键盘用户就走不完主流程：
     1) role=dialog + aria-modal：让读屏软件知道"现在是一个模态"；
     2) 打开时把焦点移进弹框、关闭时还回原处：否则焦点还留在页面上被遮住的元素里，
        Tab 半天走不进弹框，关掉后又不知道回到哪；
     3) Tab 在弹框内循环（焦点陷阱）：不让焦点跑回被遮住的底层页面。 */
var A11Y_LAST=null;
function a11yHidden(el){
  if(!el||el.nodeType!==1)return true;
  if(el.getAttribute('aria-hidden')==='true')return true;
  /* 不用 offsetParent / getClientRects 判可见：jsdom 没有布局，它们恒为 null / 空，
     照那样过滤会把所有元素都判成隐藏，焦点陷阱在无头测试里就永远测不出来。
     改为遍历祖先看显式的 display:none 与 .hide —— 这个判据在两种环境里都成立。 */
  var p=el;
  while(p&&p.nodeType===1){
    var st=String(p.getAttribute('style')||'').replace(/\s+/g,'');
    if(st.indexOf('display:none')>=0)return true;
    var cn=String(p.className||'').split(/\s+/);
    if(cn.indexOf('hide')>=0)return true;
    p=p.parentElement;
  }
  return false;
}
function a11yFocusables(root){
  var ns=root.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])');
  var out=[];
  for(var i=0;i<ns.length;i++){
    var el=ns[i];
    if(el.disabled)continue;
    if(el.type==='hidden')continue;
    if(a11yHidden(el))continue;
    out.push(el);
  }
  return out;
}
function a11yDlgOpen(m){
  A11Y_LAST=document.activeElement;
  var h3=m.querySelector('.dlg h3');
  if(h3&&!h3.id)h3.id='dlgtitle';
  /* 优先落在第一个可输入控件（多数弹框的第一个字段就是最常用的那个），
     没有再退回关闭按钮，最差落到弹框容器本身（给它 tabindex 才能接收焦点） */
  var box=m.querySelector('.dlg');
  var f=m.querySelector('.dlg input:not([type=hidden]),.dlg select,.dlg textarea');
  var el=f||m.querySelector('.dlg .dlg-ops button')||m.querySelector('.dlg [data-act="close"]');
  if(!el&&box){box.setAttribute('tabindex','-1');el=box;}
  if(el&&el.focus)try{el.focus();}catch(e){}
}
function a11yDlgClose(){
  var t=A11Y_LAST;A11Y_LAST=null;
  if(t&&t.focus&&document.body&&document.body.contains(t)){try{t.focus();}catch(e){}}
}
function a11yDlgOpened(){
  var m=document.getElementById('mask');
  return !!(m&&m.className.indexOf('hide')<0);
}
/* Tab 焦点陷阱：弹框打开时把焦点圈在弹框内 */
function a11yTab(e){
  var m=document.getElementById('mask');
  if(!m||m.className.indexOf('hide')>=0)return false;
  var f=a11yFocusables(m);
  if(!f.length)return false;
  var first=f[0],last=f[f.length-1],cur=document.activeElement;
  if(e.shiftKey){
    if(cur===first||!m.contains(cur)){last.focus();e.preventDefault();return true;}
  }else{
    if(cur===last||!m.contains(cur)){first.focus();e.preventDefault();return true;}
  }
  return false;
}
function dialog(html,cls){var m=document.getElementById('mask');
  /* 右上角统一注入「×」关闭按钮：点击走已有的 data-act="close" → close()，所有弹框类型自动获得 */
  m.innerHTML='<div class="dlg'+(cls?' '+cls:'')+'" role="dialog" aria-modal="true" aria-labelledby="dlgtitle">'
    +'<button type="button" class="xclose" data-act="close" aria-label="关闭弹窗（Esc）" title="关闭（Esc）">×</button>'+html+'</div>';
  m.classList.remove('hide');
  a11yDlgOpen(m);}
function close(){tipHide();a11yDlgClose();var _m=document.getElementById('mask');_m.classList.add('hide');_m.innerHTML='';_m.removeAttribute('aria-hidden');editId=null;dlgKind=null;}
/* 弹框内编辑的「子任务」工作副本：打开日程弹框时从原数据拷贝进来，保存时写回。
   单独放在全局是因为子任务的增删改只在弹框内发生，不必为每个子任务重建整段表单。 */
var dlgItems=[];
/* 本弹框内用户是否**亲手拨过**「按子任务自动计算完成度」开关（v2.38）：
   null = 没拨过，勾选态跟着"有没有子任务"推导；true / false = 用户的选择，不再自动变。 */
var dlgAutoPUser=null;
function dlgAutoPSet(v){dlgAutoPUser=!!v;}
/* 重复日程例外的「编辑作用域」（P1-②）：
   dlgOcc = 当前编辑的是哪一次发生（键始终是**原本的发生日期**，改期后也不变）；为空表示在编辑整条系列。
   dlgScope = 'once' 只改这一次 / 'series' 改整个系列。
   从实例进来时默认 once —— 原来默认改整条系列，那其实是一条会毁掉系列的危险默认值：
   用户只想把这一次挪一天，结果整条系列的规律被改掉。 */
var dlgOcc='',dlgScope='series';
function subListHtml(arr){
  if(!arr||!arr.length)return '<div class="empty" style="padding:8px 0">暂无子任务</div>';
  var h='';
  for(var i=0;i<arr.length;i++){
    h+='<div class="subitem"><button type="button" class="ck'+(arr[i].done?' on':'')+'" data-act="subtoggle" data-i="'+i+'"'
      +' aria-pressed="'+(arr[i].done?'true':'false')+'" aria-label="子任务「'+esc(arr[i].t)+'」'+(arr[i].done?'已完成，点一下改未完成':'未完成，点一下改已完成')+'">'+(arr[i].done?'✓':'')+'</button>';
    h+='<span class="tx'+(arr[i].done?' done':'')+'">'+esc(arr[i].t)+'</span>';
    h+='<button type="button" class="subdel" data-act="subdel" data-i="'+i+'" title="删除该子任务">×</button></div>';
  }
  return h;
}
function refreshSublist(){var el=document.getElementById('sublist');if(el)el.innerHTML=subListHtml(dlgItems);
  var ct=document.getElementById('subcnt');if(ct)ct.textContent=dlgItems.length+'/20';refreshAutoP();}
/* 子任务参与完成度（P1-③）：勾掉子项后**立刻**把滑杆和百分比刷成算出来的值。
   否则用户勾完 3/3 抬头还看见 60%，第一反应一定是"这开关没生效"。 */
function refreshAutoP(){
  var cb=document.getElementById('autop'),rg=document.getElementById('prg');
  var pv=document.getElementById('pv'),hint=document.getElementById('autohint');
  if(!rg)return;
  /* 用户没亲手拨过时，勾选态跟着"有没有子任务"推导：在弹框里刚添加第一个子任务
     就该自动联动，否则用户勾完子任务还得回头找这个开关（这正是默认值的意义）。
     用户拨过之后必须把值写回勾选框 —— 少了这一步，关掉开关后它会一直保持勾着。 */
  if(cb)cb.checked=(dlgAutoPUser===null)?(dlgItems.length>0):!!dlgAutoPUser;
  var on=!!(cb&&cb.checked);
  var sp=subProgress({items:dlgItems});
  if(on&&sp!=null){
    rg.value=sp;rg.disabled=true;if(pv)pv.textContent=sp;
    if(hint)hint.textContent='当前 '+sp+'%（滑杆已锁定）';
  }else{
    rg.disabled=false;
    if(pv)pv.textContent=rg.value;
    /* 开着的没有子任务时必须说清楚：否则用户以为勾了开关就会自动算 */
    if(hint)hint.textContent=(on?'（还没有子任务，先添加子项）':'');
  }
}

function taskDlg(id,preDate,preOwner){
  var x=null;
  /* 重复日程挑出来的「发生实例」id 形如 锚点@日期：编辑必须回落到锚点，
     否则这里查不到、会被当成「新建日程」，打开一个空表单（曾经的 bug）。 */
  var rid=id?realId(id):null;
  if(rid)for(var i=0;i<S.tasks.length;i++)if(S.tasks[i].id===rid)x=S.tasks[i];
  var isNew=!x;
  editId=isNew?null:rid;dlgKind='task';
  /* 从某个「发生实例」进来时记住是哪一次；只改这一次时，表单要回填"这一次的当前值"
     （可能已经被改期 / 改过内容），否则用户看到的和要改的不是一个东西。 */
  dlgOcc=(!isNew&&id&&String(id).indexOf('@')>=0)?ymd(String(id).split('@')[1]):'';
  dlgScope=dlgOcc?'once':'series';
  var vv=(!isNew&&dlgOcc)?occView(x,dlgOcc):null;
  /* 默认负责人跟随当前查看成员：看谁的日程，新建就默认归给谁（弹框内仍可手动改） */
  if(isNew)x={title:'',domain:'work',date:preDate||today(),due:preDate||today(),est:1,actual:0,progress:0,status:'todo',owner:preOwner||vo(),goal:'',blocked:false,blockNote:'',tags:[],deps:[],imp:'mid',recur:{f:'none'}};
  var rc=(x.recur&&x.recur.f)?x.recur:{f:'none'};
  var h='<h3>'+(isNew?'新建日程':'编辑日程')+'</h3><div class="dsub">状态由完成度自动推导，无需手动选择</div><form id="f" novalidate>';
  h+='<div class="fld"><label>日程标题</label><input type="text" name="title" value="'+esc(vv?vv.title:x.title)+'" required></div>';
  /* 重要度是唯一需要手填的优先级字段：紧急度由截止日实时推导，两者合成 P1–P4；
     「延后/不做」是硬档位，选中后固定 P4、不再随截止日升档，也不再计入超时 */
  var curImp=normImp(x.imp);
  /* 子任务：从原数据拷贝一份到 dlgItems，弹框内的增删改只动这一份，保存时再写回。
     开关的"用户是否亲手拨过"同时复位，避免上一轮的手动选择泄漏到这一轮。 */
  dlgItems=(x.items||[]).map(function(it){return {t:String(it.t==null?'':it.t),done:!!it.done};});
  dlgAutoPUser=null;
  h+='<div class="fld"><label>重要度（与截止日期自动合成优先级，越临近会自动升档；选「延后」则固定 P4 并停止升档）</label><div class="seg" id="impseg">';
  IMPORD.forEach(function(k){
    h+='<button type="button" data-act="setimp" data-v="'+k+'" class="'+(curImp===k?'on':'')+'">'+IMP[k].n+'</button>';
  });
  h+='</div><input type="hidden" name="imp" id="impv" value="'+curImp+'">';
  h+='<div style="font-size:12px;color:#5F5E5A;margin-top:6px" id="pripv">当前：'+priPreview(x.due||x.date,curImp)+'</div></div>';
  h+='<div class="f2"><div class="fld"><label>领域</label><select name="domain">';
  S.domains.forEach(function(k){h+='<option value="'+k.id+'"'+(x.domain===k.id?' selected':'')+'>'+esc(k.n)+'</option>';});
  h+='</select></div><div class="fld"><label>负责人</label><select name="owner">';
  S.members.forEach(function(mm){h+='<option value="'+mm.id+'"'+(x.owner===mm.id?' selected':'')+'>'+esc(mm.name)+'</option>';});
  h+='</select></div></div>';
  h+='<div class="f2"><div class="fld"><label>计划日期</label><input type="date" name="date" value="'+esc(ymd(vv?vv.date:x.date))+'"></div>';
  h+='<div class="fld"><label>截止日期（超时判定依据）</label><input type="date" name="due" value="'+esc(ymd(vv?(vv.due||vv.date):(x.due||x.date)))+'"></div></div>';
  h+='<div class="f2"><div class="fld"><label>重复</label><select name="recur">';
  [['none','不重复'],['d','每天'],['w','每周'],['m','每月'],['y','每年']].forEach(function(o){h+='<option value="'+o[0]+'"'+(rc.f===o[0]?' selected':'')+'>'+o[1]+'</option>';});
  h+='</select></div><div class="fld"><label>重复结束（可选，留空表示一直重复）</label><input type="date" name="recurend" value="'+esc(ymd(rc.end||''))+'"></div></div>';
  if(rc.f!=='none'){
    var dn=normDoneOcc(x.doneOcc).length;
    var sn=normSkipOcc(x.skipOcc).length,mn=Object.keys(normMoveOcc(x.moveOcc)).length;
    if(dlgOcc){
      /* 从某一次发生进来：明确让用户选范围，默认「只改这一次」。
         这是重复日程最高频的真实场景（这一次顺延 / 这一次内容不同）。 */
      h+='<div class="fld"><label>这次改动的范围</label><div class="seg" id="occseg">'
        +'<button type="button" data-act="occscope" data-v="once" class="'+(dlgScope==='once'?'on':'')+'">只改 '+esc(dlgOcc.slice(5))+' 这一次</button>'
        +'<button type="button" data-act="occscope" data-v="series" class="'+(dlgScope==='series'?'on':'')+'">改整个系列</button>'
        +'</div><input type="hidden" name="occscope" id="occscopev" value="'+dlgScope+'"></div>';
      h+='<div class="note" style="margin:0" id="occnote">'+occNoteHtml(dlgScope)+'</div>';
    }else{
      h+='<div class="note" style="margin:0">这条是<b>重复日程</b>：这里改的日期 / 标题 / 完成度作用于<b>整条系列</b>；'
        +'清单里单独勾掉某一次发生只影响那一次'+(dn?'（当前已单独完成 '+dn+' 次）':'')+'。'
        +'只想调整某一次的话，请到<b>那一天的清单里点它</b>，再选「只改这一次」。'
        +(sn||mn?('　已记录例外：跳过 '+sn+' 次'+(mn?'、改期 '+mn+' 次':'')+'。'):'')+'</div>';
    }
  }
  h+='<div class="f2"><div class="fld"><label>预估时长（h）</label><input type="text" inputmode="decimal" name="est" value="'+(x.est||0)+'"></div>';
  h+='<div class="fld"><label>实际时长（h）</label><input type="text" inputmode="decimal" name="actual" value="'+(x.actual||0)+'"></div></div>';
  /* 计时记录：只在已有记录时展示，避免给没计过时的日程增加噪音 */
  if(!isNew){
    var tdays=tmDayList(x),nowRun=tmState();
    var running=(nowRun&&nowRun.taskId===x.id);
    if(tdays.length||running){
      h+='<div class="fld"><label>计时记录（'+(running?'正在计时中':'共 '+tdays.length+' 天')+'）</label>';
      h+='<div class="tmstat" style="margin-top:0">';
      if(running)h+=tickDot()+'<b>正在计时</b><span style="color:#888780">停止后自动累加</span><span style="margin-left:auto"><button type="button" class="btn mini" data-act="timer">打开计时面板</button></span>';
      else{
        h+=tdays.slice(0,6).map(function(o){return '<span>'+esc(o.d.slice(5))+'</span><b>'+o.h+'h</b>';}).join('<span style="color:#C9C7C1">·</span>');
        if(tdays.length>6)h+='<span style="color:#888780">…共 '+tdays.length+' 天</span>';
      }
      h+='</div></div>';
    }
  }
  /* 完成度初值有三层来源，按优先级：
       1) 打开的是「某一次发生」→ 用**这一次**的进度（P1-② 遗留的口径不一致：
          以前这里读的是整条系列，于是明明勾掉了这一次、滑杆却显示 0%）；
       2) 开了「按子任务自动计算」→ 用子任务实算值；
       3) 否则用日程自己的进度。 */
  var pv0=(vv&&vv.progress!=null)?(+vv.progress||0)
    :((autoPOn(x)&&subProgress(x)!=null)?subProgress(x):(+x.progress||0));
  var pLock=autoPOn(x)&&subProgress(x)!=null;
  h+='<div class="fld"><label>完成度：<b id="pv">'+pv0+'</b>%</label><input type="range" id="prg" name="progress" min="0" max="100" step="1" value="'+pv0+'"'
    +(pLock?' disabled':'')
    +' oninput="document.getElementById(\'pv\').textContent=this.value"></div>';
  /* 完成时间（P1-①）：完成度 100 时把真实完成时刻显示出来。
     它决定统计页走"真实口径"还是"推算口径"，用户有权在这里看见，
     顺带也能发现"这条没有完成时间、仍在按截止日推算"。 */
  if(!isNew&&(+x.progress||0)>=100){
    h+='<div class="fld" style="margin-top:-4px"><div class="tmstat" style="margin-top:0">'
      +(x.doneAt
        ? '<span>完成时间</span><b>'+esc(doneAtText(x.doneAt))+'</b><span style="color:#888780">统计按此真实时刻计算</span>'
        : '<span>完成时间</span><b style="color:#854F0B">未记录</b><span style="color:#888780">旧数据，统计仍按截止日推算</span>')
      +'</div></div>';
  }
  h+='<div class="fld"><label>所属目标</label><select name="goal"><option value="">（无）</option>';
  S.goals.forEach(function(g){h+='<option value="'+g.id+'"'+(x.goal===g.id?' selected':'')+'>'+esc(g.title)+'</option>';});
  h+='</select></div>';
  h+='<div class="fld"><label>标签（逗号分隔，可用于顶部搜索与快速筛选）</label><input type="text" name="tags" value="'+esc((x.tags||[]).join(','))+'" placeholder="如：支付重构,重难点,客户A"></div>';
  h+='<div class="fld"><label>前置依赖（Ctrl / ⌘ 多选；依赖未完成时本日程自动标记「等待中」）</label>'+depSelectHtml(x)+'</div>';
  h+='<div class="fld"><label>阻塞原因（勾选后在团队视图高亮）</label><div style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="blocked" style="width:auto"'+(x.blocked?' checked':'')+'><input type="text" name="blockNote" value="'+esc(x.blockNote)+'" placeholder="如：等待上游接口"></div></div>';
  /* 子任务（日程明细）：只做一层，不设独立日期 / 负责人 / 依赖 / 提醒 / 标签，也不参与统计口径。
     清单行内以「已完成/总数」徽标呈现，点击徽标原地展开勾选清单；Excel 导出在标题后单列合并。 */
  h+='<div class="fld"><label>子任务清单（一层，最多 20 项，每项 ≤120 字）</label>';
  h+='<div class="subwrap"><span id="subcnt" class="subcnt">'+(dlgItems.length)+'/20</span><div id="sublist">'+subListHtml(dlgItems)+'</div></div>';
  h+='<div style="display:flex;gap:6px;margin-top:6px"><input type="text" id="subadd" maxlength="120" placeholder="输入子任务，回车或点「添加」"><button type="button" class="btn" data-act="subadd">添加</button></div>';
  h+='<div id="submsg" style="font-size:11px;color:#A32D2D;min-height:14px;margin-top:3px"></div>';
  /* 子任务参与完成度（P1-③）：有子任务默认开、没有子任务默认关；用户拨过开关就以用户为准。 */
  var apInit=autoPOn(x);
  h+='<label style="display:flex;align-items:center;gap:7px;cursor:pointer;margin-top:9px">'
    +'<input type="checkbox" id="autop" name="autoP" style="width:auto"'+(apInit?' checked':'')+' onchange="dlgAutoPSet(this.checked);refreshAutoP()">'
    +'<span>按子任务自动计算完成度</span><span id="autohint" style="color:#888780;font-size:11px">'
    +(apInit?(subProgress(x)!=null?'当前 '+subProgress(x)+'%':'（还没有子任务，先添加子项）'):'')
    +'</span></label>';
  h+='</div>';
  h+='<div class="fld"><label>备注（≤500 字，可选）</label><textarea name="note" maxlength="500" placeholder="补充说明，可选">'+esc(vv?vv.note:(x.note||''))+'</textarea></div>';
  h+='<div class="dlg-ops">'+(isNew?'<span></span>':'<button type="button" class="btn" data-act="clone" data-id="'+x.id+'" title="把这条日程当作模板复制一份">复制副本</button><button type="button" class="btn danger" data-act="del" data-id="'+x.id+'">删除</button>');
  h+='<span style="display:flex;gap:8px"><button type="button" class="btn" data-act="close">取消</button><button type="button" class="btn primary" data-act="savetask">保存</button></span></div>';
  h+='<input type="hidden" name="recId" value="'+(isNew?'':x.id)+'"></form>';
  dialog(h);
}
/* ---------- 重复日程「例外」（P1-②）的弹框配套 ---------- */
function occNoteHtml(scope,occ){
  occ=occ||dlgOcc;
  return (scope==='once'
    ? '改动<b>只作用于 '+esc(occ)+' 这一次</b>：改日期＝这一次顺延（其余发生照旧，规律不变），改标题 / 备注 / 预估＝只改这一次的内容。'
    : '改动作用于<b>整条系列</b>：所有发生的日期与内容都会一起变（等于改这条日程本身）。');
}
/* 切换「只改这一次 / 改整个系列」：只回填受例外影响的几个字段。
   刻意**不重开整个弹框**——那会把用户已经填好的其它字段一起清掉。 */
function syncOccScope(v){
  dlgScope=(v==='once')?'once':'series';
  var f=document.getElementById('f');
  if(!f||!editId||!dlgOcc)return;
  var t=taskById(editId);if(!t)return;
  var set=function(n,val){var el=f.querySelector('[name='+n+']');if(el&&el.value!==undefined)el.value=val;};
  if(dlgScope==='once'){
    var o=occView(t,dlgOcc);
    set('date',ymd(o.date));set('due',ymd(o.due||o.date));set('title',o.title);set('note',o.note);
  }else{
    set('date',ymd(t.date));set('due',ymd(t.due||t.date));set('title',t.title);set('note',t.note||'');
  }
  var hv=document.getElementById('occscopev');if(hv)hv.value=dlgScope;
  var seg=document.getElementById('occseg');
  if(seg)[].forEach.call(seg.querySelectorAll('[data-act="occscope"]'),function(b){
    b.className=(b.getAttribute('data-v')===dlgScope)?'on':'';
  });
  var nt=document.getElementById('occnote');if(nt)nt.innerHTML=occNoteHtml(dlgScope);
}
/* 删除一个「发生实例」时的三选一。
   原来只能删整条系列 —— 想跳过这一次就得把系列删掉重建，doneOcc 历史全部丢失。 */
function occDelDlg(id){
  var rid=realId(id),occ=(String(id).indexOf('@')>=0)?ymd(String(id).split('@')[1]):'';
  var t=taskById(rid);
  if(!t||!occ){close();render();return;}
  editId=null;dlgKind='occdel';
  var skipped=occSkipped(t,occ);
  var h='<h3>「'+esc(t.title)+'」· '+esc(occ)+' 这一次</h3>';
  h+='<div class="dsub">这是<b>重复日程</b>的一次发生（'+esc(recurLabel(t))+'）。请选择要作用的范围：</div>';
  h+='<div class="fld"><button type="button" class="btn" data-act="occskip" data-id="'+esc(id)+'" style="width:100%;text-align:left">'
    +'<b>只跳过这一次</b><br><span style="font-weight:400;color:#5F5E5A">'+esc(occ)+' 不发生，其余照旧</span></button></div>';
  h+='<div class="fld"><button type="button" class="btn" data-act="occunskip" data-id="'+esc(id)+'" style="width:100%;text-align:left">'
    +'<b>恢复这一次</b><br><span style="font-weight:400;color:#5F5E5A">'
    +(skipped?'它当前被跳过，点这里让它重新出现':'它当前没有被跳过')+'</span></button></div>';
  h+='<div class="fld"><button type="button" class="btn danger" data-act="occseriesdel" data-id="'+esc(rid)+'" style="width:100%;text-align:left">'
    +'<b>删除整个系列</b><br><span style="font-weight:400;color:#5F5E5A">所有发生一起消失（进回收站，30 天内可恢复）</span></button></div>';
  h+='<div class="dlg-ops"><span></span><button type="button" class="btn" data-act="close">取消</button></div>';
  dialog(h);
}
/* 目标弹框的预设：pre 可以是年份数字（旧用法，兼容年视图），
   也可以是 {period,start,end} 对象 —— 日 / 周 / 月视图的「新建目标」会把当前窗口带进来，
   让用户点「新建」时周期与起止日期已经贴合当前视图，不必手动改。 */
function goalDlg(id,pre){
  var x=null;
  if(id)for(var i=0;i<S.goals.length;i++)if(S.goals[i].id===id)x=S.goals[i];
  var isNew=!x;
  var yy=pre&&typeof pre==='number'?pre:new Date().getFullYear();
  var def={period:'year',domain:'work',owner:vo(),start:yy+'-01-01',end:yy+'-12-31'};
  if(pre&&typeof pre==='object'){
    def.period=pre.period||'year';def.start=pre.start||def.start;def.end=pre.end||def.end;
    def.domain=pre.domain||'work';def.owner=pre.owner||vo();
  }
  if(isNew)x={title:'',period:def.period,domain:def.domain,owner:def.owner,start:def.start,end:def.end};
  editId=isNew?null:id;dlgKind='goal';
  var h='<h3>'+(isNew?'新建目标':'编辑目标')+'</h3><div class="dsub">在日程编辑里选择「所属目标」即可把日程关联到该目标</div><form id="f" novalidate>';
  h+='<div class="fld"><label>目标名称</label><input type="text" name="title" value="'+esc(x.title)+'" required></div>';
  h+='<div class="f2"><div class="fld"><label>周期</label><select name="period">';
  [['year','年度'],['quarter','季度'],['month','月度'],['week','周']].forEach(function(o){h+='<option value="'+o[0]+'"'+(x.period===o[0]?' selected':'')+'>'+o[1]+'</option>';});
  h+='</select></div><div class="fld"><label>领域</label><select name="domain">';
  S.domains.forEach(function(k){h+='<option value="'+k.id+'"'+(x.domain===k.id?' selected':'')+'>'+esc(k.n)+'</option>';});
  h+='</select></div></div>';
  h+='<div class="f2"><div class="fld"><label>开始日期</label><input type="date" name="start" value="'+esc(ymd(x.start))+'"></div>';
  h+='<div class="fld"><label>结束日期</label><input type="date" name="end" value="'+esc(ymd(x.end))+'"></div></div>';
  h+='<div class="fld"><label>负责人</label><select name="owner">';
  S.members.forEach(function(mm){h+='<option value="'+mm.id+'"'+(x.owner===mm.id?' selected':'')+'>'+esc(mm.name)+'</option>';});
  h+='</select></div>';
  h+='<div class="dlg-ops">'+(isNew?'<span></span>':'<button type="button" class="btn danger" data-act="delgoal" data-id="'+x.id+'">删除</button>');
  h+='<span style="display:flex;gap:8px"><button type="button" class="btn" data-act="close">取消</button><button type="button" class="btn primary" data-act="savegoal">保存</button></span></div>';
  h+='<input type="hidden" name="recId" value="'+(isNew?'':x.id)+'"></form>';
  dialog(h);
}
/* 目标 → 关联日程下钻：列出挂在该目标名下的全部日程（跨日期），
   行本身就是标准 taskRow，可直接点开编辑，改完目标进度随之更新。 */
function goalRelDlg(gid){
  var g=null;for(var i=0;i<S.goals.length;i++)if(S.goals[i].id===gid)g=S.goals[i];
  if(!g){toast('目标不存在');return;}
  var rel=S.tasks.filter(function(t){return t.goal===gid;});
  var gp=stat(rel),gd=domOf(g.domain);
  var h='<h3>目标关联日程 · '+esc(g.title)+'</h3>';
  h+='<div class="dsub">'+gd.n+' · 共 '+rel.length+' 条 · 完成 '+gp.done+' · 平均完成度 '+gp.avg+'%</div>';
  h+='<div class="card" style="box-shadow:none;margin-top:10px">';
  if(!rel.length)h+='<div class="empty">还没有关联日程。在日程编辑里把「所属目标」选为它即可关联。</div>';
  else rel.forEach(function(t){h+=taskRow(t);});
  h+='</div><div class="dlg-ops"><span></span><button type="button" class="btn" data-act="close">关闭</button></div>';
  dialog(h);
}
/* ---------- 复制副本（P1-7） ----------
   单独弹一个小框问目标日期：克隆的核心用途是「换一天再做一遍」，
   直接复制一份同日期的副本没有意义，所以把日期摆在最前面让用户顺手改。 */
function cloneDlg(id){
  var x=taskById(id);if(!x){toast('日程不存在，可能已被删除');return;}
  editId=null;dlgKind='clone';
  var h='<h3>复制为副本</h3><div class="dsub">把这条日程当作模板，复制一份新的去做另一天</div><form id="f" novalidate>';
  h+='<div class="fld"><label>原文</label><input type="text" value="'+esc(x.title)+'" readonly></div>';
  h+='<div class="f2"><div class="fld"><label>副本的计划日期</label><input type="date" name="date" value="'+esc(ymd(x.date))+'"></div>';
  h+='<div class="fld"><label>副本的截止日期</label><input type="date" name="due" value="'+esc(ymd(x.due||x.date))+'"></div></div>';
  h+='<div class="fld"><label style="display:flex;align-items:center;gap:7px;cursor:pointer"><input type="checkbox" name="keep" style="width:auto">保留原完成度（'+(+x.progress||0)+'%）与实际工时</label></div>';
  h+='<div class="note" style="margin:0">副本沿用：领域 / 负责人 / 目标 / 标签 / 重要度 / 重复规则 / 子任务 / 备注。'
    +'默认<b>完成度与实际工时归零</b>、<b>阻塞标记清空</b>、<b>前置依赖不带</b>（避免跨期连带）。</div>';
  h+='<div class="dlg-ops"><span></span><span style="display:flex;gap:8px">'
    +'<button type="button" class="btn" data-act="close">取消</button>'
    +'<button type="button" class="btn primary" data-act="doclone" data-id="'+x.id+'">创建副本</button></span></div></form>';
  dialog(h);
}
function memberDlg(){
  var h='<h3>成员与小组</h3><div class="dsub">本地版不提供实时协作，通过 JSON 导入合并汇总全组进度</div>';
  S.members.forEach(function(mm){
    h+='<div class="task"><div class="av">'+esc(mm.name.slice(0,1))+'</div><span class="ttl">'+esc(mm.name)+(mm.id===me()?'（我）':'')+'</span><span class="owner">'+esc(mm.group||'未分组')+'</span>';
    h+='<span class="ops"><button class="btn mini" data-act="setme" data-id="'+mm.id+'">设为本人</button><button class="btn mini danger" data-act="delmem" data-id="'+mm.id+'">删</button></span></div>';
  });
  editId=null;dlgKind='member';
  h+='<form id="f" novalidate style="margin-top:14px;border-top:0.5px solid rgba(0,0,0,.1);padding-top:14px"><div class="f2">';
  h+='<div class="fld"><label>新成员姓名</label><input type="text" name="name" placeholder="如：林越"></div>';
  h+='<div class="fld"><label>所属小组</label><input type="text" name="group" list="gl" placeholder="如：研发组"><datalist id="gl">';
  S.groups.forEach(function(g){h+='<option value="'+esc(g)+'"></option>';});
  h+='</datalist></div></div><button type="button" class="btn primary" data-act="savemem">添加成员</button></form>';
  h+='<div class="dlg-ops"><span></span><button type="button" class="btn" data-act="close">关闭</button></div>';
  dialog(h);
}
/* 领域管理：可改名 / 改色 / 新增 / 删除。删除某领域时，其下日程与目标自动转移到另一个领域，不丢失。
   所有改动只在「保存」时提交；名称 / 颜色在输入时实时写入 dlgDomains（见 85-events / 95-boot 的 input 监听）。 */
var dlgDomains=[];
function domainDlg(){
  dlgDomains=S.domains.map(function(d){return {id:d.id,n:d.n,hex:d.hex};});
  editId=null;dlgKind='domain';
  renderDomainDlg();
}
function renderDomainDlg(){
  var h='<h3>领域管理</h3><div class="dsub">领域用于给日程分类（如 工作 / 学习 / 生活）。可改名、改色、新增；删除某领域时，其下的日程与目标会转移到另一个领域，不会丢失。至少保留 1 个领域。</div><form id="f" novalidate>';
  h+='<div id="domlist">'+domDlgRows()+'</div>';
  h+='<div style="margin-top:8px"><button type="button" class="btn" data-act="adddom">+ 新增领域</button></div>';
  h+='<div id="dommsg" style="font-size:11px;color:#A32D2D;min-height:14px;margin-top:4px"></div>';
  h+='<div class="dlg-ops"><button type="button" class="btn" data-act="close">取消</button><button type="button" class="btn primary" data-act="savedom">保存</button></div>';
  h+='</form>';
  dialog(h);
}
function domDlgRows(){
  if(!dlgDomains.length)return '<div class="empty">至少保留一个领域</div>';
  var h='';
  dlgDomains.forEach(function(d,i){
    h+='<div class="domrow" style="display:flex;align-items:center;gap:8px;margin:7px 0">';
    h+='<input type="color" value="'+esc(d.hex)+'" data-act="domcolor" data-i="'+i+'">';
    h+='<input type="text" value="'+esc(d.n)+'" maxlength="8" placeholder="领域名" data-act="domname" data-i="'+i+'" style="flex:1">';
    if(dlgDomains.length>1)h+='<button type="button" class="btn mini danger" data-act="deldom" data-i="'+i+'">删除</button>';
    else h+='<span style="font-size:11px;color:#888780;white-space:nowrap">至少保留 1 个</span>';
    h+='</div>';
  });
  return h;
}
function saveDom(){
  var names={},bad='';
  for(var i=0;i<dlgDomains.length;i++){
    var n=String(dlgDomains[i].n||'').trim();
    if(!n){bad='领域名不能为空';break;}
    if(names[n]){bad='领域名不可重复：'+n;break;}
    names[n]=1;dlgDomains[i].n=n;
  }
  var msg=document.getElementById('dommsg');
  if(bad){if(msg)msg.textContent=bad;return;}
  var keepIds={};dlgDomains.forEach(function(d){keepIds[d.id]=1;});
  var oldIds=S.domains.map(function(d){return d.id;});
  var deleted=oldIds.filter(function(id){return !keepIds[id];});
  var fallback=dlgDomains[0].id;
  /* 被删领域下的日程 / 目标：统一转移到保留下来的第一个领域 */
  if(deleted.length){
    S.tasks.forEach(function(t){if(deleted.indexOf(t.domain)>=0)t.domain=fallback;});
    S.goals.forEach(function(g){if(deleted.indexOf(g.domain)>=0)g.domain=fallback;});
  }
  S.domains=dlgDomains.map(function(d){return {id:d.id,n:d.n,hex:d.hex};});
  syncDomains();save();
  render();close();
  toast('已保存领域设置'+(deleted.length?('（'+deleted.length+' 个被删领域下的日程已转移）'):''));
}

