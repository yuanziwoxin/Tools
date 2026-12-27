/* =====================================================================
   回收站（软删除）
   删除日程 / 目标 / 成员时不再直接消失，而是先进回收站，30 天内可一键恢复；
   超过保留期的记录在加载时自动清理，避免 localStorage 无限膨胀。
   ===================================================================== */
var TRASH_DAYS=30;
function trashEnsure(){if(!Array.isArray(S.trash))S.trash=[];return S.trash;}
function trashCount(){return (S&&Array.isArray(S.trash))?S.trash.length:0;}
function trashPurge(arr){
  var box=(arr!==undefined)?arr:trashEnsure();
  var cut=Date.now()-TRASH_DAYS*86400000,n=0;
  var keep=[];
  for(var i=0;i<box.length;i++){
    if((box[i].at||0)<cut)n++;else keep.push(box[i]);
  }
  if(n){
    if(arr!==undefined){for(var j=0;j<keep.length;j++)box[j]=keep[j];box.length=keep.length;}
    else S.trash=keep;
  }
  return n;
}
function trashAdd(kind,rec,extra){
  trashEnsure();
  var it={id:uid(),kind:kind,at:Date.now(),rec:rec,extra:extra||{}};
  S.trash.unshift(it);
  if(S.trash.length>200)S.trash.length=200;
  return it;
}
function trashItem(id){
  var t=trashEnsure();
  for(var i=0;i<t.length;i++)if(t[i].id===id)return t[i];
  return null;
}
function trashRestore(id){
  var box=trashEnsure(),idx=-1;
  for(var i=0;i<box.length;i++)if(box[i].id===id){idx=i;break;}
  if(idx<0){toast('该记录已不存在');return false;}
  var it=box[idx],rec=it.rec||{},kind=it.kind;
  if(kind==='task'){
    var tk=JSON.parse(JSON.stringify(rec));
    if(taskById(tk.id))tk.id=uid();
    if(!memOf(tk.owner))tk.owner=me();
    if(tk.goal&&!goalTitle(tk.goal))tk.goal='';
    S.tasks.push(tk);
  }else if(kind==='goal'){
    if(goalTitle(rec.id))rec.id=uid();
    S.goals.push(JSON.parse(JSON.stringify(rec)));
  }else if(kind==='member'){
    if(memOf(rec.id))rec.id=uid();
    S.members.push({id:rec.id,name:rec.name,group:rec.group});
    if(rec.group&&rec.group!=='未分组'&&S.groups.indexOf(rec.group)<0)S.groups.push(rec.group);
    /* 连同被打进同一条记录的日程一起恢复 */
    (rec._tasks||[]).forEach(function(t){
      if(taskById(t.id))t.id=uid();
      if(!memOf(t.owner))t.owner=rec.id;
      S.tasks.push(t);
    });
  }else if(kind==='restore'){
    /* 撤销点回滚：只补回当前已缺失的日程 / 成员 / 目标，不覆盖恢复后的新改动 */
    var snap=(rec&&rec.data)?rec.data:rec,n=0;
    (snap.tasks||[]).forEach(function(t){
      if(!taskById(t.id)){
        var c=normState({tasks:[t]}).tasks[0];
        if(!memOf(c.owner))c.owner=me();
        S.tasks.push(c);n++;
      }
    });
    (snap.members||[]).forEach(function(m){if(!memOf(m.id))S.members.push(m);});
    (snap.goals||[]).forEach(function(g){if(!goalTitle(g.id))S.goals.push(g);});
    toast('撤销点已回滚：补回 '+n+' 条日程');
  }else{toast('未知类型的记录');return false;}
  box.splice(idx,1);
  save();
  return true;
}
function trashDrop(id){
  var box=trashEnsure();
  for(var i=0;i<box.length;i++)if(box[i].id===id){box.splice(i,1);save();return true;}
  return false;
}
function trashClearScroll(){
  trashEnsure();S.trash=[];save();
}
function trashLabel(it){
  if(it.kind==='task')return (it.rec&&it.rec.title)||'（无标题日程）';
  if(it.kind==='goal')return (it.rec&&it.rec.title)||'（无名称目标）';
  if(it.kind==='restore')return '数据撤销点 · '+new Date(it.at||0).toLocaleString('zh-CN');
  return (it.rec&&it.rec.name)||'（无名成员）';
}
function trashKindName(k){
  return k==='task'?'日程':(k==='goal'?'目标':(k==='restore'?'撤销点':'成员'));
}
function trashDaysLeft(it){
  var d=Math.ceil((TRASH_DAYS*86400000-(Date.now()-(it.at||0)))/86400000);
  return Math.max(0,d);
}
function trashDlg(){
  editId=null;dlgKind='trash';
  var box=trashEnsure().slice().sort(function(a,b){return (b.at||0)-(a.at||0);});
  var h='<h3>回收站</h3><div class="dsub">删除的记录会在这里保留 '+TRASH_DAYS+' 天，可随时恢复；超期自动清理</div>';
  if(!box.length){
    h+='<div class="empty">回收站是空的</div>';
  }else{
    h+='<div style="max-height:52vh;overflow:auto">';
    box.forEach(function(it){
      var lb=trashLabel(it);
      var meta=[];
      if(it.kind==='task')meta.push('计划 '+esc(ymd((it.rec||{}).date||''))+' · 完成度 '+(+((it.rec||{}).progress)||0)+'%');
      else if(it.kind==='member'){
        var n=((it.extra||{}).tasks)||0;
        if(n)meta.push('同时移除了其名下 '+n+' 条日程');
      }      else if(it.kind==='goal'){
        var g=((it.extra||{}).tasks)||0;
        if(g)meta.push('曾关联 '+g+' 条日程');
      }else if(it.kind==='restore'){
        meta.push((((it.rec||{}).data||{}).tasks||[]).length+' 条日程的整份快照 · 回滚只补回已缺失的部分');
      }
      meta.push('删于 '+new Date(it.at||0).toLocaleString('zh-CN'));
      /* 标题独占一整行（且允许折行）：
         以前这里复用列表的 .task 一行流，520px 的窄弹框里标题被标签、元信息、
         两个按钮挤到只剩一两个字 —— 而"彻底删除"是不可逆操作，看不清标题就容易误删。
         弹框改成 wide（900px）+ 标题独占一行，按钮统一放到右侧同一处。 */
      h+='<div class="trrow">';
      h+='<div class="tr1"><span class="tag d-life" style="font-size:11px">'+trashKindName(it.kind)+'</span>';
      h+='<span class="ttl"'+tip(lb)+'>'+esc(lb)+'</span>';
      h+='<span class="ops"><button class="btn mini" data-act="trrestore" data-id="'+it.id+'">恢复</button>'
        +'<button class="btn mini danger" data-act="trdrop" data-id="'+it.id+'">彻底删除</button></span></div>';
      h+='<div class="trmeta">'+meta.map(function(m){return '<span>'+m+'</span>';}).join('')
        +'<span>剩 '+trashDaysLeft(it)+' 天自动清理</span></div>';
      h+='</div>';
    });
    h+='</div>';
  }
  h+='<div class="dlg-ops" style="flex-wrap:wrap;gap:8px">';
  h+='<span style="font-size:12px;color:#888780">共 '+box.length+' 条记录'
    +(box.length?' · 彻底删除后无法找回':'')+'</span>';
  h+='<span style="display:flex;gap:8px">';
  if(box.length)h+='<button type="button" class="btn danger" data-act="trclear">清空回收站</button>';
  h+='<button type="button" class="btn" data-act="close">关闭</button></span></div>';
  /* 'wide'：900px。窄弹框放不下「完整标题 + 元信息 + 两个按钮」，
     标题被挤成一两个字时，"彻底删除"就是一次性不可逆的误操作。 */
  dialog(h,'wide');
}
