function seed(){
  var t=new Date(),st={v:2,me:'m1',groups:['产品组','研发组','设计组'],remind:defRemind(),
    members:[{id:'m1',name:'我',group:'产品组'},{id:'m2',name:'张伟',group:'研发组'},{id:'m3',name:'李娜',group:'研发组'},
    {id:'m4',name:'王强',group:'研发组'},{id:'m5',name:'刘洋',group:'研发组'},{id:'m6',name:'陈静',group:'产品组'},
    {id:'m7',name:'赵敏',group:'设计组'},{id:'m8',name:'孙磊',group:'设计组'},{id:'m9',name:'周涛',group:'产品组'},{id:'m10',name:'吴芳',group:'设计组'}],
    goals:[],tasks:[],trash:[],
    domains:[{id:'work',n:'工作',hex:'#378ADD'},{id:'study',n:'学习',hex:'#7F77DD'},{id:'life',n:'生活',hex:'#1D9E75'}]};
  var Y=t.getFullYear();
  function g(o){o.id=uid();st.goals.push(o);return o.id;}
  var gq=g({title:'Q4 支付模块重构上线',period:'quarter',domain:'work',owner:'m1',start:Y+'-10-01',end:Y+'-12-31'});
  var gm=g({title:'完成机器学习课程',period:'month',domain:'study',owner:'m1',start:Y+'-10-01',end:Y+'-10-31'});
  var gl=g({title:'每周运动三次',period:'month',domain:'life',owner:'m1',start:Y+'-10-01',end:Y+'-10-31'});
  /* 周目标：以「本周一 ~ 本周日」为窗口，演示日 / 周视图的「本期目标」卡片 */
  var wm0=ds(mon(t)),we0=ds(addD(mon(t),6));
  var gw=g({title:'本周上线支付灰度',period:'week',domain:'work',owner:'m1',start:wm0,end:we0});
  function tk(title,domain,date,prog,owner,est,act,due,blk,note,tags){
    var o={id:uid(),title:title,domain:domain,date:date,due:due||date,est:est||1,actual:act||0,
      progress:prog,status:prog>=100?'done':(prog>0?'doing':'todo'),owner:owner||'m1',goal:'',
      blocked:!!blk,blockNote:note||'',tags:tags||[],deps:[],imp:'mid'};
    st.tasks.push(o);return o;
  }
  var td=ds(t),tm=ds(addD(t,1)),t2=ds(addD(t,2)),y1=ds(addD(t,-1)),y2=ds(addD(t,-2)),y3=ds(addD(t,-3));
  tk('评审 Q4 排期方案','work',td,100,'m1',2,2.5,'',0,'');
  tk('接口联调 · 支付模块','work',td,60,'m1',3,1.8,'',0,'');
  tk('整理季度述职材料','work',td,0,'m1',2,0,y1,1,'等待财务数据');
  tk('每日站会同步','work',td,100,'m1',0.5,0.5,'',0,'');
  tk('精读论文 Ch.4','study',td,100,'m1',1,1,'',0,'');
  tk('英语听力 30 分钟','study',td,0,'m1',0.5,0,'',0,'');
  tk('跑步 5 公里','life',td,0,'m1',1,0,'',0,'');
  tk('写支付模块单元测试','work',tm,0,'m1',3,0,'',0,'');
  tk('与设计确认结算页改版','work',tm,0,'m1',1,0,'',0,'');
  tk('机器学习作业 Week3','study',t2,0,'m1',2,0,'',0,'');
  tk('输出 Q4 需求文档','work',y1,100,'m1',3,3.5,'',0,'');
  tk('竞品调研 · 结算流程','work',y1,100,'m1',2,2,'',0,'');
  tk('课程视频 L12','study',y2,100,'m1',1,1.2,'',0,'');
  tk('游泳','life',y3,100,'m1',1,1,'',0,'');
  tk('读书 30 页','study',y3,0,'m1',0.5,0,y3,0,'');
  tk('跨部门对齐会','work',ds(addD(t,5)),0,'m1',1,0,'',0,'');
  tk('季度述职预演','work',ds(addD(t,9)),0,'m1',2,0,'',0,'');
  tk('支付灰度发布','work',ds(addD(t,16)),0,'m1',4,0,'',0,'');
  var LY=Y-1,NY=Y+1,PLAN=[
    [LY+'-03-12',100,'年报数据归档','work',2,2],[LY+'-03-20',100,'团队季度复盘','work',3,3],
    [LY+'-06-08',100,'年中述职','work',4,4.5],[LY+'-06-15',100,'课程结业考试','study',2,2],
    [LY+'-09-02',40,'旧系统迁移方案','work',6,3],[LY+'-09-18',100,'供应商评估','work',2,2],
    [LY+'-11-05',100,'年度总结','work',5,6],[LY+'-11-22',100,'读书计划收尾','study',1,1],
    [LY+'-12-30',100,'年度体检','life',1,1],
    [Y+'-01-15',100,'开年规划会','work',2,2],[Y+'-03-08',100,'Q1 复盘','work',3,2.5],
    [Y+'-05-20',100,'中期述职','work',3,3],[Y+'-07-11',70,'架构评审二期','work',5,3],
    [Y+'-08-19',100,'暑期休假','life',0,0],
    [NY+'-01-20',0,'新年 OKR 制定','work',3,0],[NY+'-03-15',0,'春季招聘','work',4,0],
    [NY+'-06-30',0,'半年度盘点','work',3,0],[NY+'-09-10',0,'技术大会分享','study',5,0],
    [NY+'-12-20',0,'年度规划','work',4,0]
  ];
  for(var i=0;i<PLAN.length;i++){var p=PLAN[i];tk(p[2],p[3],p[0],p[1],'m1',p[4],p[5],'',0,'');}
  st.tasks[0].goal=gq;st.tasks[1].goal=gq;st.tasks[6].goal=gl;st.tasks[4].goal=gm;
  /* 周目标也关联两条本周日程，让「本周目标」卡片的平均完成度有真实数据支撑 */
  st.tasks[7].goal=gw;st.tasks[15].goal=gw;
  /* 演示数据里带一点标签与前置依赖，新视图（时间线 / 阻塞链 / 搜索标签）首次打开就有内容 */
  st.tasks[0].tags=['评审','Q4'];st.tasks[1].tags=['支付','联调'];
  st.tasks[7].tags=['支付','测试'];st.tasks[8].tags=['设计'];st.tasks[9].tags=['课程'];
  st.tasks[11].tags=['调研'];st.tasks[16].tags=['Q4','发布'];
  /* 支付灰度发布 → 等「接口联调」+「单元测试」；单元测试 → 等「接口联调」；
     述职预演 → 等「输出 Q4 需求文档」（已完成，用来演示依赖自动解除） */
  st.tasks[17].deps=[st.tasks[1].id,st.tasks[7].id];
  st.tasks[7].deps=[st.tasks[1].id];
  st.tasks[16].deps=[st.tasks[10].id];
  /* 重要度示例：让首页首次打开就能同时看到 P1 / P2 / P3 三档
     —— 接口联调（今天·高）、述职材料（已超时·高）、单元测试（明天·高）→ P1；
        支付灰度发布（16 天后·高）→ P2，随时间临近会自动升到 P1；
        跨部门对齐会 / 述职预演（中）→ P2；站会 / 听力 / 跑步（低）→ P3 */
  st.tasks[1].imp='high';st.tasks[2].imp='high';st.tasks[7].imp='high';st.tasks[17].imp='high';
  st.tasks[15].imp='mid';st.tasks[16].imp='mid';
  st.tasks[3].imp='low';st.tasks[5].imp='low';st.tasks[6].imp='low';
  var others=['m2','m3','m4','m5','m6','m7','m8','m9','m10'];
  var titles=['支付网关压测','订单状态机改造','风控规则接入','对账脚本优化','需求优先级排序','结算页视觉稿','支付成功页改版','数据埋点方案','图标资源整理'];
  for(var w=0;w<4;w++){
    for(var j=0;j<others.length;j++){
      var base=addD(mon(t),-7*w);
      var progs=[0,45,70,100,100,100,80,30,100,55];
      var pr=progs[(j+w)%10];
      var dd=ds(addD(base,j%5));
      tk(titles[j]+(w?' · W'+(4-w):''),'work',dd,pr,others[j],2+(j%3),pr===100?2+(j%3):Math.round((2+(j%3))*pr/100)/1,'',(pr===30),pr===30?'等待上游接口':'');
    }
  }
  return st;
}
function load(){
  var raw=null;
  raw=lsGet(KEY)||lsGet('sched-mgr-v1');
  if(raw){
    try{
      var o=JSON.parse(raw);
      if(o&&o.tasks){
        o.groups=o.groups||[];o.members=o.members||[];o.goals=o.goals||[];
        o.trash=Array.isArray(o.trash)?o.trash:[];
        /* 领域为可管理列表：旧存档没有 domains 时补齐默认三档；异常项（缺 id/名称/非法颜色）一律过滤并重补默认 */
        o.domains=(Array.isArray(o.domains)&&o.domains.length)?o.domains.filter(function(d){return d&&d.id&&d.n;}).map(function(d){
          return {id:String(d.id),n:String(d.n),hex:/^#[0-9a-fA-F]{6}$/.test(d.hex)?d.hex:'#378ADD'};
        }):[{id:'work',n:'工作',hex:'#378ADD'},{id:'study',n:'学习',hex:'#7F77DD'},{id:'life',n:'生活',hex:'#1D9E75'}];
        o.tasks.forEach(normTask);
        o.remind=o.remind||defRemind();
        trashPurge(o.trash);
        return o;
      }
    }catch(e){}
  }
  return seed();
}
function normRecur(v){
  if(!v||!v.f||v.f==='none')return {f:'none'};
  var ok={d:1,w:1,m:1,y:1};
  return {f:ok[v.f]?v.f:'none',end:/^\d{4}-\d{2}-\d{2}$/.test(String(v.end||''))?v.end:'',step:Math.max(1,(+v.step||1))};
}
function normTags(v){
  if(!v)return [];
  var arr=Array.isArray(v)?v:String(v).split(/[,，;；]/);
  var out=[],seen={};
  for(var i=0;i<arr.length;i++){
    var s=String(arr[i]).trim().replace(/\s+/g,' ');
    if(!s||s.length>16)s=s.slice(0,16);
    if(!s||seen[s])continue;
    seen[s]=1;out.push(s);
    if(out.length>=8)break;
  }
  return out;
}
/* 子任务清单归一化：只保留一层；每项 {t:文本(≤120),done:布尔}；总数 ≤20；
   子任务不设独立日期 / 负责人 / 依赖 / 提醒 / 标签，也不参与统计口径，因此这里只做最简单的文本+勾选。 */
function normItems(v){
  if(!Array.isArray(v))return [];
  var out=[];
  for(var i=0;i<v.length&&out.length<20;i++){
    var it=v[i];if(!it||it.t==null)continue;
    var t=String(it.t).replace(/\s+/g,' ').trim().slice(0,120);
    if(!t)continue;
    out.push({t:t,done:!!it.done});
  }
  return out;
}
/* 计时记录归一化：{'YYYY-MM-DD': 小时数}
   只按天累计（而不是保存每次会话的起止时间戳）：若逐条保存会话，
   长期使用会显著推高本地存储占用，而"整份数据"要受 localStorage 约 5MB 的限制；
   按天存体积约是逐条存的 1/20，且周报 / 统计要的正是"某天投入了多少"。 */
function normTimerDays(v){
  if(!v||typeof v!=='object'||Array.isArray(v))return {};
  var keys=[];
  for(var k in v)if(/^\d{4}-\d{2}-\d{2}$/.test(k))keys.push(k);
  keys.sort();
  if(keys.length>180)keys=keys.slice(keys.length-180);   /* 超过 180 天丢弃最早的 */
  var out={};
  for(var i=0;i<keys.length;i++){
    var n=+v[keys[i]];
    if(!isFinite(n)||n<=0)continue;
    out[keys[i]]=Math.round(n*100)/100;
  }
  return out;
}
/* 单条日程的归一化：把旧存档 / 脏数据补齐成规范形态。
   抽成独立函数是为了让「加载时」和「数据体检修复时」**共用同一段逻辑**，
   避免两处规则漂移（体检修完与重新加载后的结果必须一致）。 */
/* =====================================================================
   完成时间 doneAt（P1-①）
   之前只记「计划日 / 截止日 / 当前完成度」，所以所有趋势类图表都只能
   **按计划日推算**：10/1 计划、10/20 才完成的任务会把成绩记在 10 月初头上；
   燃尽图则假设每条都在自己的截止日完成 —— 提前完成与拖到最后一天完成的曲线形状一样。
   有了 doneAt 之后：趋势按真实完成日分桶、燃尽按真实完成时刻递减，
   「平均完成周期 / 准时率 / 滞留时长」这一整类复盘指标才可能存在。

   兼容策略（关键）：旧存档没有 doneAt → 统计自动回落到推算口径，并在页面上
   标注覆盖率，两套口径**不混算**；因此不存在"必须停用等迁移"的问题。

   重复日程的单次完成另存**并行映射** doneOccAt：{发生日期: 时间戳}。
   刻意保持 doneOcc 仍是 string[]（零迁移风险），而不是把它改成对象数组。
   ===================================================================== */
function isoLocal(ms){
  var d=new Date(ms);
  return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate())
    +'T'+pad2(d.getHours())+':'+pad2(d.getMinutes())+':'+pad2(d.getSeconds());
}
function normDoneAt(v){
  if(v==null||v==='')return null;
  var s=String(v).trim();
  if(!/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?/.test(s))return null;
  var ms=new Date(s.replace(' ','T')).getTime();
  if(!isFinite(ms))return null;
  return isoLocal(ms);
}
function normDoneOccAt(v){
  var o={};
  if(!v||typeof v!=='object'||Array.isArray(v))return o;
  Object.keys(v).forEach(function(k){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(k))return;
    var ms=+v[k];
    if(!isFinite(ms)||ms<=0)return;
    o[k]=ms;
  });
  return o;
}
/* 有效完成日期：优先真实完成时刻；缺失时回落到计划日（这就是"推算"口径） */
function doneDateOf(t){
  if(t&&t.doneAt)return String(t.doneAt).slice(0,10);
  return ymd(t&&t.date);
}
function doneIsReal(t){return !!(t&&t.doneAt);}
/* 展示用：2026-10-12T14:30:11 → 2026-10-12 14:30（导出列与弹窗都用它，保持同一写法） */
function doneAtText(v){
  var s=String(v==null?'':v);
  if(!/^\d{4}-\d{2}-\d{2}/.test(s))return '';
  return s.slice(0,10)+((s.length>=16)?(' '+s.slice(11,16)):'');
}
/* 完成 / 取消完成的**唯一**写入点。凡是改完成度的地方都必须走这里，
   否则 doneAt 会悄悄漏写，统计又退回推算口径。
   已经处于完成状态时不覆盖原有 doneAt —— 否则每保存一次就把完成时间刷新成"刚才"。 */
