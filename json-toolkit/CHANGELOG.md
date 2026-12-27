# Changelog

All notable changes to JSON Toolkit are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

[简体中文](CHANGELOG.zh-CN.md) | **English**

## [0.1.0] - 2026-12-27

First public release under the repository-wide Semantic Versioning scheme. The version number restarts at **0.1.0** (the previous working version was labelled `v2.1.0`; this release contains no functional change).

### Added
- Single-file, zero-dependency `dist/json-toolkit.html` that runs entirely in the browser: format, validate, query, diff, redact and debug JSON offline.
- Format conversion matrix: JSON ⇄ YAML, CSV, XML, QueryString, TOML, NDJSON / JSON Lines, plus JSON Patch (RFC 6902) export from a diff.
- Source split into 43 numbered fragments under `src/` (parsers, query engines, converters, UI state, extension modules) with `scripts/build.mjs` concatenating them in `MANIFEST` order into the committed single-file artifact `dist/json-toolkit.html`.
- `tests/build.test.mjs` (zero-dependency build reproducibility and structure checks run in CI).
- Bilingual README (`README.md`, `README.zh-CN.md`) and bilingual changelog.

### Changed
- Repository layout follows the standard project structure: source fragments under `src/`, build script at `scripts/build.mjs`, application artifact at `dist/json-toolkit.html`. The rebuilt artifact is byte-for-byte identical to the previous single-file source.
