"use strict";

/* R29：集中阈值表，避免魔数散落 */
const LIMITS = {
  LARGE_TEXT: 300000,       // 超过则输出分段渲染（仍保留语法高亮）
  MAX_TREE_NODES: 6000,     // 树视图软上限
  DIFF_LINE_CAP: 3000,      // 对比单边行数上限
  HIST_MAX: 30,             // 历史默认保留条数
  AUTO_FORMAT_MS: 400,      // 自动格式化防抖
  CHUNK_LINES: 800,         // 输出每批行数
  TREE_VISIBLE: 500,        // 树每批可见节点
  BIG_TEXT_WORKER: 500000   // 超过才尝试 Web Worker 解析
};
window.LIMITS = LIMITS;
const LARGE_TEXT = LIMITS.LARGE_TEXT;
const MAX_TREE_NODES = LIMITS.MAX_TREE_NODES;
const DIFF_LINE_CAP = LIMITS.DIFF_LINE_CAP;

