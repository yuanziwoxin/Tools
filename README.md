# Tools · 本地小工具集

一组零依赖、离线可用的本地小工具，放在同一个仓库里，但**每个工具独立维护版本号、独立打 tag、独立发布 Release**。

## 工具一览

| 工具 | 目录 | 当前版本 | 形态 | 入口文件 | 说明 |
| --- | --- | --- | --- | --- | --- |
| MindMap 思维导图 | [`mind-map/`](mind-map/) | 72.0.0 | 单文件 HTML | `mind-map/mind-map.html` | 本地思维导图：12 种导出格式、XMind / OPML 互转、边界 / 概要 / 关联线 |
| JSON Toolkit | [`json-toolkit/`](json-toolkit/) | 2.1.0 | 单文件 HTML | `json-toolkit/json-toolkit.html` | JSON 格式化、校验、转换、查询、对比、脱敏 |
| Schedule Manager | [`schedule-manager/`](schedule-manager/) | 2.52.0 | 单文件 HTML + 分片源码 | `schedule-manager/schedule-manager.html` | 个人 / 小团队日程排期、进度跟踪、阻塞链分析与周报导出 |

每个工具的版本以各自目录下的 `VERSION` 文件为唯一事实来源；详细用法、截图和更新日志见各工具自己的 README 与 CHANGELOG。

## 快速开始

```bash
git clone https://github.com/yuanziwoxin/Tools.git
cd Tools

# 不需要安装任何依赖：直接双击对应工具的 HTML 文件即可
# 例：用浏览器打开 mind-map/mind-map.html
```

## 仓库结构

```text
.
├─ .github/workflows/        CI 与 tag 触发的 Release 工作流
├─ docs/RELEASING.md         版本管控与发版操作指南
├─ scripts/release.mjs       校验、发版、生成 Release notes（零依赖）
├─ mind-map/                 工具：思维导图
│  ├─ VERSION                当前版本（72.0.0）
│  ├─ README.md / README.zh-CN.md
│  ├─ CHANGELOG.md / CHANGELOG.zh-CN.md
│  ├─ docs/                  使用说明与原型图
│  └─ mind-map.html          入口文件
├─ json-toolkit/             工具：JSON 工具箱
│  ├─ VERSION
│  ├─ README.md / README.zh-CN.md
│  └─ json-toolkit.html
├─ schedule-manager/         工具：日程管理
│  ├─ VERSION
│  ├─ README.md / README.en.md
│  ├─ src/                   分片源码
│  └─ schedule-manager.html  入口文件
├─ tmp/                      本地临时目录（已忽略，不入库）
├─ LICENSE                   MIT
└─ README.md
```

## 版本与发布

- **不设全库统一版本号**。仓库状态由 `main` 的最新提交表示，版本归属于每个工具。
- **tag 命名**：`<工具目录名>@v<语义化版本>`，例如 `mind-map@v72.0.0`、`schedule-manager@v2.53.0`、`json-toolkit@v2.2.0`。预发布加后缀，如 `mind-map@v73.0.0-beta.1`。
- **发布**：打 tag 并推送到 GitHub 后，`Release` 工作流会校验 tag 与 `VERSION` 是否一致，并自动创建对应工具的 GitHub Release。
- **提交规范**：Conventional Commits，scope 用工具 id，例如 `feat(mind-map): ...`、`fix(schedule-manager): ...`。

完整的日常开发、发版、回滚、维护分支和新增工具流程见 [docs/RELEASING.md](docs/RELEASING.md)。

## 许可

[MIT](LICENSE) © 2026 yuanziwoxin
