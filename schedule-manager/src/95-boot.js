document.addEventListener('submit',function(e){
  var f=e.target;if(!f)return;
  if(f.getAttribute('id')==='f'){
    e.preventDefault();
    var d=formVals(f);
    if(d.name!==undefined){saveMemberForm(f);return;}
    if(d.start!==undefined){saveGoalForm(f);return;}
    saveTaskForm(f);return;
  }
  if(f.getAttribute('id')==='ef'){e.preventDefault();saveExportForm(f);return;}
  /* 提醒设置用的是独立表单 id=rf，漏掉会让回车/提交触发原生 form 提交并刷新页面 */
  if(f.getAttribute('id')==='rf'){e.preventDefault();saveRemindForm(f);return;}
});

document.getElementById('file').addEventListener('change',function(e){
  var f=e.target.files&&e.target.files[0];
  e.target.value='';
  if(!f)return;
  if(!document.getElementById('impres'))importDlg();
  handleImportFile(f);
});
document.addEventListener('change',function(e){
  var t=e.target;if(!t||!t.id)return;
  if(t.id==='viewsel'){setView(t.value);return;}
  if(t.id==='hpdate'){if(/^\d{4}-\d{2}-\d{2}$/.test(t.value)){homeDate=t.value;render();}return;}
  if(t.id==='hpweek'){if(/^\d{4}-\d{2}-\d{2}$/.test(t.value)){homeWeek=t.value;render();}return;}
  if(t.id==='hpmonth'){if(/^\d{4}-\d{2}$/.test(t.value)){homeMonth=t.value;render();}return;}
  if(t.id==='hpyear'){homeYear=String(t.value);render();return;}
  if(t.id==='rpsrc'){rpSrc=t.value;reportDlg();return;}
  if(t.id==='rpdate'){if(/^\d{4}-\d{2}-\d{2}$/.test(t.value)){rpAnchor=t.value;reportDlg();}return;}
  if(t.id==='rpmonth'){if(/^\d{4}-\d{2}$/.test(t.value)){rpAnchor=t.value+'-01';reportDlg();}return;}
  if(t.id==='gsrc'){gSrc=t.value;gPage=1;render();return;}
  if(t.id==='gdom'){gDom=t.value;gPage=1;render();return;}
  if(t.id==='ggroup'){gGroup=t.value;gPage=1;gOpen={};render();return;}
  /* 导入：切换「同名成员 / 目标合并」后重算计划，让预览数字同步 */
  if(t.id==='impdedup'){rebuildImpPlan();return;}
});
/* ---------- 顶部搜索框：输入防抖，失焦不清空 ---------- */
var QTM=null;
document.addEventListener('input',function(e){
  var t=e.target;if(!t||!t.getAttribute)return;
  if(t.id==='q'){
    var v=t.value;
    clearTimeout(QTM);
    QTM=setTimeout(function(){setQ(v);},220);
    return;
  }
  /* 计时面板：输入即筛选候选日程（只刷新列表容器，不重建整个弹框，避免输入框失焦） */
  if(t.id==='tmsrch'){tmQ=t.value;tmRefreshCands();return;}
  /* 领域管理：名称 / 颜色实时写入 dlgDomains，保存时一并提交 */
  var da=t.getAttribute('data-act');
  if(da==='domname'||da==='domcolor'){
    var di=+t.getAttribute('data-i');
    if(dlgDomains[di]){if(da==='domname')dlgDomains[di].n=t.value;else dlgDomains[di].hex=t.value;}
  }
});
document.getElementById('qx').addEventListener('click',function(){setQ('');});
/* ---------- 从备份文件恢复整份数据 ---------- */
document.getElementById('filebak').addEventListener('change',function(e){
  var f=e.target.files&&e.target.files[0];
  e.target.value='';
  if(!f)return;
  var rd=new FileReader();
  rd.onload=function(){
    var res=parseSnapshot(String(rd.result||''));
    if(res.err){alert('无法从该文件恢复：\n'+res.err);return;}
    var st=res.st;
    if(!confirm('即将用该文件覆盖当前全部数据：\n\n'
      +'当前：'+S.tasks.length+' 条日程 / '+S.members.length+' 位成员\n'
      +'文件：'+st.tasks.length+' 条日程 / '+st.members.length+' 位成员\n\n'
      +'覆盖前会把当前数据存成一个「数据撤销点」放进回收站，'+TRASH_DAYS+' 天内可一键回滚。是否继续？'))return;
    trashAdd('restore',snapshotObj(),{tasks:S.tasks.length});
    if(bkApplyRestore(st))toast('已从 '+f.name+' 恢复 '+st.tasks.length+' 条日程');
  };
  rd.onerror=function(){alert('文件读取失败，请重试');};
  rd.readAsText(f);
});
document.addEventListener('keydown',function(e){
  if(e.key==='Escape')close();
  /* 弹框打开时把 Tab 圈在弹框内（P2-10），否则焦点会跑到被遮住的底层页面 */
  if(e.key==='Tab'&&a11yTab(e))return;
  /* 弹框内「子任务」输入框回车 = 添加子任务，不触发表单提交（否则会直接保存并关闭弹框） */
  if(e.key==='Enter'&&e.target&&e.target.id==='subadd'){e.preventDefault();var sb=document.querySelector('.dlg [data-act="subadd"]');if(sb)sb.click();return;}
  if(e.key!=='Enter')return;
  if(e.target&&e.target.id==='qt'){quickAdd();return;}
  if(e.target&&e.target.tagName==='INPUT'&&e.target.type!=='checkbox'){
    var ff=e.target.closest?e.target.closest('form'):null;
    if(ff&&ff.getAttribute('id')==='f'){
      e.preventDefault();
      var dv=formVals(ff);
      if(dv.name!==undefined)saveMemberForm(ff);
      else if(dv.start!==undefined)saveGoalForm(ff);
      else saveTaskForm(ff);
      return;
    }
    if(ff&&ff.getAttribute('id')==='ef'){e.preventDefault();saveExportForm(ff);return;}
    if(ff&&ff.getAttribute('id')==='rf'){e.preventDefault();saveRemindForm(ff);return;}
  }
});
function quickAdd(){
  var i=document.getElementById('qt');if(!i)return;
  var v=i.value.trim();if(!v)return;
  var dm=document.getElementById('qd').value,dt=document.getElementById('qdate').value||today();
  S.tasks.push({id:uid(),title:v,domain:dm,date:dt,due:dt,est:1,actual:0,progress:0,status:'todo',owner:vo(),goal:'',blocked:false,blockNote:'',tags:[],deps:[],imp:'mid'});
  save();cur=pd(dt);i.value='';render();
  var f=document.getElementById('qt');if(f)f.focus();
}

