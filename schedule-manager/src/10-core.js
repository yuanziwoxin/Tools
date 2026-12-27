var KEY='sched-mgr-v2';
/* 全局「查看成员」偏好的独立存储键：它是界面视角，不属于业务数据，
   因此不进 S，也就不会被「导出数据 JSON / 一键恢复」带走或覆盖。 */
var VIEWKEY='sched-mgr-view';
/* 计时器运行态（正在给哪条日程计时、从何时开始）的独立存储键：
   它是"此刻的界面状态"而不是业务数据，因此不进 S——
   否则每次开始 / 停止计时都会改动业务快照，污染自动备份与导出。
   累计时长会写回任务的 actual 与 timerDays（那才是业务数据）。 */
var TIMERKEY='sched-mgr-timer';
var VER='v0.1.0';
var editId=null,dlgKind=null;
/* ---------- 存储写入失败原因诊断（P0-1，v2.31） ----------
   原来的 lsSet 用一个 catch(e) 吞掉所有异常，于是两种截然不同的故障被合并成同一句提示：
     ① 环境不允许写入（隐私模式 / 预览面板 / file:// 限制） → 提示「换系统浏览器」是对的；
     ② localStorage 写满（QuotaExceededError，约 5MB）     → 提示「换浏览器」完全无效，
        因为超的是数据本身的大小，换了浏览器照样写不进去。
   第 ② 种更危险：失败后数据静默退化为仅内存，用户按提示换浏览器重开，
   看到的是最后一次成功落盘的旧数据，期间改动凭空消失，却没有任何线索指向"数据太大"。
   因此这里把失败原因分类，配额类给出对症的补救（先导出备份 → 再清理腾空间）。 */
var MEM={},STORE_OK=true,lastSave=null;
var STORE_ERR='ok';        /* 任意键：最近一次写入的失败原因 ok | quota | blocked */
var STORE_KEY_ERR='ok';    /* 主数据键 KEY 的失败原因 —— 状态栏与告警条只看这个，
                              避免"主数据写满、随后一个小键写成功"把结论冲掉 */
var STORE_ERR_SIZE=0;      /* 失败时尝试写入的字符数，用于区分"太大"与"不让写" */
var QUOTA_BYTES=5*1024*1024;
/* 用一个极小的写入探测"这个存储到底还能不能写"：
   连几十字节都写不进去 → 说明环境根本不让写（隐私模式 / 预览面板 / 配额为 0）；
   小写入能成功 → 说明存储是好的，刚才是那份大数据放不下，即真的写满了。
   只在写入失败时调用一次，正常路径没有开销。 */
function lsProbeOk(){
  try{
    var t='__lsprobe__'+Date.now();
    localStorage.setItem(t,'1');localStorage.removeItem(t);
    return true;
  }catch(e){return false;}
}
function lsErrClass(e,v){
  if(!e)return 'blocked';
  var n=String(e.name||''),code=(e.code!==undefined)?+e.code:0;
  var quotaLike=(n==='QuotaExceededError'||n==='NS_ERROR_DOM_QUOTA_REACHED'||code===22||code===1014);
  if(!quotaLike)return 'blocked';
  /* Safari 隐私模式同样抛 QuotaExceededError（真实配额为 0），那不是"数据太大"。
     所以不能只凭异常名判断，要用上面的探针区分开。 */
  return lsProbeOk()?'quota':'blocked';
}
/* 当前业务数据 S 的落盘体积（字节）。localStorage 按 UTF-16 计，每字符约 2 字节。
   序列化整份 S 有成本，因此按 SAVE_SEQ 缓存：同一份快照只算一次。 */
var SB_CACHE={seq:-1,bytes:0};
function storeBytes(){
  if(SB_CACHE.seq===SAVE_SEQ)return SB_CACHE.bytes;
  var b=0;try{b=String(JSON.stringify(S)).length*2;}catch(e){}
  SB_CACHE={seq:SAVE_SEQ,bytes:b};
  return b;
}
function fmtSize(b){
  b=+b||0;
  if(b>=1024*1024)return (b/1024/1024).toFixed(1)+' MB';
  if(b>=1024)return (b/1024).toFixed(1)+' KB';
  return b+' B';
}
/* 占配额比例。navigator.storage.estimate() 是异步的且各浏览器支持不一，
   所以同步先用「S 的体积 / 约 5MB」给个估算，异步结果到了再存进 STORE_EST 供备份弹窗显示。 */
