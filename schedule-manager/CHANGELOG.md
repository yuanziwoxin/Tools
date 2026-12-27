# Changelog

All notable changes to Schedule Manager are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

[简体中文](CHANGELOG.zh-CN.md) | **English**

> Pre-0.1.0 iteration rounds (`v1.0`–`v2.52`) are archived in [docs/en/CHANGELOG-history.md](docs/en/CHANGELOG-history.md) · [docs/zh-CN/CHANGELOG-history.md](docs/zh-CN/CHANGELOG-history.md).

## [0.1.0] - 2026-12-27

First public release under the repository-wide Semantic Versioning scheme. The version number restarts at **0.1.0** (the previous working version was labelled `v2.52`; this release contains no functional change). Earlier iteration rounds (`v1.0`–`v2.52`) are archived in [docs/en/CHANGELOG-history.md](docs/en/CHANGELOG-history.md).

### Added
- Single-file, zero-dependency `dist/schedule-manager.html` for individuals and small teams: personal / team dual entry, calendar drill-down, task scheduling and progress tracking, dependency and blocking chains, Gantt view, weekly / monthly reports, Markdown + Excel export, `.ics` export, JSON backup / restore and auto backup, recurring tasks, goals, desktop notifications, global search, trash, bulk actions, keyboard shortcuts and undo, print stylesheet and accessibility support.
- Split source fragments under `src/` with a zero-dependency build script `scripts/build.mjs` that concatenates them into `dist/schedule-manager.html`.
- `tests/build.test.mjs` (build reproducibility and structure checks run in CI).
- Bilingual README (`README.md`, `README.zh-CN.md`) and bilingual changelog.

### Changed
- Repository layout follows the standard project structure: source under `src/`, build script under `scripts/`, committed artifact under `dist/`.
