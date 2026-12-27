# 版本管控与发版操作指南

本仓库采用 **单仓库 + 工具级版本** 模式：所有工具共用一个 Git 仓库、一条 `main` 分支，但每个工具拥有自己的版本号、tag 命名空间和 GitHub Release。本文档覆盖整个仓库和单个工具两层操作。

其他语言：[English](../en/RELEASING.md)

## 1. 核心规则

| 规则 | 说明 |
| --- | --- |
| 版本归属 | 每个工具的版本写在 `<工具目录>/VERSION`，是唯一事实来源；仓库本身没有全局版本号 |
| tag 格式 | `<工具目录名>@v<语义化版本>`，如 `mind-map@v1.0.0`、`schedule-manager@v0.2.0`、`mind-map@v1.1.0-beta.1` |
| tag 类型 | 一律使用附注 tag（`git tag -a`），由 `scripts/release.mjs` 自动创建 |
| 目录即边界 | 一个工具的代码、文档、版本文件只放在自己的目录内；根目录只放共享配置、脚本和索引 |
| 提交规范 | Conventional Commits，scope 用工具 id：`feat(mind-map): ...`、`fix(schedule-manager): ...`、`chore(repo): ...` |
| 临时文件 | 未决定、机器相关、参考示例的文件放根目录 `tmp/`，该目录已忽略，永不入库 |
| 发布动作 | 推送 `main` 与 tag → GitHub Actions 的 `Release` 工作流校验并创建 Release |

## 2. 日常开发（仓库层）

### 2.1 开始改动

```bash
git switch main
git pull --ff-only origin main
git switch -c feat/mind-map/<short-topic>    # 或 fix/<tool>/<topic>、docs/<topic>
```

分支命名建议：`feat/<tool>/<topic>`、`fix/<tool>/<topic>`、`docs/<topic>`、`chore/<topic>`。合并后删除分支。

### 2.2 提交

```bash
git add mind-map/                            # 只暂存本次改动的文件
git commit -m "feat(mind-map): support ..."
```

- 一个提交只做一件事；跨工具改动拆成多个提交，或用 `chore(repo): ...`。
- 不要提交 `tmp/`、`node_modules/`、个人配置、构建缓存。
- **改完源码要重新构建**：所有工具都由 `src/` 分片拼接而成。改动 `<tool>/src/` 下任意文件后，在该工具目录执行 `node scripts/build.mjs`，并把重新生成的 `dist/<tool>.html` 放进同一个提交。`dist/` 与 `src/` 不一致时 CI 会失败（`node scripts/build.mjs --check`）。
- 推送前先跑 `node scripts/release.mjs check`，确保目录结构、`VERSION`、README 索引一致。

### 2.3 合并

推分支后在 GitHub 开 PR，`CI` 工作流会自动运行 `node scripts/release.mjs check` 和单元测试。合并到 `main` 后删掉功能分支。`main` 始终处于可发布状态。

## 3. 单个工具发版（工具层）

以 `schedule-manager` 从 0.1.0 发 0.2.0 为例。

### 3.1 准备变更日志（推荐）

每个工具在目录内维护 `CHANGELOG.md`（英文）与 `CHANGELOG.zh-CN.md`（中文），格式遵循 Keep a Changelog。先在顶部写好新版本段落并单独提交：

```bash
# 编辑 schedule-manager/CHANGELOG.md 与 CHANGELOG.zh-CN.md
git add schedule-manager/CHANGELOG.md schedule-manager/CHANGELOG.zh-CN.md
git commit -m "docs(schedule-manager): add v0.2.0 changelog"
```

版本号匹配规则：`0.2.0` 会依次查找标题里含 `v0.2.0`、`0.2.0`、`v0.2`（仅 patch 为 0 时）、`v0`（仅 minor、patch 都为 0 时）的 `##` 段落。找不到时，Release notes 自动改用该工具目录自上一个 tag 以来的提交记录。

### 3.2 先预演

```bash
node scripts/release.mjs schedule-manager minor --dry-run
# 或指定确切版本 / 预发布版本
node scripts/release.mjs schedule-manager 0.2.0 --dry-run
node scripts/release.mjs mind-map 1.1.0-beta.1 --dry-run
```

### 3.3 正式发版

```bash
node scripts/release.mjs schedule-manager minor
```

脚本会依次完成：校验工作区干净 → 计算新版本 → 改写 `<tool>/VERSION` → 提交 `chore(release): schedule-manager v0.2.0` → 创建附注 tag `schedule-manager@v0.2.0`。

### 3.4 推送并触发 Release

```bash
git push origin main
git push origin schedule-manager@v0.2.0
```

推送 tag 后 `.github/workflows/release.yml` 会：解析 tag → 校验 tag 与 `<tool>/VERSION` 一致 → 从 CHANGELOG 或提交记录生成 notes → 创建 GitHub Release（版本号带 `-` 的自动标为 prerelease）。

也可以一步推送：`node scripts/release.mjs schedule-manager minor --push`（等价于上面的 commit + tag + push）。

### 3.5 版本号规则

- 所有工具统一遵循语义化版本 `MAJOR.MINOR.PATCH`；脚本支持 `major`、`minor`、`patch`、`premajor`、`preminor`、`prepatch`、`prerelease`，或直接写 `X.Y.Z` / `X.Y.Z-beta.1`。
- `mind-map` 从 `1.0.0` 起算（此前的 `v1`–`v72` 轮次编号已归档在 `mind-map/docs/en/CHANGELOG-history.md` 与 `mind-map/docs/zh-CN/CHANGELOG-history.md`）。
- `json-toolkit` 与 `schedule-manager` 从 `0.1.0` 起算；`0.x` 阶段破坏性变更递增 minor 版本。`schedule-manager` 更早的 `v1.0`–`v2.52` 轮次已归档在 `schedule-manager/docs/*/CHANGELOG-history.md`。
- `CHANGELOG.md` 只放语义化版本段落；版本化之前的轮次记录（如有）统一归档到 `<tool>/docs/<lang>/CHANGELOG-history.md`，并在更新日志顶部给出链接；发布说明匹配只读取主 `CHANGELOG.md`。
- 预发布版本只发 GitHub prerelease，不覆盖正式版本。

