/* =====================================================================
   自动备份 / 一键恢复
   思路与同级目录的「思维导图工具」一致：
     · File System Access API（Edge / Chrome 等 Chromium 浏览器）选一次目录，
       句柄存进 IndexedDB，之后无需再选；
     · 每次数据落盘后节流写入，写一篇「最新」快照 + 定期滚动的时代封存快照；
     · 双重保护：条数骤降（误删/清空）或多页面同时编辑时，不覆盖上一份好备份。
   ===================================================================== */
var BK_DIRNAME='日程备份';
var BK_DB='sched-mgr-autobackup', BK_STORE='kv';
var BK_LS=KEY+':backup';          // 上次备份的元信息（跨会话显示）
var BK_HB=KEY+':bkheart';         // 各页面的心跳，用于多页面防撞
var BK_LATEST='日程数据-最新.json';
var BK_ROTATE=30*60*1000;         // 滚动快照的最小间隔
var BK_KEEP=40;                   // 滚动快照保留份数
var BK_THROTTLE=3500;             // 改动后多久真正写盘
var bkRoot=null,bkDir=null,bkState='off';   // off / on / paused / unsupported
var bkLastAt=0,bkLastFile='',bkLastCount=-1,bkLastRot=0;
var bkTimer=null,bkBusy=false,bkDirName='';
var bkPageId='p'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
var bkNudgeOff=false;

