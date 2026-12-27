# JSON Toolkit

[简体中文](README.zh-CN.md) · **English** · [Changelog](CHANGELOG.md)

![version](https://img.shields.io/badge/version-v0.1.0-blue)
![runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-0-brightgreen)
![network](https://img.shields.io/badge/network-none-success)
![tests](https://img.shields.io/badge/tests-448%20passing-brightgreen)

> **One HTML file that replaces a whole tab-full of JSON utilities.**
> No bundler. No server. No CDN. No telemetry. Your data never leaves your machine.

`dist/json-toolkit.html` is a self-contained, offline JSON workbench: format, validate, convert, query, diff, redact and debug JSON in a single browser tab. Double-click the file and it works — on a plane, in an air-gapped network, or from a USB stick.

<p align="center">
  <img src="assets/screenshots/jtk-hero.png" width="880" alt="JSON Toolkit main workbench: raw JSON on the left, formatted and syntax-highlighted output on the right"/>
</p>

---

## Table of contents

- [Why this exists](#why-this-exists)
- [Quick start](#quick-start)
- [Features](#features)
- [Screenshots](#screenshots)
- [Format conversion matrix](#format-conversion-matrix)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Privacy & data safety](#privacy--data-safety)
- [Limits & known limitations](#limits--known-limitations)
- [Project layout](#project-layout)
- [Testing](#testing)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

---

## Why this exists

Most online JSON formatters send your payload to someone else's server. That is a problem when the payload contains access tokens, customer records or production logs. JSON Toolkit keeps parsing, diffing and redaction entirely inside the browser, ships as **one file with zero runtime dependencies**, and never makes a network request.

It also tries to be honest about correctness: duplicate keys are reported instead of silently overwritten, integers beyond `2^53` can be preserved as strings instead of being silently rewritten, and parse errors point at the exact line and column in your original text.

## Quick start

**Option A — just use it**

Download [`dist/json-toolkit.html`](dist/json-toolkit.html) and open it in any modern browser. That is the entire installation.

**Option B — clone the repository**

```bash
git clone https://github.com/yuanziwoxin/Tools.git
cd Tools/json-toolkit
# Open dist/json-toolkit.html in Chrome / Edge / Firefox / Safari
```

A local server is **not** required. If you prefer one anyway:

```bash
python -m http.server 8080
# then visit http://localhost:8080/dist/json-toolkit.html
```

No npm install, no bundler, no login, no account.

## Features

| Area | What you get |
|---|---|
| **Parsing** | Strict parser with line/column error locations and inline red error markers in the original text; optional **loose JSON5 mode** (comments, single quotes, unquoted keys, trailing commas, `NaN`/`Infinity` → `null`); BOM skipping; duplicate-key warnings; precision-safe mode for integers larger than `2^53` |
| **Formatting** | Pretty print (2 / 4 spaces or Tab), sort keys, escape non-ASCII as `\u`, minify, validate with byte count, structure statistics, tree view with lazy loading, debounced auto-format with a custom undo stack and caret remapping |
| **Conversion** | JSON ⇄ YAML, CSV, XML, QueryString, TOML, NDJSON / JSON Lines; JSON Patch (RFC 6902) export from a diff |
| **Query** | Dot path `a.b[0].c`, JSONPath (`$..`, `[*]`, slices, `[?()]`, top-level unions, `length()`), JSON Pointer (RFC 6901) |
| **Search** | Full-text search across input and output, regex, case-sensitive / whole-word matching, replace, hit list, N/M navigation, synchronized tree filtering |
| **Diff** | Line-level LCS diff **plus** a structural summary that ignores key order; only-differences filter; synchronized scrolling (on by default); diff search; click a summary path to jump to and flash the exact line; swap A/B; ignore-path rules; export JSON Patch |
| **Validation & QA** | JSON Schema validation (draft-07 core subset: `$ref`, `allOf` / `anyOf` / `oneOf` / `not`, `const`, `uniqueItems`, `contains`, …), schema-driven mock data, data-quality scan |
| **Privacy helpers** | Redaction by field name **or** value shape (phone / email / ID / bank card / long token), configurable masks (`***`, same length, keep first & last 2), JWT / Unix timestamp / Base64 decoding, batch decode, URL / HTML / Unicode codecs |
| **History & workspace** | Recent operations with success/fail status, filtering, pinning, single-item delete, import/export, click to restore (30 by default, adjustable 10–500); named sessions storing the input and both diff sides |
| **UX** | Light/dark theme, font size, word wrap, single/dual layout, maximize output, command palette (`Ctrl/Cmd + K`), output folding, in-place output editing, drag & drop `.json`, copy/download, caret line/column, ARIA labels and keyboard-reachable tree nodes |
| **Engineering** | One file, zero runtime dependencies, chunked rendering and a Web Worker parse fallback for large inputs, centralized `LIMITS` thresholds, 11 jsdom suites / 448 assertions |

## Screenshots

The interface is currently in Chinese only; every picture below is the real UI. The main workbench is shown at the top of this page.

**Compare mode** — structural summary on top, line-level highlights on both sides, JSON Patch export:

<p align="center">
  <img src="assets/screenshots/jtk-diff.png" width="880" alt="Compare mode: structural difference summary and line-level highlights for two JSON documents"/>
</p>

**JSON Schema validation** — violations reported with their JSON Pointer paths:

<p align="center">
  <img src="assets/screenshots/jtk-schema.png" width="700" alt="JSON Schema validation panel reporting three violations: missing required field, invalid e-mail and qty below minimum"/>
</p>

**Redaction** — phone numbers, e-mails and tokens replaced with `***` in one click:

<p align="center">
  <img src="assets/screenshots/jtk-redact.png" width="880" alt="Redacted output: phone and e-mail replaced with *** while the rest of the JSON is untouched"/>
</p>

**Decoding helpers** — Unix timestamps, JWT header / payload and codec buttons:

<p align="center">
  <img src="assets/screenshots/jtk-decode.png" width="620" alt="Decode panel showing a decoded Unix timestamp, a JWT header and payload, and URL / HTML / Unicode codec buttons"/>
</p>

## Format conversion matrix

| Format | Direction | Notes |
|---|---|---|
| YAML | ⇄ | A deliberately small subset. Anchors, aliases, block scalars and explicit type tags are **detected and reported as unsupported**, not silently misparsed. |
| CSV | ⇄ | Object arrays. Nested objects flatten into `a.b` dot headers; arrays are serialized as JSON strings inside cells. |
| XML | ⇄ | Fixed mapping: `@name` → attribute, `#text` → element text. Namespaces, CDATA and complex mixed content are out of scope. |
| QueryString | ⇄ | Nested values are JSON-encoded; repeated keys become arrays; numbers/booleans are inferred. |
| TOML | ⇄ | Top-level objects; nested objects become `[table]` sections. |
| NDJSON / JSON Lines | ⇄ | Parse lines into an array, or export an array as one JSON value per line. |
| JSON Patch | JSON → Patch | RFC 6902 `add` / `remove` / `replace` generated from a comparison. |
| JWT, timestamps, Base64 | Decode only | JWT header/payload inspection with `exp` hint; 10-digit (s) and 13-digit (ms) timestamps; UTF-8-safe Base64 and Base64URL. |

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl/Cmd + Enter` | Format |
| `Ctrl/Cmd + Shift + M` | Minify to one line |
| `Ctrl/Cmd + Shift + V` | Validate |
| `Ctrl/Cmd + K` | Open command palette |
| `Ctrl/Cmd + F` | Focus search (diff search when in compare mode) |
| `Ctrl/Cmd + Shift + C` | Copy result |
| `Ctrl/Cmd + Z` | Undo an auto-format rewrite (custom undo stack) |
| `Enter` / `Shift + Enter` | Next / previous search hit |
| `Esc` | Close any open panel |
| `?` | Open help |

## Privacy & data safety

- **No network code.** The HTML contains no `fetch`, no `XMLHttpRequest`, no external `<script>` / `<link>`, no web fonts and no analytics.
- **All state stays local.** Options, theme, input, history and named sessions are stored only in `localStorage` under the `jtk_*` prefix. If storage is unavailable (private mode, quota), the app degrades gracefully and shows a visible warning instead of failing silently.
- **The Worker is inline.** Large-input parsing may use a `Blob`-based Web Worker created from a string in the same file; if the browser blocks it, parsing falls back to the main thread.
- **Redaction is local too.** Nothing is uploaded to be masked.

## Limits & known limitations

These are intentional scope boundaries, not bugs. See the `LIMITS` constant table in `src/10-limits.js`.

| Threshold | Default | Purpose |
|---|---|---|
| `LARGE_TEXT` | 300,000 chars | Switch output to chunked rendering |
| `CHUNK_LINES` | 800 | Lines rendered per chunk |
| `MAX_TREE_NODES` | 6,000 | Hard cap on tree DOM nodes |
| `TREE_VISIBLE` | 500 | Nodes shown before "load more" |
| `DIFF_LINE_CAP` | 3,000 | Per-side line cap; above it, only the structural summary is shown |
| `HIST_MAX` | 30 | History size (user adjustable, 10–500) |
| `AUTO_FORMAT_MS` | 400 | Auto-format debounce |
| `BIG_TEXT_WORKER` | 500,000 chars | Threshold for trying a Worker parse |

- **Precision-safe mode quotes big integers as strings** on purpose. It preserves the original digits but changes the JSON type — enable it only when you want lossless text.
- **JSONPath is a pragmatic subset**: no script expressions and no `sort()`, because the tool never uses `eval`.
- **XML scalars come back as strings**; type information is not part of the XML mapping.
- **YAML is not a YAML 1.2 implementation.** Full YAML support is deliberately deferred.

## Project layout

```
json-toolkit/
├─ src/                           # 43 source fragments (HTML + JS), concatenated in MANIFEST order
├─ scripts/build.mjs              # Build script: src/ → dist/json-toolkit.html
├─ dist/json-toolkit.html         # Committed single-file artifact (HTML + CSS + JS)
├─ tests/build.test.mjs           # Build reproducibility and structure checks (run in CI)
├─ assets/screenshots/            # README screenshots
├─ README.md / README.zh-CN.md    # English / 简体中文 docs
├─ CHANGELOG.md / CHANGELOG.zh-CN.md
└─ VERSION                        # Single source of truth for the version number
```

### Building from source

The shipped file is a single self-contained HTML page, but the source is split by responsibility under `src/`. **Edit the fragments and rebuild — never edit `dist/json-toolkit.html` directly:**

```bash
node scripts/build.mjs           # concatenate src/ (in MANIFEST order) into dist/json-toolkit.html
node scripts/build.mjs --check   # verify dist/ matches src/, no write
```

Fragments are **purely concatenated** in order — no bundler or transpiler. The authoritative order lives in `MANIFEST` inside `scripts/build.mjs`:

| Fragment | Responsibility |
| --- | --- |
| `00-head.html` | DOCTYPE, styles, page skeleton and opening `<script>` |
| `10-limits.js` | threshold table (`LIMITS`) |
| `12-parse-strict.js` / `14-parse-loose.js` | strict JSON parser with line/column diagnostics / loose JSON5 parser |
| `16-json-pointer.js` / `18-jsonpath.js` | JSON Pointer (RFC 6901) / JSONPath engine |
| `20-decode.js` / `22-diff.js` | timestamp & Base64 helpers / line-level JSON diff |
| `24-yaml.js` / `26-csv.js` / `28-highlight.js` | JSON ⇄ YAML / JSON ⇄ CSV / syntax highlighting |
| `30-dom-state.js` / `32-tree.js` / `34-get-stats.js` | DOM refs, editor state, input handling / tree view / path lookup & statistics |
| `36-theme.js` / `38-compare.js` / `40-decode-panel.js` / `42-storage-history.js` | themes / compare mode UI / decode panel / storage & history |
| `50-ext-diff.js` … `66-ext-events.js` | diff summary, JSON Patch, JWT, full-text search, XML, masking, Schema validation, options, event binding |
| `70-v2-precision.js` … `94-v2-about.js` | precision-safe mode, command palette, search & replace, NDJSON, quality scan, TOML/QueryString, mock generation, workspaces, accessibility, about |
| `96-boot.js` / `99-tail.html` | startup initialisation and listeners / closing tags |

## Testing

This repository ships a zero-dependency suite that checks that `dist/json-toolkit.html` is reproduced byte-for-byte from `src/`, and verifies the single-file app, its offline guarantees, the version manifest and the bilingual docs:

```bash
# Node.js 18+, nothing to install
node --test tests/*.test.mjs
```

The larger jsdom end-to-end suites (11 suites, 448 assertions) were run during development and are not shipped in this repository.

## Roadmap

Explicitly **out of scope**: i18n switching, cloud sync / URL fetching / online sharing (they contradict the local-only promise), a complete JSONPath grammar with script expressions, and a three-way merge / visual JSON editor.

## Contributing

Issues and pull requests are welcome. The project has a few non-negotiable constraints:

1. **Keep it one file.** The shipped artifact stays a single self-contained `dist/json-toolkit.html`; edit the fragments under `src/` and rebuild with `node scripts/build.mjs`. No CDN, no external assets, no runtime dependencies.
2. **No network access.** Do not introduce `fetch`, remote fonts, analytics or telemetry.
3. **Keep the tests green.** Run `node --test tests/*.test.mjs` (which includes `node scripts/build.mjs --check`) and add assertions when you change behaviour.
4. **Record notable changes.** Add an entry to `CHANGELOG.md` and `CHANGELOG.zh-CN.md`; releases are cut by the maintainer following the repository releasing guide.

For bug reports, please include the input JSON (redacted if needed), the browser/version, the exact steps and what you expected to see.

## License

MIT License. See [LICENSE](../LICENSE) for the full text.
