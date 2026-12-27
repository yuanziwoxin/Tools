# Schedule Manager (Single-File, Local-First)

**English** | [简体中文](README.zh-CN.md) | [Changelog](CHANGELOG.md)

A **zero-dependency, single-HTML-file** schedule manager for individuals and small teams. Just double-click the file in a browser — no installation, no network, no server. All data lives in your browser's local storage.

<p align="center">
  <img src="assets/screenshots/sched-home.png" width="880" alt="Schedule Manager home view: data-safety and health-check banners above the due-reminder list"/>
</p>

![version](https://img.shields.io/badge/version-v0.1.0-blue) ![deps](https://img.shields.io/badge/dependencies-0-brightgreen) ![size](https://img.shields.io/badge/size-~502KB-orange) ![license](https://img.shields.io/badge/license-MIT-green)

- **File**: `dist/schedule-manager.html` (~502 KB / 9,000+ lines; no CDN, no web fonts, no icon libraries)
- **Best for**: day-to-day scheduling, progress tracking, blocker-chain analysis, and weekly reports for teams of ~10 people
- **Recommended browsers**: Chrome / Edge (Firefox / Safari work with a few features gracefully degraded — see "Known Limitations")

---

## 🚀 Quick Start

1. Download `dist/schedule-manager.html` (or `git clone` this repo) and **open it directly in your browser**.
2. On first launch, a set of demo data is loaded (one member "Me" plus 9 teammates). Edit it as you like, or clear it and add your own schedules.
3. Every change is written to `localStorage` in real time. The status bar at the bottom shows the version, storage status, total tasks, and last save time.

> ⚠️ Some embedded "preview panes" and private/incognito modes block `localStorage`. In that case a red banner appears at the top and changes live in memory only — they are lost on refresh. **Always open the file directly in a system browser.**

---

## ✨ Features

### Two Entry Points

| Entry | Content |
| --- | --- |
| **Personal schedules** (default) | Home overview, due reminders, day/week/month/year views, calendar, timeline, blocker chains, statistics |
| **Team schedules** | Team overview (grouped by team for this week), export center |

### Task Management

- **Home overview**: four stacked panels — Today / This Week / This Month / This Year — each with stats + domain distribution (the year panel includes a 12-month heatmap) and a full task list (unfinished & overdue pinned; more than 10 rows can be expanded/collapsed with one click).
- **Date-anchor semantics**: views and statistics anchor on the *planned start date* by default; each panel also shows a read-only "due in this period, started earlier" aside listing tasks that started before the period but are due within it (never merged into stats).
- **Priority P1–P4**: you only ever set *importance* (high/mid/low); *urgency* is derived from the due date in real time — an important task automatically rises to P1 as its deadline approaches.
- **Recurring tasks**: daily/weekly/monthly patterns with per-occurrence complete, skip, move, and edit — exceptions never touch the whole series.
- **Subtasks**: one level of detail (up to 20 items), optionally driving the parent's progress automatically.
- **Inline progress**: click or drag the progress bar right in the list; `←` `→` nudge by 5%; hitting 100% marks the task done and records the real completion time.

### Reminders & Collaboration

- **Tiered due reminders**: five tiers based on "span = due − start", each with its own trigger points; plus a "proximity fallback" — anything within a configurable threshold (default 2 days, can be 0 or disabled) is always reminded. Desktop notifications, snooze, and per-tier acknowledgement supported.
- **Urgency badges**: four tiers (today / tomorrow / 2–3 days left / 4+ days left) ordered dark-to-light by urgency, uniform width and height, with a pulsing dot on the today/tomorrow tiers.
- **Blocker chains & dependencies**: declare predecessors; a task is automatically "waiting on n items" while any predecessor is unfinished. Two-way aggregation ("what I'm waiting on" / "who's waiting on me"), with cycle detection.
- **Global search & tags**: multi-word AND, `p1`–`p4`, `imp:`, field-scoped, `is:`, negation syntax; covers subtask text and notes; tags are clickable filters.

### Views & Visualization

- **Timeline (Gantt)**: week/month/quarter granularities; drag bars to reschedule (whole-bar shift or drag either end); dependency arrows (red solid = blocked by unfinished predecessor, gray dashed = done); domain filter, collapsible grouping, explicit pagination.
- **Calendar drill-down**: year → 12 months → month grid with status dots; drag an entry to another day to reschedule.
- **Statistics & trends**: completion-rate trend, *real* completion trajectory (bucketed by actual completion time), on-time rate, domain distribution, burndown, and estimate-vs-actual accuracy — all hand-drawn inline SVG, still zero dependencies.

### Data Capabilities

- **Export**: Markdown / Excel (.xlsx — hand-written ZIP + OOXML) / data JSON / calendar subscription .ics (RFC 5545; recurring tasks exported as a single event with RRULE + EXDATE). By year/month/day, full or custom range.
- **Import**: JSON / Markdown / Excel with automatic header alias detection; **atomic** (any error aborts everything); same-name members/goals are merged automatically. Weekly/monthly reports support both start-date and due-date anchoring.
- **Auto backup**: pick a folder once (File System Access API); every change is then auto-written with throttling; a "latest" file plus 30-minute rolling snapshots (max 40); refuses to overwrite snapshots when the task count suddenly drops; restoring from a file first saves an undo point to the trash for one-click rollback.
- **Trash**: deletions are soft, kept for 30 days, restorable.
- **Time tracker**: one-click start/stop from the top bar; elapsed time is added to "actual hours" with start/end timestamps and per-day breakdown.
- **Data health check**: scans for duplicates, same-name members, orphan goals, dangling references, date anomalies, and more (8 categories); safe fixes are one-click.
- **Weekly / monthly reports**: aggregated by week or month × person/group, with period-over-period comparison, per-week progress, risks and blockers; copy or download as `.md`.

### Experience Details

- **Keyboard shortcuts**: `/` search, `n` new task, `t` back to today, `←` `→` previous/next period, `Ctrl/⌘+Z` undo (up to 12 steps; a whole batch undoes in one step), `?` help.
- **Bulk actions**: multi-select, then change owner/domain/importance, mark done, shift dates, or delete — all in one save.
- **Print / PDF**: dedicated print stylesheet (controls hidden, chart colors kept) with an automatic header (version · member · view · range · print time).
- **Accessibility**: dialogs use `role=dialog` with focus management and a Tab trap; icon-only controls carry `aria-label`; toasts and alerts use live regions.
- **Responsive**: sidebar side-by-side on wide screens, auto-wrapping at ≤760px, horizontally scrollable Gantt.

---

## 🖼 Screenshots

The interface is currently in Chinese only; every picture below is the real UI (the home view is at the top of this page).

**Week view** — stat cards, quick-add bar and the grouped task list with inline progress:

<p align="center">
  <img src="assets/screenshots/sched-week.png" width="880" alt="Week view: summary cards, quick-add bar and tasks grouped by day with inline progress"/>
</p>

**Timeline (Gantt)** — month / week / quarter granularity, draggable bars, dependency arrows:

<p align="center">
  <img src="assets/screenshots/sched-gantt.png" width="880" alt="Gantt timeline: tasks on a monthly grid with coloured bars and dependency arrows"/>
</p>

**Calendar** — year overview → 12 months → month grid, with per-year statistics and export:

<p align="center">
  <img src="assets/screenshots/sched-cal.png" width="880" alt="Calendar year overview: twelve month cards with status dots, statistics and export button"/>
</p>

**Statistics** — completion trend, real completion trajectory, burndown and estimate accuracy, drawn as inline SVG:

<p align="center">
  <img src="assets/screenshots/sched-stats.png" width="880" alt="Statistics view: completion-rate trend chart and statistics cards"/>
</p>

**Tiered due reminders** — urgency tiers, snooze and per-item acknowledgement:

<p align="center">
  <img src="assets/screenshots/sched-remind.png" width="760" alt="Reminder dialog listing six due items with urgency badges, progress bars and snooze buttons"/>
</p>

---

## 💾 Data & Storage

| Item | Description |
| --- | --- |
| Storage | Browser `localStorage` (key `sched-mgr-v2`, with automatic migration from the v1 key) |
| Fallback | Falls back to in-memory storage with a red banner if localStorage is unavailable |
| Quota diagnostics | Write failures are classified as "quota actually full" vs "environment forbids writes"; data size is always shown in the status bar |
| Backup | ① Auto backup to a local folder (recommended) ② Export data JSON ③ Restore from file |
| Reset | Clear site data in the browser, or delete the `sched-mgr-v2` key (demo data reloads next time) |

> The exported "data JSON" is a full snapshot (members, goals, tasks, reminder settings, trash) and can be used directly for backup and cross-device migration.

---

## 🛠 For Developers

The distributed artifact is a single file, but the source is split by responsibility under `src/`. **Modify the source and rebuild — never edit the artifact directly:**

```bash
node scripts/build.mjs           # concatenate src/ (in MANIFEST order) into dist/schedule-manager.html
node scripts/build.mjs --check   # verify dist/ matches src/, no write
```

```
schedule-manager/
├─ src/                         ← 32 source fragments (HTML + JS), concatenated in MANIFEST order
├─ scripts/build.mjs            ← build script: src/ → dist/schedule-manager.html
├─ dist/schedule-manager.html   ← committed single-file artifact for direct download
├─ tests/build.test.mjs         ← build reproducibility and structure checks (run in CI)
├─ assets/screenshots/          ← README screenshots
├─ docs/
│  ├─ en/CHANGELOG-history.md   ← archived pre-0.1.0 iteration history (English)
│  └─ zh-CN/CHANGELOG-history.md ← archived pre-0.1.0 iteration history (简体中文)
├─ README.md / README.zh-CN.md
├─ CHANGELOG.md / CHANGELOG.zh-CN.md
└─ VERSION                      ← single source of truth for the version number
```

- Fragments are **purely concatenated** in order — no bundler or transpiler; the artifact stays a zero-dependency, double-clickable single file.
- Main source fragments (32 files in `src/`):

| Fragment | Responsibility |
| --- | --- |
| `00-head.html` | DOCTYPE + styles + page skeleton |
| `10-core.js` | constants and utilities |
| `20-remind.js` / `22-notif.js` | tiered reminder engine / desktop notifications |
| `30-data.js` / `32-recur.js` / `35-priority.js` | data store / recurrence / priority |
| `40-render.js` / `50-views.js` / `52-stats.js` | render entry / views / statistics charts |
| `65-exportfile.js` / `66-export-ics.js` / `90-import.js` | xlsx & md generation / .ics export / three-format import |
| `72-backup.js` / `74-report.js` / `76-trash.js` / `77-chain.js` | auto backup / reports / trash / dependency chains |
| `79-gantt.js` / `80-progress.js` / `85-events.js` / `95-boot.js` | Gantt / inline progress / event delegation / bootstrap |

See the `MANIFEST` in `scripts/build.mjs` for the complete list.

## ✅ Testing & Quality

This repository ships `tests/build.test.mjs`, which verifies that `dist/schedule-manager.html` is reproduced byte-for-byte from `src/` and checks the offline/single-file constraints:

```bash
node --test tests/*.test.mjs
```

During development every change was additionally validated in these layers (the full suites are maintained in the development workspace and are not shipped here):

1. **Syntax**: `node --check` on the extracted `<script>`.
2. **Logic regression (jsdom)**: **1,806 assertions** — boot, edit/save, trash/restore, search, import/export round-trips, reminder tiers, recurrence exceptions, priority, bulk actions, shortcuts & undo, dependency arrows, accessibility, and more.
3. **Layout & visuals (real Chrome headless, 13 viewports from 1920 → 526px)**: **6,479 measurements** — no horizontal overflow, aligned action columns, arrow endpoints truly on bar edges, badge colors and uniform width, per-item computed-style comparisons, plus screenshot review.
4. **File formats**: generated xlsx validated with Python `zipfile` + `openpyxl` round-trip; `.ics` checked item-by-item against RFC 5545 by a dedicated Python validator.

---

## ⚠️ Known Limitations

1. **Data lives only in the current browser**: switching devices or clearing site data loses it. Use auto backup or export JSON regularly; cross-device sync requires manual export → import.
2. **Auto backup requires a Chromium browser** (File System Access API: Edge / Chrome etc.); Firefox / Safari degrade to manual JSON export.
3. **No real-time collaboration**: team data is merged via JSON files (matched by date + title + owner to reduce duplicates).
4. **Excel export caps detail worksheets at 40**; beyond that, use the overview sheet.
5. **xlsx import requires `DecompressionStream`** (Chrome 80+ / Edge 80+ / Safari 16.4+).

---

## 📋 Changelog

Versioned releases are recorded in [CHANGELOG.md](CHANGELOG.md). Earlier iteration rounds (`v1.0`–`v2.52`, before 0.1.0) are archived in [docs/en/CHANGELOG-history.md](docs/en/CHANGELOG-history.md).

---

## 🗺 Roadmap

**Done**: backup/restore, Gantt, dependency chains, trash, search & tags, recurrence, goals, notifications, statistics, bulk actions, shortcuts, .ics, accessibility, and more (see [CHANGELOG.md](CHANGELOG.md) and the archived [version history](docs/en/CHANGELOG-history.md)).

**Future ideas (P3)**: optional cloud sync (object storage / WebDAV, staying local-first), PWA offline caching, password-protected export files, time-of-day granularity, dark mode.

**Explicitly not planned**: real-time collaborative editing (CRDT/OT) and a self-hosted backend with accounts — both conflict with the "single file, zero dependency" positioning; JSON import/merge already serves ~10-person teams.

---

## 📄 License

Released under the [MIT License](../LICENSE).