var STORE_EST=null;
function storeUsage(){
  var b=storeBytes();
  var total=QUOTA_BYTES,pct=b/total*100;
  if(STORE_EST&&STORE_EST.total){total=STORE_EST.total;pct=(STORE_EST.bytes/total*100);}
  return {pct:Math.min(100,Math.round(pct*10)/10),bytes:b,total:total,exact:!!(STORE_EST&&STORE_EST.total)};
}
function storeEstimate(){
  try{
    if(typeof navigator==='undefined'||!navigator.storage||!navigator.storage.estimate)return;
    var p=navigator.storage.estimate();
    if(p&&typeof p.then==='function'){
      p.then(function(est){
        if(est&&est.quota){
          STORE_EST={bytes:est.usage||0,total:est.quota};
          try{bkUpdateStoreRow();}catch(e){}
        }
      }).catch(function(){});
    }
  }catch(e){}
}
/* 每次 save() 递增：给「数据体检」这类需要全表扫描的派生结果做失效判断，
   避免它们被首页 render() 反复触发（render 在每次点击时都会跑）。 */
var SAVE_SEQ=0;
function lsGet(k){
  try{return localStorage.getItem(k);}
  catch(e){return Object.prototype.hasOwnProperty.call(MEM,k)?MEM[k]:null;}
}
function lsSet(k,v){
  try{
    localStorage.setItem(k,v);STORE_OK=true;
    STORE_ERR='ok';if(k===KEY)STORE_KEY_ERR='ok';
    return true;
  }catch(e){
    STORE_OK=false;MEM[k]=v;
    var cls=lsErrClass(e,v);
    STORE_ERR=cls;STORE_ERR_SIZE=(v==null?0:String(v).length);
    if(k===KEY)STORE_KEY_ERR=cls;
    return false;
  }
}
function fmtTime(d){return pad2(d.getHours())+':'+pad2(d.getMinutes())+':'+pad2(d.getSeconds());}
/* 状态栏要能区分「写满」与「不让写」——原来两者都显示成「受限，仅存内存」，
   于是用户看不出该去清理数据还是该换浏览器。 */
function storeStatusText(){
  if(STORE_KEY_ERR==='quota')return {t:'存储已满，未写入',bad:true};
  if(STORE_KEY_ERR==='blocked'||!STORE_OK)return {t:'受限，仅存内存',bad:true};
  return {t:'正常',bad:false};
}
function updateStatus(){
  var el=document.getElementById('statusbar');if(!el||!S)return;
  var s=storeStatusText(),u=storeUsage();
  el.innerHTML='版本号 <b>'+VER+'</b> · 浏览器存储：<b class="'+(s.bad?'bad':'')+'">'+s.t+'</b>'
    +' · 数据体积 <b>'+fmtSize(u.bytes)+'</b>（约占配额 '+u.pct+'%）'
    +' · 日程 <b>'+S.tasks.length+'</b> 条 · 最近保存 <b>'+(lastSave?fmtTime(lastSave):'尚未保存')+'</b>';
}
/* act 可选：{label,act} 在提示条上挂一个可点的补救按钮（配额告警用来直达导出）。 */
function showWarn(msg,act){
  var b=document.getElementById('warnbar');if(!b)return;
  b.innerHTML='';
  var d=document.createElement('span');d.textContent=msg;b.appendChild(d);
  if(act&&act.label&&act.act){
    var btn=document.createElement('button');
    btn.type='button';btn.className='btn mini';btn.style.marginLeft='10px';
    btn.setAttribute('data-act',act.act);btn.textContent=act.label;
    b.appendChild(btn);
  }
  b.classList.remove('hide');
}
function hideWarn(){
  var b=document.getElementById('warnbar');if(!b)return;
  b.classList.add('hide');b.innerHTML='';
}
function toast(msg){
  var t=document.getElementById('toast');if(!t)return;
  t.textContent=msg;t.classList.add('on');
  clearTimeout(t._tm);t._tm=setTimeout(function(){t.classList.remove('on');},2200);
}
function num(v){
  var s=String(v==null?'':v).trim();
  if(!s)return 0;
  s=s.replace(/[０-９]/g,function(c){return String.fromCharCode(c.charCodeAt(0)-65248);})
     .replace(/[．。]/g,'.').replace(/[，]/g,'.').replace(/[^\d.\-]/g,'');
  var n=parseFloat(s);
  return isNaN(n)?0:n;
}
/* 领域为可管理列表（v2.16 起支持增删改 + 自定义颜色），存于 S.domains=[{id,n,hex}]。
   DOMAIN 是派生映射，仅渲染期按 id 取 {n,hex,c}；domOf / domTag 提供安全取值与内联配色（浅底深字，兼容浅/深色主题）。 */
