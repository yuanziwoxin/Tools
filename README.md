# Tools · Local-First Micro Tools

**English** | [简体中文](README.zh-CN.md)

A collection of zero-dependency, offline-ready tools kept in one repository. Every tool is treated as a **complete, independent project**: it has its own standard project layout, version, changelog, Git tag namespace and GitHub Release.

## Tools

| Tool | Directory | Version | Form | Entry file | Description |
| --- | --- | --- | --- | --- | --- |
| MindMap | [`mind-map/`](mind-map/) | 1.0.0 | Split source → single-file build | `mind-map/dist/mind-map.html` | Local mind mapping: 12 export formats, XMind / OPML interop, boundaries / summaries / relationships |
| JSON Toolkit | [`json-toolkit/`](json-toolkit/) | 0.1.0 | Split source → single-file build | `json-toolkit/dist/json-toolkit.html` | Format, validate, convert, query, diff and redact JSON |
| Schedule Manager | [`schedule-manager/`](schedule-manager/) | 0.1.0 | Split source → single-file build | `schedule-manager/dist/schedule-manager.html` | Personal / small-team scheduling, progress tracking, dependency chains and reports |

Each tool directory is a self-contained project:

```text
<tool>/
├─ src/              # source fragments (HTML + JS), concatenated in MANIFEST order
├─ scripts/          # build script: src/ → dist/<tool>.html
├─ dist/             # committed single-file artifact (open this in a browser)
├─ tests/            # automated checks run in CI (Node.js built-in test runner)
├─ docs/             # usage guides, design notes (en/ + zh-CN/ where applicable)
├─ assets/           # screenshots and other media (where applicable)
├─ examples/         # sample files (where applicable)
├─ README.md / README.zh-CN.md
├─ CHANGELOG.md / CHANGELOG.zh-CN.md
└─ VERSION           # single source of truth for the tool's version
```

> Version note: `mind-map` starts its Semantic Versioning history at `1.0.0`; `json-toolkit` and `schedule-manager` start at `0.1.0`. Earlier iteration numbers (`v1`–`v72`, etc.) are archived under `docs/<lang>/CHANGELOG-history.md` in `mind-map` and `schedule-manager`; `json-toolkit` keeps a single complete `0.1.0` record.

## Screenshots

**MindMap** — local mind mapping with 12 export formats, boundaries, summaries and relationships:

<p align="center">
  <img src="mind-map/assets/screenshots/mindmap-hero.en.png" width="860" alt="MindMap main window: a horizontal mind map with three branches"/>
</p>

**JSON Toolkit** — format, compare, validate, redact and decode JSON in one file:

<p align="center">
  <img src="json-toolkit/assets/screenshots/jtk-hero.png" width="860" alt="JSON Toolkit: raw JSON on the left, formatted and highlighted output on the right"/>
</p>

**Schedule Manager** — home overview, timeline, calendar, statistics and tiered reminders:

<p align="center">
  <img src="schedule-manager/assets/screenshots/sched-home.png" width="860" alt="Schedule Manager home view with data-safety banner and due-reminder list"/>
</p>

> JSON Toolkit and Schedule Manager currently ship a Chinese-only interface; MindMap has a built-in English / 中文 switch. Each tool's README has more screenshots.

## Quick start

```bash
git clone https://github.com/yuanziwoxin/Tools.git
cd Tools

# No install step is needed: open the tool's built single-file artifact in a browser.
# Example: open mind-map/dist/mind-map.html
```

All three tools are assembled from numbered fragments in `src/` (pure concatenation in `MANIFEST` order, no bundler). To change a tool, edit its `src/` fragments and rebuild:

```bash
cd mind-map                     # or json-toolkit / schedule-manager
node scripts/build.mjs          # rebuild dist/<tool>.html
node scripts/build.mjs --check  # verify dist/ matches src/ without writing
```

## Repository layout

```text
.
├─ .github/                  Workflows, issue / PR templates, CODEOWNERS, Dependabot
├─ docs/
│  ├─ en/                    English documentation (releasing guide)
│  └─ zh-CN/                 Simplified Chinese documentation
├─ scripts/release.mjs       Repo tooling: check / verify / notes / release
├─ tests/                    Unit tests for the repository tooling
├─ mind-map/                 Tool: MindMap (VERSION 1.0.0)
│  ├─ src/                   Source fragments (HTML + JS, MANIFEST order)
│  ├─ scripts/build.mjs      Build script: src/ → dist/
│  ├─ dist/mind-map.html     Committed single-file artifact
│  ├─ tests/                 Build reproducibility and structure checks
│  ├─ docs/en, docs/zh-CN    Usage guides, feature maps and archived pre-1.0.0 changelog history; docs/prototypes
│  ├─ assets/screenshots/    UI screenshots
│  ├─ examples/              Sample .xmind map
│  ├─ README.md / README.zh-CN.md
│  └─ CHANGELOG.md / CHANGELOG.zh-CN.md
├─ json-toolkit/             Tool: JSON Toolkit (VERSION 0.1.0)
│  ├─ src/                   Source fragments (HTML + JS, MANIFEST order)
│  ├─ scripts/build.mjs      Build script: src/ → dist/
│  ├─ dist/json-toolkit.html Committed single-file artifact
│  ├─ tests/                 Build reproducibility and structure checks
│  ├─ assets/screenshots/    UI screenshots
│  ├─ README.md / README.zh-CN.md
│  └─ CHANGELOG.md / CHANGELOG.zh-CN.md
├─ schedule-manager/         Tool: Schedule Manager (VERSION 0.1.0)
│  ├─ src/                   Source fragments (HTML + JS, MANIFEST order)
│  ├─ scripts/build.mjs      Build script: src/ → dist/
│  ├─ dist/schedule-manager.html  Committed single-file artifact
│  ├─ tests/                 Build reproducibility and structure checks
│  ├─ docs/en, docs/zh-CN    Archived pre-0.1.0 changelog history
│  ├─ assets/screenshots/    UI screenshots
│  ├─ README.md / README.zh-CN.md
│  └─ CHANGELOG.md / CHANGELOG.zh-CN.md
├─ tmp/                      Local scratch area (git-ignored, never committed)
├─ CHANGELOG.md              Repository-level changelog
├─ CONTRIBUTING.md           How to contribute
├─ CODE_OF_CONDUCT.md        Community code of conduct
├─ SECURITY.md               How to report vulnerabilities
├─ SUPPORT.md                Where to get help
├─ LICENSE                   MIT
└─ README.md / README.zh-CN.md
```

## Versioning and releases

- **No repository-wide version number.** The state of the repository is the latest commit on `main`; versions belong to individual tools.
- **Tag format:** `<tool-directory>@v<semver>`, for example `mind-map@v1.0.0`, `schedule-manager@v0.2.0`, `json-toolkit@v0.1.1`. Pre-releases append a suffix such as `mind-map@v1.1.0-beta.1`.
- **Releases:** pushing a tag runs the `Release` workflow, which checks the tag against `<tool>/VERSION` and creates a GitHub Release with notes taken from the tool's changelog (or from commits touching that tool).
- **Commits:** Conventional Commits with the tool id as scope, e.g. `feat(mind-map): ...`, `fix(schedule-manager): ...`, `chore(repo): ...`.

See the full guides: [Releasing guide (English)](docs/en/RELEASING.md) · [发版操作指南（中文）](docs/zh-CN/RELEASING.md).

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) first. For security issues, follow [SECURITY.md](SECURITY.md); for questions and support, see [SUPPORT.md](SUPPORT.md).

## License

[MIT](LICENSE) © 2026 yuanziwoxin
