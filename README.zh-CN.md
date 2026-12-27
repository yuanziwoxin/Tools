# Tools · 本地小工具集

[English](README.md) | **简体中文**

一组零依赖、离线可用的本地小工具，放在同一个仓库里。每个工具**独立维护、独立发版**：拥有自己的版本号、更新日志、Git tag 命名空间和 GitHub Release。

## 工具一览

| 工具 | 目录 | 版本 | 形态 | 入口文件 | 说明 |
| --- | --- | --- | --- | --- | --- |
| MindMap 思维导图 | [`mind-map/`](mind-map/) | 1.0.0 | 单文件 HTML | `mind-map/mind-map.html` | 本地思维导图：12 种导出格式、XMind / OPML 互转、边界 / 概要 / 关联线 |
| JSON Toolkit | [`json-toolkit/`](json-toolkit/) | 0.1.0 | 单文件 HTML | `json-toolkit/json-toolkit.html` | JSON 格式化、校验、转换、查询、对比与脱敏 |
| Schedule Manager | [`schedule-manager/`](schedule-manager/) | 0.1.0 | 单文件 HTML + 分片源码 | `schedule-manager/schedule-manager.html` | 个人 / 小团队日程排期、进度跟踪、依赖链分析与报表导出 |

每个工具的版本号以各自目录下的 `VERSION` 文件为唯一事实来源；详细用法、截图与更新日志见各工具目录（`README.md` 英文、`README.zh-CN.md` 中文）。

> 版本说明：`mind-map` 的语义化版本从 `1.0.0` 起算，`json-toolkit` 与 `schedule-manager` 从 `0.1.0` 起算；更早的轮次编号作为历史记录保留在各工具的更新日志中。

## 快速开始

```bash
git clone https://github.com/yuanziwoxin/Tools.git
cd Tools

# 不需要构建，也没有任何依赖：直接用浏览器打开对应工具的 HTML 文件
# 例：打开 mind-map/mind-map.html
```

## 仓库结构

```text
.
├─ .github/                  CI / Release 工作流、Issue / PR 模板、CODEOWNERS、Dependabot
├─ docs/
│  ├─ en/                    英文文档（发版指南）
│  └─ zh-CN/                 简体中文文档（发版指南）
├─ scripts/release.mjs       仓库工具：校验 / 发版 / 生成发布说明
├─ tests/                    发布工具的单元测试
├─ mind-map/                 工具：思维导图（VERSION 1.0.0）
│  ├─ README.md / README.zh-CN.md
│  ├─ CHANGELOG.md / CHANGELOG.zh-CN.md
│  ├─ docs/                  使用说明与设计原型
│  ├─ screenshots/           界面截图
│  └─ mind-map.html          入口文件
├─ json-toolkit/             工具：JSON 工具箱（VERSION 0.1.0）
│  ├─ README.md / README.zh-CN.md
│  ├─ CHANGELOG.md / CHANGELOG.zh-CN.md
│  └─ json-toolkit.html      入口文件
├─ schedule-manager/         工具：日程管理（VERSION 0.1.0）
│  ├─ README.md / README.zh-CN.md
│  ├─ CHANGELOG.md / CHANGELOG.zh-CN.md
│  ├─ src/                   分片源码
│  └─ schedule-manager.html  入口文件
├─ tmp/                      本地临时目录（已忽略，不入库）
├─ CHANGELOG.md              仓库级变更记录
├─ CONTRIBUTING.md           贡献指南
├─ CODE_OF_CONDUCT.md        社区行为准则
├─ SECURITY.md               安全漏洞报告规范
├─ SUPPORT.md                获取支持的渠道
├─ LICENSE                   MIT
└─ README.md / README.zh-CN.md
```

## 版本与发布

- **不设全库统一版本号**。仓库状态由 `main` 的最新提交表示，版本归属于每个工具。
- **tag 格式**：`<工具目录名>@v<语义化版本>`，例如 `mind-map@v1.0.0`、`schedule-manager@v0.2.0`、`json-toolkit@v0.1.1`；预发布追加后缀，如 `mind-map@v1.1.0-beta.1`。
- **发布**：推送 tag 后，`Release` 工作流会校验 tag 与 `<tool>/VERSION` 是否一致，并从该工具的更新日志（或该工具目录的提交记录）生成 GitHub Release 说明。
- **提交规范**：Conventional Commits，scope 使用工具 id，例如 `feat(mind-map): ...`、`fix(schedule-manager): ...`、`chore(repo): ...`。

完整操作指南：[发版操作指南（中文）](docs/zh-CN/RELEASING.md) · [Releasing guide (English)](docs/en/RELEASING.md)。

## 参与贡献

欢迎贡献。请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。安全问题请按 [SECURITY.md](SECURITY.md) 处理；使用问题与支持渠道见 [SUPPORT.md](SUPPORT.md)。

## 许可

[MIT](LICENSE) © 2026 yuanziwoxin