var DOMAIN={};
function hexToRgb(h){h=String(h||'').replace('#','');if(h.length===3)h=h.replace(/./g,function(c){return c+c;});var n=parseInt(h.slice(0,6),16);if(isNaN(n))return [180,178,169];return [(n>>16)&255,(n>>8)&255,n&255];}
function domStyle(hex){var c=hexToRgb(hex);return 'background:rgba('+c[0]+','+c[1]+','+c[2]+',.15);color:rgb('+Math.round(c[0]*.42)+','+Math.round(c[1]*.42)+','+Math.round(c[2]*.42)+')';}
function domTag(id){var d=domOf(id);return '<span class="tag" style="'+domStyle(d.hex)+'">'+esc(d.n)+'</span>';}
function domOf(id){var d=DOMAIN[id];if(d)return d;var f=S&&S.domains&&S.domains[0];return f?{id:f.id,n:f.n,hex:f.hex,c:'d-'+f.id}:{id:id||'other',n:'其他',hex:'#B4B2A9',c:'d-other'};}
function syncDomains(){DOMAIN={};if(S&&Array.isArray(S.domains))S.domains.forEach(function(d){DOMAIN[d.id]={n:d.n,hex:d.hex,c:'d-'+d.id};});}
var ST={done:{n:'已完成',c:'done',hex:'#1D9E75'},doing:{n:'进行中',c:'doing',hex:'#378ADD'},pending:{n:'未开始',c:'pending',hex:'#B4B2A9'},overdue:{n:'已超时',c:'overdue',hex:'#E24B4A'}};
var PERSONAL=[['home','首页'],['rmd','到期提醒'],['day','当日日程'],['week','当周日程'],['month','当月日程'],['year','当年日程'],['cal','日历'],['gantt','时间线'],['chain','阻塞链'],['stats','统计']];
var TEAMTAB=[['overview','团队概览'],['export','导出中心']];

var entry='personal',ptab='home',ttab='overview';
var cur=new Date(),curYear=new Date().getFullYear(),curMonth=new Date().getMonth()+1;
var calLevel='years',calY=null,calM=null,selDay=null,drill=null,S=null;
var yearPad={back:1,fwd:2};
/* 全局「查看成员」：个人日程管理所有功能的当前视角
   （首页 / 到期提醒 / 当日 / 当周 / 当月 / 当年 / 日历 / 时间线 / 阻塞链 / 导出 / 周报）。
   它与「身份」me() 解耦——只决定「看谁的日程」，不改变「我是谁」，
   因此「（我）」标记、成员管理里的「设为本人」仍以 me() 为准。
   null 表示跟随本人；指向已删除成员时由 vo() 自动回落到 me()。 */
var viewOwner=null,homeDate=null,homeWeek=null,homeMonth=null,homeYear=null;
/* 首页每块清单的展开状态：false=只显示前 N 条，true=全部展开 */
var homeExp={date:false,week:false,month:false,year:false};
/* 清单行内「子任务」展开状态：按日程 id 记录，true=原地展开勾选清单 */
var taskExp={};

function ds(d){var m=d.getMonth()+1,y=d.getDate();return d.getFullYear()+'-'+(m<10?'0':'')+m+'-'+(y<10?'0':'')+y;}
function pd(s){var a=String(s).split('-');return new Date(+a[0],+a[1]-1,+a[2]);}
function today(){return ds(new Date());}
function addD(d,n){var x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()+n);return x;}
function mon(d){var x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()-((x.getDay()+6)%7));return x;}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
/* 标题被截断时悬停显示完整内容（配合 data-tip 与 #tip 悬浮层） */
function tip(s){return (s==null||s==='')?'':' data-tip="'+esc(s)+'"';}
function uid(){return 'x'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);}
function pad2(n){return (n<10?'0':'')+n;}
function dstr(s){var d=pd(s);return (d.getMonth()+1)+'/'+d.getDate();}
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
function ymd(s){return String(s).slice(0,10);}
function isFuture(s){return ymd(s)>today();}
