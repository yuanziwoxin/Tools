/* =====================================================================
   周报 / 月报一键生成
   已有统计与导出管线，这里只补一层「按人 × 按周/月聚合」的文案模板：
   概览 → 已完成 → 进行中 → 未完成与超时 → 下期计划 → 风险阻塞。
   产出是 Markdown，可直接复制进日报系统，也可下载 .md。
   ===================================================================== */
var rpMode='week',rpAnchor=today(),rpSrc='',rpBasis='start';
/* v2.48「归期口径」：start = 计划开始日 t.date 落在统计区间即计入（历史默认口径）；
   due   = 截止日 t.due（缺失时回落 t.date）落在统计区间即计入，
           用来回答「本期该交付什么」，把「上期开工、本期截止」的任务完整带进来。
   只认这两个字面值，任何脏值一律回落 start，避免 UI 传入异常时整份报表取数漂移。 */
function rpBasisOf(b){return b==='due'?'due':'start';}
function rpBasisLabel(b){return rpBasisOf(b)==='due'?'截止日':'开始日';}
function rpAnchorOf(t,b){return rpBasisOf(b)==='due'?ymd(t.due||t.date):ymd(t.date);}
function rpSrcDefault(){return (entry==='team')?'all':'me';}
function rpRange(mode,anchor){
  var a=pd(anchor);
  if(mode==='month'){
    var y=a.getFullYear(),m=a.getMonth();
    return {from:ds(new Date(y,m,1)),to:ds(new Date(y,m+1,0)),label:y+' 年 '+(m+1)+' 月'};
  }
  var m0=mon(a);
  return {from:ds(m0),to:ds(addD(m0,6)),label:ds(m0)+' — '+ds(addD(m0,6))};
}
function rpNextRange(mode,from){
  if(mode==='month')return rpRange('month',ds(new Date(pd(from).getFullYear(),pd(from).getMonth()+1,1)));
  return rpRange('week',ds(addD(pd(from),7)));
}
function rpScopeList(src){
  var list=allTasksRaw();
  if(src==='me')list=list.filter(function(t){return t.owner===vo();});
  else if(src==='all')list=list.slice();
  else if(String(src).indexOf('m:')===0)list=list.filter(function(t){return t.owner===src.slice(2);});
  else if(String(src).indexOf('g:')===0){
    var g=src.slice(2),ids={};
    S.members.forEach(function(mm){if((mm.group||'未分组')===g)ids[mm.id]=1;});
    list=list.filter(function(t){return ids[t.owner];});
  }
  return list;
}
function rpCollect(mode,from,to,src,basis){
  var bs=rpBasisOf(basis);
  var raw=rpScopeList(src);
  var nx=rpNextRange(mode,from),nrb=nx.from,ner=nx.to;
  /* 重复日程要按「发生实例」参与统计：只认锚点的话，锚点落在别周的每周例会
     会整周从周报里消失，与「当周 / 当月日程」视图对不上。
     窗口向左多留 400 天，用来识别跨期未完成的长跨度实例；向右覆盖到下期。 */
  var list=raw,hasR=false,i0;
  for(i0=0;i0<raw.length;i0++)if(recurOn(raw[i0])){hasR=true;break;}
  if(hasR){
    var lo=ds(addD(pd(from),-400)),hi=(ner>to)?ner:to;
    var ex=recurExpand(raw.filter(recurOn),lo,hi);
    list=raw.filter(function(t){return !recurOn(t);}).concat(ex);
  }
  var cur=[],carry=[],next=[];
  /* 两种口径共用同一段取数，唯一差别就是「归期字段」用 date 还是 due：
       start：cur / next 按 date；carry = 上期开工、本期或之后才截止、且未完成；
       due  ：cur / next 按 due；carry = 截止日已过但仍未完成（真正的逾期遗留）。
     这样环比、概览、分周进度全部自动跟着口径走，不会出现「口径换了但某个数字没换」。 */
  list.forEach(function(t){
    var d=rpAnchorOf(t,bs),due=ymd(t.due||t.date);
    if(d>=from&&d<=to)cur.push(t);
    else if(d<from&&(+t.progress||0)<100&&(bs==='due'||due>=from))carry.push(t);
    if(d>=nrb&&d<=ner)next.push(t);
  });
  function byAnchor(a,b){
    var x=rpAnchorOf(a,bs),y=rpAnchorOf(b,bs);
    if(x!==y)return x<y?-1:1;
    return ymd(a.date)<ymd(b.date)?-1:1;
  }
  return {cur:cur.sort(byAnchor),
    carry:carry.sort(function(a,b){return ymd(a.due||a.date)<ymd(b.due||b.date)?-1:1;}),
    next:next.sort(byAnchor),
    range:{from:from,to:to},nextRange:{from:nrb,to:ner},basis:bs};
}
function rpMulti(src){return (src==='all')||String(src).indexOf('g:')===0;}
/* ---------- 环比（P1-6）：本期 vs 上一同期 ----------
   指标维度与「概览」完全一致（本期区间内 + 跨期未完成），
   这样环比表里的完成率与概览那行是同一个口径，不会自相矛盾。
   dir：1 = 越高越好，-1 = 越低越好，0 = 中性（只呈现事实，不下好坏判断）。 */
