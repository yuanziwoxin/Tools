# MindMap · 思维导图工具

[简体中文](README.zh-CN.md) ｜ **English** ｜ [Changelog](CHANGELOG.md)

**One HTML file is the entire mind-mapping tool. Double-click it — no install, no sign-up, no network.**

<p align="center">
  <img src="assets/screenshots/mindmap-hero.en.png" width="900" alt="MindMap main window: horizontal mind-map layout"/>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.0.0-blue" alt="version 1.0.0"/>
  &nbsp;
  <img src="https://img.shields.io/badge/single--file-zero--dependency-2f6fed" alt="single file, zero dependencies"/>
  &nbsp;
  <img src="https://img.shields.io/badge/offline-ready-16a34a" alt="works offline"/>
  &nbsp;
  <img src="https://img.shields.io/badge/export-12%20formats-f59e0b" alt="12 export formats"/>
  &nbsp;
  <img src="https://img.shields.io/badge/layout-mind%20%7C%20org-0ea5a4" alt="two layouts"/>
  &nbsp;
  <img src="https://img.shields.io/badge/tests-65%20suites%20%2F%204756%20assertions-7c3aed" alt="test suite scale"/>
  &nbsp;
  <img src="https://img.shields.io/badge/UI-bilingual%20%C2%B7%20%E4%B8%AD%E8%8B%B1%E5%8F%8C%E8%AF%AD-0f9d8f" alt="bilingual interface"/>
</p>

Most mind-mapping tools want an account, a desktop client, a yearly subscription — or they keep your map on someone else's server. This one is **a single ~880 KB HTML file**: double-click to run, works with the network unplugged, and the map lives on your own disk.

