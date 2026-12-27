# Changelog

This file records **repository-level** changes: layout, tooling, CI and documentation.
Each tool is versioned independently and keeps its own changelog:

| Tool | Changelog |
| --- | --- |
| MindMap | [English](mind-map/CHANGELOG.md) · [简体中文](mind-map/CHANGELOG.zh-CN.md) |
| JSON Toolkit | [English](json-toolkit/CHANGELOG.md) · [简体中文](json-toolkit/CHANGELOG.zh-CN.md) |
| Schedule Manager | [English](schedule-manager/CHANGELOG.md) · [简体中文](schedule-manager/CHANGELOG.zh-CN.md) |

The format of this file is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Repository entries are dated rather than versioned, because the repository itself carries no version number.

## 2026-12-27

### Added
- Single-repository, per-tool versioning: a `VERSION` manifest per tool, annotated tags in the `<tool>@v<semver>` format, `scripts/release.mjs` and GitHub Actions CI / release workflows.
- Community health files: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md`.
- GitHub collaboration configuration: issue templates, pull request template, `CODEOWNERS`, Dependabot for GitHub Actions.
- Bilingual documentation under `docs/en/` and `docs/zh-CN/`, including the releasing and versioning guide.
- Bilingual root README (`README.md` in English, `README.zh-CN.md` in Chinese).
- Unit tests for the release tooling under `tests/`, run by CI.
- Standard per-tool project layout: `src/`, `tests/`, `docs/` (bilingual where applicable), `assets/`, `examples/`; all three tools ship numbered `src/` fragments, `scripts/build.mjs` and a committed `dist/<tool>.html` built artifact.
- `.editorconfig` and `Makefile` shortcuts for common tasks.
- README screenshots for every tool: `json-toolkit/assets/screenshots/` (workbench, compare mode, schema validation, redaction, decoding helpers) and `schedule-manager/assets/screenshots/` (home, week, Gantt, calendar, statistics, reminders), plus a screenshot section in the root README; `tests/release.test.mjs` now verifies that every README image reference resolves to a committed file.

### Changed
- Tool entry files moved into standard locations: `mind-map/dist/mind-map.html`, `json-toolkit/dist/json-toolkit.html`, `schedule-manager/dist/schedule-manager.html`; each is rebuilt from `src/` by `node scripts/build.mjs`.
- Changelog history policy: pre-versioning iteration rounds are archived under `<tool>/docs/<lang>/CHANGELOG-history.md` — `mind-map` rounds `v1`–`v72` and `schedule-manager` rounds `v1.0`–`v2.52`; the main `CHANGELOG.md` files now hold Semantic Versioning sections only. `json-toolkit` records its complete feature set in a single `0.1.0` entry.
- Tool directories unified to kebab-case (`mind-map/`, `json-toolkit/`, `schedule-manager/`).
- Tool versions restarted under the repository-wide Semantic Versioning scheme: `mind-map` at `1.0.0`, `json-toolkit` and `schedule-manager` at `0.1.0`.
- Every tool now ships `README.md` (English) + `README.zh-CN.md` (Chinese) and `CHANGELOG.md` + `CHANGELOG.zh-CN.md`.
- `schedule-manager` README pair renamed so English is the primary `README.md`; the previous `README.en.md` was removed.
- Repository layout aligned with common open-source conventions (root community files, `.github/`, bilingual `docs/`).
- Reference repository and scratch files moved to the git-ignored `tmp/` directory.
- `.gitignore` and `.gitattributes` cleaned up.

### Fixed
- Pre-upload audit: `schedule-manager` now shows `v0.1.0` in its status bar, window title, print header, ICS `PRODID` and backup metadata (was the legacy `v2.52`), and its statistics footnote no longer mentions `v2.32`; `json-toolkit`'s in-app About panel describes capabilities instead of internal `P0`/`P1`/`P2` rounds.
- Documentation consistency: `mind-map` READMEs report the actual artifact size (~880 KB, 15,678 lines); root READMEs describe where iteration history is archived; the releasing guide no longer allows a single-file tool without a build script, and `scripts/release.mjs check` now enforces fragments, build script and `dist/` for every tool; the pull request template asks for a rebuilt `dist/<tool>.html`.