/* ================= 悬浮提示：标题被省略号截断时显示完整内容 ================= */
var TIPEL=null,TIPCUR=null;
function tipBox(){
  if(!TIPEL){TIPEL=document.createElement('div');TIPEL.id='tip';TIPEL.className='hide';document.body.appendChild(TIPEL);}
  return TIPEL;
}
function tipHide(){TIPCUR=null;if(TIPEL)TIPEL.classList.add('hide');}
function tipShow(el){
  var txt=el.getAttribute('data-tip');
  if(!txt)return false;
  /* 只在文本确实被截断（出现省略号）时才提示，未截断或无法测量时不打扰 */
  var cw=el.clientWidth||el.getBoundingClientRect().width||0;
  if(!el.scrollWidth||!cw)return false;
  if(el.scrollWidth-cw<=1)return false;
  var e=tipBox();
  e.textContent=txt;
  e.className='';
  var r=el.getBoundingClientRect();
  var vw=window.innerWidth||document.documentElement.clientWidth||0;
  var vh=window.innerHeight||document.documentElement.clientHeight||0;
  var w=e.offsetWidth,h=e.offsetHeight;
  var left=Math.min(Math.max(8,r.left),Math.max(8,vw-w-8));
  var top=r.bottom+8;
  if(top+h>vh-8)top=r.top-h-8;              /* 空间不够就翻到元素上方 */
  if(top<8)top=Math.min(r.bottom+8,vh-h-8);  /* 上方也放不下就贴着视口底部 */
  if(h+16>=vh)top=8;                        /* 极端矮视口：直接置顶 */
  else top=Math.max(8,Math.min(top,vh-h-8)); /* 最终钳制在视口内 */
  e.style.left=left+'px';e.style.top=top+'px';
  return true;
}
document.addEventListener('mouseover',function(e){
  var el=e.target;if(!el||!el.getAttribute)return;
  var t=(el.closest&&el.closest('[data-tip]'))||null;
  if(!t||t===TIPCUR)return;
  TIPCUR=null;
  if(tipShow(t))TIPCUR=t;else tipHide();
});
document.addEventListener('mouseout',function(e){
  var el=e.target;if(!el||!el.closest)return;
  var t=el.closest('[data-tip]');
  if(t&&t===TIPCUR)tipHide();
});
window.addEventListener('scroll',tipHide,true);
/* 时间线的横条是百分比布局，窗口一变宽窄端点的像素坐标就全变了 —— 连线要重画，否则停在旧位置 */
window.addEventListener('resize',function(){try{gOnResize();}catch(e){}});