function setProgress(t,p,ms){
  p=clamp(+p||0,0,100);
  var was=(+t.progress||0)>=100;
  t.progress=p;
  t.status=p>=100?'done':(p>0?'doing':'todo');
  if(p>=100&&!was)t.doneAt=isoLocal(ms==null?Date.now():ms);
  else if(p<100&&was)t.doneAt=null;
  return t;
}
/* ---------- 子任务参与完成度（P1-③） ----------
   开启时完成度 = round(已勾子任务 / 子任务总数 × 100)，由子任务推导。
   没有子任务时返回 null（而不是 0）—— 否则"没有子任务"会被算成"0% 完成"，
   一打开就把手填进度清零，那比不联动更糟。 */
function subProgress(t){
  var its=(t&&t.items)?t.items:[];
  if(!its.length)return null;
  var d=0;
  for(var i=0;i<its.length;i++)if(its[i]&&its[i].done)d++;
  return Math.round(d/its.length*100);
}
/* 开关是**三态**（v2.38）：
     · undefined / null —— 用户没拨过，按「有没有子任务」推导默认值：
         有子任务 → 默认**开**（勾掉子任务进度就该跟着动，这是用户的直观预期）；
         没有子任务 → 默认关（没东西可联动，开了只会把手填进度清零）。
     · true / false —— 用户自己拨过，一律以用户为准，不被推导值覆盖。
   唯一例外是**迁移保护**：手动标成"已完成"、且一个子任务都没勾过的日程不让默认的
   "开"把它悄悄打回未完成 —— 静默倒退比不变更难发现。一旦用户开始勾子任务，
   就以实算值为准（那一刻是用户自己的动作，回落是预期的）。 */
