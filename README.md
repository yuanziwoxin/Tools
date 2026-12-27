# Tools · Local-First Micro Tools

**English** | [简体中文](README.zh-CN.md)

A collection of zero-dependency, offline-ready tools kept in one repository. Every tool is maintained and released **independently**: it has its own version, changelog, Git tag namespace and GitHub Release.

## Tools

| Tool | Directory | Version | Form | Entry file | Description |
| --- | --- | --- | --- | --- | --- |
| MindMap | [`mind-map/`](mind-map/) | 1.0.0 | Single-file HTML | `mind-map/mind-map.html` | Local mind mapping: 12 export formats, XMind / OPML interop, boundaries / summaries / relationships |
| JSON Toolkit | [`json-toolkit/`](json-toolkit/) | 0.1.0 | Single-file HTML | `json-toolkit/json-toolkit.html` | Format, validate, convert, query, diff and redact JSON |
| Schedule Manager | [`schedule-manager/`](schedule-manager/) | 0.1.0 | Single-file HTML + split source | `schedule-manager/schedule-manager.html` | Personal / small-team scheduling, progress tracking, dependency chains and reports |

Each tool's version lives in its own `VERSION` file, the single source of truth for that tool. Usage guides, screenshots and changelogs live inside each tool directory (`README.md` for English, `README.zh-CN.md` for Chinese).

> Version note: `mind-map` starts its Semantic Versioning history at `1.0.0`; `json-toolkit` and `schedule-manager` start at `0.1.0`. Earlier iteration numbers are kept in each tool's changelog as history.

## Quick start

```bash
git clone https://github.com/yuanziwoxin/Tools.git
cd Tools

# No build step and no dependencies: open the tool's HTML file in a browser.
# Example: open mind-map/mind-map.html
```

## Repository layout

```text
.
├─ .github/                  Workflows, issue / PR templates, CODEOWNERS, Dependabot
├─ docs/
│  ├─ en/                    English documentation (releasing guide)
│  └─ zh-CN/                 Simplified Chinese documentation
├─ scripts/release.mjs       Repo tooling: check / verify / notes / release
├─ tests/                    Unit tests for the release tooling
├─ mind-map/                 Tool: MindMap (VERSION 1.0.0)
│  ├─ README.md / README.zh-CN.md
│  ├─ CHANGELOG.md / CHANGELOG.zh-CN.md
│  ├─ docs/                  Usage guide and design prototypes
│  ├─ screenshots/           UI screenshots
│  └─ mind-map.html          Entry file
├─ json-toolkit/             Tool: JSON Toolkit (VERSION 0.1.0)
│  ├─ README.md / README.zh-CN.md
│  ├─ CHANGELOG.md / CHANGELOG.zh-CN.md
│  └─ json-toolkit.html      Entry file
├─ schedule-manager/         Tool: Schedule Manager (VERSION 0.1.0)
│  ├─ README.md / README.zh-CN.md
│  ├─ CHANGELOG.md / CHANGELOG.zh-CN.md
│  ├─ src/                   Split source fragments
│  └─ schedule-manager.html  Entry file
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
