/* =====================================================================
   优先级：重要度（手填） × 紧急度（自动推导） → P1–P4 显示档位
   —— 只新增一个手填字段 imp（重要度 high / mid / low / defer，默认 mid）；
      紧急度 urg 由截止日实时推导、不入库，因此永远不会滞后；
      P1–P4 由两者加权合成，仅用于显示与排序，不参与状态推导。
   —— 加权项：被他人依赖 +2（别人在等我，先做）、自身手工标记阻塞 +1（需要推动）。
   —— 「延后/不做」（defer）是唯一的硬档位：它是一条显式声明，压过所有自动推导——
      恒为 P4、不参与「已超时置顶」、也不计入超时统计（isOverdue 直接放行）。
      否则「重要度低 + 截止日 >14 天」是唯一能落进 P4 的组合，实际几乎触达不到。
   ===================================================================== */
var IMP={high:{n:'高',w:6,s:'imp-high'},mid:{n:'中',w:3,s:'imp-mid'},
         low:{n:'低',w:0,s:'imp-low'},defer:{n:'延后',w:0,s:'imp-defer'}};
var IMPORD=['high','mid','low','defer'];
/* 档位按 min 降序，第一个满足的即为该档 */
var PRI=[
  {k:'P1',min:8,n:'立即处理',hex:'#E24B4A',d:'重要且临近'},
  {k:'P2',min:5,n:'排期推进',hex:'#BA7517',d:'重要但不紧急'},
  {k:'P3',min:2,n:'快速清掉',hex:'#888780',d:'紧急但不重要'},
  {k:'P4',min:-99,n:'延后或不做',hex:'#D3D1C7',d:'既不重要也不急'}
];
var URGW={high:4,mid:2,low:0,none:0};
var URGN={high:'紧急',mid:'一般',low:'宽松',none:'已完成'};

function normImp(v){
  var s=String(v==null?'':v).toLowerCase();
  if(s==='high'||s==='h'||s==='高'||s==='重要'||s==='p1')return 'high';
  if(s==='defer'||s==='d'||s==='延后'||s==='不做'||s==='搁置'||s==='暂缓'||s==='缓办')return 'defer';
  if(s==='low'||s==='l'||s==='低'||s==='不重要')return 'low';
  return 'mid';
}
function impOf(t){return normImp(t.imp);}
/* 是否为显式「延后/不做」：优先级恒为 P4，且不再按截止日判定超时 */
function isDefer(t){return impOf(t)==='defer';}
/* 紧急度：已完成 → none；已超时或剩余 ≤3 天 → high；4–14 天 → mid；>14 天 → low */
function urgOf(t){
  if((+t.progress||0)>=100)return 'none';
  var due=ymd(t.due||t.date||'');
  if(!due)return 'low';
  var n=dayDiff(today(),due);
  if(n<=3)return 'high';
  if(n<=14)return 'mid';
  return 'low';
}
/* 「有多少未完成的日程在等我」——一次渲染内只算一次，结果缓存在 _DD */
var _DD={};
function ddClear(){_DD={};}
function depDown(t){
  var v=_DD[t.id];
  if(v===undefined){
    v=0;
    for(var i=0;i<S.tasks.length;i++){
      var x=S.tasks[i];
      if(x.id!==t.id&&(+x.progress||0)<100&&depsOf(x).indexOf(t.id)>=0)v++;
    }
    _DD[t.id]=v;
  }
  return v;
}
function priScore(t){
  /* 「延后/不做」不参与加权：直接给一个压在 P4 线以下的分，
     保证无论截止日多近、有没有人依赖，都翻不回 P3 */
  if(isDefer(t))return -99;
  var s=IMP[impOf(t)].w+URGW[urgOf(t)];
  if(depDown(t)>0)s+=2;
  if(t.blocked)s+=1;
  return s;
}
function priOf(t){
  var s=priScore(t);
  for(var i=0;i<PRI.length;i++)if(s>=PRI[i].min)return PRI[i];
  return PRI[PRI.length-1];
}
/* 排序名次：0=P1 最靠前；已完成的返回 99（不参与优先级排序） */
function priRank(t){
  if((+t.progress||0)>=100)return 99;
  if(isDefer(t))return PRI.length-1;
  var s=priScore(t);
  for(var i=0;i<PRI.length;i++)if(s>=PRI[i].min)return i;
  return PRI.length-1;
}
/* 同一组内：档位 → 得分降序；返回 0 表示交给调用方按日期决胜 */
function cmpPri(a,b){
  var ra=priRank(a),rb=priRank(b);
  if(ra!==rb)return ra-rb;
  var sa=priScore(a),sb=priScore(b);
  if(sa!==sb)return sb-sa;
  return 0;
}
/* 行首 3px 竖色条：已完成的输出透明占位，保证每行列结构一致（右侧操作列才对得齐） */
function priBar(t){
  if((+t.progress||0)>=100)return '<i class="pimp" style="background:transparent" title="已完成"></i>';
  var p=priOf(t);
  if(isDefer(t))return '<i class="pimp" style="background:'+p.hex+'" title="P4 · 延后或不做（已标记为不做，不随截止日升档，也不计超时）"></i>';
  return '<i class="pimp" style="background:'+p.hex+'" title="'+p.k+' · '+p.n+'（'+p.d+'）"></i>';
}
/* 弹窗里的实时预览：给一个「假任务」算档位（不写库、不参与依赖加权） */
function priPreview(due,imp){
  if(normImp(imp)==='defer')return 'P4 · 延后或不做（已标记为不做，忽略截止日期）';
  var fake={id:'__pv',progress:0,date:due||today(),due:due||today(),imp:imp,blocked:false,deps:[]};
  var p=priOf(fake);
  return p.k+' · '+p.n+'（'+p.d+'）';
}
/* 首页图例：说明「颜色是重要度 × 紧急度合成的结果，不是手填的等级」 */
function priLegendHtml(){
  var h='<div class="legend"><span>优先级（手填重要度 × 自动紧急度，选「延后」恒为 P4）：</span>';
  for(var i=0;i<PRI.length;i++){
    h+='<span><i class="pimp" style="position:static;display:inline-block;width:10px;height:10px;background:'+PRI[i].hex+';border-radius:2px;vertical-align:-1px"></i>'+PRI[i].k+' '+PRI[i].n+'</span>';
  }
  h+='<span>已完成不参与优先级</span></div>';
  return h;
}
function priLabel(t){
  if((+t.progress||0)>=100)return '—';
  return priOf(t).k;
}
/* 统一排序：未完成在前（其中已超时无条件置顶）→ 档位 → 得分 → 截止日；已完成按计划日升序
   —— 「延后/不做」因 isOverdue 放行而天然不参与置顶，且 priRank 恒为 P4，永远沉在未完成区最末 */
function taskSort(list){
  var arr=list.slice();
  arr.sort(function(a,b){
    var ua=(+a.progress||0)<100,ub=(+b.progress||0)<100;
    if(ua!==ub)return ua?-1:1;
    if(ua){
      var oa=isOverdue(a)?0:1,ob=isOverdue(b)?0:1;
      if(oa!==ob)return oa-ob;
      var cp=cmpPri(a,b);
      if(cp)return cp;
      var da=ymd(a.due||a.date),db=ymd(b.due||b.date);
      if(da!==db)return da<db?-1:1;
      return 0;
    }
    var ea=ymd(a.date),eb=ymd(b.date);
    if(ea!==eb)return ea<eb?-1:1;
    return 0;
  });
  return arr;
}
