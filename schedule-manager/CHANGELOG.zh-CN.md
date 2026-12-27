# 更新日志

本文件记录 Schedule Manager 的所有重要变更。

格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循[语义化版本](https://semver.org/lang/zh-CN/)。

**简体中文** | [English](CHANGELOG.md)

> `0.1.0` 之前的轮次编号（`v1.0`–`v2.52`）已归档到 [docs/zh-CN/CHANGELOG-history.md](docs/zh-CN/CHANGELOG-history.md) · [docs/en/CHANGELOG-history.md](docs/en/CHANGELOG-history.md)。

## [0.1.0] - 2026-12-27

按仓库统一的语义化版本规范发布的首个公开版本。版本号从 **0.1.0** 重新起算（此前工作版本标注为 `v2.52`，本次发布不包含功能改动）。更早的轮次编号（`v1.0`–`v2.52`）已归档在 [docs/zh-CN/CHANGELOG-history.md](docs/zh-CN/CHANGELOG-history.md)。

### 新增
- 单文件、零依赖的 `dist/schedule-manager.html`，面向个人与小团队：个人 / 团队双入口、日历三级下钻、日程排期与进度跟踪、依赖与阻塞链、甘特图、周报 / 月报、Markdown + Excel 导出、`.ics` 导出、JSON 备份恢复与自动备份、重复日程、目标体系、桌面通知、全局搜索、回收站、批量操作、快捷键与撤销、打印样式及可访问性支持。
- `src/` 下的分片源码，以及零依赖构建脚本 `scripts/build.mjs`（把分片按 `MANIFEST` 顺序拼接为 `dist/schedule-manager.html`）。
- `tests/build.test.mjs`（构建可复现性与结构检查，CI 运行）。
- 中英文 README（`README.md`、`README.zh-CN.md`）与中英文更新日志。

### 变更
- 仓库目录按标准项目结构组织：源码在 `src/`，构建脚本在 `scripts/`，已构建产物在 `dist/`。
