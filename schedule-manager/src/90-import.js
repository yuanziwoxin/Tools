/* ================= 导入：Markdown / Excel / JSON（原子提交） ================= */
var IMP_PENDING=null;
var HEAD_ALIAS={
  date:['计划日期','日期','开始日期','计划开始','计划时间','date'],
  domain:['领域','分类','类型','domain'],
  title:['日程标题','标题','任务','事项','名称','内容','title'],
  owner:['负责人','成员','责任人','执行人','归属人','owner'],
  status:['状态','status'],
  progress:['完成度','进度','完成比例','完成率','progress'],
  est:['预估工时','预估工时(h)','预估','预计工时','计划工时','预计','est'],
  actual:['实际工时','实际工时(h)','实际','实际投入','实际用时','actual'],
  due:['截止日期','截止时间','截止','deadline','due'],
  goal:['所属目标','目标','goal'],
  blocked:['阻塞原因','阻塞','障碍','blocked','blocknote'],
  items:['子任务','子事项','明细','tasks','checklist'],
  imp:['优先级','重要度','重要程度','重要','priority','importance','imp'],
  /* 完成时间（P1-①）：导出已带这一列，回环导入要能认回来；旧表格没有该列时留空即可 */
  doneAt:['完成时间','完成时刻','完成日期','completedAt','finishedAt','doneAt']
};
function hnorm(s){return String(s==null?'':s).toLowerCase().replace(/[\s()（）\[\]{}：:·、\/\\.\-_%*#]/g,'');}
var ALIAS_MAP=(function(){
  var m={};
  for(var k in HEAD_ALIAS){for(var i=0;i<HEAD_ALIAS[k].length;i++)m[hnorm(HEAD_ALIAS[k][i])]=k;}
  return m;
})();
function mapHeader(cells){
  var map={};
  for(var i=0;i<cells.length;i++){
    var f=ALIAS_MAP[hnorm(cells[i])];
    if(f&&map[f]===undefined)map[f]=i;
  }
  if(map.title===undefined)return null;
  if(map.date===undefined){
    if(map.due!==undefined)map.date=map.due;else return null;
  }
  return map;
}
function splitMdRow(tr){
  var s=String(tr).replace(/^\|+/,'').replace(/\|+$/,'');
  var out=[],cur='';
  for(var i=0;i<s.length;i++){
    var c=s.charAt(i);
    if(c==='\\'&&s.charAt(i+1)==='|'){cur+='|';i++;continue;}
    if(c==='|'){out.push(cur.trim());cur='';continue;}
    cur+=c;
  }
  out.push(cur.trim());
  return out;
}
function isSepRow(cells){
  if(!cells.length)return false;
  for(var i=0;i<cells.length;i++){if(!/^:?-{2,}:?$/.test(cells[i]))return false;}
  return true;
}
function normDate(s){
  s=String(s==null?'':s).trim();
  if(!s)return '';
  var m=/^(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})/.exec(s);
  if(m)return m[1]+'-'+pad2(+m[2])+'-'+pad2(+m[3]);
  m=/^(\d{4})(\d{2})(\d{2})$/.exec(s);
  if(m)return m[1]+'-'+m[2]+'-'+m[3];
  return s;
}
function isDate(s){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(s)))return false;
  var a=String(s).split('-'),y=+a[0],m=+a[1],d=+a[2];
  if(m<1||m>12||d<1||d>31)return false;
  var dt=new Date(y,m-1,d);
  return dt.getFullYear()===y&&dt.getMonth()===m-1&&dt.getDate()===d;
}
function xlSerial(n){
  if(!isFinite(n)||n<20000||n>80000)return '';
  var d=new Date(Math.round((n-25569)*86400*1000));
  return ds(d);
}
function toDate(s){
  s=String(s==null?'':s).trim();
  if(!s)return '';
  var n=normDate(s);
  if(isDate(n))return n;
  if(/^\d+(\.\d+)?$/.test(s)){var x=xlSerial(parseFloat(s));if(x)return x;}
  return n;
}
function numOrNull(s){
  var t=String(s==null?'':s).trim();
  if(!t)return 0;
  var c=t.replace(/[０-９]/g,function(x){return String.fromCharCode(x.charCodeAt(0)-65248);})
        .replace(/[．。]/g,'.').replace(/，/g,'').replace(/[^\d.\-]/g,'');
  if(c===''||c==='-'||c==='.')return null;
  var v=parseFloat(c);
  return isNaN(v)?null:v;
}
function rowToRec(cells,map,where){
  function g(f){var i=map[f];return i===undefined?'':String(cells[i]==null?'':cells[i]).trim();}
  var filled=0;
  for(var z=0;z<cells.length;z++)if(String(cells[z]==null?'':cells[z]).trim())filled++;
  var rec={};
  rec.title=g('title');
  if(!rec.title)return {err:where+'：日程标题为空'};
  rec.date=toDate(g('date'));
  if(filled<=1&&!isDate(rec.date))return {skip:1};
  if(!isDate(rec.date))return {err:where+'：计划日期「'+g('date')+'」无效，应为 YYYY-MM-DD'};
  var dueRaw=g('due');
  rec.due=dueRaw?toDate(dueRaw):rec.date;
  if(dueRaw&&!isDate(rec.due))return {err:where+'：截止日期「'+dueRaw+'」无效，应为 YYYY-MM-DD'};
  var pr=numOrNull(g('progress'));
  if(pr===null)return {err:where+'：完成度「'+g('progress')+'」不是有效数字'};
  rec.progress=clamp(Math.round(pr),0,100);
  var e=numOrNull(g('est')),a=numOrNull(g('actual'));
  if(e===null)return {err:where+'：预估工时「'+g('est')+'」不是有效数字'};
  if(a===null)return {err:where+'：实际工时「'+g('actual')+'」不是有效数字'};
  rec.est=Math.max(0,e);rec.actual=Math.max(0,a);
  /* 完成时间（P1-①）：留空不报错（旧表格本来就没这一列）；未完成的行不该带着完成时间 */
  rec.doneAt=(rec.progress>=100)?normDoneAt(g('doneAt')):null;
  var dm=g('domain'),dk=S.domains[0]?S.domains[0].id:'work';
  S.domains.forEach(function(dd){ if(dd.n===dm||dd.id===dm)dk=dd.id; });
  rec.domain=dk;
  rec.ownerName=g('owner');
  rec.goalName=g('goal');
  /* 优先级列可能写「P1」也可能写「高」：normImp 只认重要度语义，档位写法一律回落为「中」，
     因此这里先把 P1/P3/P4 映射成重要度，再交给 normImp 兜底。
     P4 是「延后或不做」的显示档位，映射回 defer 才能让「导出 → 导入」往返后档位不变。 */
  rec.imp=(function(){
    var v=String(g('imp')||'').toLowerCase().replace(/\s/g,'');
    if(v==='p1')return 'high';
    if(v==='p4')return 'defer';
    if(v==='p3')return 'low';
    return normImp(v);
  })();
  var b=g('blocked');
  rec.blocked=!!b;
  rec.blockNote=(b==='是')?'':b;
  /* 子任务列：每行「[x] 文本 / [ ] 文本」解析回一层子任务清单（最多 20 项、每项 ≤120 字） */
  rec.items=parseItems(g('items'));
  rec.rawId='';
  return {rec:rec};
}
/* 把导出的「子任务」合并文本解析回一层清单：兼容两种格式
     · 单行合并（✓/○ 前缀，用 ；分隔）—— 本工具 Excel / Markdown 导出采用这种
     · 旧式逐行（[x]/[ ] 前缀）
   以 ；或换行拆分成条，去掉前缀得到文本；超出 20 项 / 单条超 120 字 / 以「备注：」开头的片段会被丢弃。 */
