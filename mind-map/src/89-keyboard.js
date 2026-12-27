window.addEventListener('keydown', e => {
  /* O6：有浮层开着时，Tab / Shift+Tab 只在卡片内部循环。
     这一条必须放在最前面 —— 焦点陷阱是「模态」的定义性行为，
     不能被下面任何一条 return 抢在前面。 */
  if(e.key === 'Tab' && dlgTrapTab(e)) return;
  /* 移动抽屉（≤760px）：Esc 关闭、Tab 在抽屉内循环。函数声明已 hoist，这里直接调用。 */
  if(document.body.classList.contains('mnav')){
    if(e.key === 'Escape'){ e.preventDefault(); closeNav(); return; }
    if(e.key === 'Tab'){ e.preventDefault(); navTrapTab(e); return; }
  }
  if(document.body.classList.contains('fab-open')){
    if(e.key === 'Escape'){ e.preventDefault(); closeFabSheet(); return; }
  }
  if(hdrMorePanel && hdrMorePanel.classList.contains('open')){
    if(e.key === 'Escape'){ e.preventDefault(); hdrMorePanel.classList.remove('open'); hdrMoreBtn.setAttribute('aria-expanded','false'); return; }
  }
  if(editing) return;
  /* O4：导出面板开着时，数字键 1–9 直接导出对应格式，Esc 关闭面板。
     放在「输入框过滤」之前 —— 面板里那两个是复选框，焦点停在上面时也不该吞掉数字键。 */
  if(exportEl.classList.contains('show')){
    if(e.key === 'Escape'){ e.preventDefault(); closeExport(); return; }
    if(/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey){
      const b = exportFmtButtons()[Number(e.key) - 1];
      if(b){ e.preventDefault(); runExport(b.getAttribute('data-fmt')); }
      return;
    }
  }
  const tag = (e.target && e.target.tagName || '').toLowerCase();
  if(tag === 'input' || tag === 'textarea' || tag === 'select') return;
  if(!modalEl.classList.contains('show') && !welcomeEl.classList.contains('show')){
    if((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey) && !e.shiftKey){ e.preventDefault(); undo(); return; }
    /* 重做：Ctrl+Y，或大家更习惯的 Ctrl+Shift+Z */
    if(((e.key === 'z' || e.key === 'Z') && e.shiftKey || (e.key === 'y' || e.key === 'Y')) && (e.ctrlKey || e.metaKey)){
      e.preventDefault(); redo(); return;
    }
    if((e.key === 'f' || e.key === 'F') && (e.ctrlKey || e.metaKey)){ e.preventDefault(); openFind(); return; }
    /* O5：冲突审查的产物 —— 下面这两个 Alt 版备用键，
       对应「Ctrl+Shift+C 可能被浏览器抢去开 DevTools」「Ctrl+D 可能先弹添加书签」。
       必须排在 Ctrl+C / Ctrl+D 那两条前面，否则会被它们先接走。 */
    if((e.key === 'c' || e.key === 'C') && (e.ctrlKey || e.metaKey) && e.altKey && !e.shiftKey){
      e.preventDefault(); copyAsText(selected, 'text'); return;
    }
    if((e.key === 'd' || e.key === 'D') && (e.ctrlKey || e.metaKey) && e.altKey){
      e.preventDefault(); cloneNode(selected); return;
    }
    /* A8：Ctrl+Shift+C 复制成纯文本（Ctrl+C 仍然是复制节点，粘回本工具还是节点） */
    if((e.key === 'C') && (e.ctrlKey || e.metaKey) && e.shiftKey){ e.preventDefault(); copyAsText(selected, 'text'); return; }
    /* !e.altKey：不然 Ctrl+Alt+C 会被这里先接走，上面那个备用键永远轮不到 */
    if((e.key === 'c' || e.key === 'C') && (e.ctrlKey || e.metaKey) && !e.altKey){ e.preventDefault(); copySubtree(selected); return; }
    /* C2：Ctrl+Shift+M 编辑当前节点的备注 */
    if((e.key === 'M' || e.key === 'm') && (e.ctrlKey || e.metaKey) && e.shiftKey){ e.preventDefault(); openNote(selected); return; }
    /* N3：Ctrl+Shift+L 挂链接（与备注那一键对称，好记） */
    if((e.key === 'L' || e.key === 'l') && (e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey){
      e.preventDefault(); openLinkDlg(selected); return;
    }
    /* N3：Alt+Enter 打开当前节点的链接（键盘用户不必去点那颗 17px 的角标） */
    if(e.key === 'Enter' && e.altKey && !e.ctrlKey && !e.metaKey){
      e.preventDefault();
      if(!linkOf(selected)) toast('这个节点没有挂链接', '按 Ctrl+Shift+L 给它挂一个');
      else openLink(selected);
      return;
    }
    /* Ctrl+V 不在这里拦 —— 交给下面的 paste 事件：那边能读到剪贴板内容，
       据此判断是「自家复制的子树」还是「一段要解析成子树的文字」 */
    if((e.key === 'd' || e.key === 'D') && (e.ctrlKey || e.metaKey) && !e.altKey){ e.preventDefault(); cloneNode(selected); return; }
  }
  if(e.key === 'Escape'){
    if(fsFallback){ e.preventDefault(); fsFallback = false; fsSyncUI(); return; }  // 沉浸模式的 Esc 出口
    /* O6：只要有浮层开着，Esc 就该能关掉它 —— 这是 aria-modal 给用户的承诺。
       老写法只认了模板库 / 备注 / 批量三个（统计、导入、欢迎页、确认框、自动备份
       按 Esc 是没反应的）。现在统一改成「点它自己的 ✕」：每个面板的关闭逻辑都挂在
       那颗 ✕ 上，走同一条路，焦点归还也就一并带上了，不会两套逻辑各走各的。 */
    if(dlgOpen && dlgOpen.classList.contains('show')){
      const x = dlgOpen.querySelector('.hd .x');
      if(x && x.click){ e.preventDefault(); x.click(); return; }
    }
    /* 兜底：搜索条不是浮层（没有 .overlay），走它自己那套 */
    if(findBarEl && findBarEl.classList.contains('show')){ closeFind(); return; }
    if(tplEl.classList.contains('show')){ closeTpl(); return; }
    if(noteEl.classList.contains('show')){ closeNote(); return; }
    /* N3 的链接面板**不写在这里**：它走的是上面 dlgOpen 那条统一通道（点自己那颗 ✕），
       再写一遍就是一段永远执行不到的死代码 —— 反证改坏它也是全绿，正是这么发现的。 */
    if(bulkEl.classList.contains('show')){ closeBulk(); return; }
    hideCtx(); return;
  }
  /* O5：在画布上按 ? 或 F1 唤出快捷键速查。
     放在「输入框过滤」之后 —— 在搜索框 / 备注框里敲 ? 就是要打问号，别抢。 */
  if(!anyPanelOpen() && !welcomeEl.classList.contains('show') && (e.key === '?' || e.key === 'F1')){
    e.preventDefault(); openHelp(); return;
  }
  /* 单键 f 才是全屏；带上 Ctrl / ⌘ 的那次在上面的 Ctrl+F 分支已经处理掉了 */
  if((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey){ e.preventDefault(); toggleFullscreen(); return; }

  /* ---------- 键盘导航（B2）：方向键在树上走，不用一直摸鼠标 ---------- */
  if(!anyPanelOpen() && !e.ctrlKey && !e.metaKey && !e.altKey &&
     ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].indexOf(e.key) >= 0){
    e.preventDefault();
    if(!selected){ selectNode(root); ensureVisible(root); return; }
    /* C3：方向键跟着布局走 —— 横向布局「←父 →子 ↑↓同排」，纵向布局「↑父 ↓子 ←→同排」。
       不跟着翻的话，换成组织结构图以后按 ↑ 会横向跳到隔壁部门，方向感彻底错乱。 */
    const V = isVert();
    const kParent = V ? 'ArrowUp' : 'ArrowLeft';
    const kChild  = V ? 'ArrowDown' : 'ArrowRight';
    const kPrev   = V ? 'ArrowLeft' : 'ArrowUp';
    const kNext   = V ? 'ArrowRight' : 'ArrowDown';
    let t = null;
    if(e.key === kParent) t = selected.parent;
    else if(e.key === kChild && selected.children.length){
      if(selected.collapsed){ selected.collapsed = false; render(); }
      t = selected.children[0];
    }
    else{
      /* 同排 / Home / End 在同一层里走：同父的兄弟本来就挨在一起，
         换成「同层可见节点按视觉顺序排队」后，同层不同父也能跳过去（以前走到兄弟末尾就卡住） */
      const row = sameDepthRow(selected);
      const i = row.indexOf(selected);
      /* 走到头就绕回另一头：最前面再按「上一格」跳到同排最后，最后面再按「下一格」跳回最前。
         同层只有一个节点时不动（绕回自己没有意义） */
      if(e.key === kPrev)            t = (i > 0) ? row[i - 1] : (row.length > 1 ? row[row.length - 1] : null);
      else if(e.key === kNext)       t = (i >= 0 && i < row.length - 1) ? row[i + 1] : (row.length > 1 ? row[0] : null);
      else if(e.key === 'Home')      t = row[0];
      else if(e.key === 'End')       t = row[row.length - 1];
    }
    if(t && t !== selected){ selectNode(t); ensureVisible(t); }
    return;
  }
  /* 空格：折叠 / 展开当前节点（B6：多选时作用于整批） */
  if(e.key === ' ' && !anyPanelOpen() && !e.ctrlKey && !e.metaKey){
    e.preventDefault();
    if(selectedSet.size > 1){
      const list = selectionRoots().filter(n => n.children.length);
      collapseSelection(list.some(n => !n.collapsed));
    }else if(selected && selected.children.length){ toggleNode(selected); }
    return;
  }
  if(anyPanelOpen()) return;                 // 面板开着时 Tab/Enter 归面板自己用，别去动画布
  if(!selected) return;
  /* v65：框被选中时 F2 / Delete 作用于外框本身 —— 否则点中框标题后按 Delete 会
     把整颗节点连同子树一起删掉，是「选中外框」最危险的一个误操作。 */
  const FSEL = framesEl() && framesEl().querySelector('.bdf.sel, .gbf.sel');
  if(FSEL && !e.ctrlKey && !e.metaKey && !e.altKey &&
     (e.key === 'F2' || e.key === 'Delete' || e.key === 'Backspace')){
    e.preventDefault();
    if(e.key === 'F2') frameEdit(); else frameDel();
    return;
  }
  /* N2：Ctrl+Enter 打勾 / 取消勾（多选时整批切换）。
     必须排在下面那条「Enter＝新增同级」之前，否则 Ctrl 版会被当成普通回车。
     也必须排在「面板过滤」之后 —— 备注面板里的 Ctrl+Enter 是「保存并关闭」，别抢。 */
  if(e.key === 'Enter' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); setNodeDone(selected); return; }
  /* 按通用思维导图习惯：Tab 往下开一层（子级），Enter 平着往后（同级） */
  if(e.key === 'Tab'){ e.preventDefault(); addChild(selected); }
  else if(e.key === 'Enter'){ e.preventDefault(); addSibling(selected); }
  else if(e.key === 'F2'){ e.preventDefault(); startEdit(selected); }
  else if(e.key === 'Delete' || e.key === 'Backspace'){
    e.preventDefault();
    if(e.shiftKey) deleteChildren(selected);
    else if(selectedSet.size > 1) deleteSelection();     // B6：多选时整批删
    else deleteNode(selected);
  }
  else if((e.key === 'ArrowUp') && e.altKey){ e.preventDefault(); moveNode(selected, -1); }
  else if((e.key === 'ArrowDown') && e.altKey){ e.preventDefault(); moveNode(selected, 1); }
});

