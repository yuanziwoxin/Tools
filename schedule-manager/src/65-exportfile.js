function buildMd(dim,groups_,src,q){
  var L=[];
  L.push('# 日程导出 · '+(entry==='team'?'团队':'个人'));
  L.push('');
  L.push('> 导出时间：'+ds(new Date())+' '+pad2(new Date().getHours())+':'+pad2(new Date().getMinutes()));
  L.push('> 数据范围：'+srcName(src));
  L.push('> 聚合维度：'+(dim==='year'?'按年':(dim==='month'?'按月':'按日')));
  L.push('> 时间单元数：'+groups_.length);
  /* 跟着搜索结果导出时必须写明筛了什么：否则收到这份表的人无法判断
     "是本来就只有 5 条，还是被筛掉了 95 条" —— 两种情况的应对完全不同。 */
  if(q&&qKeywords().length){
    var qn=0;groups_.forEach(function(g){qn+=g.tasks.length;});
    L.push('> 筛选条件：**'+qstr+'**（仅导出命中的 **'+qn+'** 条，未命中的不在本文件内）');
  }
  L.push('');
  var tot={t:0,d:0};
  groups_.forEach(function(g){
    var s=stat(g.tasks);tot.t+=s.total;tot.d+=s.done;
    L.push('## '+unitLabel(g.unit,dim));
    L.push('');
    L.push('- 日程总数：**'+s.total+'**｜已完成：**'+s.done+'**｜进行中：**'+s.doing+'**｜未开始：**'+s.pending+'**｜已超时：**'+s.overdue+'**｜完成率：**'+s.rate+'%**');
    L.push('- 预估工时：'+s.est.toFixed(1)+'h｜实际工时：'+s.act.toFixed(1)+'h');
    L.push('');
    if(g.tasks.length){
      L.push('| '+EXPORT_HEAD.join(' | ')+' |');
      L.push('| '+EXPORT_HEAD.map(function(){return '---';}).join(' | ')+' |');
      g.tasks.slice().sort(function(a,b){return ymd(a.date)<ymd(b.date)?-1:1;}).forEach(function(t){
        L.push('| '+gatherRow(t).map(function(c){return String(c).replace(/\|/g,'\\|');}).join(' | ')+' |');
      });
    }else{L.push('（无日程）');}
    L.push('');
  });
  L.push('---');
  L.push('');
  L.push('合计：'+tot.t+' 项日程，已完成 '+tot.d+' 项，整体完成率 '+(tot.t?Math.round(tot.d/tot.t*100):0)+'%。');
  return L.join('\n');
}

var CRCT=(function(){var t=new Uint32Array(256);for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);t[n]=c>>>0;}return t;})();
function crc32(u8){var c=0xFFFFFFFF;for(var i=0;i<u8.length;i++)c=CRCT[(c^u8[i])&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function dosTime(d){return ((d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1))&0xFFFF;}
function dosDate(d){return (((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate())&0xFFFF;}
function zipStore(files){
  var locals=[],central=[],off=0,tm=dosTime(new Date()),dt=dosDate(new Date()),enc=new TextEncoder();
  files.forEach(function(f){
    var nb=enc.encode(f.name),data=f.data,crc=crc32(data);
    var lh=new Uint8Array(30+nb.length),lv=new DataView(lh.buffer);
    lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0x0800,true);lv.setUint16(8,0,true);
    lv.setUint16(10,tm,true);lv.setUint16(12,dt,true);lv.setUint32(14,crc,true);
    lv.setUint32(18,data.length,true);lv.setUint32(22,data.length,true);
    lv.setUint16(26,nb.length,true);lv.setUint16(28,0,true);
    lh.set(nb,30);
    locals.push(lh,data);
    var ch=new Uint8Array(46+nb.length),cv=new DataView(ch.buffer);
    cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x0800,true);cv.setUint16(10,0,true);
    cv.setUint16(12,tm,true);cv.setUint16(14,dt,true);cv.setUint32(16,crc,true);
    cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);
    cv.setUint16(28,nb.length,true);cv.setUint16(30,0,true);cv.setUint16(32,0,true);
    cv.setUint16(34,0,true);cv.setUint16(36,0,true);cv.setUint32(38,0,true);cv.setUint32(42,off,true);
    ch.set(nb,46);
    central.push(ch);
    off+=lh.length+data.length;
  });
  var cdSize=0;central.forEach(function(c){cdSize+=c.length;});
  var eo=new Uint8Array(22),ev=new DataView(eo.buffer);
  ev.setUint32(0,0x06054b50,true);ev.setUint16(4,0,true);ev.setUint16(6,0,true);
  ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);
  ev.setUint32(12,cdSize,true);ev.setUint32(16,off,true);ev.setUint16(20,0,true);
  return new Blob(locals.concat(central,[eo]),{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function xesc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c];}).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'');}
