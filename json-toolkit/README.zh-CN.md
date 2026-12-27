# JSON 快速格式化工具（JSON Toolkit）

**简体中文** · [English](README.md) · [更新日志](CHANGELOG.zh-CN.md)

![version](https://img.shields.io/badge/version-v0.1.0-blue)
![runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-0-brightgreen)
![network](https://img.shields.io/badge/network-none-success)
![tests](https://img.shields.io/badge/tests-448%20passing-brightgreen)

> **一个 HTML 文件，替代一整个标签页的 JSON 在线工具站。**
> 无需打包器、无需服务端、无 CDN、无埋点。你的数据不会离开本机。

`dist/json-toolkit.html` 是一个自包含的离线 JSON 工作台：在同一个浏览器标签页里完成格式化、校验、转换、取值、对比、脱敏与排错。双击文件即可使用——飞机上、内网隔离环境、U 盘里都能跑。

<p align="center">
  <img src="assets/screenshots/jtk-hero.png" width="880" alt="JSON Toolkit 主工作台：左侧原始 JSON，右侧格式化并高亮的输出"/>
</p>

---

## 目录

- [为什么做这个](#为什么做这个)
- [快速开始](#快速开始)
- [功能一览](#功能一览)
- [界面截图](#界面截图)
- [格式转换矩阵](#格式转换矩阵)
- [快捷键](#快捷键)
- [隐私与数据安全](#隐私与数据安全)
- [阈值与已知边界](#阈值与已知边界)
- [项目结构](#项目结构)
- [运行测试](#运行测试)
- [路线图](#路线图)
- [参与贡献](#参与贡献)
- [许可证](#许可证)

---

## 为什么做这个

多数在线 JSON 格式化工具会把你粘贴的内容发到别人的服务器。当内容里包含访问令牌、客户资料或生产日志时，这就是个问题。JSON Toolkit 把解析、对比与脱敏全部留在浏览器内，**单文件、零运行时依赖、不发任何网络请求**。

它同样在意「结果是否正确」：重复键会被明确告警而不是被静默覆盖；超过 `2^53` 的整数可以改用字符串保留原文而不是被悄悄改写；解析失败时会在原文中标出精确的行列位置。

## 快速开始

**方式 A —— 直接用**

下载 [`dist/json-toolkit.html`](dist/json-toolkit.html)，用任意现代浏览器打开。这就是全部安装步骤。

**方式 B —— 克隆仓库**

```bash
git clone https://github.com/yuanziwoxin/Tools.git
cd Tools/json-toolkit
# 用 Chrome / Edge / Firefox / Safari 打开 dist/json-toolkit.html
```

**不需要**本地服务器。如果你习惯起一个：

```bash
python -m http.server 8080
# 然后访问 http://localhost:8080/dist/json-toolkit.html
```

无需 npm install、无需打包、无需登录、无需账号。

## 功能一览

| 模块 | 能力 |
|---|---|
| **解析** | 严格解析器，错误定位到行列并在原文内联红底标记；可选**宽松模式 JSON5**（注释、单引号、无引号键、尾逗号、`NaN`/`Infinity` → `null`）；跳过 BOM；重复键告警；大整数精度安全模式 |
| **格式化** | 美化输出（2 / 4 空格或 Tab）、按键名排序、非 ASCII 转义为 `\u`、压缩成单行、校验并统计字节数、结构统计、懒加载树视图、防抖自动格式化（自建撤销栈 + 光标位置重映射） |
| **转换** | JSON ⇄ YAML、CSV、XML、QueryString、TOML、NDJSON / JSON Lines；对比结果导出 JSON Patch（RFC 6902） |
| **取值** | 点路径 `a.b[0].c`、JSONPath（`$..`、`[*]`、切片、`[?()]`、顶层逗号并集、`length()`）、JSON Pointer（RFC 6901） |
| **搜索** | 输入与输出全文搜索、正则、区分大小写 / 全词匹配、替换、命中列表、N/M 上下跳转、与树视图过滤联动 |
| **对比** | 行级 LCS 高亮 **＋** 忽略键顺序的结构化差异摘要；只看差异；双边同步滚动（默认开启）；差异内容搜索；点击摘要路径跳转并高亮对应行；交换 A/B、忽略路径规则、导出 JSON Patch |
| **校验与质量** | JSON Schema 校验（draft-07 核心子集：`$ref`、`allOf` / `anyOf` / `oneOf` / `not`、`const`、`uniqueItems`、`contains` 等）、由 Schema 生成 Mock 数据、数据质量扫描 |
| **隐私辅助** | 按字段名**或**按值形态脱敏（手机号 / 邮箱 / 身份证 / 银行卡 / 长 token），掩码可配（`***`、等长星号、保留首尾各 2 位）；JWT / 时间戳 / Base64 解码；批量解码；URL / HTML / Unicode 编码互转 |
| **历史与工作区** | 最近操作记录，含成功/失败状态、筛选、置顶、单条删除、导入/导出、点击恢复（默认 30 条，可调 10–500）；命名会话保存输入框及对比两侧内容 |
| **交互体验** | 明/暗主题、字号、自动换行、单/双栏、输出区最大化、命令面板（`Ctrl/Cmd + K`）、按层级折叠输出、输出就地编辑、拖拽载入 `.json`、复制/下载、光标行列号、ARIA 标注与树节点键盘可达 |
| **工程** | 单文件零运行时依赖、大文本分段渲染 + Web Worker 解析兜底、集中式 `LIMITS` 阈值表、11 个 jsdom 测试套件 / 448 条断言 |

## 界面截图

以下均为真实界面（主工作台见页首）。

**对比模式**——顶部为结构化差异摘要，两侧行级高亮，可导出 JSON Patch：

<p align="center">
  <img src="assets/screenshots/jtk-diff.png" width="880" alt="对比模式：结构化差异摘要与两侧行级高亮"/>
</p>

**JSON Schema 校验**——错误按 JSON Pointer 路径逐条列出：

<p align="center">
  <img src="assets/screenshots/jtk-schema.png" width="700" alt="JSON Schema 校验面板：缺少必填字段、邮箱格式非法、数量低于最小值三处错误"/>
</p>

**脱敏**——手机号、邮箱、令牌一键替换为 `***`：

<p align="center">
  <img src="assets/screenshots/jtk-redact.png" width="880" alt="脱敏后的输出：手机号与邮箱被替换为 ***，其余字段保持原样"/>
</p>

**解码辅助**——Unix 时间戳、JWT 头与载荷，以及 URL / HTML / Unicode 编码互转：

<p align="center">
  <img src="assets/screenshots/jtk-decode.png" width="620" alt="解码面板：Unix 时间戳识别结果、JWT 头与载荷、URL / HTML / Unicode 编解码按钮"/>
</p>

## 格式转换矩阵

| 格式 | 方向 | 说明 |
|---|---|---|
| YAML | ⇄ | 有意只实现一个小子集。锚点、别名、多行块标量、显式类型标签会被**检测并明确提示不支持**，不会静默误解析。 |
| CSV | ⇄ | 对象数组。嵌套对象扁平化为 `a.b` 点号表头；数组以 JSON 字符串写入单元格。 |
| XML | ⇄ | 固定映射：`@name` → 元素属性，`#text` → 元素文本。命名空间、CDATA 与复杂混合内容不在支持范围。 |
| QueryString | ⇄ | 嵌套值按 JSON 编码；重复键聚合为数组；自动推断数字与布尔值。 |
| TOML | ⇄ | 仅支持顶层对象；嵌套对象输出为 `[table]` 表段。 |
| NDJSON / JSON Lines | ⇄ | 逐行解析为数组，或把数组导出为每行一个 JSON 值。 |
| JSON Patch | JSON → Patch | 由对比结果生成 RFC 6902 的 `add` / `remove` / `replace` 操作。 |
| JWT、时间戳、Base64 | 仅解码 | JWT header/payload 查看并提示 `exp` 过期；10 位（秒）/ 13 位（毫秒）时间戳；兼容 UTF-8 的 Base64 与 Base64URL。 |

## 快捷键

| 快捷键 | 作用 |
|---|---|
| `Ctrl/Cmd + Enter` | 格式化 |
| `Ctrl/Cmd + Shift + M` | 压缩成单行 |
| `Ctrl/Cmd + Shift + V` | 校验合法性 |
| `Ctrl/Cmd + K` | 打开命令面板 |
| `Ctrl/Cmd + F` | 聚焦搜索（对比模式下聚焦差异搜索） |
| `Ctrl/Cmd + Shift + C` | 复制结果 |
| `Ctrl/Cmd + Z` | 撤销一次自动格式化改写（自建撤销栈） |
| `Enter` / `Shift + Enter` | 下一个 / 上一个搜索命中 |
| `Esc` | 关闭所有弹窗面板 |
| `?` | 打开帮助 |

## 隐私与数据安全

- **没有网络代码**：HTML 内不含 `fetch`、`XMLHttpRequest`、外部 `<script>` / `<link>`、网络字体或统计脚本。
- **状态全部留在本地**：选项、主题、输入、历史与命名会话只写入 `localStorage` 的 `jtk_*` 键。若存储不可用（隐私模式、配额超限），会优雅降级并给出可见提示，而不是静默失败。
- **Worker 也是内联的**：大文本解析可能使用由同文件字符串生成的 `Blob` Worker；浏览器若拦截，会自动回退到主线程解析。
- **脱敏同样在本地完成**，不会把内容上传后再打码。

## 阈值与已知边界

以下均为有意设定的范围边界，而非缺陷。具体见 `src/10-limits.js` 中的 `LIMITS` 常量表。

| 阈值 | 默认值 | 用途 |
|---|---|---|
| `LARGE_TEXT` | 300,000 字符 | 超过后输出改为分段渲染 |
| `CHUNK_LINES` | 800 | 每批渲染行数 |
| `MAX_TREE_NODES` | 6,000 | 树视图 DOM 节点硬上限 |
| `TREE_VISIBLE` | 500 | 出现「继续加载」前显示的节点数 |
| `DIFF_LINE_CAP` | 3,000 | 对比单边行数上限；超过则只给结构化摘要 |
| `HIST_MAX` | 30 | 历史条数（用户可调 10–500） |
| `AUTO_FORMAT_MS` | 400 | 自动格式化防抖毫秒数 |
| `BIG_TEXT_WORKER` | 500,000 字符 | 尝试 Worker 解析的阈值 |

- **精度安全模式会把大整数加引号变成字符串**，这是有意行为：保留原始数字，但改变了 JSON 类型，仅在需要无损文本时开启。
- **JSONPath 是实用子集**：不支持脚本表达式与 `sort()`，因为工具全程不使用 `eval`。
- **XML 标量解析回来都是字符串**，XML 映射不携带类型信息。
- **YAML 不是完整的 YAML 1.2 实现**，完整语法支持被明确列入暂缓项。

## 项目结构

```
json-toolkit/
├─ src/                           # 43 个源码分片（HTML + JS），按 MANIFEST 顺序拼接
├─ scripts/build.mjs              # 构建脚本：src/ → dist/json-toolkit.html
├─ dist/json-toolkit.html         # 已提交的单文件产物（HTML + CSS + JS）
├─ tests/build.test.mjs           # 构建可复现性与结构检查（CI 运行）
├─ assets/screenshots/            # README 截图
├─ README.md / README.zh-CN.md    # 英文 / 简体中文文档
├─ CHANGELOG.md / CHANGELOG.zh-CN.md
└─ VERSION                        # 版本号唯一事实来源
```

### 从源码构建

对外分发的是单个自包含 HTML 文件，但源码按职责拆在 `src/` 下。**改代码请改分片再重新构建，不要直接改 `dist/json-toolkit.html`：**

```bash
node scripts/build.mjs           # 把 src/ 按 MANIFEST 顺序拼接成 dist/json-toolkit.html
node scripts/build.mjs --check   # 只校验 dist/ 与 src/ 是否一致，不写盘
```

分片之间是**纯字符串拼接**，不使用打包器或转译器；权威顺序以 `scripts/build.mjs` 中的 `MANIFEST` 为准：

| 分片 | 职责 |
| --- | --- |
| `00-head.html` | DOCTYPE、样式、页面骨架与 `<script>` 起始标签 |
| `10-limits.js` | 阈值表（`LIMITS`） |
| `12-parse-strict.js` / `14-parse-loose.js` | 带行列定位的严格 JSON 解析器 / 宽松 JSON5 解析器 |
| `16-json-pointer.js` / `18-jsonpath.js` | JSON Pointer（RFC 6901）/ JSONPath 引擎 |
| `20-decode.js` / `22-diff.js` | 时间戳与 Base64 辅助 / 行级 JSON 对比 |
| `24-yaml.js` / `26-csv.js` / `28-highlight.js` | JSON ⇄ YAML / JSON ⇄ CSV / 语法高亮 |
| `30-dom-state.js` / `32-tree.js` / `34-get-stats.js` | DOM 引用、编辑器状态与输入处理 / 树视图 / 路径取值与结构统计 |
| `36-theme.js` / `38-compare.js` / `40-decode-panel.js` / `42-storage-history.js` | 主题 / 对比模式界面 / 解码面板 / 存储与历史记录 |
| `50-ext-diff.js` … `66-ext-events.js` | 差异摘要、JSON Patch、JWT、全文搜索、XML、脱敏、Schema 校验、选项持久化、事件绑定 |
| `70-v2-precision.js` … `94-v2-about.js` | 精度安全模式、命令面板、查找替换、NDJSON、质量扫描、TOML / QueryString、Mock 生成、工作区、无障碍、关于 |
| `96-boot.js` / `99-tail.html` | 启动初始化与监听 / 闭合标签 |

## 运行测试

本仓库提供零依赖测试套件，校验 `dist/json-toolkit.html` 可由 `src/` 逐字节复现，并检查单文件应用、离线约束、版本清单与双语文档：

```bash
# Node.js 18+，无需安装任何依赖
node --test tests/*.test.mjs
```

更大规模的 jsdom 端到端套件（11 个套件、448 条断言）在开发阶段运行，未随本仓库分发。

## 路线图

明确**不做**：多语言界面切换、云端同步 / URL 拉取 / 在线分享（与「纯本地」承诺冲突）、带脚本表达式的完整 JSONPath、三路合并 / 可视化 JSON 编辑器。

## 参与贡献

欢迎提 Issue 与 Pull Request。项目有几条不可妥协的约束：

1. **保持单文件**：对外产物仍是单个自包含的 `dist/json-toolkit.html`；改代码请编辑 `src/` 下的分片并用 `node scripts/build.mjs` 重新构建。不引入 CDN、外部资源或运行时依赖。
2. **不联网**：不得引入 `fetch`、远程字体、统计或埋点。
3. **保持测试通过**：运行 `node --test tests/*.test.mjs`（其中包含 `node scripts/build.mjs --check`），行为变更时同步补充断言。
4. **记录重要变更**：在 `CHANGELOG.md` 与 `CHANGELOG.zh-CN.md` 中补充条目；发版由维护者按仓库发版指南执行。

提交 Bug 时，请附上输入 JSON（必要时先脱敏）、浏览器及版本、复现步骤与期望结果。

## 许可证

MIT License，详见 [LICENSE](../LICENSE)。
