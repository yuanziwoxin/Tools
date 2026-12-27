# Tools · 本地小工具集

[English](README.md) | **简体中文**

一组零依赖、离线可用的本地小工具，放在同一个仓库里。每个工具都按**完整、独立的项目**管理：拥有标准项目目录、自己的版本号、更新日志、Git tag 命名空间和 GitHub Release。

## 工具一览

| 工具 | 目录 | 版本 | 形态 | 入口文件 | 说明 |
| --- | --- | --- | --- | --- | --- |
| MindMap 思维导图 | [`mind-map/`](mind-map/) | 1.0.0 | 分片源码 → 单文件构建 | `mind-map/dist/mind-map.html` | 本地思维导图：12 种导出格式、XMind / OPML 互转、边界 / 概要 / 关联线 |
| JSON Toolkit | [`json-toolkit/`](json-toolkit/) | 0.1.0 | 分片源码 → 单文件构建 | `json-toolkit/dist/json-toolkit.html` | JSON 格式化、校验、转换、查询、对比与脱敏 |
| Schedule Manager | [`schedule-manager/`](schedule-manager/) | 0.1.0 | 分片源码 → 单文件构建 | `schedule-manager/dist/schedule-manager.html` | 个人 / 小团队日程排期、进度跟踪、依赖链分析与报表导出 |

每个工具目录都是一个自包含项目：

```text
<tool>/
├─ src/              # 分片源码（HTML + JS），按 MANIFEST 顺序拼接
├─ scripts/          # 构建脚本：src/ → dist/<tool>.html
├─ dist/             # 已提交的单文件产物（用浏览器打开它即可使用）
├─ tests/            # 自动化检查，由 CI 运行（Node.js 内置测试运行器）
├─ docs/             # 使用手册、设计说明（适用时按 en/ 与 zh-CN/ 分列）
├─ assets/           # 截图等媒体资源（适用时）
├─ examples/         # 示例文件（适用时）
├─ README.md / README.zh-CN.md
├─ CHANGELOG.md / CHANGELOG.zh-CN.md
└─ VERSION           # 该工具版本号的唯一事实来源
```

> 版本说明：`mind-map` 的语义化版本从 `1.0.0` 起算，`json-toolkit` 与 `schedule-manager` 从 `0.1.0` 起算；更早的轮次编号（`v1`–`v72` 等）归档在 `mind-map` 与 `schedule-manager` 的 `docs/<lang>/CHANGELOG-history.md` 中；`json-toolkit` 只保留一份完整的 `0.1.0` 记录。

## 界面截图

**MindMap 思维导图**——本地思维导图，支持 12 种导出格式、外框、概要与关联线：

<p align="center">
  <img src="mind-map/assets/screenshots/mindmap-hero.png" width="860" alt="MindMap 主界面：左右布局的思维导图"/>
</p>

**JSON Toolkit**——一个文件里完成 JSON 的格式化、对比、校验、脱敏与解码：

<p align="center">
  <img src="json-toolkit/assets/screenshots/jtk-hero.png" width="860" alt="JSON Toolkit：左侧原始 JSON，右侧格式化并高亮的输出"/>
</p>

**Schedule Manager 日程管理**——首页全景、时间线、日历、统计与分级提醒：

<p align="center">
  <img src="schedule-manager/assets/screenshots/sched-home.png" width="860" alt="日程管理首页：数据安全提醒与即将超时提醒列表"/>
</p>

> JSON Toolkit 与 Schedule Manager 目前为中文界面；MindMap 内置中英文切换。更多截图见各工具的 README。

## 快速开始

```bash
git clone https://github.com/yuanziwoxin/Tools.git
cd Tools

# 无需安装任何依赖：直接用浏览器打开对应工具已构建好的单文件产物
# 例：打开 mind-map/dist/mind-map.html
```

三个工具都由 `src/` 下按编号命名的分片源码拼接而成（纯字符串拼接，不使用打包器）。修改工具时请编辑 `src/` 下的分片后重新构建：

```bash
cd mind-map                     # 或 json-toolkit / schedule-manager
node scripts/build.mjs          # 重新生成 dist/<tool>.html
node scripts/build.mjs --check  # 只校验 dist/ 与 src/ 是否一致，不写盘
```

## 仓库结构

```text
.
├─ .github/                  CI / Release 工作流、Issue / PR 模板、CODEOWNERS、Dependabot
├─ docs/
│  ├─ en/                    英文文档（发版指南）
│  └─ zh-CN/                 简体中文文档（发版指南）
├─ scripts/release.mjs       仓库工具：校验 / 发版 / 生成发布说明
├─ tests/                    仓库工具的单元测试
├─ mind-map/                 工具：思维导图（VERSION 1.0.0）
│  ├─ src/                   分片源码（HTML + JS，按 MANIFEST 顺序拼接）
│  ├─ scripts/build.mjs      构建脚本：src/ → dist/
│  ├─ dist/mind-map.html     已提交的单文件产物
│  ├─ tests/                 构建可复现性与结构检查
│  ├─ docs/en、docs/zh-CN    使用手册、能力全景图与归档的 1.0.0 之前历史变更日志；docs/prototypes
│  ├─ assets/screenshots/    界面截图
│  ├─ examples/              示例 .xmind 导图
│  ├─ README.md / README.zh-CN.md
│  └─ CHANGELOG.md / CHANGELOG.zh-CN.md
├─ json-toolkit/             工具：JSON 工具箱（VERSION 0.1.0）
│  ├─ src/                   分片源码（HTML + JS，按 MANIFEST 顺序拼接）
│  ├─ scripts/build.mjs      构建脚本：src/ → dist/
│  ├─ dist/json-toolkit.html 已提交的单文件产物
│  ├─ tests/                 构建可复现性与结构检查
│  ├─ assets/screenshots/    界面截图
│  ├─ README.md / README.zh-CN.md
│  └─ CHANGELOG.md / CHANGELOG.zh-CN.md
├─ schedule-manager/         工具：日程管理（VERSION 0.1.0）
│  ├─ src/                   分片源码（HTML + JS，按 MANIFEST 顺序拼接）
│  ├─ scripts/build.mjs      构建脚本：src/ → dist/
│  ├─ dist/schedule-manager.html  已提交的单文件产物
│  ├─ tests/                 构建可复现性与结构检查
│  ├─ docs/en、docs/zh-CN    归档的 0.1.0 之前历史变更日志
│  ├─ assets/screenshots/    界面截图
│  ├─ README.md / README.zh-CN.md
│  └─ CHANGELOG.md / CHANGELOG.zh-CN.md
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
