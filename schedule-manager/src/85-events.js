document.addEventListener('click',function(e){
  var el=e.target.closest('[data-act]');if(!el)return;
  var a=el.getAttribute('data-act'),id=el.getAttribute('data-id');
  if(a==='entry'){entry=el.getAttribute('data-e');drill=null;render();return;}
  if(a==='ptab'){ptab=el.getAttribute('data-p');render();return;}
  /* ---------- 统计 / 趋势（P1-5）：时间粒度与前后翻页 ---------- */
  if(a==='statmode'){statMode=el.getAttribute('data-m');statAnchor=null;render();return;}
  if(a==='statshift'){
    var sn=+el.getAttribute('data-n')||0,sa=statAnchorDate();
    statAnchor=(statMode==='week')?addD(sa,7*sn):new Date(sa.getFullYear(),sa.getMonth()+sn,1);
    render();return;
  }
  if(a==='stattoday'){statAnchor=null;render();return;}
  if(a==='ttab'){ttab=el.getAttribute('data-t');render();return;}
  /* ---------- 快捷键说明（P2-2）---------- */
  if(a==='keys'){kbHelpDlg();return;}
  /* ---------- 打印（P2-4）---------- */
  if(a==='print'){doPrint();return;}
  /* ---------- 批量操作（P2-1）---------- */
  if(a==='sel'){batchToggle(id);render();return;}
  if(a==='bselall'){var bsn=batchSelAll();render();if(bsn)toast('已选中当前视图的 '+bsn+' 条日程');return;}
  if(a==='bnone'){batchClear();render();return;}
  if(a==='bkind'){batchDlg(el.getAttribute('data-k'));return;}
  if(a==='bapply'){
    /* 批量弹框是一段表单片段（没有 <form> 包裹），所以直接从弹框容器里取值 */
    var bmask=document.getElementById('mask');
    if(bmask)batchApplyForm(bmask);
    close();return;
  }
  if(a==='close'){close();return;}
  /* ---------- 行内「子任务」徽标：原地展开 / 收起 ---------- */
  if(a==='tsub'){taskExp[id]=!taskExp[id];render();return;}
  /* ---------- 行内展开块：点击子项切换完成 ---------- */
  if(a==='ltsub'){
    var lt=taskById(id);if(!lt||!lt.items)return;
    var li=+el.getAttribute('data-i');
    if(lt.items[li]){
      lt.items[li].done=!lt.items[li].done;
      /* 子任务参与完成度（P1-③）：行内勾选后必须把父日程进度写实，
         这正是本项要消除的"勾完 3/3 但进度条纹丝不动"。
         有子任务的任务默认就是联动的（autoPOn 的推导默认值），
         用户明确把这个开关关掉的才保持老行为 —— 那时"只动子任务"是用户自己的选择。 */
      if(autoPOn(lt)){var lsp=subProgress(lt);if(lsp!=null)setProgress(lt,lsp);}
      save();render();
    }
    return;
  }
  /* ---------- 弹框内子任务编辑：添加 / 删除 / 切换 ---------- */
  if(a==='subadd'){
    var si=document.getElementById('subadd');if(!si)return;
    var sv=si.value.trim();
    var sm=document.getElementById('submsg');
    if(!sv){if(sm)sm.textContent='请输入子任务内容';return;}
    if(dlgItems.length>=20){if(sm)sm.textContent='最多 20 项子任务';return;}
    dlgItems.push({t:sv.slice(0,120),done:false});
    si.value='';refreshSublist();if(sm)sm.textContent='';if(si)si.focus();
    return;
  }
  if(a==='subtoggle'){
    var ti=+el.getAttribute('data-i');
    if(dlgItems[ti]){dlgItems[ti].done=!dlgItems[ti].done;refreshSublist();}
    return;
  }
  if(a==='subdel'){
    var di=+el.getAttribute('data-i');
    if(di>=0&&di<dlgItems.length){dlgItems.splice(di,1);refreshSublist();}
    return;
  }
  /* ---------- 领域管理：新增 / 删除 行（增删只动 dlgDomains，保存时才提交） ---------- */
  if(a==='adddom'){
    dlgDomains.push({id:'_'+uid(),n:'新领域',hex:'#E0913A'});
    renderDomainDlg();
    return;
  }
  if(a==='deldom'){
    var ddi=+el.getAttribute('data-i');
    if(ddi>=0&&ddi<dlgDomains.length&&dlgDomains.length>1){dlgDomains.splice(ddi,1);renderDomainDlg();}
    return;
  }
  if(a==='savedom'){saveDom();return;}
  if(a==='today'){cur=new Date();curYear=new Date().getFullYear();curMonth=new Date().getMonth()+1;calY=null;calM=null;selDay=null;render();return;}
  if(a==='shift'){cur=addD(cur,+el.getAttribute('data-n'));render();return;}
  if(a==='shiftm'){
    var nm=cur.getMonth()+ +el.getAttribute('data-n'),ny=cur.getFullYear();
    while(nm<0){nm+=12;ny--;}while(nm>11){nm-=12;ny++;}
    cur=new Date(ny,nm,1);render();return;
  }
  if(a==='shifty'){cur=new Date(cur.getFullYear()+ +el.getAttribute('data-n'),cur.getMonth(),1);render();return;}
  if(a==='calback'){
    var lv=el.getAttribute('data-lv');calLevel=lv;
    if(lv==='years'){calY=null;calM=null;selDay=null;}
    else if(lv==='months'){calY=+el.getAttribute('data-y');calM=null;selDay=null;}
    else{calY=+el.getAttribute('data-y');calM=+el.getAttribute('data-m');selDay=null;}
    render();return;
  }
  if(a==='openyear'){calY=+el.getAttribute('data-y');calM=null;calLevel='months';selDay=null;render();return;}
  if(a==='openmonth'){
    if(ptab==='cal'){calM=+el.getAttribute('data-m');if(el.getAttribute('data-y'))calY=+el.getAttribute('data-y');calLevel='days';selDay=null;render();return;}
    cur=new Date(+el.getAttribute('data-y'),(+el.getAttribute('data-m'))-1,1);calY=+el.getAttribute('data-y');calM=+el.getAttribute('data-m');calLevel='days';ptab='cal';selDay=null;render();return;
  }
  if(a==='openday'){
    var odd=el.getAttribute('data-d');
    /* 团队入口下也会出现「定位」（提醒弹窗），这里统一切回个人视图，否则点了没反应 */
    entry='personal';
    selDay=odd;cur=pd(odd);calY=pd(odd).getFullYear();calM=pd(odd).getMonth()+1;calLevel='days';ptab='day';render();return;
  }
  if(a==='calview'){ptab='cal';calLevel='days';calY=cur.getFullYear();calM=cur.getMonth()+1;selDay=ds(cur);render();return;}
  if(a==='padyear'){var n=el.getAttribute('data-n');if(n==='back')yearPad.back+=5;else yearPad.fwd+=5;render();return;}
  if(a==='newtask'){taskDlg(null,today());return;}
  if(a==='edit'){taskDlg(id);return;}
  /* ---------- 复制副本 / 模板（P1-7） ---------- */
  if(a==='clone'){cloneDlg(id);return;}
  if(a==='doclone'){
    var cf=el.closest('form');
    if(!cf){alert('创建副本失败：找不到表单，请关闭重试');return;}
    var cd=formVals(cf);
    var nc=cloneTask(id,{date:cd.date,due:cd.due,keep:!!cd.keep});
    if(!nc){alert('创建副本失败：未找到原日程（可能已被删除）');close();render();return;}
    close();render();
    toast('已复制为副本：'+nc.title+'（'+nc.date+'）');
    /* 顺手打开副本文档：克隆后最常见的下一步就是改日期 / 改标题 */
    taskDlg(nc.id);
    return;
  }
  if(a==='addday'){taskDlg(null,el.getAttribute('data-d'),el.getAttribute('data-owner'));return;}
  if(a==='members'){memberDlg();return;}
  if(a==='domains'){domainDlg();return;}
  if(a==='setme'){S.me=id;save();memberDlg();render();return;}
  if(a==='delmem'){
    var dm=memOf(id);
    if(!dm)return;
    var own=S.tasks.filter(function(t){return t.owner===id;});
    if(!confirm('删除成员「'+dm.name+'」会同时移除其名下的 '+own.length+' 条日程。\n'
      +'成员与这些日程会一起放进回收站，'+TRASH_DAYS+' 天内可恢复。确定继续？'))return;
    /* 成员与其日程打成一个回收记录，恢复时一并回来 */
    var rec=JSON.parse(JSON.stringify(dm));
    rec._tasks=JSON.parse(JSON.stringify(own));
    trashAdd('member',rec,{tasks:own.length});
    S.members=S.members.filter(function(m){return m.id!==id;});
    S.tasks=S.tasks.filter(function(t){return t.owner!==id;});
    /* 删掉的是「本人」时把身份转给剩下第一位，否则后续所有个人视图都会查无此人 */
    if(id===me()&&S.members.length)S.me=S.members[0].id;
    /* 删除的正好是当前查看成员时，视角回到本人（vo() 会兜底，这里顺手清掉存档里的偏好） */
    if(viewOwner===id){viewOwner=null;lsSet(VIEWKEY,'');}
    save();memberDlg();render();toast('已删除成员，可在回收站恢复');return;
  }
  if(a==='del'){
    /* 实例 id（锚点@日期）必须还原成锚点，否则删除时匹配不到、什么都不做却弹出「已移入回收站」 */
    var drid=realId(id),didx=-1;
    for(var di=0;di<S.tasks.length;di++)if(S.tasks[di].id===drid){didx=di;break;}
    if(didx<0){close();render();toast('未找到该日程，可能已被删除');return;}
    var dt=S.tasks[didx];
    /* 重复日程的某一次发生：交给「例外」三选一（P1-②）。
       原来这里直接删整条系列，于是"跳过这一次"只能靠删系列重建，历史 doneOcc 全丢。 */
    /* 从「某一次发生」的弹框里点删除时，按钮带的是锚点 id —— 同样要交给三选一，
       否则弹框里选了「只改这一次」、点删除却把整条系列删了，前后不一致。 */
    var dOcc=(String(id).indexOf('@')>=0)?ymd(String(id).split('@')[1]):(dlgOcc||'');
    if(recurOn(dt)&&dOcc){occDelDlg(drid+'@'+dOcc);return;}
    if(recurOn(dt)&&!confirm('「'+dt.title+'」是重复日程（'+recurLabel(dt)+'）。\n'
      +'删除会移除整条系列，所有发生都会一起消失（可在回收站恢复）。确定继续？'))return;
    trashAdd('task',JSON.parse(JSON.stringify(dt)),{});
    S.tasks.splice(didx,1);
    save();close();render();toast('已移入回收站，可在回收站恢复');return;
  }
  /* ---------- 重复日程「例外」（P1-②）：只跳过这一次 / 恢复这一次 / 删整条系列 ---------- */
  if(a==='occscope'){syncOccScope(el.getAttribute('data-v'));return;}
  if(a==='occskip'||a==='occunskip'){
    var xRid=realId(id),xOcc=ymd(String(id).split('@')[1]||'');
    var xT=taskById(xRid);
    if(!xT||!xOcc){close();render();return;}
    var skArr=Array.isArray(xT.skipOcc)?xT.skipOcc.slice():[];
    if(a==='occskip'){ if(skArr.indexOf(xOcc)<0)skArr.push(xOcc); }
    else skArr=skArr.filter(function(d){return d!==xOcc;});
    xT.skipOcc=normSkipOcc(skArr);
    save();close();render();
    toast(a==='occskip'?('已跳过 '+xOcc+' 这一次发生'):('已恢复 '+xOcc+' 这一次发生'));
    return;
  }
  if(a==='occseriesdel'){
    var sdIdx=-1;
    for(var sd=0;sd<S.tasks.length;sd++)if(S.tasks[sd].id===id){sdIdx=sd;break;}
    if(sdIdx<0){close();render();toast('未找到该日程，可能已被删除');return;}
    var sdt=S.tasks[sdIdx];
    if(!confirm('删除整条系列「'+sdt.title+'」？\n所有发生都会一起消失（进回收站，30 天内可恢复）。'))return;
    trashAdd('task',JSON.parse(JSON.stringify(sdt)),{});
    S.tasks.splice(sdIdx,1);
    save();close();render();toast('已移入回收站，可在回收站恢复');return;
  }
  if(a==='toggle'){
    /* v2.47：清单里那个「标记完成/取消」勾选框（.chk）已按用户要求移除，
       每行只留批量选择框。但这条分支**刻意保留**：它是「切换一次完成状态」的
       底层写入点（doneOcc / doneOccAt / setProgress + remindAck），其它入口
       （编辑弹框的完成度、行内进度条、批量操作条的「完成」）共用同一套数据规则，
       去掉 UI 不等于去掉能力；保留也能让回归测试继续覆盖完成时间的写入与清理。
       若将来要把它绑到快捷键 / 右键菜单，直接派发 data-act="toggle" 即可。 */
    /* 重复日程的实例只切换「这一次发生」的完成状态（记在 doneOcc），
       不去动整条系列的完成度——否则勾掉周一的站会会让整条系列从所有视图里消失。
       非重复日程（以及重复日程的锚点本身）仍按原逻辑改完成度。 */
    var tgRid=realId(id),tgOcc=(String(id)!==String(tgRid))?String(id).split('@')[1]:'';
    for(var ti=0;ti<S.tasks.length;ti++)if(S.tasks[ti].id===tgRid){
      var x=S.tasks[ti];
      if(tgOcc){
        var occ=Array.isArray(x.doneOcc)?x.doneOcc.slice():[];
        var at=occ.indexOf(tgOcc);
        if(at>=0){
          occ.splice(at,1);
          /* 取消这一次的完成 → 连它的完成时刻一起清掉（并行映射，不动整条系列） */
          if(x.doneOccAt&&x.doneOccAt[tgOcc])delete x.doneOccAt[tgOcc];
        }else{
          occ.push(tgOcc);
          if(!x.doneOccAt||typeof x.doneOccAt!=='object')x.doneOccAt={};
          x.doneOccAt[tgOcc]=Date.now();
        }
        x.doneOcc=occ.sort();
      }else if((+x.progress||0)>=100){setProgress(x,60);}
      else{setProgress(x,100);if(!x.actual)x.actual=+x.est||0;}
    }
    remindAck(id);
    save();render();return;
  }
  /* 新建目标：优先按「当前视图窗口」预置周期与起止日期（日/周/月视图会带上 period+start+end），
     只有年视图仍按年份预置（老用法），两者互斥。 */
  if(a==='newgoal'){
    var nY=el.getAttribute('data-y'),nP=el.getAttribute('data-period'),nS=el.getAttribute('data-start'),nE=el.getAttribute('data-end');
    goalDlg(null,(nY&&!nP)?+nY:{period:nP||'year',start:nS||'',end:nE||''});
    return;
  }
  if(a==='editgoal'){goalDlg(id);return;}
  if(a==='goalrel'){goalRelDlg(id);return;}
  if(a==='delgoal'){
    var gleaned=0,recs=[];
    S.tasks.forEach(function(t){if(t.goal===id){recs.push(t.title);}});
    for(var gi=0;gi<S.goals.length;gi++){
      if(S.goals[gi].id===id){
        trashAdd('goal',JSON.parse(JSON.stringify(S.goals[gi])),{tasks:recs.length});
        S.goals.splice(gi,1);gi--;gleaned++;
      }
    }
    S.tasks.forEach(function(t){if(t.goal===id)t.goal='';});
    save();close();render();
    if(gleaned)toast('目标已移入回收站，可在回收站恢复');
    return;
  }
  if(a==='drill'){drill=(drill===id?null:id);render();return;}
  if(a==='quickadd'){quickAdd();return;}
  if(a==='export'){exportDlg(el.getAttribute('data-dim'),null,el.getAttribute('data-src'));return;}
  if(a==='exportrange'){exportDlg(el.getAttribute('data-dim'),el.getAttribute('data-unit'),el.getAttribute('data-src'));return;}
  if(a==='import'){importDlg();return;}
  if(a==='remind'){remindDlg(false);return;}
  if(a==='gormd'){close();entry='personal';ptab='rmd';render();return;}
  if(a==='rmdset'){remindSetDlg();return;}
  /* ---------- 桌面通知（P0-3） ---------- */
  if(a==='notifask'){
    notifAsk(function(){
      /* 授权结果要即时反映在设置面板里：还在「提醒设置」弹窗就重绘弹窗，否则重绘整页 */
      if(document.getElementById('mask').querySelector('#rf'))remindSetDlg();else render();
    });
    return;
  }
  if(a==='notiftest'){notifTest();return;}
  if(a==='rmdreset'){
    var rmo=rmObj();rmo.tiers=JSON.parse(JSON.stringify(DEF_TIERS));rmo.ack={};rmo.gua=DEF_GUARANTEE;
    save();close();render();toast('已恢复默认提醒规则');return;
  }
  if(a==='ackr'){
    remindAck(id,el.getAttribute('data-k'));close();render();toast('已标记为已知');return;
  }
  if(a==='ackall'){
    var nfd=remindAckAll(remindScope());close();render();
    toast(nfd?('已把 '+nfd+' 项提醒标记为已知'):'没有待处理的提醒');return;
  }
  /* ---------- 稍后提醒（P2-8） ---------- */
  if(a==='snooze'){snoozeDlg(id);return;}
  if(a==='dosnooze'){
    var sk=el.getAttribute('data-k');
    var sm=remindSnooze(id,sk);
    close();render();
    toast(sm?('已推迟到 '+snoozeText(sm)+' 再提醒'):'推迟失败，请重试');
    return;
  }
  if(a==='unsnooze'){remindUnsnooze(id);render();toast('已取消推迟，提醒恢复');return;}
  /* 顶部「正在查看 XX」提示条里的「回到本人」 */
  if(a==='viewsync'){setView(null);toast('已回到本人视角');return;}
  if(a==='hreset'){
    var hk=el.getAttribute('data-k'),hd=today();
    if(hk==='date')homeDate=hd;
    else if(hk==='week')homeWeek=ds(mon(pd(hd)));
    else if(hk==='month')homeMonth=hd.slice(0,7);
    else homeYear=hd.slice(0,4);
    render();return;
  }
  /* 首页当周面板的上周 / 下周 */
  if(a==='hwshift'){
    var hn=+el.getAttribute('data-n')||0;
    homeWeek=ds(addD(pd(homeWeek),hn));
    render();return;
  }
  if(a==='hexp'){
    var ek=el.getAttribute('data-k');
    homeExp[ek]=!homeExp[ek];
    render();return;
  }
  if(a==='pickfile'){document.getElementById('file').click();return;}
  /* ---------- 搜索与标签 ---------- */
  if(a==='qtag'){setQ(el.getAttribute('data-v'));return;}
  if(a==='qclear'){setQ('');return;}
  /* ---------- 已保存的搜索（P1-4） ---------- */
  if(a==='qsave'){qSaveDlg();return;}
  if(a==='doqsave'){
    var sf=el.closest('form');if(!sf)return;
    var sv=formVals(sf);
    var saved2=qSaveAdd(sv.name,sv.q);
    if(saved2){close();render();toast('已保存搜索：'+saved2.name);}
    else toast('没有可保存的搜索条件');
    return;
  }
  if(a==='quse'){setQ(el.getAttribute('data-v'));return;}
  if(a==='qsdel'){qSaveDel(id);render();toast('已删除该条保存');return;}
  /* ---------- 周报 / 月报 ---------- */
  if(a==='report'){reportDlg();return;}
  if(a==='rpsetmode'){rpMode=el.getAttribute('data-m');reportDlg();return;}
  if(a==='rpsetbasis'){rpBasis=rpBasisOf(el.getAttribute('data-b'));reportDlg();return;}
  if(a==='rpcopy'){rpCopy();return;}
  if(a==='rpdl'){
    var rt=document.getElementById('rptxt');
    if(!rt||!rt.value){toast('没有可下载的内容');return;}
    download(new Blob(['\ufeff'+rt.value],{type:'text/markdown;charset=utf-8'}),reportFileName());
    return;
  }
  /* ---------- 回收站 ---------- */
  if(a==='trash'){trashDlg();return;}
  if(a==='trrestore'){
    if(trashRestore(id)){
      if(dlgKind==='trash')trashDlg();else render();
      toast('已恢复该记录');
    }
    return;
  }
  if(a==='trdrop'){
    var tdi=trashItem(id);
    if(tdi&&!confirm('彻底删除「'+trashLabel(tdi)+'」？删除后无法恢复。'))return;
    trashDrop(id);
    if(dlgKind==='trash')trashDlg();else render();
    return;
  }
  if(a==='trclear'){
    if(!confirm('清空回收站？共 '+trashCount()+' 条记录将被永久删除。'))return;
    trashClearScroll();trashDlg();toast('回收站已清空');return;
  }
  /* ---------- 自动备份 / 恢复 ---------- */
  if(a==='backup'){backupDlg();return;}
  if(a==='bkpick'){bkPick();return;}
  if(a==='bknow'){
    if(bkState==='on')bkWriteNow(true);
    else{toast('请先选择备份目录');backupDlg();}
    return;
  }
  if(a==='bkresume'){bkResume();return;}
  if(a==='bkrestore'){document.getElementById('filebak').click();return;}
  if(a==='bkdownload'){toast('已导出数据 JSON：'+bkDownload());return;}
  if(a==='bkoff'){
    if(bkState==='off'){toast('还没有开启自动备份');return;}
    if(!confirm('关闭自动备份？之后改动不会再自动写入备份文件夹（本地存档仍在）。'))return;
    bkStop();render();return;
  }
  if(a==='bkskip'){bkNudgeOff=true;render();return;}
  /* ---------- 时间线 ---------- */
  if(a==='gsetmode'){gMode=el.getAttribute('data-m');gPage=1;render();return;}
  if(a==='gshift'){gShift(+el.getAttribute('data-n'));return;}
  /* 依赖连线开关（P2-3）：关掉时要把已画的 SVG 一起清掉，否则会留下"关了还在"的错觉 */
  if(a==='garrows'){gArrows=!gArrows;render();return;}
  /* 分组折叠 / 展开：按渲染时缓存的下标取组名，避免把组名塞进 HTML 属性 */
  if(a==='gtoggle'){
    var gi=+el.getAttribute('data-i');
    if(gGroups[gi]){
      var gn=gGroups[gi].name;
      var curCollapsed=(gOpen[gn]===undefined)?(gGroups[gi].list.length>50):!!gOpen[gn];
      gOpen[gn]=!curCollapsed;
      render();
    }
    return;
  }
  if(a==='gpage'){
    gPage=Math.max(1,+el.getAttribute('data-n')||1);
    var gs=document.querySelector('.gscroll');
    render();
    var gs2=document.querySelector('.gscroll');
    if(gs2)gs2.scrollTop=0;
    return;
  }
  /* ---------- 工时计时器 ---------- */
  if(a==='timer'){timerDlg();return;}
  if(a==='tmstart'){if(tmStart(id))timerDlg();return;}
  if(a==='tmstop'){tmStop();timerDlg();return;}
  if(a==='tmdiscard'){tmDiscard();timerDlg();return;}
  /* ---------- 数据体检 ---------- */
  if(a==='health'||a==='hrescan'){healthDlg();return;}
  if(a==='hfix'||a==='hfixauto'){
    var hk=el.getAttribute('data-k');
    var res0=healthScan(),picked=[],cnt=0;
    (res0.groups||[]).forEach(function(g){
      if(hk&&g.k!==hk)return;
      if(!hk&&!(g.auto&&!g.advisory))return;
      var n2=g.items.filter(function(it){return !it.manual;}).length;
      if(n2){picked.push(g);cnt+=n2;}
    });
    if(!cnt){toast('没有可自动修复的内容');healthDlg();return;}
    var DELNOTE={tdup:'被合并掉的那几条会进回收站（30 天内可恢复），依赖会自动改指向保留的那一条',
      ogoal:'被删除的目标会进回收站（30 天内可恢复）',
      mdup:'被合并的成员会进回收站，其名下日程会归到保留的那一位'};
    var tips=picked.map(function(g){return '· '+g.name+' '+g.items.filter(function(it){return !it.manual;}).length+' 项'+(DELNOTE[g.k]?('—— '+DELNOTE[g.k]):'');}).join('\n');
    if(!confirm((hk?'即将处理以下问题：':'即将一键修复以下可自动项：')+'\n\n'+tips+'\n\n是否继续？'))return;
    var n=hk?healthFixGroup(hk):healthFixAuto();
    render();healthDlg();
    toast(n?('已处理 '+n+' 项'):'没有需要处理的内容');
    return;
  }
  if(a==='setimpmode'){
    var im=el.getAttribute('data-m');
    document.getElementById('impmodev').value=im;
    [].forEach.call(document.querySelectorAll('#impseg button'),function(b){b.className=(b.getAttribute('data-m')===im)?'on':'';});
    rebuildImpPlan(im);return;
  }
  if(a==='doimport'){
    var ip=IMP_PENDING;
    if(!ip||ip.loading||!ip.plan||(ip.errs&&ip.errs.length)){alert('请先选择一个可正常解析的文件');return;}
    var okimp=applyImport(ip.plan,ip.mode);
    if(okimp){
      var pl=ip.plan,msg='导入成功。\n新增日程 '+pl.addT+' 条，更新 '+pl.updT+' 条';
      if(pl.addM)msg+='，新登记成员 '+pl.addM+' 位';
      if(pl.addG)msg+='，新建目标 '+pl.addG+' 个';
      close();IMP_PENDING=null;
      toast('导入成功：新增 '+pl.addT+' 条，更新 '+pl.updT+' 条');
      alert(msg+'。');
    }
    return;
  }
  if(a==='setdim'){
    document.getElementById('dimv').value=el.getAttribute('data-d');
    [].forEach.call(document.querySelectorAll('#dimseg button'),function(b){b.className=(b.getAttribute('data-d')===el.getAttribute('data-d'))?'on':'';});
    renderPick();return;
  }
  if(a==='setmode'){
    document.getElementById('modev').value=el.getAttribute('data-m');
    [].forEach.call(document.querySelectorAll('#modeseg button'),function(b){b.className=(b.getAttribute('data-m')===el.getAttribute('data-m'))?'on':'';});
    renderPick();return;
  }
  if(a==='setimp'){
    /* 重要度四选一：改隐藏字段 + 按钮态，并按表单里当前的截止日期实时重算档位
       （选「延后」时 priPreview 直接返回 P4，不再看截止日） */
    var iv=el.getAttribute('data-v');
    var iin=document.getElementById('impv');if(iin)iin.value=iv;
    [].forEach.call(document.querySelectorAll('#impseg button'),function(b){b.className=(b.getAttribute('data-v')===iv)?'on':'';});
    var pv=document.getElementById('pripv');
    if(pv){
      var pf=el.closest('form');
      var dv=(pf&&pf.elements['due']&&pf.elements['due'].value)||today();
      pv.textContent='当前：'+priPreview(dv,iv);
    }
    return;
  }
  if(a==='setfmt'){
    var fv=el.getAttribute('data-f');
    document.getElementById('fmtv').value=fv;
    [].forEach.call(document.querySelectorAll('#fmtseg button'),function(b){b.className=(b.getAttribute('data-f')===fv)?'on':'';});
    var fn=document.getElementById('fmtnote');
    if(fn)fn.textContent=(fv==='json'
      ?'数据 JSON：导出全部数据（成员 / 目标 / 日程 / 提醒设置），不受上方时间与范围筛选，可直接用「导入」恢复或作为备份。'
      :(fv==='md'?'Markdown：每个时间单元一章，含统计行与完整表格，适合贴进周报 / Wiki。'
                 :'Excel：一个「概览」表 + 每个时间单元一个明细表，可直接交给领导或用 WPS 打开。'));
    return;
  }
  if(a==='pickall'){
    [].forEach.call(document.querySelectorAll('#picklist input'),function(c){c.checked=true;});return;
  }
  if(a==='picknone'){
    [].forEach.call(document.querySelectorAll('#picklist input'),function(c){c.checked=false;});return;
  }
  /* ---------- 日历订阅导出 .ics（P1-④） ---------- */
  /* 导出是否跟随搜索结果（P2-6）：切完要重算可选时间单元，否则勾选区会与口径不一致 */
  if(a==='setqscope'){
    expQ=(el.getAttribute('data-q')==='q');
    var qh=document.getElementById('qscopev');if(qh)qh.value=expQ?'q':'all';
    var qb=document.querySelectorAll('#qseg [data-act="setqscope"]');
    for(var qi=0;qi<qb.length;qi++)qb[qi].className=(qb[qi].getAttribute('data-q')===(expQ?'q':'all'))?'on':'';
    renderPick();
    return;
  }
  if(a==='doics'){
    var icf=el.closest('form');
    var isrc=(icf&&icf.querySelector('[name=src]'))?icf.querySelector('[name=src]').value:'me';
    icsExport(isrc);
    return;
  }
  if(a==='savetask'||a==='savegoal'||a==='savemem'||a==='doexport'||a==='savermd'){
    var ff=el.closest('form');
    if(!ff){alert('保存失败：找不到表单，请关闭弹窗重试');return;}
    if(a==='savetask')saveTaskForm(ff);
    else if(a==='savegoal')saveGoalForm(ff);
    else if(a==='savemem')saveMemberForm(ff);
    else if(a==='savermd')saveRemindForm(ff);
    else saveExportForm(ff);
    return;
  }
});

