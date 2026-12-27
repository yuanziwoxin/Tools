# 思维导图工具 · MindMap · 版本变更日志

**简体中文** ｜ [English](CHANGELOG.md)

> 单文件、零依赖工具：`mind-map.html`（双击即用）。
> 版本记录从 `1.0.0` 起按语义化版本维护（遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)），按时间倒序排列。
>
> `1.0.0` 之前的轮次编号（`v1`–`v72`，2026-09-26 → 2026-12-06）已归档到 [`docs/zh-CN/CHANGELOG-history.md`](docs/zh-CN/CHANGELOG-history.md)（逐条详录）与 [`docs/en/CHANGELOG-history.md`](docs/en/CHANGELOG-history.md)（英文要点版）。它们是历史轮次号，不是 SemVer；条目内容及其中路径、状态均指当时。
>
> 命名：产品**中文名「思维导图工具」、英文名「MindMap」**，文件名 **`mind-map.html`**。

---

## [1.0.0] - 2026-12-27

仓库规范化后的首个语义化版本发布。版本号从 **1.0.0** 重新起算；`1.0.0` 之前的轮次记录见 [历史变更日志](docs/zh-CN/CHANGELOG-history.md)。

### 新增
- `mind-map/VERSION` 版本清单、`tests/build.test.mjs`（零依赖的构建可复现性与结构检查，CI 运行），以及中英文 README / CHANGELOG 入口；发布 tag 采用 `mind-map@vX.Y.Z`。
- 源码拆分为 `src/` 下 50 个带编号的分片（HTML 头部、i18n、数据模型、布局、功能模块、导出、界面绑定），由 `scripts/build.mjs` 按 `MANIFEST` 顺序拼接为已提交的单文件产物 `dist/mind-map.html`。

### 变更
- 仓库目录按标准项目结构组织：分片源码在 `src/`，构建脚本在 `scripts/build.mjs`，构建产物在 `dist/mind-map.html`，文档分列 `docs/en/` 与 `docs/zh-CN/`，截图位于 `assets/screenshots/`，示例导图位于 `examples/Gateway.xmind`；README、使用说明与界面提示同步更新为新路径。
- 产品行为与 v72 轮次一致，本次发布不包含功能改动；重新构建的 `dist/mind-map.html` 与拆分前的单文件源码逐字节一致。