function autoPOn(t){
  if(!t||typeof t!=='object')return false;
  if(t.autoP!==undefined&&t.autoP!==null)return !!t.autoP;   /* 用户拨过 → 尊重用户 */
  if(!(t.items&&t.items.length))return false;                /* 没子任务 → 关 */
  var sp=subProgress(t);
  if(sp==null)return false;
  if((+t.progress||0)>=100&&sp===0)return false;             /* 迁移保护 */
  return true;
}
function normTask(t){
  if(!t||typeof t!=='object')return t;
  t.due=t.due||t.date||'';
  var p=clamp(+t.progress||0,0,100);t.progress=p;t.status=p>=100?'done':(p>0?'doing':'todo');
  t.tags=normTags(t.tags);
  t.recur=normRecur(t.recur);
  t.doneOcc=normDoneOcc(t.doneOcc);
  /* 完成时间（P1-①）：非法值置 null；doneOccAt 是并行映射，不进 doneOcc */
  t.doneAt=normDoneAt(t.doneAt);
  t.doneOccAt=normDoneOccAt(t.doneOccAt);
  /* 重复日程的例外（P1-②）：与 doneOcc 同级挂在锚点上，不进 recur 规则 */
  t.skipOcc=normSkipOcc(t.skipOcc);
  t.moveOcc=normMoveOcc(t.moveOcc);
  t.editOcc=normEditOcc(t.editOcc);
  t.deps=Array.isArray(t.deps)?t.deps.filter(function(x){return typeof x==='string'&&x;}):[];
  /* 子任务：旧存档没有 items / note，统一补齐；每项不超过 120 字、总数不超过 20、note 不超过 500 */
  t.items=normItems(t.items);
  /* 子任务参与完成度（P1-③）：undefined = "用户没拨过"，这里刻意保留三态，
     压成 false 就等于永久关掉了"有子任务就默认联动"这条推导。 */
  if(t.autoP!==undefined&&t.autoP!==null)t.autoP=!!t.autoP;
  /* 开关开着就以子任务为准写实进度。这里**不补 doneAt**——载入时刻不等于完成时刻，
     凭空填一个会让"平均完成周期"这类指标失真；没有真实完成时间时统计会自动退回推算口径。 */
  if(autoPOn(t)){
    var sp=subProgress(t);
    if(sp!=null){var p0=clamp(+sp||0,0,100);t.progress=p0;t.status=p0>=100?'done':(p0>0?'doing':'todo');}
  }
  t.note=typeof t.note==='string'?t.note.slice(0,500):'';
  /* 优先级：旧存档没有 imp 字段，统一按「中」补齐（紧急度本来就是实时推导的，无需迁移） */
  t.imp=normImp(t.imp);
  /* 计时记录（v2.30）：按天累计的实际投入小时数 + 最近一次会话的起止时间戳 */
  t.timerDays=normTimerDays(t.timerDays);
  t.lastTimer=(t.lastTimer&&typeof t.lastTimer==='object'&&isFinite(+t.lastTimer.s)&&isFinite(+t.lastTimer.e))
    ?{s:+t.lastTimer.s,e:+t.lastTimer.e}:null;
  return t;
}
function save(){
  SAVE_SEQ++;
  var json='';try{json=JSON.stringify(S);}catch(e){}
  /* 撤销栈（P2-2）：PREV_JSON 是上一次落盘时的快照，也就是"本次修改之前"的状态。
     放在这里而不是散在各个按钮里，是因为 save() 是唯一的写入点，漏不掉。 */
  undoPush(PREV_JSON,json);
  PREV_JSON=json;
  var okw=lsSet(KEY,json);
  if(okw){
    lastSave=new Date();
    /* 写入恢复正常就把上一次的告警撤掉，避免"已经好了还一直红着"误导判断 */
    hideWarn();
  }else if(STORE_KEY_ERR==='quota'){
    /* 配额写满：原来也被报成「环境不允许写入」并让用户换浏览器——那是无效的补救，
       因为超的是数据本身的大小。这里给出对症的处理顺序：先导出备份，再清理腾空间。 */
    showWarn('注意：浏览器本地存储已写满，本次修改没能保存（当前数据约 '+fmtSize(storeUsage().bytes)
      +'，localStorage 上限通常约 5 MB）。此刻的修改只存在内存里，刷新或关闭页面就会丢失。'
      +'请先导出一份 JSON 备份，再清理回收站、删掉已完成的旧日程腾出空间。'
      +'注意：换浏览器是无效的——问题出在数据大小，不在浏览器。',
      {label:'立刻导出一份 JSON',act:'bkdownload'});
  }else{
    showWarn('注意：当前环境不允许写入浏览器本地存储（常见于预览面板、隐私模式或某些浏览器的 file:// 限制）。此刻的修改只在内存中生效，刷新或关闭页面会丢失。请用系统浏览器（Chrome / Edge）直接双击打开本文件，数据才能长期保存。');
  }
  updateStatus();
  /* 每次落盘都顺带排一次自动备份（内部有节流，不会每敲一个字就写文件） */
  try{bkSchedule();}catch(e){}
  return okw;
}
function me(){return S.me||'m1';}
/* ---------- 全局「查看成员」（vo = view owner） ----------
   vo() 是所有个人日程视图的取数口径：myTasks / 首页 / 提醒 / 日历 / 时间线 / 阻塞链 /
   个人导出 / 周报都会跟随它，从而做到「切一个成员，整套个人日程管理一起联动」。
   它不改变身份 me()：想改「我是谁」请用成员管理里的「设为本人」。
   选择失效（成员被删 / 首次打开）时回落到 me()，因此永远返回一个有效成员 id。 */