/* ---------- 元信息与心跳 ---------- */
function bkMeta(){try{return JSON.parse(lsGet(BK_LS)||'{}')||{};}catch(e){return {};}}
function bkSetMeta(m){try{lsSet(BK_LS,JSON.stringify(m));}catch(e){}}
function bkLoadMeta(){
  var m=bkMeta();
  bkLastAt=m.at||0;bkLastFile=m.file||'';
  bkLastCount=(typeof m.count==='number')?m.count:-1;
  bkLastRot=m.rot||0;bkDirName=m.dir||'';
}
/* 任何形式的「我已备份过」都记一笔（含手动导出 JSON），供到期提醒判断 */
function bkTouch(at,file,count){
  bkLastAt=at||Date.now();
  if(file)bkLastFile=file;
  if(typeof count==='number')bkLastCount=count;
  var m=bkMeta();
  m.at=bkLastAt;m.file=bkLastFile;m.count=bkLastCount;m.rot=bkLastRot;m.dir=bkDirName;
  bkSetMeta(m);bkUpdateUI();
}
function bkBeat(){
  var m={};
  try{m=JSON.parse(lsGet(BK_HB)||'{}')||{};}catch(e){}
  var now=Date.now();
  Object.keys(m).forEach(function(k){if(now-(m[k]||0)>20000)delete m[k];});
  m[bkPageId]=now;
  try{lsSet(BK_HB,JSON.stringify(m));}catch(e){}
}
/* 是否还有另一个活着在用这份数据的页面 —— 有就不覆盖「最新」对应的共享文件 */
function bkOtherLive(){
  var m={};
  try{m=JSON.parse(lsGet(BK_HB)||'{}')||{};}catch(e){}
  var now=Date.now(),live=false;
  Object.keys(m).forEach(function(k){if(k!==bkPageId&&now-(m[k]||0)<=20000)live=true;});
  return live;
}
/* ---------- IndexedDB：存放目录句柄 ---------- */
function bkSupported(){
  return typeof window!=='undefined'&&typeof window.showDirectoryPicker==='function'&&typeof window.indexedDB!=='undefined'&&!!window.indexedDB;
}
function bkIdbReq(req){return new Promise(function(res,rej){req.onsuccess=function(){res(req.result);};req.onerror=function(){rej(req.error);};});}
function bkIdbOpen(){
  return new Promise(function(res,rej){
    var r;
    try{r=indexedDB.open(BK_DB,1);}catch(e){rej(e);return;}
    r.onupgradeneeded=function(){var db=r.result;if(!db.objectStoreNames.contains(BK_STORE))db.createObjectStore(BK_STORE);};
    r.onsuccess=function(){res(r.result);};
    r.onerror=function(){rej(r.error);};
  });
}
async function bkIdbPut(v){
  var db=await bkIdbOpen();
  var tx=db.transaction(BK_STORE,'readwrite');
  tx.objectStore(BK_STORE).put(v,'dir');
  await new Promise(function(r){tx.oncomplete=r;tx.onerror=r;});
}
async function bkIdbGet(){
  try{
    var db=await bkIdbOpen();
    var tx=db.transaction(BK_STORE,'readonly');
    var v=await bkIdbReq(tx.objectStore(BK_STORE).get('dir'));
    return v||null;
  }catch(e){return null;}
}
async function bkPerm(h,gesture){
  if(!h)return 'denied';
  if(!h.queryPermission)return 'granted';
  var opt={mode:'readwrite'};
  var p=await h.queryPermission(opt);
  if(p==='granted')return p;
  if(gesture&&p==='prompt'&&h.requestPermission){
    try{p=await h.requestPermission(opt);}catch(e){return 'denied';}
  }
  return p;
}
/* ---------- 快照内容 ---------- */
function snapshotText(){return JSON.stringify(snapshotObj(),null,2);}
function snapshotObj(){
  return {app:'sched-mgr',schema:2,ver:VER,at:new Date().toISOString(),
    tasks:(S&&S.tasks||[]).length,members:(S&&S.members||[]).length,
    goals:(S&&S.goals||[]).length,data:S};
}
function fileStamp(d){
  var p=pad2;
  return d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'-'+p(d.getHours())+p(d.getMinutes());
}
/* 校验待恢复文件：既接受 {...data:{...}} 包装，也接受裸的 {tasks:[]} */
function parseSnapshot(text){
  var o;
  try{o=JSON.parse(String(text).replace(/^\uFEFF/,''));}
  catch(e){return {err:'不是合法的 JSON 文件：'+e.message};}
  if(!o||typeof o!=='object'||Array.isArray(o))return {err:'文件内容不是一个对象'};
  var d=(o.data&&typeof o.data==='object')?o.data:o;
  if(!Array.isArray(d.tasks))return {err:'缺少 tasks 数组，请选择本工具导出的数据文件'};
  return {st:normState(d)};
}
function normState(d){
  /* 领域为可管理列表（v2.16 起存于 S.domains）：快照若自带 domains 则采用，
     否则沿用当前配置，避免恢复一个旧快照就把用户自定义领域冲掉 */
  var defDom=[{id:'work',n:'工作',hex:'#378ADD'},{id:'study',n:'学习',hex:'#7F77DD'},{id:'life',n:'生活',hex:'#1D9E75'}];
  var sd=(Array.isArray(d.domains)&&d.domains.length)?d.domains:((S&&Array.isArray(S.domains)&&S.domains.length)?S.domains:defDom);
  var st={v:2,me:d.me||'',groups:d.groups||[],members:d.members||[],goals:d.goals||[],
    tasks:Array.isArray(d.tasks)?d.tasks:[],trash:Array.isArray(d.trash)?d.trash:[],
    remind:d.remind||defRemind(),domains:sd};
  /* 兜底：快照里没有成员（或成员列表为空）时补一个「我」，
     否则 S.me 会指向不存在的人，之后所有个人视图都会查无此人 */
  if(!Array.isArray(st.members))st.members=[];
  if(!st.members.length){
    st.members=[{id:'m1',name:'我',group:'未分组'}];
    st.me='m1';
  }else if(!st.me||!st.members.filter(function(m){return m.id===st.me;})[0]){
    st.me=st.members[0].id;
  }
  st.tasks.forEach(function(t){
    if(!st.members.filter(function(m){return m.id===t.owner;})[0])t.owner=st.me;
    t.id=t.id||uid();
    t.date=ymd(t.date||today());
    t.due=t.due||t.date;
    var p=clamp(+t.progress||0,0,100);t.progress=p;t.status=p>=100?'done':(p>0?'doing':'todo');
    t.est=+t.est||0;t.actual=+t.actual||0;
    t.tags=normTags(t.tags);
    t.deps=Array.isArray(t.deps)?t.deps.filter(function(x){return typeof x==='string'&&x;}):[];
    t.blocked=!!t.blocked;t.blockNote=t.blockNote||'';
    t.imp=normImp(t.imp);
  });
  return st;
}
function bkApplyRestore(st){
  var backup=S;
  try{
    S=st;
    syncDomains();
    if(!memOf(S.me))S.me=(S.members[0]||{}).id||'m1';
    rmObj();trashPurge(S.trash);
    var ok=save();
    if(!ok){S=backup;render();alert('恢复失败：数据无法写入浏览器本地存储。\n已还原为恢复前的数据，未做任何改动。');return false;}
    /* 整份数据被替换，个人视角统一回到本人，并清掉存储里的成员偏好避免重开后不一致 */
    viewOwner=null;lsSet(VIEWKEY,'');
    homeDate=null;homeWeek=null;homeMonth=null;homeYear=null;drill=null;selDay=null;
    close();render();
    return true;
  }catch(e){
    S=backup;render();
    alert('恢复失败：'+(e&&e.message?e.message:e)+'\n已还原为恢复前的数据，未做任何改动。');
    return false;
  }
}
/* ---------- 写盘 ---------- */
async function bkPut(name,text){
  var fh=await bkDir.getFileHandle(name,{create:true});
  var w=await fh.createWritable();
  await w.write(text);
  await w.close();
}
async function bkCount(){
  try{
    var n=0;
    for await (var e of bkDir.entries()){if(e&&e[0])n++;}
    return n;
  }catch(e){return -1;}
}
async function bkPrune(){
  try{
    var names=[];
    for await (var e of bkDir.entries()){
      var nm=e&&e[0];
      if(nm&&/^日程数据-\d{8}-\d{4}\.json$/.test(nm))names.push(nm);
    }
    if(names.length<=BK_KEEP)return 0;
    names.sort();
    var del=names.slice(0,names.length-BK_KEEP),n=0;
    for(var i=0;i<del.length;i++){
      try{await bkDir.removeEntry(del[i]);n++;}catch(e){}
    }
    return n;
  }catch(e){return 0;}
}
async function bkWriteNow(manual){
  if(bkState!=='on'||!bkDir||bkBusy)return false;
  bkBusy=true;
  try{
    if(await bkPerm(bkDir,!!manual)!=='granted'){bkState='paused';bkUpdateUI();return false;}
    var cnt=S.tasks.length,txt=snapshotText();
    /* 保护一：条数骤降（误删 / 清空）时不覆盖上一份好备份 */
    var guard=(bkLastCount>0&&cnt<bkLastCount/2)||(bkLastCount>0&&cnt===0);
    /* 保护二：另一个页面也在编辑同一份数据时不抢同一个文件 */
    if(bkOtherLive())guard=true;
    var wrote=null,extra='';
    if(!guard){await bkPut(BK_LATEST,txt);wrote=BK_LATEST;}
    else extra='（检测到数据大幅变动或多页面同时编辑，本次不覆盖既有最新快照）';
    var now=Date.now(),file=wrote;
    if(manual||!bkLastRot||(now-bkLastRot)>BK_ROTATE){
      bkLastRot=now;
      file='日程数据-'+fileStamp(new Date())+'.json';
      await bkPut(file,txt);
      await bkPrune();
    }
    bkTouch(now,file||wrote||'',cnt);
    bkLastRot=bkLastRot||0;
    var m=bkMeta();m.rot=bkLastRot;bkSetMeta(m);
    if(manual)toast('已备份到 '+bkDirName+'\\'+file+extra);
    else if(extra)toast(extra.replace(/[（）]/g,''));
    return true;
  }catch(e){
    bkState='paused';bkUpdateUI();
    if(manual)toast('备份失败：'+(e&&e.message||e));
    return false;
  }finally{bkBusy=false;bkUpdateUI();}
}
function bkSchedule(){
  if(bkState!=='on')return;
  clearTimeout(bkTimer);
  bkTimer=setTimeout(function(){bkWriteNow(false);},BK_THROTTLE);
}
async function bkPick(){
  if(!bkSupported()){toast('当前浏览器不支持直接写入文件夹，请改用「导出 → 数据 JSON」手动备份');return;}
  try{
    var r=await window.showDirectoryPicker({id:'sched-mgr-backup-root',mode:'readwrite'});
    var d=await r.getDirectoryHandle(BK_DIRNAME,{create:true});
    bkRoot=r;bkDir=d;bkDirName=(r.name||'')+'\\'+BK_DIRNAME;
    await bkIdbPut({root:r,dir:d,name:r.name,at:Date.now()});
    bkState='on';bkLastRot=0;bkUpdateUI();
    await bkWriteNow(true);
    toast('自动备份已开启 → '+bkDirName);
  }catch(e){
    var n=e&&e.name;
    if(n==='AbortError')return;                       // 用户自己取消
    var blocked=n==='SecurityError'||/security|permission|denied|not allowed/i.test(String(e&&e.message||''));
    toast(blocked?'浏览器不允许本地网页直接写目录，请改用「导出 → 数据 JSON」手动保存'
                 :('开启失败：'+(e&&e.message||e)));
  }
}
async function bkResume(){
  if(!bkDir){bkPick();return;}
  if(await bkPerm(bkDir,true)==='granted'){
    bkState='on';bkUpdateUI();
    await bkWriteNow(true);toast('自动备份已恢复');
  }else toast('仍无写入权限，可重新选择目录');
}
function bkStop(){
  bkState='off';bkDir=null;bkRoot=null;bkDirName='';
  clearTimeout(bkTimer);bkUpdateUI();
  bkIdbPut(null).catch(function(){});
  toast('已关闭自动备份（本地存档仍在）');
}
async function bkInit(){
  bkLoadMeta();
  if(!bkSupported()){bkState='unsupported';bkUpdateUI();return;}
  var saved=await bkIdbGet();
  if(!saved||!saved.dir){bkState=bkLastAt?'off':'off';bkUpdateUI();return;}
  bkDir=saved.dir;bkRoot=saved.root||null;
  bkDirName=((saved.name||'')+'\\'+BK_DIRNAME);
  bkState=(await bkPerm(bkDir,false))==='granted'?'on':'paused';
  bkUpdateUI();
  if(bkState==='on')bkSchedule();
}
/* 手动导出一份 JSON（等于「拿得到文件」的备份，所有浏览器都可用） */
function bkDownload(){
  var name='日程数据-'+fileStamp(new Date())+'.json';
  download(new Blob([snapshotText()],{type:'application/json;charset=utf-8'}),name);
  bkTouch(Date.now(),name,S.tasks.length);
  bkNudgeOff=true;
  return name;
}
/* ---------- 界面 ---------- */
var BK_LABEL={off:'自动备份 · 未开启',on:'自动备份 · 已开启',paused:'自动备份 · 已暂停',unsupported:'自动备份 · 不可用'};
var BK_STATETXT={off:'还没开启',on:'已开启',paused:'权限已失效，点「恢复」',unsupported:'当前浏览器不支持'};
function bkUpdateUI(){
  var btn=document.getElementById('btn-bak');
  if(btn){
    btn.textContent=BK_LABEL[bkState]||BK_LABEL.off;
    btn.className='btn'+(bkState==='on'?' primary':'');
  }
  if(dlgKind!=='backup')return;
  var set=function(id,v){var el=document.getElementById(id);if(el)el.innerHTML=v;};
  set('bk-state',BK_STATETXT[bkState]||'');
  set('bk-dir',esc(bkDirName||'（未选择）'));
  set('bk-file',esc(BK_LATEST));
  set('bk-last',bkLastAt?new Date(bkLastAt).toLocaleString('zh-CN'):'（还没有备份过）');
  try{bkUpdateStoreRow();}catch(e){}
  var rs=document.getElementById('bk-resume');
  if(rs)rs.style.display=(bkState==='paused')?'':'none';
}
function bkRow(k,v){
  return '<div style="display:flex;gap:12px;justify-content:space-between;align-items:baseline;padding:6px 0;'
    +'border-bottom:0.5px solid rgba(0,0,0,.07);font-size:13px"><span style="color:#5F5E5A;flex:0 0 auto">'
    +esc(k)+'</span><b style="font-weight:500;text-align:right;word-break:break-all">'+v+'</b></div>';
}
/* 数据体积 / 占配额比例。navigator.storage.estimate() 是异步的，
   拿到更精确的数字后会回调这里刷新（弹窗没开时 set() 找不到节点，静默跳过）。 */