document.getElementById('ver').textContent=VER;
document.title='日程管理 '+VER;
S=load();syncDomains();rmObj();
/* 恢复上次选择的「查看成员」（独立存储键）；失效时 vo() 会自动回落到本人 */
viewOwner=lsGet(VIEWKEY)||null;
save();render();
/* 工时计时器：每秒刷新顶栏走时徽标（空闲时 tmTick 立即返回，开销可忽略） */
tmStartTick();
/* 存储配额：异步取一次更精确的用量（失败不影响同步的估算值） */
try{storeEstimate();}catch(e){}
/* 自动备份：恢复上次选过的目录句柄（不支持的浏览器会自动降级为「导出 JSON」） */
try{bkInit();}catch(e){}
/* 启动时顺手清掉已到期的推迟记录：不清也不会错（到期即视为未推迟），
   但那张表会一直变长。 */
try{var _rm0=rmObj();if(_rm0.snooze)_rm0.snooze=snoozePurge(_rm0.snooze);}catch(e){}
if(remindOn()&&S.remind.popup&&remindNew(remindScope()).length){
  setTimeout(function(){remindDlg(true);},150);
}
/* 主动提醒推送（P0-3）：已被授予权限且开关打开时，开页面先推一轮，之后按间隔持续巡检。
   未授权 / 环境不支持时 notifReady() 为 false，这里与轮询都静默跳过，不影响其余功能。 */
if(notifReady()){
  notifStart();
  setTimeout(function(){try{notifTick();}catch(e){}},600);
}
window.__xlsx={buildXlsx:buildXlsx,buildMd:buildMd,collectExport:collectExport,zipStore:zipStore,crc32:crc32,
  /* 搜索结果导出（P2-6） */
  expQ:function(){return expQ;},setExpQ:function(v){expQ=!!v;},expQOn:expQOn,dlg:exportDlg,pickList:pickList};
window.__rmd={tierFor:tierFor,spanOf:spanOf,remindInfo:remindInfo,remindList:remindList,remindNew:remindNew,
  dayDiff:dayDiff,DEF_TIERS:DEF_TIERS,remindAck:remindAck,remindAcked:remindAcked,rmObj:rmObj,remindOn:remindOn,
  remindAckAll:remindAckAll,remindClearAck:remindClearAck,remindSetDlg:remindSetDlg,
  /* 临近兜底阈值（可配置，默认 2 天） */
  DEF_GUARANTEE:DEF_GUARANTEE,GUA_MAX:GUA_MAX,normGua:normGua,guaranteeDays:guaranteeDays,
  setGua:function(v){var rm=rmObj();rm.gua=normGua(v);return rm.gua;},
  remindDlg:remindDlg,saveRemindForm:saveRemindForm,vRmd:vRmd,remindTag:remindTag,
  /* 「今天 / 明天截止」的视觉分档（v2.42）：0=今天、1=明天、-1=其他；类名后缀 dt0 / dt1 */
  dueKind:dueKind,dueCls:dueCls,rboxCls:rboxCls,
  setEntry:function(v){entry=v;},setTab:function(v){ptab=v;},render:render,
  /* 稍后提醒（P2-8） */
  snoozed:remindSnoozed,snooze:remindSnooze,unsnooze:remindUnsnooze,until:remindSnoozeUntil,
  snoozeText:snoozeText,snoozeDlg:snoozeDlg,presets:function(){return SNOOZE_PRESETS;},
  purge:snoozePurge,get:function(){return rmSnooze();}};
/* 行内调整完成度（v2.41） */
window.__prg={pct:prgPct,paint:prgPaint,down:prgDown,move:prgMove,up:prgUp,
  lockReason:progLockReason,bar:progBarHtml,dragging:function(){return !!PRG;}};