function vo(){return (viewOwner&&memOf(viewOwner))?viewOwner:me();}
function viewIsSelf(){return vo()===me();}
function setView(id){
  viewOwner=(id&&memOf(id))?id:null;
  lsSet(VIEWKEY,viewOwner||'');
  render();
}
function memName(id){for(var i=0;i<S.members.length;i++)if(S.members[i].id===id)return S.members[i].name;return '未分配';}
function memOf(id){for(var i=0;i<S.members.length;i++)if(S.members[i].id===id)return S.members[i];return null;}
function goalTitle(id){for(var i=0;i<S.goals.length;i++)if(S.goals[i].id===id)return S.goals[i].title;return '';}
/* ---------- 目标体系落地（P0-2）：按时间窗筛选「本期目标」 ----------
   季度 / 月度 / 周目标此前只在 vYear 里出现一小部分（且只看 period==='year' 的年目标），
   于是「非年目标」等于没有视图。这里统一按窗口取：目标区间 [start,end] 与窗口有交集即为「本期」。
   periods 可传数组做粒度过滤（日/周看短周期，月/年看长周期），不传则不限。 */
function goalsForRange(a,b,owner,periods){
  return S.goals.filter(function(g){
    if(g.owner!==owner)return false;
    if(periods&&periods.indexOf(g.period)<0)return false;
    return g.start<=b && g.end>=a;
  });
}
/* 目标进度只统计「负责人本人」的锚点日程（myTasksRaw 不过滤 search，也不含重复展开出的实例），
   避免同一个重复日程被按天数多次计入完成度。 */
