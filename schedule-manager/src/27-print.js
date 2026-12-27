/* =====================================================================
   打印 / 导出 PDF（P2-4）
   样式在 src/00-head.html 的 @media print 里，这里只负责两件事：
     1) 补一段打印页眉。屏幕上为了省地方把标题栏做成了按钮条，
        真打印出来满页都是按钮的洞；更关键的是——一张没有「谁 / 哪个视图 /
        什么时间打印」的纸，过两周自己都认不出来。
     2) 给「打印」按钮一个入口，并在浏览器不支持时给出可操作的提示，
        而不是点了没反应。
   ===================================================================== */
function viewName(){
  var arr=(entry==='team')?TEAMTAB:PERSONAL,i;
  var k=(entry==='team')?ttab:ptab;
  for(i=0;i<arr.length;i++)if(arr[i][0]===k)return arr[i][1];
  return '';
}
/* 打印页眉里的「区间」：各视图都有自己的取数窗口，能对上就写，对不上就不写——
   写一个猜出来的区间比不写更糟。 */
function printRangeText(){
  if(entry==='personal'&&ptab==='gantt'){try{return gRange().label;}catch(e){return '';}}
  if(entry==='personal'&&ptab==='stats'){
    try{
      var ps=statPeriods(statMode,statAnchorDate());
      return ps[0].from+' — '+ps[ps.length-1].to;
    }catch(e){return '';}
  }
  return '';
}
function printHeadText(){
  var parts=['日程管理 '+VER,'成员：'+memName(vo()),viewName()];
  var rg=printRangeText();
  if(rg)parts.push(rg);
  var kw=qKeywords();
  if(kw.length)parts.push('筛选：'+kw.join(' '));
  parts.push('打印于 '+isoLocal(Date.now()).replace('T',' ').slice(0,16));
  return parts.filter(function(x){return x;}).join('　·　');
}
function fillPrintHead(){
  var el=document.getElementById('printhead');
  if(!el)return '';
  var t=printHeadText();
  el.textContent=t;
  return t;
}
/* 浏览器在 Ctrl+P / window.print() 之前都会触发 beforeprint，挂在这里最稳：
   不用给每个入口都记得先调一次 fillPrintHead。 */
window.addEventListener('beforeprint',function(){fillPrintHead();});
var PRINT_CALLS=0,PRINT_LAST='',PRINT_FN=null;
function doPrint(){
  var t=fillPrintHead();
  PRINT_CALLS++;PRINT_LAST=t;
  if(PRINT_FN){PRINT_FN(t);return true;}
  if(typeof window.print!=='function'){
    alert('当前环境不支持直接调起打印。\n可以用浏览器的「打印 / 存为 PDF」（Ctrl/⌘+P），'
      +'页面已内置打印样式，会隐掉按钮并保留配色。\n\n页眉信息：\n'+t);
    return false;
  }
  try{window.print();}catch(e){
    alert('调起打印失败：'+(e&&e.message||e)+'\n可以用浏览器的 Ctrl/⌘+P，页面已内置打印样式。');
    return false;
  }
  return true;
}