function parseItems(s){
  s=String(s==null?'':s).replace(/^﻿/,'').trim();
  if(!s)return [];
  var raw=s.split(/\r?\n/).map(function(l){return l.trim();}).filter(Boolean);
  var multiLine=raw.some(function(l){return /^\[[ xX]\]/.test(l);});
  var pieces=multiLine?raw:[].concat.apply([],raw.map(function(l){
    return l.split(/[；;]/).map(function(x){return x.trim();});
  })).filter(Boolean);
  var out=[];
  for(var i=0;i<pieces.length&&out.length<20;i++){
    var p=pieces[i];if(!p)continue;
    if(/^备注[:：]/.test(p))continue;           /* 备注片段不计入子任务 */
    var done=false,tx=p,m=/^\[([ xX])\]\s*(.*)$/.exec(p);
    if(m){done=m[1].toLowerCase()==='x';tx=m[2].trim();}
    else if(/^[✓√○]/.test(p)){done=/^[✓√]/.test(p);tx=p.replace(/^[✓√○]\s*/,'').trim();}
    tx=tx.replace(/\s+/g,' ').slice(0,120);
    if(!tx)continue;
    out.push({t:tx,done:done});
  }
  return out;
}
function parseMd(text){
  var lines=String(text).replace(/^\uFEFF/,'').split(/\r?\n/);
  var errs=[],recs=[],map=null,badHead='';
  for(var i=0;i<lines.length;i++){
    var tr=lines[i].trim();
    if(tr.charAt(0)!=='|')continue;
    var cells=splitMdRow(tr);
    if(isSepRow(cells))continue;
    var mp=mapHeader(cells);
    if(mp){map=mp;continue;}
    if(!map){if(!badHead)badHead=tr.slice(0,80);continue;}
    if(!cells.join(''))continue;
    var r=rowToRec(cells,map,'第 '+(i+1)+' 行');
    if(r.skip)continue;
    if(r.err)errs.push(r.err);else recs.push(r.rec);
  }
  if(!map){
    errs.push('未在文件中找到可识别的日程表格。Markdown 文件需包含含「日程标题」与「计划日期」列的表格。'+(badHead?'（发现的表头：'+badHead+'）':''));
  }
  return {recs:recs,errs:errs};
}
function u8str(u8){
  if(typeof TextDecoder!=='undefined'){try{return new TextDecoder('utf-8').decode(u8);}catch(e){}}
  var s='';for(var i=0;i<u8.length;i++)s+=String.fromCharCode(u8[i]);
  return decodeURIComponent(escape(s));
}
function inflateRaw(u8){
  if(typeof DecompressionStream==='undefined')
    return Promise.reject(new Error('当前浏览器不支持解压压缩过的 Excel 文件'));
  var s=new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(s).arrayBuffer().then(function(b){return new Uint8Array(b);});
}
function zipEntries(u8){
  var eocd=-1,min=Math.max(0,u8.length-22-65535);
  for(var i=u8.length-22;i>=min;i--){
    if(u8[i]===0x50&&u8[i+1]===0x4b&&u8[i+2]===0x05&&u8[i+3]===0x06){eocd=i;break;}
  }
  if(eocd<0)throw new Error('不是有效的 Excel 文件（未找到 ZIP 结尾标记，文件可能已损坏）');
  var dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);
  var cnt=dv.getUint16(eocd+10,true),cdOff=dv.getUint32(eocd+16,true),p=cdOff,out=[];
  for(var n=0;n<cnt;n++){
    if(p+46>u8.length||dv.getUint32(p,true)!==0x02014b50)throw new Error('Excel 文件结构损坏（中央目录读取失败）');
    var method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true);
    var nlen=dv.getUint16(p+28,true),elen=dv.getUint16(p+30,true),clen=dv.getUint16(p+32,true);
    var lho=dv.getUint32(p+42,true),nm='';
    for(var q=0;q<nlen;q++)nm+=String.fromCharCode(u8[p+46+q]);
    var lnl=dv.getUint16(lho+26,true),lex=dv.getUint16(lho+28,true);
    var st=lho+30+lnl+lex;
    if(st+csize>u8.length)throw new Error('Excel 文件结构损坏（数据区越界）');
    out.push({name:nm,method:method,data:u8.subarray(st,st+csize)});
    p+=46+nlen+elen+clen;
  }
  return out;
}
function xmlDoc(text){
  var d=new DOMParser().parseFromString(text,'application/xml');
  var pe=d.getElementsByTagName('parsererror');
  if(pe&&pe.length)throw new Error('Excel 内部 XML 解析失败');
  return d;
}
function attrNS(el,local){
  var at=el.attributes;
  for(var i=0;i<at.length;i++){if(at[i].localName===local)return at[i].value;}
  return null;
}
function textOf(node){
  var ts=node.getElementsByTagName('t'),s='';
  for(var i=0;i<ts.length;i++)s+=ts[i].textContent;
  return s;
}
function colIdx(ref){
  var m=/^([A-Za-z]+)/.exec(String(ref||''));
  if(!m)return -1;
  var s=m[1].toUpperCase(),n=0;
  for(var i=0;i<s.length;i++)n=n*26+(s.charCodeAt(i)-64);
  return n-1;
}
function cellVal(c,shared){
  var t=c.getAttribute('t');
  if(t==='inlineStr'){
    var is=c.getElementsByTagName('is')[0];
    return is?textOf(is):'';
  }
  var vs=c.getElementsByTagName('v'),raw=vs.length?vs[0].textContent:'';
  if(t==='s'){var i=parseInt(raw,10);return (shared[i]!==undefined)?shared[i]:'';}
  if(t==='b')return raw==='1'?'是':'否';
  return raw;
}
function xlsxRows(xml,shared){
  var d=xmlDoc(xml),out=[],rows=d.getElementsByTagName('row');
  for(var r=0;r<rows.length;r++){
    var cs=rows[r].getElementsByTagName('c'),arr=[];
    for(var c=0;c<cs.length;c++){
      var idx=colIdx(cs[c].getAttribute('r'));
      if(idx<0)idx=c;
      while(arr.length<idx)arr.push('');
      arr[idx]=String(cellVal(cs[c],shared)).trim();
    }
    out.push(arr);
  }
  return out;
}
function scanRows(rows,where){
  var map=null,recs=[],errs=[];
  for(var i=0;i<rows.length;i++){
    var cells=rows[i];
    if(!cells.join(''))continue;
    var mp=mapHeader(cells);
    if(mp){map=mp;continue;}
    if(!map)continue;
    var r=rowToRec(cells,map,'工作表「'+where+'」第 '+(i+1)+' 行');
    if(r.skip)continue;
    if(r.err)errs.push(r.err);else recs.push(r.rec);
  }
  return {recs:recs,errs:errs};
}
function parseXlsx(u8){
  var entries=zipEntries(u8);
  var jobs=entries.map(function(e){
    if(e.method===0)return Promise.resolve(e.data);
    if(e.method===8)return inflateRaw(e.data);
    return Promise.reject(new Error('Excel 使用了不支持的压缩方式（method '+e.method+'）'));
  });
  return Promise.all(jobs).then(function(arr){
    var files={};
    for(var i=0;i<entries.length;i++)files[entries[i].name]=u8str(arr[i]);
    var shared=[];
    if(files['xl/sharedStrings.xml']){
      var sd=xmlDoc(files['xl/sharedStrings.xml']),sis=sd.getElementsByTagName('si');
      for(var s=0;s<sis.length;s++)shared.push(textOf(sis[s]));
    }
    var wb=xmlDoc(files['xl/workbook.xml']);
    var relMap={};
    if(files['xl/_rels/workbook.xml.rels']){
      var rd=xmlDoc(files['xl/_rels/workbook.xml.rels']),rs=rd.getElementsByTagName('Relationship');
      for(var r2=0;r2<rs.length;r2++){
        var id=rs[r2].getAttribute('Id'),tg=rs[r2].getAttribute('Target');
        if(!id||!tg)continue;
        var t2=String(tg).replace(/^\//,'');
        if(t2.indexOf('xl/')!==0)t2='xl/'+t2;
        relMap[id]=t2;
      }
    }
    var cands=Object.keys(files).filter(function(k){return /^xl\/worksheets\/sheet\d+\.xml$/.test(k);});
    cands.sort(function(a,b){return parseInt(a.replace(/\D/g,''),10)-parseInt(b.replace(/\D/g,''),10);});
    var sheets=wb.getElementsByTagName('sheet'),errs=[],recs=[],scanned=0;
    for(var i2=0;i2<sheets.length;i2++){
      var nm=sheets[i2].getAttribute('name')||('Sheet'+(i2+1));
      var rid=attrNS(sheets[i2],'id');
      var target=relMap[rid]||cands[i2];
      if(!target||!files[target])continue;
      scanned++;
      var res=scanRows(xlsxRows(files[target],shared),nm);
      if(res.errs.length)errs=errs.concat(res.errs);
      recs=recs.concat(res.recs);
    }
    if(!scanned)errs.push('Excel 文件中没有可读取的工作表');
    if(!recs.length&&!errs.length)errs.push('未在 Excel 中找到可识别的日程表格，每个明细表需包含「日程标题」与「计划日期」表头行');
    return {recs:recs,errs:errs};
  });
}
function parseJson(text){
  var o;
  try{o=JSON.parse(String(text).replace(/^\uFEFF/,''));}
  catch(e){return {recs:[],errs:['JSON 解析失败：'+e.message]};}
  if(!o||typeof o!=='object'||Array.isArray(o))return {recs:[],errs:['JSON 内容不是一个对象']};
  var errs=[],recs=[],members=[],goals=[];
  if(!Array.isArray(o.tasks))errs.push('JSON 中缺少 tasks 数组，请选择本工具导出的数据文件');
  if(o.members!==undefined&&!Array.isArray(o.members))errs.push('members 字段不是数组');
  if(o.goals!==undefined&&!Array.isArray(o.goals))errs.push('goals 字段不是数组');
  if(errs.length)return {recs:[],errs:errs};
  (o.members||[]).forEach(function(m,i){
    if(!m||!m.id||!m.name){errs.push('members['+i+'] 缺少 id 或 name');return;}
    members.push({id:String(m.id),name:String(m.name),group:m.group||'未分组'});
  });
  (o.goals||[]).forEach(function(g,i){
    if(!g||!g.id||!g.title){errs.push('goals['+i+'] 缺少 id 或 title');return;}
    goals.push({id:String(g.id),title:String(g.title),period:g.period||'year',domain:(S.domains.some(function(d){return d.id===g.domain;})?g.domain:(S.domains[0]?S.domains[0].id:'work')),owner:g.owner||me(),start:g.start||'',end:g.end||''});
  });
  (o.tasks||[]).forEach(function(t,i){
    if(!t){errs.push('tasks['+i+'] 为空对象');return;}
    var title=String(t.title==null?'':t.title).trim();
    if(!title){errs.push('tasks['+i+'] 缺少 title');return;}
    var date=toDate(t.date||t.due);
    if(!isDate(date)){errs.push('tasks['+i+']（'+title+'）计划日期「'+t.date+'」无效');return;}
    var due=t.due?toDate(t.due):date;
    if(!isDate(due)){errs.push('tasks['+i+']（'+title+'）截止日期「'+t.due+'」无效');return;}
    var pr=numOrNull(t.progress),e=numOrNull(t.est),a=numOrNull(t.actual);
    if(pr===null){errs.push('tasks['+i+']（'+title+'）完成度无效');return;}
    if(e===null||a===null){errs.push('tasks['+i+']（'+title+'）工时数值无效');return;}
    var dk=S.domains[0]?S.domains[0].id:'work';S.domains.forEach(function(dd){if(dd.id===t.domain)dk=dd.id;});
    recs.push({title:title,date:date,due:due,progress:clamp(Math.round(pr),0,100),est:Math.max(0,e),actual:Math.max(0,a),
      domain:dk,ownerName:t.ownerName||'',ownerId:t.owner?String(t.owner):'',
      goalName:t.goalName||'',goalId:t.goal?String(t.goal):'',
      blocked:!!t.blocked,blockNote:(t.blocked&&t.blockNote!=='是')?(t.blockNote||''):'',rawId:t.id?String(t.id):'',
      doneAt:(clamp(Math.round(pr),0,100)>=100)?normDoneAt(t.doneAt):null,
      /* autoP 三态：没拨过（undefined）就保持"未拨过"，让导入进来的数据也享受
         "有子任务默认联动"的推导，而不是被 !! 压成永久的 false。 */
      items:normItems(t.items),autoP:(t.autoP===undefined||t.autoP===null)?undefined:!!t.autoP,note:typeof t.note==='string'?t.note.slice(0,500):'',
      imp:(function(){var v=String(t.imp==null?'':t.imp).toLowerCase().replace(/\s/g,'');
        if(v==='p1')return 'high';if(v==='p4')return 'defer';if(v==='p3')return 'low';return normImp(v);})()});
  });
  return {recs:recs,errs:errs,members:members,goals:goals};
}
/* 名称归一：用于「同名成员 / 同名目标」判定。折叠空白 + 统一小写（中文无影响，英文姓名不区分大小写）。 */
function nameKey(s){return String(s==null?'':s).replace(/\s+/g,' ').trim().toLowerCase();}
/* 导入合并（v2.30 扩展）：原先成员与目标**只按 id 去重**。
   但 id 是各人自己浏览器里 uid() 生成的 —— 团队里两人各自导出再汇总时，
   同一个人必然是两个不同 id（比如都叫「张伟」），于是：
     · 名单里出现两条「张伟」，日程被劈成两半挂在两个张伟名下；
     · 目标同理，同名目标重复出现、进度各自算一半。
   现在默认按「姓名 / 目标标题」归一后合并，并把来件 id 映射到既有人 / 目标，
   使日程重新落回同一个人身上。用户可在导入弹框里关掉该行为。 */
function buildImportPlan(recs,mode,extra){
  extra=extra||{};
  var dedup=extra.dedup!==false;
  var plan={tasks:[],members:[],goals:[],addT:0,updT:0,addM:0,addG:0,
    mergeM:0,mergeG:0,mergedMNames:[],mergedGNames:[]};
  var memById={},memByName={},goalById={},goalByTitle={},usedIds={};
  S.members.forEach(function(m){
    memById[m.id]=m;
    var nk=nameKey(m.name);
    if(nk&&memByName[nk]===undefined)memByName[nk]=m;
  });
  S.goals.forEach(function(g){
    goalById[g.id]=g;
    var tk=nameKey(g.title);
    if(tk&&goalByTitle[tk]===undefined)goalByTitle[tk]=g;
  });
  (extra.members||[]).forEach(function(m){
    if(memById[m.id])return;
    var nk=nameKey(m.name),dup=(dedup&&nk)?memByName[nk]:null;
    if(dup){
      memById[m.id]=dup;plan.mergeM++;
      if(plan.mergedMNames.indexOf(dup.name)<0)plan.mergedMNames.push(dup.name);
      return;
    }
    plan.members.push({id:m.id,name:String(m.name).trim(),group:m.group||'未分组'});
    memById[m.id]=plan.members[plan.members.length-1];
    if(nk&&memByName[nk]===undefined)memByName[nk]=memById[m.id];
    plan.addM++;
  });
  (extra.goals||[]).forEach(function(g){
    if(goalById[g.id])return;
    var tk=nameKey(g.title),dup=(dedup&&tk)?goalByTitle[tk]:null;
    if(dup){
      goalById[g.id]=dup;plan.mergeG++;
      if(plan.mergedGNames.indexOf(dup.title)<0)plan.mergedGNames.push(dup.title);
      return;
    }
    plan.goals.push(g);goalById[g.id]=g;
    if(tk&&goalByTitle[tk]===undefined)goalByTitle[tk]=g;
    plan.addG++;
  });
  var byId={},bySig={};
  S.tasks.forEach(function(t){byId[t.id]=t;var k=sigOf(t);if(bySig[k]===undefined)bySig[k]=t;});
  recs.forEach(function(r){
    var ownerId='';
    /* 一律通过映射后的「对象」取 id：被合并的来件 id 会指回既有人，
       若直接沿用 r.ownerId 会把日程挂到那个并不存在的来件 id 上。 */
    if(r.ownerId&&memById[r.ownerId])ownerId=memById[r.ownerId].id;
    else if(r.ownerName){
      var nk2=nameKey(r.ownerName);
      if(nk2&&memByName[nk2])ownerId=memByName[nk2].id;
      else{
        var nm={id:uid(),name:String(r.ownerName).trim(),group:'导入'};
        plan.members.push(nm);memById[nm.id]=nm;
        if(nk2&&memByName[nk2]===undefined)memByName[nk2]=nm;
        ownerId=nm.id;plan.addM++;
      }
    }
    if(!ownerId)ownerId=me();
    var goalId='';
    if(r.goalId&&goalById[r.goalId])goalId=goalById[r.goalId].id;
    else if(r.goalName){
      var tk2=nameKey(r.goalName);
      if(tk2&&goalByTitle[tk2])goalId=goalByTitle[tk2].id;
      else{
        var gg={id:uid(),title:r.goalName,period:'year',domain:r.domain,owner:ownerId,
          start:r.date.slice(0,4)+'-01-01',end:r.date.slice(0,4)+'-12-31'};
        plan.goals.push(gg);goalById[gg.id]=gg;
        if(tk2&&goalByTitle[tk2]===undefined)goalByTitle[tk2]=gg;
        goalId=gg.id;plan.addG++;
      }
    }
    var tk={title:r.title,domain:r.domain,date:r.date,due:r.due,est:r.est,actual:r.actual,
      progress:r.progress,status:r.progress>=100?'done':(r.progress>0?'doing':'todo'),
      owner:ownerId,goal:goalId,blocked:!!r.blocked,blockNote:r.blocked?(r.blockNote||''):'',
      imp:normImp(r.imp),
      doneAt:r.doneAt||null,
      /* 子任务参与完成度（P1-③）：备份 / 合并导入要把开关一起带走，
         否则恢复一次备份就把所有"按子任务算"的日程悄悄改回手动。 */
      items:normItems(r.items||[]),autoP:(r.autoP===undefined||r.autoP===null)?undefined:!!r.autoP,note:r.note?String(r.note).slice(0,500):''};
    var hit=null;
    if(mode!=='append'){
      if(r.rawId&&byId[r.rawId])hit=byId[r.rawId];
      if(!hit){var sg=r.date+'|'+r.title+'|'+ownerId;if(bySig[sg]&&!usedIds[bySig[sg].id])hit=bySig[sg];}
    }
    var id='';
    if(mode!=='append'&&r.rawId&&!byId[r.rawId]&&!usedIds[r.rawId])id=r.rawId;
    if(hit)id=hit.id;
    if(!id){do{id=uid();}while(byId[id]||usedIds[id]);}
    usedIds[id]=1;tk.id=id;
    plan.tasks.push(tk);
    if(hit)plan.updT++;else{plan.addT++;byId[id]=tk;}
  });
  return plan;
}
function sigOf(t){return ymd(t.date)+'|'+String(t.title).trim()+'|'+t.owner;}
function applyImport(plan){
  var backup=JSON.parse(JSON.stringify(S));
  try{
    plan.members.forEach(function(m){
      if(!S.members.filter(function(x){return x.id===m.id;})[0]){
        S.members.push(m);
        if(m.group&&S.groups.indexOf(m.group)<0)S.groups.push(m.group);
      }
    });
    plan.goals.forEach(function(g){
      if(!S.goals.filter(function(x){return x.id===g.id;})[0])S.goals.push(g);
    });
    plan.tasks.forEach(function(t){
      var hit=-1;for(var i=0;i<S.tasks.length;i++)if(S.tasks[i].id===t.id){hit=i;break;}
      if(hit>=0)S.tasks[hit]=Object.assign(S.tasks[hit],t);else S.tasks.push(t);
    });
    S.tasks.forEach(function(t){var p=clamp(+t.progress||0,0,100);t.progress=p;t.status=p>=100?'done':(p>0?'doing':'todo');t.imp=normImp(t.imp);});
    var ok=save();
    if(!ok){
      S=backup;render();
      alert('导入失败：数据无法写入浏览器本地存储（常见于预览面板、隐私模式或存储已满）。\n本次导入已整体回滚，未修改任何数据。\n请用系统浏览器（Chrome / Edge）直接双击打开本文件后再试。');
      return false;
    }
    render();
    return true;
  }catch(e){
    S=backup;render();
    alert('导入失败：'+(e&&e.message?e.message:e)+'\n本次导入已整体回滚，未修改任何数据。');
    return false;
  }
}
function impMode(){var el=document.getElementById('impmodev');return el?el.value:'merge';}
function impDedup(){var el=document.getElementById('impdedup');return el?!!el.checked:true;}
function importDlg(){
  IMP_PENDING=null;
  var h='<h3>导入日程</h3><div class="dsub">支持本工具导出的 Markdown（.md）、Excel（.xlsx）与 JSON（.json）文件</div>';
  h+='<div class="note">导入为原子操作：先在内存中完整解析并逐行校验，只要有一处错误就<b>不会写入任何数据</b>；确认无误后一次性提交，提交失败自动整体回滚。</div>';
  h+='<div class="fld"><label>重复数据处理</label><div class="seg" id="impseg">';
  h+='<button type="button" data-act="setimpmode" data-m="merge" class="on">按 日期+标题+负责人 合并更新</button>';
  h+='<button type="button" data-act="setimpmode" data-m="append">全部作为新日程追加</button>';
  h+='</div><input type="hidden" id="impmodev" value="merge"></div>';
  h+='<div class="fld"><label style="display:flex;align-items:center;gap:7px;cursor:pointer">'
    +'<input type="checkbox" id="impdedup" checked style="width:auto">同名成员 / 同名目标自动合并</label>'
    +'<div class="tmnote" style="margin-top:5px">团队汇总场景建议保持勾选：各人自己导出时，成员与目标的 id 是各自浏览器生成的，'
    +'同一个人在不同文件里 id 不同；不合并的话名单里会出现两条「张伟」、日程被劈成两半。'
    +'若确实存在两个同名的人，可取消勾选，它们会作为独立成员保留。</div></div>';
  h+='<div class="dlg-ops"><button type="button" class="btn" data-act="close">取消</button>';
  h+='<span style="display:flex;gap:8px"><button type="button" class="btn" data-act="pickfile">选择文件</button>';
  h+='<button type="button" class="btn primary" data-act="doimport" id="impbtn" disabled>确认导入</button></span></div>';
  h+='<div id="impres" style="margin-top:14px"><div class="empty">尚未选择文件</div></div>';
  dialog(h);
}
function renderImpRes(){
  var el=document.getElementById('impres');if(!el)return;
  var btn=document.getElementById('impbtn'),p=IMP_PENDING,h='';
  if(!p){el.innerHTML='<div class="empty">尚未选择文件</div>';if(btn)btn.disabled=true;return;}
  if(p.loading){el.innerHTML='<div class="empty">正在解析文件…</div>';if(btn)btn.disabled=true;return;}
  if(p.errs&&p.errs.length){
    h+='<div class="imperr"><div><b>导入已终止，未写入任何数据。</b>共 '+p.errs.length+' 处问题：</div>';
    for(var i=0;i<Math.min(p.errs.length,20);i++)h+='<div>· '+esc(p.errs[i])+'</div>';
    if(p.errs.length>20)h+='<div>· …… 另有 '+(p.errs.length-20)+' 处问题，请修正后重新导入</div>';
    h+='</div>';
    el.innerHTML=h;if(btn)btn.disabled=true;return;
  }
  var pl=p.plan;
  h+='<div class="impsuc"><div><b>'+esc(p.file)+'</b> 解析成功，共读取 '+p.recs.length+' 条日程记录。</div>';
  h+='<div>将<b>新增 '+pl.addT+' 条</b>、<b>更新 '+pl.updT+' 条</b>日程'+(p.mode==='append'?'（追加模式，不修改已有日程）':'（按 日期+标题+负责人 匹配）')+'。</div>';
  if(pl.addM)h+='<div>将自动登记 '+pl.addM+' 位新成员。</div>';
  if(pl.mergeM)h+='<div>将把 <b>'+pl.mergeM+'</b> 位来件成员并入<b>同名</b>的已有成员：'
    +esc(pl.mergedMNames.slice(0,6).join('、'))+(pl.mergedMNames.length>6?(' 等 '+pl.mergedMNames.length+' 人'):'')
    +'（其日程会归到已有成员名下，不会新增重复成员）。</div>';
  if(pl.addG)h+='<div>将自动创建 '+pl.addG+' 个新目标。</div>';
  if(pl.mergeG)h+='<div>将把 <b>'+pl.mergeG+'</b> 个来件目标并入<b>同名</b>的已有目标：'
    +esc(pl.mergedGNames.slice(0,6).join('、'))+(pl.mergedGNames.length>6?(' 等 '+pl.mergedGNames.length+' 个'):'')+'。</div>';
  h+='<div style="margin-top:6px">点击下方「确认导入」一次性提交；若提交失败会自动整体回滚。</div></div>';
  el.innerHTML=h;if(btn)btn.disabled=false;
}
function setImpResult(res,f){
  var errs=res.errs||[];
  if(!errs.length&&!(res.recs||[]).length)errs=['文件中没有解析到任何日程记录'];
  var plan=null;
  var extra={members:res.members||[],goals:res.goals||[],dedup:impDedup()};
  if(!errs.length){
    try{plan=buildImportPlan(res.recs,impMode(),extra);}
    catch(e){errs=['生成导入计划失败：'+(e&&e.message?e.message:e)];}
  }
  IMP_PENDING={file:String(f&&f.name||'文件'),errs:errs,plan:plan,recs:res.recs||[],mode:impMode(),extra:extra};
  renderImpRes();
}
/* 切换「同名合并」或重复数据模式后重算导入计划（两个入口共用） */
function rebuildImpPlan(mode){
  if(!IMP_PENDING||!IMP_PENDING.recs)return;
  if(IMP_PENDING.errs&&IMP_PENDING.errs.length)return;
  try{
    if(mode)IMP_PENDING.mode=mode;
    IMP_PENDING.extra.dedup=impDedup();
    IMP_PENDING.plan=buildImportPlan(IMP_PENDING.recs,IMP_PENDING.mode,IMP_PENDING.extra);
    IMP_PENDING.errs=[];
  }catch(e){
    IMP_PENDING.errs=['生成导入计划失败：'+(e&&e.message?e.message:e)];
  }
  renderImpRes();
}
function readFileAs(f,kind){
  return new Promise(function(res,rej){
    var r=new FileReader();
    r.onload=function(){res(r.result);};
    r.onerror=function(){rej(new Error('文件读取失败'));};
    if(kind==='buffer')r.readAsArrayBuffer(f);else r.readAsText(f);
  });
}
function handleImportFile(f){
  IMP_PENDING={loading:true};renderImpRes();
  var ext=(/\.[^.]+$/.exec(String(f.name||'').toLowerCase())||[''])[0];
  var p;
  if(ext==='.xlsx'||ext==='.xlsm'){
    p=readFileAs(f,'buffer').then(function(b){return parseXlsx(new Uint8Array(b));});
  }else{
    p=readFileAs(f,'text').then(function(txt){
      var s=String(txt).replace(/^\uFEFF/,'');
      if(ext==='.json'||s.replace(/^\s+/,'').charAt(0)==='{')return parseJson(s);
      return parseMd(s);
    });
  }
  p.then(function(res){setImpResult(res,f);})
   .catch(function(e){setImpResult({recs:[],errs:[String(e&&e.message?e.message:e)]},f);});
}