function goalRelTasks(gid){return myTasksRaw().filter(function(t){return t.goal===gid;});}
/* 超时判定是全局口径：统计 / 超时卡片 / 甘特图 / 周报风险项 / 排序置顶都走这里。
   「延后/不做」是用户显式声明不要这条日程了，因此不再计入超时——单一改动点即可让全站一致。 */
function isOverdue(t){return (+t.progress||0)<100&&!isDefer(t)&&t.due&&ymd(t.due)<today();}
function tState(t){var p=+t.progress||0;if(p>=100)return 'done';if(isOverdue(t))return 'overdue';return p>0?'doing':'pending';}
function taskById(id){var real=realId(id);for(var i=0;i<S.tasks.length;i++)if(S.tasks[i].id===real)return S.tasks[i];return null;}
/* ---------- 日程克隆（P1-7）----------
   定位是「模板复用」：把一条日程当作模板，复制出一份新的去做另一天 / 另一件事。
   因此只拷**业务配置**，不拷**进度状态**：
     - 完成度、实际工时默认归零（副本是一条全新的待办，不是原文的延续）；
     - 前置依赖不带——原文的依赖指向别的时间点，跟着复制会凭空造出跨期连带；
     - 阻塞标记与原因清空（同上，属于「当时那次」的状态）；
     - 其余字段（领域 / 负责人 / 目标 / 标签 / 重要度 / 重复规则 / 子任务 / 备注）全部沿用。
   opt.keep=true 时保留完成度、实际工时与子任务勾选，用于「整段照搬」的场景。 */