window.__st={vStats:vStats,chartLine:chartLine,chartTwo:chartTwo,chartDonut:chartDonut,
  burnData:burnData,statPeriods:statPeriods,statIn:statIn,
  set:function(m){statMode=m;statAnchor=null;},mode:function(){return statMode;},
  anchor:function(v){statAnchor=v||null;},n:STAT_N,
  /* 工时准确度（P2-5） */
  estAcc:estAcc,accBars:accBars};
/* 日历订阅导出测试钩子（P1-④，v2.34） */
window.__ics={build:buildIcs,esc:icsEscape,fold:icsFold,bytes:icsBytes,date:icsDate,nextDay:icsNextDay,
  stamp:icsStamp,rrule:icsRRule,list:icsList,doExport:icsExport,name:icsFileName,desc:icsDesc};
/* 重复展开缓存 + 子任务联动测试钩子（P2-9 / P1-③，v2.35） */
window.__re={stats:function(){return {hits:RE_HITS,miss:RE_MISS,n:RE_MEMO_N,max:RE_MEMO_MAX};},
  clear:function(){RE_MEMO={};RE_MEMO_N=0;RE_HITS=0;RE_MISS=0;},sig:reSig,
  raw:recurExpandRaw};
window.__sub2={subProgress:subProgress,setProgress:setProgress};
/* 重复日程「例外」测试钩子（P1-②，v2.33） */
window.__occ={normSkipOcc:normSkipOcc,normMoveOcc:normMoveOcc,normEditOcc:normEditOcc,
  occSkipped:occSkipped,occView:occView,occNatural:occNatural,occDelDlg:occDelDlg,
  syncOccScope:syncOccScope,occNoteHtml:occNoteHtml,
  occ:function(){return dlgOcc;},scope:function(){return dlgScope;},
  setScope:function(v){dlgScope=v;}};
/* 存储配额诊断测试钩子（P0-1，v2.31） */
window.__store={lsSet:lsSet,lsErrClass:lsErrClass,lsProbeOk:lsProbeOk,storeBytes:storeBytes,storeUsage:storeUsage,
  fmtSize:fmtSize,storeStatusText:storeStatusText,storeEstimate:storeEstimate,
  showWarn:showWarn,hideWarn:hideWarn,updateStatus:updateStatus,bkUpdateStoreRow:bkUpdateStoreRow,
  err:function(){return {key:STORE_KEY_ERR,any:STORE_ERR,size:STORE_ERR_SIZE,ok:STORE_OK};},
  setErr:function(v){STORE_KEY_ERR=v;},quota:QUOTA_BYTES};
/* 测试钩子：桌面通知（P0-3）。NOTIF_MS 只读，测试里通过直接调用 notifTick 模拟巡检。 */
window.__ntf={notifSupported:notifSupported,notifPerm:notifPerm,notifReady:notifReady,
  notifFire:notifFire,notifTick:notifTick,notifTag:notifTag,notifHead:notifHead,notifBody:notifBody,
  notifFilter:notifFilter,notifTest:notifTest,notifStart:notifStart,notifStop:notifStop,
  notifPanelHtml:notifPanelHtml,cap:NOTIF_CAP,ms:function(){return NOTIF_MS;}};
window.__imp={parseMd:parseMd,parseJson:parseJson,parseXlsx:parseXlsx,buildImportPlan:buildImportPlan,
  applyImport:applyImport,zipEntries:zipEntries,toDate:toDate,isDate:isDate,numOrNull:numOrNull,
  nameKey:nameKey,rebuildImpPlan:rebuildImpPlan,importDlg:importDlg,renderImpRes:renderImpRes,
  getPending:function(){return IMP_PENDING;},setPending:function(v){IMP_PENDING=v;}};
window.__tip={tipShow:tipShow,tipHide:tipHide,box:function(){return TIPEL;},cur:function(){return TIPCUR;}};
/* 新增模块的测试钩子（仅用于自动化验证，不影响正常使用） */
window.__bk={snapshotObj:snapshotObj,parseSnapshot:parseSnapshot,normState:normState,bkDownload:snapshotText,
  bkApplyRestore:function(st){return bkApplyRestore(st);},bkDays:bkDays,bkNudgeCard:bkNudgeCard,
  backupDlg:backupDlg,state:function(){return bkState;},setState:function(v){bkState=v;},
  meta:function(){return bkMeta();},touch:touchForTest};
