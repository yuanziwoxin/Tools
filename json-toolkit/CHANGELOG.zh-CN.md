# 更新日志

本文件记录 JSON Toolkit 的所有重要变更。

格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循[语义化版本](https://semver.org/lang/zh-CN/)。

**简体中文** | [English](CHANGELOG.md)

## [0.1.0] - 2026-12-27

按仓库统一的语义化版本规范发布的首个公开版本。版本号从 **0.1.0** 重新起算（此前工作版本标注为 `v2.1.0`，本次发布不包含功能改动）。

### 新增
- 单文件、零依赖的 `dist/json-toolkit.html`，完全在浏览器本地运行：JSON 格式化、校验、查询、对比、脱敏与调试。
- 格式转换矩阵：JSON ⇄ YAML、CSV、XML、QueryString、TOML、NDJSON / JSON Lines，并支持从 diff 导出 JSON Patch（RFC 6902）。
- 源码拆分为 `src/` 下 43 个带编号的分片（解析器、查询引擎、格式转换、界面状态、扩展模块），由 `scripts/build.mjs` 按 `MANIFEST` 顺序拼接为已提交的单文件产物 `dist/json-toolkit.html`。
- `tests/build.test.mjs`（零依赖的构建可复现性与结构检查，CI 运行）。
- 中英文 README（`README.md`、`README.zh-CN.md`）与中英文更新日志。

### 变更
- 仓库目录按标准项目结构组织：分片源码在 `src/`，构建脚本在 `scripts/build.mjs`，应用产物在 `dist/json-toolkit.html`；重新构建的产物与拆分前的单文件源码逐字节一致。