function cloneTask(id,opt){
  var src=taskById(id);if(!src)return null;
  opt=opt||{};
  var keep=!!opt.keep;
  var nd=String(opt.date||ymd(src.date)).slice(0,10);
  var ndue=String(opt.due||opt.date||ymd(src.due||src.date)).slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(nd))nd=ymd(src.date);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(ndue))ndue=nd;
  if(ndue<nd)ndue=nd;                       /* 截止日不能早于计划日 */
  var pr=keep?(+src.progress||0):0;
  var c={id:uid(),title:src.title,domain:src.domain,date:nd,due:ndue,
    est:+src.est||0,actual:keep?(+src.actual||0):0,
    progress:pr,status:pr>=100?'done':(pr>0?'doing':'todo'),
    owner:src.owner,goal:src.goal||'',blocked:false,blockNote:'',
    tags:normTags((src.tags||[]).slice()),deps:[],
    imp:normImp(src.imp),recur:normRecur(src.recur),
    items:normItems((src.items||[]).map(function(it){return {t:it.t,done:(keep&&!!it.done)};})),
    /* 开关本身跟着副本走（这是"怎么算进度"的偏好），具体百分比由复制过来的勾选状态决定：
       不保留完成度时子项全清，autoP 自然算出 0%，与 progress:0 一致，不会自相矛盾。
       同为三态：原件没拨过开关时副本也保持"未拨过"，将来补子任务仍会自动联动。 */
    autoP:(src.autoP===undefined||src.autoP===null)?undefined:!!src.autoP,
    note:src.note||'',
    /* 完成时间随「是否保留完成度」一起走：进度归零的副本不该带着原件的完成时刻 */
    doneAt:(keep&&pr>=100)?(normDoneAt(src.doneAt)||isoLocal(Date.now())):null,
    doneOccAt:{},
    /* 例外（P1-②）绑的是原件原有的发生日期，跟副本无关，一概不带 */
    skipOcc:[],moveOcc:{},editOcc:{},
    /* 计时记录不随副本走：那段时间是花在原件上的，复制过去等于凭空多出工时 */
    timerDays:{},lastTimer:null};
  S.tasks.push(c);save();
  return c;
}
/* 取数入口分两层：Raw 是完整数据（导出 / 导入 / 统计口径用），
   带 filt 的版本受顶部搜索框过滤，因此视图层统一用 allTasks / myTasks 即可自动跟随搜索。
   「个人范围」= 当前查看成员 vo()：顶部切换成员后，日 / 周 / 月 / 年 / 日历 / 时间线 /
   阻塞链 / 个人导出 / 周报 都会随之联动。 */