var RP_MOM=[
  ['日程总数',function(s){return s.total;},0],
  ['已完成',function(s){return s.done;},1],
  ['进行中',function(s){return s.doing;},0],
  ['未开始',function(s){return s.pending;},-1],
  ['已超时',function(s){return s.overdue;},-1],
  ['完成率',function(s){return s.rate;},1],
  ['平均完成度',function(s){return s.avg;},1],
  ['预估工时',function(s){return +s.est.toFixed(1);},0],
  ['实际工时',function(s){return +s.act.toFixed(1);},0],
  /* 真实完成口径（P1-①）：只有带 doneAt 的条目参与；两期都没有数据时整行显示「暂无」，
     避免把"没有数据"显示成"0 天 / 持平"这种会被误读的结论。第 4 项为单位（默认按名字推断）。 */
  ['准时率',function(s){return s.onRate;},1,'%'],
  ['平均完成周期',function(s){return s.avgCyc;},-1,'天']
];
function rpPrevRange(mode,from){
  if(mode==='month')return rpRange('month',ds(new Date(pd(from).getFullYear(),pd(from).getMonth()-1,1)));
  return rpRange('week',ds(addD(pd(from),-7)));
}
/* 迷你条形：把比例画成方块，纯文本即可读，不依赖任何图形 */
function rpBar(v,max,w){
  if(!(max>0))max=1;
  var n=Math.round(Math.max(0,Math.min(max,v))/max*w),s='';
  for(var i=0;i<w;i++)s+=(i<n?'█':'░');
  return s;
}
function rpMomBlock(curS,prevS,prevLabel,isM){
  var L=[],i;
  L.push('| 指标 | 本期 | 上'+(isM?'月':'周')+' | 变化 |');
  L.push('| --- | --- | --- | --- |');
  for(i=0;i<RP_MOM.length;i++){
    var cfg=RP_MOM[i],nm=cfg[0];
    var ra=cfg[1](curS),rb=cfg[1](prevS);
    /* 真实口径指标在两期都无数据时整行显示「暂无」：写 0 会被读成"平均 0 天完成" */
    if(ra==null&&rb==null){L.push('| '+nm+' | 暂无 | 暂无 | — |');continue;}
    var a=+(ra||0),b=+(rb||0);
    var d=+(a-b).toFixed(1);
    var isPP=(nm.indexOf('率')>=0||nm.indexOf('完成度')>=0);
    var unit=cfg[3]||(isPP?'%':((nm.indexOf('工时')>=0)?'h':' 项'));
    var chg;
    if(d===0)chg='持平';
    else{
      var arrow=d>0?'↑':'↓';
      var rel=b?Math.round(d/Math.abs(b)*100):100;
      /* 比率类用「百分点 pp」，绝对值类用相对百分比，避免把 45%→52% 说成 +15% */
      var tail=isPP?(Math.abs(d)+'pp'):(Math.abs(d)+unit+'（'+(rel>0?'+':'')+rel+'%）');
      if(isPP&&unit==='%')tail=Math.abs(d)+'pp';
      var mark=(cfg[2]===1&&d>0)||(cfg[2]===-1&&d<0)?' ✅':((cfg[2]===1&&d<0)||(cfg[2]===-1&&d>0)?' ⚠':'');
      chg=arrow+' '+tail+mark;
    }
    L.push('| '+nm+' | '+a+unit+' | '+b+unit+' | '+chg+' |');
  }
  L.push('');
  L.push('- 完成率对比：本期 '+rpBar(curS.rate,100,20)+' **'+curS.rate+'%**　｜　上'+(isM?'月':'周')+' '+rpBar(prevS.rate,100,20)+' '+prevS.rate+'%');
  /* 一句话总结：只挑最有信息量的三项，避免罗列一遍表格 */
  function word(k){
    for(var j=0;j<RP_MOM.length;j++)if(RP_MOM[j][0]===k)return RP_MOM[j][1];
    return function(){return 0;};
  }
  var ndc=+word('日程总数')(curS)-+word('日程总数')(prevS);
  var rc=+word('完成率')(curS),rp=+word('完成率')(prevS);
  var oc=+word('已超时')(curS),op=+word('已超时')(prevS);
  var bits=[];
  bits.push('日程'+(ndc>0?'增加 ':ndc<0?'减少 ':'持平 ')+Math.abs(ndc)+' 项');
  bits.push('完成率 '+rp+'% → '+rc+'%'+((rc-rp)?'（'+(rc>rp?'+':'')+(rc-rp)+'pp）':'（持平）'));
  bits.push('已超时 '+op+' → '+oc+' 项'+(oc<op?'（改善）':oc>op?'（恶化）':'（持平）'));
  L.push('- 一句话：**'+bits.join('；')+'**。');
  if(!prevS.total)L.push('');
  if(!prevS.total)L.push('> 上'+(isM?'月':'周')+'（'+prevLabel+'）没有日程，环比仅供参考。');
  return L;
}
/* ---------- Markdown 表格渲染：明细数据用表格展示更一目了然 ----------
   单元格里的 | 必须转义，否则会撑破表格结构；换行统一压成空格。 */