> **Sharing is the install**: send the HTML file to anyone; they double-click it and hold exactly the same full tool — view it, edit it, export from it. No package, no login, no server.
>
> **Try it online**: [mindmap-tool-30044.app.workbuddy.host](https://mindmap-tool-30044.app.workbuddy.host/?sharecode=UQCAJVJB6M) (for a quick look; download and open the file locally for real work so the data stays with you)

---

## Why this one

No install, no network, no trace, no format lock-in — all four, at once:

| Trait | How |
| --- | --- |
| **No install** | One HTML file; double-click and it is a complete application |
| **No network** | Zero CDNs, zero frameworks, zero remote fonts — works offline |
| **No trace** | No account, no analytics, no cloud sync |
| **No lock-in** | Common outlines and XMind come in; 12 formats go out |

---

## The whole picture

From "text I already wrote" to "a document I can hand over" — every step in between is covered.

<p align="center">
  <img src="docs/en/feature-map.svg" width="900" alt="Capability map: input → edit &amp; organize → 12 outputs, on top of three layers of data safety"/>
</p>

---

## What it does

### Input — turn existing text into structure

`Import document`, or just drop a file onto the window. `.md` `.markdown` `.txt` `.json` `.xmind` `.opml` are read directly; Word and PDF work by copy-paste.

Structures it recognizes:

- **Markdown headings** `#` `##` `###` …
- **Numbered outlines** `1.` / `1.1.1` / `一、` / `（一）` / `第 X 章`
- **Indentation and bullets** `-` `*` `•`
- **Arrow flows** written vertically (`A` ↓ `B` ↓ `C`); `↓` `↓↓` `→` `->` `=>` all count, arrows are dropped
- **Tables** `| a | b |`, first column as the node, the rest as children

The preview is a **checkable item tree**: untick an entry and its whole subtree greys out, the footer counts what you excluded, and the confirm button tracks the number of nodes that will really be created.

To extend one node instead of replacing the map: select it, press `Ctrl+V` with text on the clipboard, and a subtree grows underneath.

### Editing — restructure without delete-and-retype

- **Drag to reparent**: drop a node onto another and the whole subtree moves (with cycle detection)
- **Keyboard all the way**: `Tab` child, `Enter` sibling, `F2` rename, arrows to walk, `Alt+↑↓` to reorder
- **Multi-select**: `Ctrl/⌘ + click` to add, `Shift`-drag for a rubber band, then delete / colour / fold / badge the batch
- **Batch text cleanup**: prefix and suffix, strip leading numbering, trim, full-width ↔ half-width, split by delimiter, merge nodes — one undo step for the whole batch
- **Readable undo history**: a sidebar listing what each step did (`delete "Phase 2" and its 1 child`, `batch replace 12 occurrences`); click a row to jump there, and step forward again
- **Notes, semantic badges, node links**: any node can carry multi-line notes, one of ⭐❗❓✅🔒, or a URL / local path — all three land in all 12 exports

### Organizing — usable when the map gets big

Big maps don't hurt because you can't draw them; they hurt because you can't find, move or see them.

- **Outline sidebar**: click to locate, double-click to rename, drag a row to reorder or re-parent, `Alt+↑↓` to nudge
- **Minimap**: the whole map redrawn live in the corner; click to jump
- **Statistics**: level distribution, branch share, badge summary, and last render time — so "is it slow?" becomes a number
- **Search** `Ctrl+F`: highlighted hits, "only matches" mode, **notes are searched too**, case / whole-word / regex, plus batch replace
- **Two layouts**: **horizontal** (mind map, default) and **vertical** (org chart, reporting lines read top-down). Switching changes no data, arrow keys and fold dots follow, and exports use the current layout
- **Boundaries** (v65: one feature for both ranges; v67: right-click anywhere in the frame): right-click **Add boundary** on one node to frame that branch with its visible descendants, or select several nodes — **across branches if you like** — to frame them together. Either way there is one menu, one name and one colour row: **Edit boundary title / Remove boundary / Boundary color**. Click the frame's title to select it (a visible ring appears). **From v67 you can right-click anywhere inside the frame — not just the tiny title — to open that same menu** (a right-click over a node, link or relationship line still goes to that component). Press `F2` to rename, or `Delete` to remove just the frame — the nodes stay. It travels with the node (copy, paste, move, delete), tightens when you fold or filter, never eats a click, and lands in PNG / SVG / PDF, the map data and XMind's native `boundary`. The border is the frame colour darkened 45% and drawn 2.4–2.6px thick, the inside carries the same colour at 20–24% — so the region reads at a glance without competing with the text. **From v69 a long title keeps its full text in a hover tooltip** (the 320px cap only truncates the pill on screen)
- **Summaries**: select two or more siblings, right-click **Add summary**, and a bracket wraps them with a summary topic that states the shared point. The summary topic is a real node — it can grow sub-nodes of its own, and the range follows inserts and deletes
- **Relationships**: pick any two objects on the canvas — **node, boundary, summary or boundary around several nodes** — and right-click **Add relationship** to draw a labelled dashed curve between them. **Drag the curve** to pull it clear of anything covering it (a 2.2px dashed line carries a 16px invisible hit band so it is easy to grab) — in any direction: sideways pushes the arc aside, along the line slides it forward or back, and it follows up to ±900px. Labels avoid cards and boundaries; when the whole curve is buried the label is pushed out along the normal instead of sitting on top of something. **If the line is too short to grab, drag the label** — on short links it is the handle. Short links still draw their ends: instead of collapsing into a bump inside the gap they **loop out through the 20px gap** between the cards, and the emptier side is chosen when the link is created; below 30px the line turns solid with a smaller arrowhead. Double-click the label to describe the relationship, `×` to delete it. The start and end default in the order node → summary → boundary → multi-node boundary, so the one you picked first is the start. In XMind it becomes a native `relationship`
- **Node images**: right-click a node → **Insert image…** and the picture lands on the node as a 96px thumbnail, with the text unchanged below it — image and text together in one node, or either one alone. **Hover** the thumbnail to see the original, scroll to zoom it, click for the full-size view (fit / actual size / pointer-anchored wheel zoom, drag to pan — **dragging the image pans the map behind it too**, with a pale backdrop, and it drags at any zoom level). **The original is kept byte-for-byte**: the node stores only a 320px lightweight copy for layout, while the original goes to IndexedDB (no re-encoding, no GIF frames lost), so 100% zoom, PNG and SVG all show the real pixels; small images are kept as-is with zero re-encoding. Exporting a **standalone .html / map .json** inlines the originals, so **handing someone a single HTML file still shows them the original** — single-file sharing is intact. Only **inline** images are accepted, so it still works offline; images ride along with copy / paste / undo / saving, and a text-only export keeps the “（图片）” placeholder

<p align="center">
  <img src="assets/screenshots/mindmap-boundary.en.png" width="820" alt="Boundaries: one branch titled "Core scope", another showing only the dashed border"/>
</p>

<p align="center">
  <img src="assets/screenshots/mindmap-summary.en.png" width="820" alt="Summaries: a bracket around the first two branches, the summary topic carrying two sub-nodes of its own"/>
</p>

<p align="center">
  <img src="assets/screenshots/mindmap-group.en.png" width="820" alt="Boundaries across branches: one dashed frame around the second and third items, with the boundary title inside its top edge"/>
</p>

<p align="center">
  <img src="assets/screenshots/mindmap-rlink.en.png" width="820" alt="Relationships: a labelled curve drawn from one branch to another, its label sitting clear of the node cards"/>
</p>

<p align="center">
  <img src="assets/screenshots/mindmap-image.en.png" width="820" alt="Node images: a 96px thumbnail on one node with its label below it, and a second node showing an image only"/>
</p>

<p align="center">
  <img src="assets/screenshots/mindmap-org.en.png" width="780" alt="Vertical (org chart) layout: levels share a centre line, reporting reads top-down"/>
</p>

### Output — 12 formats, notes and badges included

The **Export ▾** panel groups formats by purpose — **Images / Office / Data & interchange** — and the first nine have number shortcuts `1`–`9`.

<p align="center">
  <img src="assets/screenshots/mindmap-export.en.png" width="720" alt="Export panel: three groups, 12 formats"/>
</p>

| Format | Typical use | How notes travel |
| --- | --- | --- |
| **PNG** / **SVG** / **PDF** | Documents, slides, sharp at any zoom | Numbered badge + a note list under the map; **boundaries, summaries and relationships drawn** |
| **PPT · one slide** | The map as vector shapes on one slide, still recolourable | A small grey line inside the shape |
| **PPT · paged outline** | Cover + one page per top-level branch | A small grey line after the node |
| **Word** | Numbered headings by level, keep writing | A grey paragraph one level in |
| **Excel** | One row per node with level / parent / full path | A dedicated "Note" column |
| **Markdown** | A standard `#` outline for notes apps | A `> 备注：…` blockquote — **re-imports onto the node**; from v68 a private `> 导图：…` metadata line also round-trips boundaries / summaries / relationships |
| **XMind** / **OPML** | Continue in XMind / Mubu / Workflowy / Feishu | `notes` / `_note` fields; **boundaries, summaries, relationships and images** all become native XMind objects — since v64 all four are read back on import, and v65 also keeps relationships whose endpoints are boundaries or summaries. From v68, OPML round-trips all three through a private `<mindmapstudio>` head block and `_mm*` outline attributes (other tools ignore them) |
| **Standalone page** | Double-click to open, complete **and still editable** | Included in the data; since v72 the **whole preference set** travels with it |
| **Map data `.json`** | The main backup format; open it later to continue | Included in the data |

One line to remember: **images / SVG / PDF / PPT·one slide** export "what you see on screen"; every other format exports **all nodes**.

---

## Quick start

1. Download [`dist/mind-map.html`](dist/mind-map.html) and keep it in a fixed folder
2. **Double-click it** (or press `Ctrl+O` in a browser and pick it)
3. The first screen offers four ways in

<p align="center">
  <img src="assets/screenshots/mindmap-welcome.en.png" width="780" alt="Welcome screen: from a document / blank canvas / open an existing map / start from a template"/>
</p>

| Entry | When to use it |
| --- | --- |
| **From a document** | You already have notes, an outline or minutes to convert |
| **Blank canvas** | Think by writing, structure as you go |
| **Open an existing map** | Continue a `.json`, or open XMind / OPML |
| **Start from a template** | Reading notes / meeting minutes / project plan skeletons |

Recent versions of Edge, Chrome, Firefox or Safari.

---

## Interface language

The interface is **bilingual (Chinese / English)** — one click on `EN` / `中文` in the top-right corner. The button shows *what it will switch to*, so you never have to guess the current language.

- **Chinese users** get Chinese on first open, with nothing to configure.
- **English users** click `EN` once: the toolbar, menus, context menu, all 16 panels, every toast, and the shortcut cheat sheet switch over. Exported Markdown / Word / Excel / PPT / standalone pages follow too, table headers and captions included.
- **Your own content never changes.** Node text, notes, links and the map names you typed stay exactly as written, however often you switch. Switching back to Chinese restores every label byte-for-byte — originals are kept on the DOM instead of reverse-looked-up, so an ambiguous word can never leak into the wrong panel.
- Language is a **preference**: remembered locally, never written into the map data, and it never pushes an undo step.
- On a still-untouched canvas the central topic follows the language too (“中心主题” ↔ “Central topic”).
- Every screenshot in this file was taken with the UI **set to English** (`assets/screenshots/*.en.png`); the Chinese README uses the Chinese ones, so the pictures always match the language you are reading.

---

## Phone and tablet

Below 760 px the shell changes instead of squeezing the desktop UI:

- The top bar keeps **☰ + title**; everything else slides in from the left in a drawer that scrolls to the very bottom
- The **FAB "＋"** opens quick actions — child / sibling / edit / delete children / delete node — so no physical keyboard is needed
- The canvas owns every gesture: one-finger pan, pinch zoom, long-press menu; long-press no longer triggers the system "copy / search / translate" strip
- Drawer and panel are overlays, so they **never make the header taller** and the canvas keeps the full height

---

## Appearance

Changes are remembered automatically.

- **9 themes** (Day, Minimal white, Fresh mint, Warm paper, Business navy, Ink wash, Premium grey, Night, Midnight blue)
- **8 palettes** · **4 backgrounds** (solid / dots / grid / ruled)
- **6 font stacks** (Segoe UI + Microsoft YaHei by default) · **4 sizes** · **3 weights**
- **5 node widths**, including **auto** (short nodes tighten, long ones grow; layout and exports follow)

Want a different mood: Fresh mint + Candy macaron for something young; Business navy + Corporate navy for something formal; Warm paper + Earth warm for long sessions. **Reset appearance** restores the factory look without touching content.

---

## Data safety

For a local tool the real fear isn't a crash — it's opening it and finding the map gone. So there are three layers:

| Layer | Where | Protects against |
| --- | --- | --- |
| ① **Browser storage** | localStorage, isolated per tab | Closed tab, crash, restart |
| ① plus **history snapshots** | Same storage, up to 10 full trees | Accidental delete or mess — even after closing |
| ② **Auto-backup folder** | The `auto_backup` folder you choose, real HTML files | Switching browsers, clearing cache, deletion |
| ③ **Manual export** | `.json` / `.html` / other formats | Sharing, archiving, moving machines |

A few deliberate decisions:

- **Tabs never bleed into each other**: every tab owns a slot, new pages start blank, and nobody inherits a map someone is still editing
- **Backups never overwrite good data**: when the node count drops by more than half, a timestamped copy is written instead of clobbering the last good one
- **Undo is capped twice**: 80 steps *and* 6 MB, always keeping at least one
- **A full storage rescues itself first**: expired slots are cleaned according to the 7-day rule and the write retried — never touching your own slot or slots still in use

---

## Under the hood

**15,678 lines, ~880 KB, zero external dependencies.** A few things worth pointing at:

**Layout**
A hand-written tidy-tree (left→right) and a vertical org chart (top→bottom) share one coordinate convention (`x` = node's left edge, `y` = vertical centre), so positioning, bounds, fit-to-window, minimap and rubber-band selection all run from a single implementation. Collapsed subtrees never enter layout.

**Rendering**
The main path stays **synchronous** — 60+ call sites read results right after `render()`. Throttling exists only on the high-frequency input path: `renderSoon()` coalesces same-frame requests with `requestAnimationFrame`. Nodes mount through a `DocumentFragment`, and a real-Chrome `MutationObserver` measured DOM mutation batches per render dropping from **1 + 607 to 2**. During a drag only `transform` and the selection box change; a 10-frame pan measured **0** mutation batches.

**File formats**
Office and XMind files are **hand-written OOXML / ZIP** (an internal store + CRC32 writer, docx / xlsx / pptx parts and relationships, XMind's `content.json`). Reading `.xmind` uses a **hand-written DEFLATE decompressor** (dynamic and static Huffman) — no third-party library. OPML goes through the browser's `DOMParser`; the subtle part is that newlines inside attribute values must be encoded as `&#10;`, or XML whitespace collapsing silently eats multi-line notes. Since v68 both Markdown and OPML carry boundaries / summaries / relationships as private extensions: a `> 导图：{json}` block or a `<mindmapstudio>` head block plus `_mm*` outline attributes. Maps without those features export byte-for-byte as before.

**Consistency**
The search switches (`Aa` / whole word / regex) are not three matchers: one `findCompile()` turns "keyword + switches" into a single `{test, replace}` shared by search and replace, so they can't drift. An invalid regex degrades to literal matching and marks the input, instead of throwing.

**How it is verified**
During development, jsdom loads the real page and runs end-to-end interaction tests — **65 suites, 4756 assertions** — then real Chrome headless covers what jsdom cannot: computed styles and true layout, real `PointerEvent` pinch zoom with anchor maths, real `elementFromPoint` hit testing (proving the mobile drawer isn't swallowed by the scrim), minimap canvas pixels, and genuinely filling localStorage to 5 MB to exercise quota recovery. Exports are unpacked and checked independently with Python `zipfile` and `python-pptx`.

Every fix also gets a **counter-proof**: temporarily restore the old behaviour and confirm the same assertions **really turn red** — otherwise the test had no teeth (76 falsification scripts, each verifying the restored file with sha1), plus 50 real-Chrome probes for what jsdom cannot measure. Those full suites are maintained in the upstream development workspace; this repository ships the zero-dependency build and structure checks in [`tests/build.test.mjs`](tests/build.test.mjs), run in CI.

---

## Project layout

```
mind-map/
├─ src/                       ← 50 source fragments (HTML + JS), concatenated in MANIFEST order
├─ scripts/build.mjs          ← build script: src/ → dist/mind-map.html
├─ dist/mind-map.html         ← committed single-file artifact: HTML + CSS + JS, double-click to run
├─ tests/build.test.mjs       ← build reproducibility and structure checks (run in CI)
├─ docs/
│  ├─ en/USAGE.md             ← full user guide (English)
│  ├─ en/feature-map.svg      ← capability map (English)
│  ├─ en/CHANGELOG-history.md ← archived pre-1.0.0 iteration rounds v1–v72 (English highlights)
│  ├─ zh-CN/USAGE.md          ← full user guide (简体中文)
│  ├─ zh-CN/feature-map.svg   ← capability map (中文)
│  ├─ zh-CN/CHANGELOG-history.md ← archived pre-1.0.0 iteration rounds v1–v72 (full record)
│  └─ prototypes/             ← design prototype figures (SVG)
├─ assets/screenshots/        ← README images: *.png (Chinese UI) / *.en.png (English UI)
├─ examples/Gateway.xmind     ← sample map
├─ README.md / README.zh-CN.md
├─ CHANGELOG.md / CHANGELOG.zh-CN.md
└─ VERSION                    ← single source of truth for the version number
```

### For developers

The distributed file is a single HTML file, but the source is split by responsibility under `src/`. **Edit the fragments and rebuild — never edit `dist/mind-map.html` directly:**

```bash
node scripts/build.mjs           # concatenate src/ (in MANIFEST order) into dist/mind-map.html
node scripts/build.mjs --check   # verify dist/ matches src/, no write
node --test tests/*.test.mjs     # build reproducibility + structure checks
```

- Fragments are **purely concatenated** in order — no bundler or transpiler; the artifact stays a zero-dependency, double-clickable single file.
- Fragment names carry a two-digit ordering prefix; the authoritative order lives in `MANIFEST` inside `scripts/build.mjs`.

| Fragment | Responsibility |
| --- | --- |
| `00-head.html` | DOCTYPE, styles, page skeleton and opening `<script>` |
| `10-i18n.js` / `12-default-data.js` / `14-doc-parse.js` | bilingual string table / blank map / Markdown & outline parsing |
| `20-core-render.js` / `22-page-isolation.js` / `24-node-link.js` / `26-text-style.js` | core layout & rendering / per-tab storage slots / node links / text style model |
| `30-model.js` / `32-prefs.js` / `34-storage.js` / `36-layout.js` | tree build, serialize & undo / preferences / autosave & history / tree & org layout |
| `38-find.js` / `40-bulk.js` / `42-outline.js` / `44-history-panel.js` / `46-workspace.js` | find & replace / bulk edits / outline panel / version history panel / workspace tabs |
| `50-boundary.js` / `52-group-frame.js` / `54-frame-unify.js` / `56-relationship.js` / `58-node-image.js` / `60-summary.js` | boundaries / group frames / unified frames / relationships / node images / summaries |
| `62-drag-node.js` / `64-topbar.js` / `66-edit.js` / `68-file.js` | drag to re-parent / command bar / editing / open & save |
| `70-export-zip-office.js` / `71-xmind-bridge.js` / `72-xmind-import.js` / `74-export-ppt.js` | ZIP, Word, Excel and XMind export / XMind binary bridge / `.xmind` reader / PPT export |
| `76-export-png.js` / `78-export-formats.js` / `79-print.js` / `80-backup.js` | PNG renderer / JSON, Markdown, OPML and SVG exports / print / auto backup |
| `81-export-panel.js` / `82-fullscreen.js` / `83-guide.js` | export panel / fullscreen / in-app guide |
| `84-interaction.js` / `85-touch.js` / `86-shortcuts.js` / `87-a11y.js` / `88-paste.js` / `89-keyboard.js` | canvas drag & zoom / touch gestures / shortcut table / overlay accessibility / paste / keyboard handling |
| `90-toolbar.js` / `91-appearance.js` / `92-fontstyle-panel.js` / `93-inline-toolbar.js` / `94-lang-runtime.js` | toolbar wiring / appearance controls / text style panel / selection toolbar / language switching |
| `99-tail.html` | closing `</script>`, `</body>`, `</html>` |

See `MANIFEST` in `scripts/build.mjs` for the complete, ordered list.

> **Text styling (shipped in v56-v58)**: node text, boundary titles, group-frame titles and relationship labels all support global / by-type / per-object styling, plus styling just a few selected characters. PNG / SVG / Word / PPT / JSON / standalone HTML keep the styles; plain-text formats show a visible downgrade hint. See the v56–v58 entries in [`docs/en/CHANGELOG-history.md`](docs/en/CHANGELOG-history.md) for the assessment and per-phase verification; prototype figures are under `docs/prototypes/`.

---

## FAQ

**Can Word / PDF files be imported directly?**
Not as files. Select all, copy, and paste into the import box — recognition is identical to `.md` / `.txt`.

**Windows says "Your Internet security settings prevented these files from being opened"?**
That is Windows tagging files that came through a browser download, nothing to do with the file. The export panel's "Save with the Save As dialog" writes straight to disk without the tag. For an existing file: right-click → Properties → tick **Unblock**.

**Several tabs open — do they interfere?**
No. Each tab has its own storage slot and starts blank, and each reload restores its own map.

**Can several people collaborate?**
No — it is a local single-user tool. Collaboration means exporting `.html` or `.json` and sending it over.

**How big can a map get?**
600+ nodes stays fluid in testing. Beyond a thousand, collapse to 2–3 levels before editing or exporting.

---

**Full documentation: [docs/en/USAGE.md](docs/en/USAGE.md)** — every export format in detail, arrow flows, import preview ticking, workspace tabs, appearance combinations, all shortcuts, and more FAQ.