function bkUpdateStoreRow(){
  var el=document.getElementById('bk-store');if(!el)return;
  var u=storeUsage(),bad=u.pct>=80;
  el.innerHTML=fmtSize(u.bytes)+' / 约 '+fmtSize(u.total)
    +' · <b style="color:'+(bad?'#A32D2D':'#3C3C3A')+'">'+u.pct+'%</b>'
    +(u.exact?'':' <span style="color:#5F5E5A;font-weight:400">（估算）</span>')
    +(bad?' <span style="color:#A32D2D;font-weight:400">· 接近上限，建议清理后再继续录入</span>':'');
}
function backupDlg(){
  editId=null;dlgKind='backup';
  var h='<h3>自动备份</h3><div class="dsub">把整份数据（成员 / 目标 / 日程 / 提醒设置）写成 JSON 存到本机文件夹</div>';
  h+='<div class="fld" style="margin-bottom:14px">';
  h+=bkRow('状态','<span id="bk-state">—</span>');
  h+=bkRow('目标目录','<code id="bk-dir">—</code>');
  h+=bkRow('快照文件','<code id="bk-file">—</code>');
  h+=bkRow('上次备份','<span id="bk-last">—</span>');
  /* P0-1：让用户能看见"离写满还有多远"，而不是等到写入失败才第一次听说配额这回事 */
  h+=bkRow('数据体积 / 配额占用','<span id="bk-store">—</span>');
  h+='</div>';
  h+='<div class="note" style="margin-bottom:14px">'
    +'第一次点「选择目录」时，选中<b>本工具 HTML 文件所在的文件夹</b>，会自动在里面建 <code>'+esc(BK_DIRNAME)+'</code> 子目录。<br>'
    +'开启后每次改动会自动写入；此外每 '+Math.round(BK_ROTATE/60000)+' 分钟还会留一份带时间戳的滚动快照（最多保留 '+BK_KEEP+' 份）。<br>'
    +'数据大幅减少（如误删、清空）或检测到其他页面在同时编辑时，<b>不会覆盖</b>上一份快照，会自动另存新文件。<br>'
    +'需要 Edge / Chrome 等 Chromium 浏览器；不支持时请改用「导出 → 数据 JSON」手动保存。</div>';
  h+='<div class="dlg-ops" style="flex-wrap:wrap;gap:8px">';
  h+='<span style="display:flex;gap:8px;flex-wrap:wrap">'
    +'<button type="button" class="btn primary" data-act="bkpick">选择目录</button>'
    +'<button type="button" class="btn" data-act="bknow">立即备份</button>'
    +'<button type="button" class="btn" data-act="bkresume" id="bk-resume" style="display:none">恢复权限</button>'
    +'<button type="button" class="btn" data-act="bkrestore">从文件恢复</button>'
    +'<button type="button" class="btn" data-act="bkdownload">导出一份 JSON</button>'
    +'</span>';
  h+='<span style="display:flex;gap:8px"><button type="button" class="btn danger" data-act="bkoff">关闭备份</button>'
    +'<button type="button" class="btn" data-act="close">关闭</button></span>';
  h+='</div>';
  dialog(h);
  bkUpdateUI();
}
/* ---------- 首页提醒：太久没备份就提示一下 ---------- */
function bkDays(){
  if(!bkLastAt)return -1;
  return Math.floor((Date.now()-bkLastAt)/86400000);
}
function bkNudgeCard(){
  if(bkNudgeOff||!S)return '';
  var d=bkDays();
  if(d>=0&&d<7)return '';
  var head=(d<0)?'尚未备份过任何数据':'已经 '+d+' 天没有备份过数据了';
  var h='<div class="card" style="border-color:#F0D9A8;background:#FFFCF4"><h3 style="color:#854F0B">数据安全提醒</h3>';
  h+='<div class="sub">'+head+'。当前 <b>'+S.tasks.length+'</b> 条日程只存在这个浏览器里，清缓存 / 换设备就会丢失。</div>';
  h+='<div class="quick" style="margin-bottom:0"><button class="btn primary" data-act="backup" style="flex:0 0 auto">开启自动备份</button>'
    +'<button class="btn" data-act="bkdownload" style="flex:0 0 auto">立刻导出一份 JSON</button>'
    +'<button class="btn" data-act="bkskip" style="flex:0 0 auto">本次不再提示</button></div></div>';
  return h;
}
setInterval(bkBeat,8000);
bkBeat();
