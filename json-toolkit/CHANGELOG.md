# Changelog

All notable changes to JSON Toolkit are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

[简体中文](CHANGELOG.zh-CN.md) | **English**

## [0.1.0] - 2026-12-27

First public release: a self-contained, offline JSON workbench in a single HTML file with zero runtime dependencies. This entry records the complete feature set of the release.

### Added
- **Single-file workbench**: `dist/json-toolkit.html` runs entirely in the browser — no server, no CDN, no telemetry; all state stays in `localStorage` under the `jtk_*` prefix.
- **Parsing**: strict JSON parser with line/column error locations and inline red error markers in the original text; optional loose JSON5 mode (comments, single quotes, unquoted keys, trailing commas, `NaN` / `Infinity` → `null`); BOM skipping; duplicate-key warnings; precision-safe mode for integers larger than `2^53`.
- **Formatting**: pretty print (2 / 4 spaces or Tab), sort keys, escape non-ASCII as `\u`, minify, validate with byte count, structure statistics, tree view with lazy loading, debounced auto-format with a custom undo stack and caret remapping.
- **Conversion**: JSON ⇄ YAML, CSV, XML, QueryString, TOML, NDJSON / JSON Lines; JSON Patch (RFC 6902) export from a diff.
- **Query**: dot path (`a.b[0].c`), JSONPath (`$..`, `[*]`, slices, `[?()]`, top-level unions, `length()`), JSON Pointer (RFC 6901).
- **Search & replace**: full-text search across input and output, regex, case-sensitive / whole-word matching, replace, hit list, N/M navigation, synchronized tree filtering.
- **Diff**: line-level LCS diff plus a structural summary that ignores key order; only-differences filter; synchronized scrolling; diff search; click a summary path to jump to and flash the exact line; swap A/B; ignore-path rules.
- **Validation & QA**: JSON Schema validation (draft-07 core subset: `$ref`, `allOf` / `anyOf` / `oneOf` / `not`, `const`, `uniqueItems`, `contains`, …), schema-driven mock data generation, data-quality scan.
- **Privacy & decoding helpers**: redaction by field name or value shape (phone / email / ID / bank card / long token), configurable masks (`***`, same length, keep first & last 2), JWT / Unix timestamp / Base64 decoding, batch decode, URL / HTML / Unicode codecs.
- **History & workspace**: recent operations with success/fail status, filtering, pinning, single-item delete, import/export, click to restore (30 by default, adjustable 10–500); named sessions storing the input and both diff sides.
- **UX**: light/dark theme, font size, word wrap, single/dual layout, maximize output, command palette (`Ctrl/Cmd + K`), output folding, in-place output editing, drag & drop `.json`, copy/download, caret line/column, ARIA labels and keyboard-reachable tree nodes.
- **Engineering**: zero runtime dependencies; chunked rendering and an inline Web Worker parse fallback for large inputs; centralized `LIMITS` thresholds; offline and single-file constraints enforced by `tests/build.test.mjs`.
- **Project packaging**: source split into 43 numbered fragments under `src/` (parsers, query engines, converters, UI state, extension modules) with `scripts/build.mjs` concatenating them in `MANIFEST` order into the committed artifact `dist/json-toolkit.html`; `VERSION` manifest, bilingual README (`README.md`, `README.zh-CN.md`) and bilingual changelog.