function allTasksRaw(){return S.tasks;}
function myTasksRaw(){return S.tasks.filter(function(t){return t.owner===vo();});}
function allTasks(){return filt(allTasksRaw());}
function myTasks(){return filt(myTasksRaw());}
/* 依赖未完成 → 派生阻塞（与手工「阻塞」标记互补） */
function depsOf(t){return Array.isArray(t.deps)?t.deps:[];}
function depPending(t){
  var out=[];
  depsOf(t).forEach(function(id){
    var d=taskById(id);
    if(d&&(+d.progress||0)<100)out.push(d);
  });
  return out;
}
function depBlocked(t){return depPending(t).length>0;}

function unitOf(t,dim){
  var d=String(t.date).slice(0,10);
  if(dim==='year')return d.slice(0,4);
  if(dim==='month')return d.slice(0,7);
  return d;
}
function unitLabel(u,dim){
  if(dim==='year')return u+' 年';
  if(dim==='month'){var a=u.split('-');return a[0]+' 年 '+(+a[1])+' 月';}
  return u;
}
function relUnit(u,dim){
  var tn=today();
  if(dim==='year'){var y=tn.slice(0,4);return u<y?'past':(u>y?'future':'current');}
  if(dim==='month'){var m=tn.slice(0,7);return u<m?'past':(u>m?'future':'current');}
  return u<tn?'past':(u>tn?'future':'current');
}
function stat(list){
  var s={total:list.length,done:0,doing:0,pending:0,overdue:0,est:0,act:0,
    /* 真实完成口径（P1-①）：只统计带 doneAt 的已完成项，缺失的一律不参与，
       这样"平均完成周期 / 准时率"里不会掺进推算值。 */
    doneReal:0,cycSum:0,onTime:0};
  for(var i=0;i<list.length;i++){
    var t=list[i],p=+t.progress||0;
    s.est+=(+t.est||0);s.act+=(+t.actual||0);
    if(p>=100){
      s.done++;
      if(t.doneAt){
        s.doneReal++;
        var dDone=String(t.doneAt).slice(0,10);
        var cyc=Math.round((pd(dDone)-pd(ymd(t.date)))/86400000);
        s.cycSum+=(cyc<0?0:cyc);
        if(dDone<=ymd(t.due||t.date))s.onTime++;
      }
    }
    else{if(isOverdue(t))s.overdue++;if(p>0)s.doing++;else s.pending++;}
  }
  s.rate=s.total?Math.round(s.done/s.total*100):0;
  s.avg=0;if(s.total){var sum=0;for(var j=0;j<list.length;j++)sum+=(+list[j].progress||0);s.avg=Math.round(sum/s.total);}
  /* 没有真实完成时间时给 null（展示成「暂无」）——给 0 会被误读成"平均 0 天完成" */
  s.avgCyc=s.doneReal?Math.round(s.cycSum/s.doneReal*10)/10:null;
  s.onRate=s.doneReal?Math.round(s.onTime/s.doneReal*100):null;
  s.covPct=s.done?Math.round(s.doneReal/s.done*100):0;
  return s;
}
function dotsFor(list,u,dim){
  var rel=relUnit(u,dim),out=[];
  if(!list.length)return {rel:rel,dots:[]};
  var s=stat(list);
  if(rel==='past'){
    if(s.done===s.total)out.push('green');
    else{if(s.overdue)out.push('red');if(s.doing)out.push('blue');if(!out.length)out.push('gray');}
  }else if(rel==='current'){
    if(s.overdue)out.push('red');
    if(s.doing)out.push('blue');
    if(s.pending)out.push('gray');
    if(!out.length)out.push('green');
  }else{
    if(s.pending)out.push('gray');
    if(s.doing)out.push('blue');
    if(s.overdue)out.push('red');
  }
  return {rel:rel,dots:out};
}
var DOTN={red:'有超时未完成',blue:'有进行中',gray:'有未开始',green:'全部已完成'};
function dotHtml(d){var h='';for(var i=0;i<d.length;i++)h+='<i class="dot '+d[i]+'" title="'+DOTN[d[i]]+'"></i>';return h;}
function ringSvg(){return '<svg width="14" height="14" viewBox="0 0 14 14" aria-label="当前"><circle cx="7" cy="7" r="5.2" fill="none" stroke="#378ADD" stroke-width="1.6"/></svg>';}
function legendHtml(){
  return '<div class="legend"><span>'+ringSvg()+'当前所在</span><span><i class="dot gray"></i>未来 / 未开始</span><span><i class="dot blue"></i>进行中</span><span><i class="dot red"></i>超时未完成</span><span><i class="dot green"></i>已全部完成</span></div>';
}