function touchForTest(at,file,count){bkTouch(at,file,count);}
window.__rp={buildReportText:buildReportText,rpRange:rpRange,rpCollect:rpCollect,reportDlg:reportDlg,
  rpWeeklySplit:rpWeeklySplit,fileName:reportFileName,
  /* 环比（P1-6） */
  rpPrevRange:rpPrevRange,rpMomBlock:rpMomBlock,rpBar:rpBar,momKeys:function(){return RP_MOM.map(function(x){return x[0];});},
  /* v2.48 归期口径 */
  basisOf:rpBasisOf,basisName:rpBasisLabel,anchorOf:rpAnchorOf,
  basis:function(){return rpBasis;},setBasis:function(b){rpBasis=rpBasisOf(b);},
  set:function(mode,anchor,src){rpMode=mode;rpAnchor=anchor;rpSrc=src;}};
window.__tr={trashAdd:trashAdd,trashRestore:trashRestore,trashDrop:trashDrop,trashPurge:trashPurge,
  trashCount:trashCount,trashDlg:trashDlg,trashLabel:trashLabel,trashItem:trashItem,
  clear:function(){S.trash=[];save();}};
window.__ch={depGraph:depGraph,findCycles:findCycles,depPending:depPending,waitTag:waitTag,
  vChain:vChain,depSelectHtml:depSelectHtml};
window.__g={vGantt:vGantt,gRange:gRange,gBarColor:gBarColor,setMode:function(m){gMode=m;},setSrc:function(s){gSrc=s;},
  /* 时间线增强（v2.30）：分页 / 筛选 / 分组 */
  gList:gList,gKeyOf:gKeyOf,gNameOf:gNameOf,gGroups:function(){return gGroups;},
  cap:function(){return GPAGE;},
  /* 依赖连线（P2-3） */
  range:gRange,drawArrows:gDrawArrows,edgeCount:gEdgeCount,arrowsOn:function(){return gArrows;},
  setArrows:function(v){gArrows=!!v;},edgeTotal:function(){return gEdgeTotal;},
  /* v2.39：窗口尺寸变化后重画连线（防抖） */
  onResize:gOnResize,
  set:function(o){o=o||{};
    if(o.mode!==undefined)gMode=o.mode;
    if(o.dom!==undefined)gDom=o.dom;
    if(o.group!==undefined)gGroup=o.group;
    if(o.src!==undefined)gSrc=o.src;
    if(o.page!==undefined)gPage=o.page;
    if(o.open!==undefined)gOpen=o.open;},
  get:function(){return {mode:gMode,dom:gDom,group:gGroup,src:gSrc,page:gPage};}};
/* 工时计时器测试钩子（v2.30） */
window.__tm={state:tmState,set:function(o){tmSave(o);tmSync();},start:tmStart,stop:tmStop,discard:tmDiscard,
  running:tmRunning,elapsed:tmElapsedMs,fmt:tmFmt,fmtShort:tmFmtShort,hours:tmHours,
  cands:tmCandidates,weekTotal:tmWeekTotal,dayList:tmDayList,normTimerDays:normTimerDays,
  dlg:timerDlg,sync:tmSync,key:function(){return TIMERKEY;}};
window.__clone={cloneTask:cloneTask,cloneDlg:cloneDlg};
/* 批量操作测试钩子（P2-1，v2.36） */
window.__bt={get:function(){return BATCH;},set:function(o){BATCH=o||{};},count:batchCount,ids:batchIds,clear:batchClear,
  toggle:batchToggle,has:batchHas,box:batchBoxHtml,selAll:batchSelAll,targets:batchTargets,preview:batchPreview,
  dlg:batchDlg,applyForm:batchApplyForm,bar:batchBarHtml,kinds:function(){return BATCH_KINDS;},
  setOwner:batchApplyOwner,setDomain:batchApplyDomain,setImp:batchApplyImp,setDone:batchApplyDone,
  shift:batchApplyShift,del:batchApplyDel,applySeries:batchSetSeries};
/* 键盘快捷键 / 撤销栈测试钩子（P2-2，v2.36） */
window.__kb={help:kbHelpDlg,shortcuts:function(){return KB_SHORTCUTS;},shiftBtn:kbShiftBtn,
  depth:undoDepth,undo:undoRestore,typing:kbTyping,dlgOpen:kbDlgOpen,
  /* reset 要同时把"基线"重置成当前状态，模拟刚打开页面的那一刻；
     只清栈不清基线的话，下一次 save 没有可对照的旧快照，等于撤销功能凭空失灵 */
  reset:function(){UNDO.length=0;PREV_JSON='';try{PREV_JSON=JSON.stringify(S);}catch(e){}},
  push:undoPush,
  prev:function(){return PREV_JSON;},max:UNDO_MAX};