function formVals(f){
  var d={};if(!f)return d;
  for(var i=0;i<f.elements.length;i++){
    var el=f.elements[i];if(!el.name)continue;
    if(el.type==='select-multiple'){
      var vs=[];
      for(var j=0;j<el.options.length;j++)if(el.options[j].selected)vs.push(el.options[j].value);
      d[el.name]=vs;continue;
    }
    d[el.name]=el.type==='checkbox'?el.checked:el.value;
  }
  return d;
}
function saveMemberForm(f){
  var d=formVals(f);
  if(!d.name||!d.name.trim()){alert('请填写成员姓名');return;}
  S.members.push({id:uid(),name:d.name.trim(),group:(d.group||'').trim()||'未分组'});
  if(d.group&&d.group.trim()&&S.groups.indexOf(d.group.trim())<0)S.groups.push(d.group.trim());
  save();close();render();toast('已添加成员：'+d.name.trim());
}
function saveGoalForm(f){
  var d=formVals(f);
  var go={title:d.title.trim(),period:d.period,domain:d.domain,owner:d.owner,start:d.start,end:d.end};
  if(!go.title){alert('请填写目标名称');return;}
  var gid=editId||d.recId||'';
  if(gid){
    var gh=-1;for(var z=0;z<S.goals.length;z++)if(S.goals[z].id===gid){gh=z;break;}
    if(gh<0){alert('保存失败：未找到该目标，请刷新页面后重试');close();render();return;}
    S.goals[gh]=Object.assign(S.goals[gh],go);
    save();close();render();toast('目标已保存：'+go.title);return;
  }
  go.id=uid();S.goals.push(go);save();close();render();toast('目标已新建：'+go.title);
}
function saveTaskForm(f){
  var d=formVals(f);
  var its=normItems(dlgItems),ap=!!d.autoP;
  /* 三态落盘：一条子任务都没有、用户也没勾这个开关时写 undefined（= 未拨过），
     将来补上子任务还能自动联动；只要用户明示过（勾上，或在有子任务的前提下勾掉）
     就把 true / false 如实存下来，下次不再被推导值改写。 */
  var apStore=(!its.length&&!ap)?undefined:ap;
  var pr=clamp(num(d.progress),0,100);
  /* 子任务参与完成度（P1-③）：开关开着时滑杆是 disabled 的（浏览器不会提交 disabled
     字段），所以进度一律以子任务实算；没有子任务时 subProgress 返回 null，保留原值，
     不会把进度清零。走 setProgress 这条唯一写入点，doneAt 才不会漏记。 */
  if(ap){var sp0=subProgress({items:its});if(sp0!=null)pr=sp0;}
  var tk={title:d.title.trim(),domain:d.domain,date:d.date,due:d.due||d.date,est:num(d.est),actual:num(d.actual),
    progress:pr,status:pr>=100?'done':(pr>0?'doing':'todo'),owner:d.owner,goal:d.goal||'',blocked:!!d.blocked,blockNote:d.blockNote||'',
    imp:normImp(d.imp),
    tags:normTags(String(d.tags||'').split(/[,，;；]/)),
    deps:(Array.isArray(d.deps)?d.deps:[]).filter(function(x){return x;}),
    recur:(d.recur&&d.recur!=='none')?{f:d.recur,end:d.recurend||'',step:1}:{f:'none'},
    /* 子任务与备注：子任务只做一层，不进回收站 / 依赖图；note ≤500 字。
       开了 autoP 时子任务会参与完成度，从而间接参与统计（P1-③）。 */
    items:its,autoP:apStore,
    note:(function(){var n=f.querySelector('[name=note]');return n?String(n.value||'').slice(0,500):'';})()};
  /* 完成时间（P1-①）：新建时就已勾选完成 → 记此刻 */
  tk.doneAt=(pr>=100)?isoLocal(Date.now()):null;
  if(!tk.title){alert('请填写日程标题');return;}
  var eid=editId||d.recId||'';
  /* 「只改这一次」（P1-②）：把表单结果存成锚点上的**例外**，一条不动整条系列。
     日期 / 截止日 → moveOcc；标题 / 备注 / 预估 / 完成度 → editOcc。
     键始终是原本的发生日期，所以改期之后 doneOcc / skipOcc 仍然对得上同一次。 */
  if(eid&&dlgOcc&&d.occscope==='once'){
    var ho=-1;for(var ko=0;ko<S.tasks.length;ko++)if(S.tasks[ko].id===eid){ho=ko;break;}
    if(ho<0){alert('保存失败：未找到要修改的日程（可能已被删除）。');close();render();return;}
    var ot=S.tasks[ho];
    /* 这些字段属于整条系列，不存在"只改这一次"的语义。
       与其静默忽略、让用户以为改成功了，不如拦下来讲清楚。 */
    var so=[];
    if(d.domain!==ot.domain)so.push('领域');
    if(d.owner!==ot.owner)so.push('负责人');
    if((d.goal||'')!==(ot.goal||''))so.push('所属目标');
    if(normTags(String(d.tags||'').split(/[,，;；]/)).join('|')!==(ot.tags||[]).join('|'))so.push('标签');
    if((d.deps||[]).join('|')!==(ot.deps||[]).join('|'))so.push('前置依赖');
    if(JSON.stringify(its)!==JSON.stringify(normItems(ot.items)))so.push('子任务');
    if(!!ap!==!!autoPOn(ot))so.push('「按子任务自动计算完成度」开关');
    if(normImp(d.imp)!==normImp(ot.imp))so.push('重要度');
    if(!!d.blocked!==!!ot.blocked||String(d.blockNote||'')!==String(ot.blockNote||''))so.push('阻塞');
    if((d.recur||'none')!==((ot.recur&&ot.recur.f)||'none'))so.push('重复规则');
    if(so.length){
      alert('「只改这一次」只作用于这一次的 日期 / 标题 / 备注 / 预估 / 完成度。\n\n'
        +'你同时还改了属于整条系列的：'+so.join('、')+'。\n这些不会被保存。\n\n'
        +'要改它们请切到「改整个系列」，或先把它们改回原值。');
      return;
    }
    /* 与"这一次的自然日期"比：一样就说明没改时间，把过时的例外清掉 */
    var nat=occNatural(ot,dlgOcc);
    if(ymd(d.date)!==ymd(nat.date)||ymd(d.due||d.date)!==ymd(nat.due)){
      if(!ot.moveOcc||typeof ot.moveOcc!=='object')ot.moveOcc={};
      ot.moveOcc[dlgOcc]={date:ymd(d.date),due:ymd(d.due||d.date)};
    }else if(ot.moveOcc&&ot.moveOcc[dlgOcc])delete ot.moveOcc[dlgOcc];
    var ed={};
    if(d.title.trim()!==ot.title)ed.title=d.title.trim();
    if(String(d.note||'')!==String(ot.note||''))ed.note=String(d.note||'').slice(0,500);
    if(num(d.est)!==(+ot.est||0))ed.est=num(d.est);
    /* 与**这一次**当前的完成度比，而不是与整条系列比（P1-② 遗留口径不一致）。
       以前拿锚点比，于是「这一次的例外」存了一堆其实没改的字段。 */
    var instP=(+occView(ot,dlgOcc).progress||0);
    if(pr!==instP){
      ed.progress=pr;
      /* 显式改了这一次的完成度，就与「已勾掉这一次」互斥：
         否则展开时 doneOcc 会把它强行拉回 100%，用户拖到 60% 保存完却毫无变化。 */
      var dk=(ot.doneOcc||[]).indexOf(dlgOcc);
      if(dk>=0){ot.doneOcc.splice(dk,1);if(ot.doneOccAt)delete ot.doneOccAt[dlgOcc];}
    }
    if(Object.keys(ed).length){if(!ot.editOcc||typeof ot.editOcc!=='object')ot.editOcc={};ot.editOcc[dlgOcc]=ed;}
    else if(ot.editOcc&&ot.editOcc[dlgOcc])delete ot.editOcc[dlgOcc];
    save();close();render();toast('已只修改 '+dlgOcc+' 这一次发生');return;
  }
  if(eid){
    var hit=-1;for(var k=0;k<S.tasks.length;k++)if(S.tasks[k].id===eid){hit=k;break;}
    if(hit<0){
      alert('保存失败：未找到要修改的日程（可能已被删除或数据已变更）。\n请关闭后重试。');
      close();render();return;
    }
    var prev=S.tasks[hit];
    var wasDone=(+prev.progress||0)>=100,prevDoneAt=normDoneAt(prev.doneAt);
    S.tasks[hit]=Object.assign(prev,tk);
    /* 完成时间（P1-①）：只有「这次才变成已完成」才写入此刻；
       本来就已完成的话保留原来的时刻——否则每保存一次就把完成时间刷新成"刚才"，
       统计口径会因此失真（所有任务看起来都是最后编辑那天完成的）。 */
    S.tasks[hit].doneAt=(pr>=100)?(wasDone?(prevDoneAt||isoLocal(Date.now())):isoLocal(Date.now())):null;
    if(pr>=100)remindAck(eid);
    save();close();render();toast('已保存「'+tk.title+'」完成度 '+pr+'% · 实际 '+tk.actual+'h');return;
  }
  tk.id=uid();S.tasks.push(tk);save();close();render();toast('已新建：'+tk.title);
}
function saveExportForm(f){
  var qs=document.getElementById('qscopev');
  var dd={dim:document.getElementById('dimv').value,fmt:document.getElementById('fmtv').value,
    mode:document.getElementById('modev').value,src:f.querySelector('[name=src]').value,
    /* 跟随搜索结果（P2-6）：只在真的有搜索词时才可能为真 */
    q:!!(qs&&qs.value==='q'&&qKeywords().length)};
  var pre=f.querySelector('[name=preset]');if(pre&&pre.value)dd.unit=pre.value;
  if(dd.mode==='custom'){
    dd.units=[].filter.call(f.querySelectorAll('[name=u]'),function(c){return c.checked;}).map(function(c){return c.value;});
    if(!dd.units.length){alert('请至少勾选一个时间单元');return;}
  }
  doExport(dd);
}
