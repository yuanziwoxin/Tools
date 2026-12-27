# MindMap · 思维导图工具 · Changelog

[简体中文](CHANGELOG.zh-CN.md) ｜ **English**

> Single-file, zero-dependency tool: `mind-map.html` — double-click and run.
> Versioned releases follow [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and Semantic Versioning, newest first.
>
> Pre-1.0.0 iteration rounds (`v1`–`v72`, 2026-09-26 → 2026-12-06) are archived in [`docs/en/CHANGELOG-history.md`](docs/en/CHANGELOG-history.md) (highlights) and [`docs/zh-CN/CHANGELOG-history.md`](docs/zh-CN/CHANGELOG-history.md) (full, item-by-item record). They are round numbers, not SemVer, and describe the state at the time.
>
> Naming: the product is **思维导图工具** in Chinese and **MindMap** in English; the file name is **`mind-map.html`**.

---

## [1.0.0] - 2026-12-27

First Semantic Versioning release after the repository-wide standardization. Version numbering restarts at **1.0.0**; the earlier iteration rounds `v1`–`v72` are kept in the [changelog history](docs/en/CHANGELOG-history.md).

### Added
- `mind-map/VERSION` manifest, `tests/build.test.mjs` (zero-dependency build reproducibility and structure checks run in CI), and bilingual README / CHANGELOG entry points; releases are tagged `mind-map@vX.Y.Z`.
- Source split into 50 numbered fragments under `src/` (HTML head, i18n, model, layout, features, exports, UI wiring) with `scripts/build.mjs` concatenating them in `MANIFEST` order into the committed single-file artifact `dist/mind-map.html`.

### Changed
- Repository layout follows the standard project structure: source fragments under `src/`, build script at `scripts/build.mjs`, the built single-file artifact at `dist/mind-map.html`, docs under `docs/en/` and `docs/zh-CN/`, screenshots under `assets/screenshots/`, sample map at `examples/Gateway.xmind`; README, usage guide and in-app hints updated to the new paths.
- Product behaviour is identical to round v72; this release contains no feature changes. The rebuilt `dist/mind-map.html` is byte-for-byte identical to the previous single-file source.
