# 更新日志

本文件记录 JSON Toolkit 的所有重要变更。

格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循[语义化版本](https://semver.org/lang/zh-CN/)。

**简体中文** | [English](CHANGELOG.md)

## [0.1.0] - 2026-12-27

首个公开版本：一个单文件、零运行时依赖、完全离线运行的 JSON 工作台。本条目完整记录该版本的全部功能。

### 新增
- **单文件工作台**：`dist/json-toolkit.html` 完全在浏览器本地运行——无服务端、无 CDN、无埋点；所有状态保存在 `localStorage` 的 `jtk_*` 键下。
- **解析**：带行列定位与原文行内红色错误标记的严格 JSON 解析器；可选宽松 JSON5 模式（注释、单引号、无引号键、尾随逗号、`NaN` / `Infinity` → `null`）；跳过 BOM；重复键告警；超过 `2^53` 的大整数精度安全模式。
- **格式化**：美化输出（2 / 4 空格或 Tab）、键排序、非 ASCII 转 `\u` 转义、压缩、校验并统计字节数、结构统计、懒加载树视图、带自定义撤销栈与光标重映射的防抖自动格式化。
- **格式转换**：JSON ⇄ YAML、CSV、XML、QueryString、TOML、NDJSON / JSON Lines；支持从 diff 导出 JSON Patch（RFC 6902）。
- **查询**：点路径（`a.b[0].c`）、JSONPath（`$..`、`[*]`、切片、`[?()]`、顶层并集、`length()`）、JSON Pointer（RFC 6901）。
- **查找替换**：跨输入与输出的全文搜索、正则、区分大小写 / 全词匹配、替换、命中列表、N/M 跳转、与树视图联动过滤。
- **对比**：行级 LCS 差异，以及忽略键顺序的结构化差异摘要；仅显示差异过滤；同步滚动；对比内搜索；点击摘要路径跳转并高亮对应行；交换 A/B；忽略路径规则。
- **校验与质量**：JSON Schema 校验（draft-07 核心子集：`$ref`、`allOf` / `anyOf` / `oneOf` / `not`、`const`、`uniqueItems`、`contains` 等）、由 Schema 生成 Mock 数据、数据质量扫描。
- **隐私与解码辅助**：按字段名或值形态（手机号 / 邮箱 / 身份证 / 银行卡 / 长 Token）脱敏，可配置掩码（`***`、同长度、保留首尾 2 位）；JWT / Unix 时间戳 / Base64 解码、批量解码、URL / HTML / Unicode 编解码。
- **历史与工作区**：最近操作记录（含成功 / 失败状态、筛选、置顶、单条删除、导入 / 导出、点击恢复；默认 30 条，可调 10–500）；命名会话保存当前输入与对比两侧内容。
- **体验**：明 / 暗主题、字号、自动换行、单栏 / 双栏布局、最大化输出、命令面板（`Ctrl/Cmd + K`）、输出折叠、输出就地编辑、拖放 `.json`、复制 / 下载、光标行列显示、ARIA 标签与键盘可达的树节点。
- **工程质量**：零运行时依赖；大输入分段渲染与内联 Web Worker 解析兜底；集中式 `LIMITS` 阈值表；`tests/build.test.mjs` 校验离线与单文件约束。
- **项目封装**：源码拆分为 `src/` 下 43 个带编号的分片（解析器、查询引擎、格式转换、界面状态、扩展模块），由 `scripts/build.mjs` 按 `MANIFEST` 顺序拼接为已提交的单文件产物 `dist/json-toolkit.html`；含 `VERSION` 版本清单、中英文 README（`README.md`、`README.zh-CN.md`）与中英文更新日志。