## 4. 维护旧版本（维护分支）

只有旧版本还需要修 bug 时才切维护分支：

```bash
git switch -c release/schedule-manager/0.1 schedule-manager@v0.1.0
# 修复并提交 fix(schedule-manager): ...
node scripts/release.mjs schedule-manager patch      # 0.1.1
git push origin release/schedule-manager/0.1
git push origin schedule-manager@v0.1.1
```

修复需要回流 `main` 时用 `git cherry-pick <sha>`，不要直接合并整条维护分支。

## 5. 撤销或修正一次发版

**还没推送**（只在本地）：

```bash
git tag -d schedule-manager@v0.2.0
git reset --hard HEAD~1        # 丢弃发版提交，确认工作区无其他改动再执行
```

**已经推送、需要撤回 Release**：

```bash
gh release delete schedule-manager@v0.2.0 --yes
git push origin :refs/tags/schedule-manager@v0.2.0
git tag -d schedule-manager@v0.2.0
git revert <发版提交sha>       # 或 reset 后 force-with-lease（谨慎）
git push origin main
```

**已经发布的版本有 bug**：不要删除 tag，直接发新的 `patch` 版本。

## 6. 整个仓库的版本管控速查

```bash
# 查看某工具的全部版本（按版本号倒序）
git tag -l 'mind-map@v*' --sort=-v:refname

# 只看某个工具的提交历史
git log --oneline -- mind-map/
git log --oneline -- mind-map/src/          # 只看分片源码（dist/ 是构建产物）

# 比较某工具两个版本之间的差异
git diff mind-map@v1.0.0 mind-map@v1.1.0 -- mind-map/

# 列出所有工具的基线版本
git tag -l --sort=refname

# 导出某个工具的某个版本（只含该工具目录）
git archive --format=zip --prefix=mind-map/ -o mind-map-v1.0.0.zip mind-map@v1.0.0 mind-map/

# 把工作区里某个工具恢复到指定版本（会覆盖该目录，先确认工作区干净）
git restore --source=mind-map@v1.0.0 -- mind-map/
```

GitHub 上对应的下载地址：

- Release 页：`https://github.com/yuanziwoxin/Tools/releases/tag/mind-map%40v1.0.0`
- 源码包：`https://github.com/yuanziwoxin/Tools/archive/refs/tags/mind-map@v1.0.0.zip`

## 7. 新增一个工具

1. 新建 kebab-case 目录，如 `new-tool/`。
2. 按标准工具布局放置文件：`src/` 放按编号命名的分片（`00-head.html`、`10-*.js`、…、`99-tail.html`），`scripts/build.mjs` 按 `MANIFEST` 顺序把它们拼接成 `dist/new-tool.html` 并提交该产物；`tests/` 至少一个可用 `node --test` 运行的 `*.test.mjs`（含 `build --check` 校验）；`README.md`（英文）、`README.zh-CN.md`（中文）、`CHANGELOG.md`、`CHANGELOG.zh-CN.md` 与 `VERSION`（首个版本建议 `0.1.0`）。更新日志从首个语义化版本段落开始；若有版本化之前的轮次记录，放到 `docs/<lang>/CHANGELOG-history.md`。按需增加 `docs/`、`assets/`、`examples/`。确实只有一个很小的 HTML 文件的工具，也可以继续只保留 `src/new-tool.html`；`scripts/release.mjs check` 接受 `src/<tool>.html` 或 `dist/<tool>.html` 作为入口。
3. 在根 `README.md` 与 `README.zh-CN.md` 的工具表各加一行（目录写成 `` `new-tool/` ``）。
4. 运行 `node scripts/release.mjs check` 与 `node --test tests/*.test.mjs */tests/*.test.mjs`，确认全部通过。
5. 提交并打基线 tag：

```bash
git add new-tool README.md README.zh-CN.md
git commit -m "feat(new-tool): import baseline"
git tag -a new-tool@v0.1.0 -m "new-tool v0.1.0"
git push origin main
git push origin new-tool@v0.1.0
```

## 8. 首次启用 GitHub Actions 的检查项

- 仓库 Settings → Actions → General：允许 Actions 运行，Workflow permissions 至少允许 `GITHUB_TOKEN` 写入（工作流内已声明 `permissions: contents: write`）。
- 推送第一个工具 tag 后，在 Actions 页确认 `Release` 成功，并在 Releases 页看到对应条目。
- 可选：在 Settings → Tags 为 `*@v*` 配置 tag 保护规则，防止误删或强推。

## 9. 常见问题

| 现象 | 原因与处理 |
| --- | --- |
| `Release` 工作流报 tag 与 VERSION 不一致 | 没有用 `scripts/release.mjs` 发版，或发版后手改了 `VERSION`。用脚本重新发版，或删除 tag 后重打 |
| 发版脚本报 `working tree is not clean` | 先提交或 `git stash` 未提交改动，再发版 |
| 新版本 Release notes 只有提交列表 | 该工具的 `CHANGELOG.md` 里没有匹配新版本的 `##` 段落，按 3.1 补齐后重发即可 |
| 误把参考仓库放进主目录 | 移到 `tmp/`，`tmp/` 已被忽略，不会进入版本库 |
| 想临时保存草稿 | 放 `tmp/`，或开一个不合并的分支；不要留在工作区里直接发版 |