/* 可访问性基础测试钩子（P2-10，v2.37） */
window.__a11y={focusables:a11yFocusables,dlgOpen:a11yDlgOpened,tab:a11yTab,
  lastFocus:function(){return A11Y_LAST;},opened:a11yDlgOpened};
/* 打印 / PDF 测试钩子（P2-4，v2.37） */
window.__pr={head:printHeadText,fill:fillPrintHead,doPrint:doPrint,viewName:viewName,range:printRangeText,
  stub:function(f){PRINT_FN=f;},calls:function(){return PRINT_CALLS;},last:function(){return PRINT_LAST;},
  el:function(){return document.getElementById('printhead');}};
/* 数据体检测试钩子（v2.30） */
window.__hl={scan:healthScan,scanCached:healthScanCached,fixGroup:healthFixGroup,fixAuto:healthFixAuto,dlg:healthDlg,
  card:healthCard,auto:healthAutoGroups,badge:healthBadgeCount,invalidate:healthInvalidate,
  get:function(){return HEALTH;},sev:HEALTH_SEV,seq:function(){return SAVE_SEQ;}};
window.__q={setQ:setQ,matchQ:matchQ,qCount:qCount,qstr:function(){return qstr;},tagsOf:tagsOf,
  qHay:qHay,subText:subText,
  /* 搜索增强（P1-4） */
  matchTerm:matchTerm,matchPos:matchPos,matchField:matchField,matchIs:matchIs,fieldText:fieldText,
  qSaves:qSaves,qSaveAdd:qSaveAdd,qSaveDel:qSaveDel,qSaveDlg:qSaveDlg,qSyntaxHtml:qSyntaxHtml,
  qSavePanelHtml:qSavePanelHtml,QKEY:function(){return QSAVEKEY;}};
window.__drag={dragDown:dragDown,dragMove:dragMove,dragUp:dragUp,cur:function(){return DRAG;}};
window.__dep={taskRow:taskRow,paneRow:paneRow};
/* 子任务测试钩子（仅用于自动化验证） */
window.__sub={subExportText:subExportText,parseItems:parseItems,subCount:subCount,subExpandHtml:subExpandHtml,
  normItems:normItems,getDlg:function(){return dlgItems;},setDlg:function(a){dlgItems=a;}};
/* 领域（可管理）测试钩子 */
window.__dom={syncDomains:syncDomains,domOf:domOf,domTag:domTag,getDomains:function(){return S.domains;},
  setDomains:function(a){S.domains=a;syncDomains();},hexToRgb:hexToRgb};
window.__pri={impOf:impOf,urgOf:urgOf,priScore:priScore,priOf:priOf,priRank:priRank,priBar:priBar,
  priLabel:priLabel,priPreview:priPreview,taskSort:taskSort,normImp:normImp,depDown:depDown,ddClear:ddClear,
  isDefer:isDefer,IMPORD:IMPORD,PRI:PRI,IMP:IMP};
/* 全局「查看成员」测试钩子 */
window.__view={vo:vo,isSelf:viewIsSelf,setView:setView,memName:memName,
  get:function(){return viewOwner;},set:function(v){viewOwner=v;}};
window.__home={homeExp:homeExp,paneSort:paneSort,paneList:paneList,paneRow:paneRow,render:render,
  vHome:vHome,remindDlg:remindDlg,setExp:function(k,v){homeExp[k]=v;},
  homePane:homePane,homeRange:homeRange,homeWindow:homeWindow,homeAsideHtml:homeAsideHtml,
  unitList:unitList,weekHeat:weekHeat,yearHeat:yearHeat,homeList:homeList,homeInit:homeInit,stat:stat,
  getWeek:function(){return homeWeek;},setWeek:function(v){homeWeek=v;},
  getDate:function(){return homeDate;},getMonth:function(){return homeMonth;},getYear:function(){return homeYear;}};
/* 方案 A「本期截止旁路区」测试钩子（v2.46） */
window.__aside={list:dueAsideList,card:dueAsideCard,byAside:listByAside,makeOcc:makeOcc,
  recurDates:recurDates,taskSort:taskSort,cmpPri:cmpPri,
  vDay:vDay,vWeek:vWeek,vMonth:vMonth,vYear:vYear,stat:stat};