function rpCell(v){
  return String(v==null?'':v).replace(/\|/g,'\\|').replace(/[\r\n]+/g,' ').trim();
}
function rpRow(t,note){
  var c=[rpCell(t.title)];
  if(rpMulti(rpSrc))c.push(rpCell(memName(t.owner)));
  c.push(rpCell(priLabel(t)));
  c.push(rpCell(ymd(t.date)));
  c.push(rpCell(ymd(t.due||t.date)));
  c.push(rpCell(domOf(t.domain).n));
  c.push(rpCell((+t.actual||0)+'h / '+(+t.est||0)+'h'));
  c.push(rpCell((+t.progress||0)+'%'));
  if(note){
    var ns=[ST[tState(t)].n];
    if(t.blocked)ns.push('阻塞：'+(t.blockNote||'是'));
    else if(depBlocked(t))ns.push('等待前置：'+depPending(t).map(function(x){return x.title;}).join('、'));
    if(isOverdue(t)&&ST[tState(t)].n!=='已超时')ns.push('已超时');
    c.push(rpCell(ns.join('；')));
  }else c.push(rpCell(ST[tState(t)].n));
  return c;
}
function rpTable(list,note){
  var head=['标题'];
  if(rpMulti(rpSrc))head.push('负责人');
  head=head.concat(['优先级','计划','截止','领域','工时','进度',note?'状态 / 备注':'状态']);
  var L=['| '+head.join(' | ')+' |','| '+head.map(function(){return '---';}).join(' | ')+' |'];
  list.forEach(function(t){L.push('| '+rpRow(t,note).join(' | ')+' |');});
  return L;
}
function rpWeeklySplit(list,from,to,basis){
  var bs=rpBasisOf(basis),buckets=[],curFrom=from;
  while(curFrom<=to){
    var w=rpRange('week',curFrom);
    var f=w.from<from?from:w.from,e=w.to>to?to:w.to;
    /* 分周进度同样按当前归期口径切桶：否则「按截止日」的月报里，
       分周表格仍按开始日分组，两个数字会互相矛盾。 */
    var arr=list.filter(function(t){var d=rpAnchorOf(t,bs);return d>=f&&d<=e;});
    if(arr.length)buckets.push({label:f.slice(5)+' ~ '+e.slice(5),list:arr,stat:stat(arr)});
    curFrom=ds(addD(pd(e),1));
  }
  return buckets;
}
function buildReportText(mode,anchor,src,basis){
  rpSrc=src||rpSrcDefault();
  /* 口径由调用方显式传入；不传时默认 start，保证历史调用 / 回归断言语义恒定，
     不会被上一次打开弹框时切换过的 rpBasis 悄悄影响。 */
  var bs=rpBasisOf(basis);
  var r=rpRange(mode,anchor),d=rpCollect(mode,r.from,r.to,rpSrc,bs);
  var s=stat(d.cur.concat(d.carry));
  var isM=(mode==='month');
  var L=[];
  L.push('# '+(isM?'月报':'周报')+' · '+srcName(rpSrc)+'（'+r.label+'）');
  L.push('');
  L.push('> 生成时间：'+ds(new Date())+' '+pad2(new Date().getHours())+':'+pad2(new Date().getMinutes()));
  L.push('> 统计范围：'+r.from+' ~ '+r.to);
  /* 口径必须写进文件：同一周期的两份报表内容不同，脱离页面后也能一眼分辨 */
  L.push('> 归期口径：**按'+rpBasisLabel(bs)+'**'
    +(bs==='due'
      ?'（截止日落在本期即计入；截止日早于本期且仍未完成的另列「逾期未完成」）'
      :'（计划开始日落在本期即计入；更早开工、仍未完成的另列「跨期未完成」）')
    +' · 明细表同时保留「计划」与「截止」两列');
  L.push('');
  L.push('## 一、概览');
  L.push('');
  L.push('- 日程规模：**'+s.total+'** 项（本期区间内 '+d.cur.length+' 项'
    +(d.carry.length?'，'+(bs==='due'?'逾期未完成 ':'跨期未完成 ')+d.carry.length+' 项':'')+'）');
  L.push('- 已完成：**'+s.done+'** 项｜进行中：**'+s.doing+'** 项｜未开始：**'+s.pending+'** 项｜**已超时：'+s.overdue+'** 项');
  L.push('- 整体完成率：**'+s.rate+'%**｜预估 '+s.est.toFixed(1)+'h / 实际 '+s.act.toFixed(1)+'h');
  /* 高优先级（P1 / P2）单独统计：这是周报里最该被看见的一行——
     低优先级的完成率高并不能说明本周做对了事 */
  var hp=d.cur.filter(function(t){var r=priRank(t);return r===0||r===1;});
  if(hp.length){
    var hs=stat(hp);
    L.push('- 高优先级（P1 / P2）：**'+hp.length+'** 项，已完成 **'+hs.done+'** 项，完成率 **'+hs.rate+'%**'
      +(hs.overdue?'（其中已超时 **'+hs.overdue+'** 项）':''));
  }
  L.push('');
  if(isM){
    var wbs=rpWeeklySplit(d.cur,r.from,r.to,bs);
    if(wbs.length){
      L.push('### 分周进度');
      L.push('');
      L.push('| 周期 | 日程数 | 已完成 | 完成率 |');
      L.push('| --- | --- | --- | --- |');
      wbs.forEach(function(b){
        L.push('| '+b.label+' | '+b.stat.total+' | '+b.stat.done+' | '+b.stat.rate+'% |');
      });
      L.push('');
    }
  }
  var pv=rpPrevRange(mode,r.from);
  /* 上一同期用同一套 rpCollect 取数（含跨期未完成），因此与上面「概览」完全同口径 */
  var pvd=rpCollect(mode,pv.from,pv.to,rpSrc,bs),prevS=stat(pvd.cur.concat(pvd.carry));
  L.push('## 二、与上'+(isM?'月':'周')+'环比（'+pv.label+'）');
  L.push('');
  L=L.concat(rpMomBlock(s,prevS,pv.label,isM));
  L.push('');
  /* 以下均为「明细数据」，统一用表格呈现；概览、环比、分周进度保持文本 / 已表格化口径 */
  var done=d.cur.filter(function(t){return (+t.progress||0)>=100;});
  L.push('## 三、已完成');
  L.push('');
  if(done.length)L.push(rpTable(done,false).join('\n'));
  else L.push('- （暂无）');
  L.push('');
  var doing=d.cur.filter(function(t){var p=+t.progress||0;return p>0&&p<100;});
  L.push('## 四、进行中');
  L.push('');
  if(doing.length)L.push(rpTable(doing,false).join('\n'));
  else L.push('- （暂无）');
  L.push('');
  var undo=d.cur.filter(function(t){return (+t.progress||0)===0;});
  var ovd=d.cur.filter(isOverdue);
  /* 未开始与已超时合并成一张表（去重），状态列会直接标出「已超时」 */
  var uniq=[],seen={};
  undo.concat(ovd).forEach(function(t){if(!seen[t.id]){seen[t.id]=1;uniq.push(t);}});
  L.push('## 五、未开始与已超时');
  L.push('');
  if(uniq.length){
    L.push(rpTable(uniq,true).join('\n'));
    if(ovd.length){L.push('');L.push('> 已超时 '+ovd.length+' 项：'+ovd.map(function(t){return t.title;}).join('、'));}
  }else L.push('- （暂无）');
  L.push('');
  if(d.carry.length){
    /* 按截止日时 carry 的含义变了：是「截止日已过且仍未完成」的逾期遗留，
       不能再沿用「跨期未完成（上期遗留）」这个名字，否则报表自相矛盾。 */
    L.push('## 六、'+(bs==='due'?'逾期未完成（截止日早于本期，仍未完成）':'跨期未完成（上期遗留）'));
    L.push('');
    L.push(rpTable(d.carry,true).join('\n'));
    L.push('');
  }
  L.push('## '+(d.carry.length?'七':'六')+'、下'+(isM?'月':'周')+'计划（'+d.nextRange.from+' ~ '+d.nextRange.to+'）');
  L.push('');
  if(d.next.length)L.push(rpTable(d.next,false).join('\n'));
  else L.push('- （暂无安排）');
  L.push('');
  var risky=d.cur.filter(function(t){return t.blocked||depBlocked(t)||isOverdue(t);});
  L.push('## '+(d.carry.length?'八':'七')+'、风险与阻塞');
  L.push('');
  if(risky.length)L.push(rpTable(risky,true).join('\n'));
  else L.push('- 暂无阻塞与超时项。');
  L.push('');
  return L.join('\n');
}
function reportDlg(){
  if(!rpSrc)rpSrc=rpSrcDefault();
  editId=null;dlgKind='report';
  var opts=srcOptions();
  if(!opts.filter(function(o){return o.id===rpSrc;})[0])rpSrc=rpSrcDefault();
  var r=rpRange(rpMode,rpAnchor);
  var txt=buildReportText(rpMode,rpAnchor,rpSrc,rpBasis);
  var h='<h3>周报 / 月报</h3><div class="dsub">按周或按月聚合生成 Markdown，可直接复制到日报系统</div>';
  h+='<div class="f2" style="margin-bottom:12px">';
  h+='<div><label style="display:block;font-size:12px;color:#5F5E5A;margin-bottom:4px">报表类型</label>'
    +'<div class="seg">'
    +'<button type="button" data-act="rpsetmode" data-m="week" class="'+(rpMode==='week'?'on':'')+'">周报</button>'
    +'<button type="button" data-act="rpsetmode" data-m="month" class="'+(rpMode==='month'?'on':'')+'">月报</button>'
    +'</div></div>';
  h+='<div><label style="display:block;font-size:12px;color:#5F5E5A;margin-bottom:4px">'
    +(rpMode==='week'?'所在周（选其中任意一天）':'所在月')+'</label>';
  if(rpMode==='week')h+='<input type="date" id="rpdate" value="'+rpAnchor+'">';
  else h+='<input type="month" id="rpmonth" value="'+rpAnchor.slice(0,7)+'">';
  h+='</div></div>';
  h+='<div class="fld"><label>归期口径（决定哪些日程算本期）</label><div class="seg" id="rpbasisseg">'
    +'<button type="button" data-act="rpsetbasis" data-b="start" class="'+(rpBasis==='due'?'':'on')+'">按开始日</button>'
    +'<button type="button" data-act="rpsetbasis" data-b="due" class="'+(rpBasis==='due'?'on':'')+'">按截止日</button>'
    +'</div><div style="font-size:11.5px;color:#888780;margin-top:5px">'
    +'<b>按开始日</b>（默认）：计划开始日落在统计周期内即计入，与「当周 / 当月日程」视图一致；'
    +'<b>按截止日</b>：截止日落在统计周期内即计入，适合看「本期该交付什么」，'
    +'会把上期开工、本期截止的日程完整带进来。两种口径都另列未完成遗留项，'
    +'概况 / 环比 / 分周进度 / 下期计划 / 文件名全部随口径走。</div></div>';
  h+='<div class="fld"><label>数据范围</label><select id="rpsrc">';
  opts.forEach(function(o){
    var dis=(entry==='personal'&&o.id!=='me')?' disabled':'';
    h+='<option value="'+o.id+'"'+(o.id===rpSrc?' selected':'')+dis+'>'+esc(o.name)+'</option>';
  });
  h+='</select></div>';
  h+='<div class="note" style="margin:0 0 10px">统计周期：<b>'+esc(r.label)+'</b>'
    +' · 范围：'+esc(srcName(rpSrc))+' · 归期口径：<b>按'+rpBasisLabel(rpBasis)+'</b>'
    +' · 共 '+rpCollect(rpMode,r.from,r.to,rpSrc,rpBasis).cur.length+' 项日程</div>';
  h+='<div class="fld"><label>报表预览（Markdown）</label><textarea id="rptxt" style="min-height:230px">'+esc(txt)+'</textarea></div>';
  h+='<div class="dlg-ops" style="flex-wrap:wrap;gap:8px">';
  h+='<span style="display:flex;gap:8px;flex-wrap:wrap">'
    +'<button type="button" class="btn primary" data-act="rpcopy">复制全文</button>'
    +'<button type="button" class="btn" data-act="rpdl">下载 .md</button></span>';
  h+='<span><button type="button" class="btn" data-act="close">关闭</button></span>';
  h+='</div>';
  dialog(h);
}
function reportFileName(){
  var r=rpRange(rpMode,rpAnchor);
  /* 口径写进文件名：同一周期导出的两份报表不会互相覆盖，也不需要打开文件去猜 */
  return (rpMode==='month'?'月报-':'周报-')+'按'+rpBasisLabel(rpBasis)+'-'
    +srcName(rpSrc).replace(/[\\/:*?"<>|]/g,'')+'-'+r.from+'.md';
}
function rpCopy(){
  var el=document.getElementById('rptxt');
  if(!el){toast('没有可复制的内容');return;}
  var ok=false;
  try{
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(el.value).then(function(){toast('周报已复制到剪贴板');},function(){rpCopyFallback(el);});
      return;
    }
  }catch(e){}
  rpCopyFallback(el);
}
function rpCopyFallback(el){
  var ok=false;
  try{
    el.focus();el.setSelectionRange(0,el.value.length);
    ok=document.execCommand('copy');
  }catch(e){ok=false;}
  toast(ok?'已复制到剪贴板':'复制失败，请手动全选预览内容复制');
}