function colName(i){var s='';i=i+1;while(i>0){var m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1-m)/26);}return s;}
function sheetXml(rows){
  var x='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>';
  rows.forEach(function(row,ri){
    x+='<row r="'+(ri+1)+'">';
    row.forEach(function(cell,ci){
      var ref=colName(ci)+(ri+1);
      if(typeof cell==='number'&&isFinite(cell))x+='<c r="'+ref+'"><v>'+cell+'</v></c>';
      else if(cell===''||cell==null)x+='<c r="'+ref+'"/>';
      else x+='<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xesc(cell)+'</t></is></c>';
    });
    x+='</row>';
  });
  return x+'</sheetData></worksheet>';
}
function safeSheetName(n,i){
  var s=String(n).replace(/[\\\/\?\*\[\]:]/g,'-').slice(0,28)||('Sheet'+i);
  return s;
}
function buildXlsx(dim,groups_,src,q){
  var enc=new TextEncoder(),files=[];
  var names=[];
  groups_.forEach(function(g,i){
    var base=dim==='year'?g.unit:(dim==='month'?g.unit:g.unit);
    names.push(safeSheetName(base,i+1));
  });
  var overview=[['日程导出概览'],
    ['导出时间',ds(new Date())+' '+pad2(new Date().getHours())+':'+pad2(new Date().getMinutes())],
    ['数据范围',srcName(src)],
    ['聚合维度',dim==='year'?'按年':(dim==='month'?'按月':'按日')],
    ['单元数',groups_.length]];
  if(q&&qKeywords().length){
    var qn2=0;groups_.forEach(function(g){qn2+=g.tasks.length;});
    overview.push(['筛选条件',qstr+'（仅导出命中的 '+qn2+' 条，未命中的不在本文件内）']);
  }
  overview=overview.concat([[],
    ['时间单元','日程总数','已完成','进行中','未开始','已超时','完成率(%)','预估工时','实际工时']]);
  var tot={t:0,d:0,e:0,a:0};
  groups_.forEach(function(g){
    var s=stat(g.tasks);
    tot.t+=s.total;tot.d+=s.done;tot.e+=s.est;tot.a+=s.act;
    overview.push([unitLabel(g.unit,dim),s.total,s.done,s.doing,s.pending,s.overdue,s.rate,s.est,s.act]);
  });
  overview.push([]);
  overview.push(['合计',tot.t,tot.d,'','','',tot.t?Math.round(tot.d/tot.t*100):0,tot.e,tot.a]);
  if(groups_.length>40)overview.push(['说明：明细工作表上限 40 个，其余时间单元请在本概览中查看，或改用按'+(dim==='day'?'月':'年')+'维度导出。']);
  files.push({name:'xl/worksheets/sheet1.xml',data:enc.encode(sheetXml(overview))});
  groups_.forEach(function(g,i){
    if(i>=40)return;
    var rows=[EXPORT_HEAD.slice()];
    g.tasks.slice().sort(function(a,b){return ymd(a.date)<ymd(b.date)?-1:1;}).forEach(function(t){
      var r=gatherRow(t),row=r.slice();
      /* 完成度是 "60%" 文本、预估/实际工时为数字；导出时把这三列规整为数值，其余（含子任务合并文本）保持文本 */
      for(var c=0;c<row.length;c++){if(c===6||c===7||c===8)row[c]=Number(String(row[c]).replace(/[^\d.\-]/g,''))||0;}
      rows.push(row);
    });
    if(!g.tasks.length)rows.push(['（该时间单元无日程）']);
    files.push({name:'xl/worksheets/sheet'+(i+2)+'.xml',data:enc.encode(sheetXml(rows))});
  });
  var sheetCount=Math.min(groups_.length,40)+1;
  var ct='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">';
  ct+='<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>';
  ct+='<Default Extension="xml" ContentType="application/xml"/>';
  ct+='<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>';
  ct+='<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>';
  for(var q=1;q<=sheetCount;q++)ct+='<Override PartName="/xl/worksheets/sheet'+q+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
  ct+='</Types>';
  files.push({name:'[Content_Types].xml',data:enc.encode(ct)});
  files.push({name:'_rels/.rels',data:enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')});
  var wb='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>';
  wb+='<sheet name="概览" sheetId="1" r:id="rId1"/>';
  for(var w=0;w<sheetCount-1;w++)wb+='<sheet name="'+xesc(names[w])+'" sheetId="'+(w+2)+'" r:id="rId'+(w+2)+'"/>';
  wb+='</sheets></workbook>';
  files.push({name:'xl/workbook.xml',data:enc.encode(wb)});
  var rels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
  rels+='<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>';
  for(var r2=0;r2<sheetCount-1;r2++)rels+='<Relationship Id="rId'+(r2+2)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(r2+2)+'.xml"/>';
  rels+='<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';
  rels+='</Relationships>';
  files.push({name:'xl/_rels/workbook.xml.rels',data:enc.encode(rels)});
  files.push({name:'xl/styles.xml',data:enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')});
  return zipStore(files);
}
function download(blob,name){
  if(typeof URL!=='undefined'&&typeof URL.createObjectURL==='function'){
    var u=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=u;a.download=name;a.click();
    setTimeout(function(){URL.revokeObjectURL(u);},2000);
    return;
  }
  var fr=new FileReader();
  fr.onload=function(){var a=document.createElement('a');a.href=fr.result;a.download=name;a.click();};
  fr.readAsDataURL(blob);
}
function doExport(d){
  var units=null;
  if(d.unit){
    var dim=d.dim||'day';
    if(dim==='year')units=[String(d.unit).slice(0,4)];
    else if(dim==='month')units=[String(d.unit).slice(0,7)];
    else if(dim==='week'){
      var m=mon(pd(d.unit)),u2=[];
      for(var i=0;i<7;i++)u2.push(ds(addD(m,i)));
      units=u2;
    }else units=[String(d.unit).slice(0,10)];
  }else if(d.units&&d.units.length)units=d.units;
  var dim=d.dim||'day';
  if(d.fmt==='json'){
    /* JSON 导出的是完整数据快照（不受时间与范围筛选），用于备份与跨设备恢复，
       因此不能走下面「所选范围内没有日程」的校验 */
    var jn=bkDownload();
    close();toast('已导出数据 JSON：'+jn);
    return;
  }
  var groups_=collectExport(dim,units,d.src||'me');
  if(!groups_.length){alert('所选范围内没有日程');return;}
  var base='日程导出-'+(dim==='year'?'按年':(dim==='month'?'按月':'按日'))
    +(d.q?'-筛选':'')+'-'+ds(new Date());
  if(d.fmt==='md'){
    var md=buildMd(dim,groups_,d.src||'me',d.q);
    download(new Blob(['\ufeff'+md],{type:'text/markdown;charset=utf-8'}),base+'.md');
  }else{
    download(buildXlsx(dim,groups_,d.src||'me',d.q),base+'.xlsx');
  }
  close();
}

