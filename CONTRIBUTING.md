# Contributing to Tools

Thanks for taking the time to improve this project. This document explains how to propose changes, report issues and get a pull request merged.

## Ways to contribute

- Report bugs with the [bug report template](https://github.com/yuanziwoxin/Tools/issues/new?template=bug_report.yml).
- Suggest features with the [feature request template](https://github.com/yuanziwoxin/Tools/issues/new?template=feature_request.yml).
- Improve documentation, translations, examples or the release tooling.
- Fix bugs or implement features through a pull request.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). For security vulnerabilities, do **not** open a public issue — follow [SECURITY.md](SECURITY.md).

## Development setup

- **Tools:** zero runtime dependencies. Single-file tools live in `src/<tool>.html`; `schedule-manager` keeps source fragments under `src/` and builds `dist/schedule-manager.html` with `node scripts/build.mjs`.
- **Repository tooling and tests:** Node.js 18+ (Node.js 22 recommended). No `npm install` is required.

```bash
git clone https://github.com/yuanziwoxin/Tools.git
cd Tools
node scripts/release.mjs check                            # validate repository layout and manifests
node --test tests/*.test.mjs */tests/*.test.mjs           # run repository and tool tests
```

## Repository layout

| Path | Purpose |
| --- | --- |
| `<tool>/` | One complete project: `src/` (source), `tests/` (Node.js tests), `docs/` and/or `assets/` where applicable, `VERSION`, bilingual `README` and `CHANGELOG` |
| `<tool>/src/` | Source code. Single-file tools keep `src/<tool>.html`; `schedule-manager` keeps split fragments plus `scripts/build.mjs` and a committed `dist/schedule-manager.html` |
| `<tool>/tests/` | Tool-level tests (`*.test.mjs`), run by CI |
| `scripts/release.mjs` | Repository tooling: `check`, `verify`, `notes`, release |
| `tests/` | Unit tests for the repository tooling |
| `docs/en/`, `docs/zh-CN/` | Bilingual documentation |
| `.github/` | CI / release workflows, issue and PR templates |
| `tmp/` | Local scratch area (git-ignored) |

## Branching and commits

- Branch from `main` and use a descriptive name:
  - `feat/<tool>/<topic>` for new features
  - `fix/<tool>/<topic>` for bug fixes
  - `docs/<topic>` or `chore/<topic>` for documentation and repository maintenance
- Use [Conventional Commits](https://www.conventionalcommits.org/) with the tool directory name as scope:

```text
feat(mind-map): support ...
fix(schedule-manager): ...
docs(json-toolkit): clarify ...
chore(repo): update workflows
```

- Keep one logical change per commit. Do not commit files from `tmp/`, editor settings or build output.
- Do not bump `VERSION` or create tags in a pull request — releases are cut by the maintainer with `scripts/release.mjs` (see [the releasing guide](docs/en/RELEASING.md)).

## Pull requests

Before opening a pull request, make sure:

- [ ] `node scripts/release.mjs check` passes.
- [ ] `node --test tests/*.test.mjs */tests/*.test.mjs` passes.
- [ ] The tool's HTML file opens without console errors and existing behaviour is preserved.
- [ ] User-facing docs are updated in both English and Chinese (`README.md` / `README.zh-CN.md`, and `CHANGELOG.md` / `CHANGELOG.zh-CN.md` for notable changes).
- [ ] The pull request description explains **what** changed, **why**, and **how it was verified**.

Small, focused pull requests are reviewed faster. Screenshots are welcome for UI changes.

## Code style

- Match the existing style of the file you are editing; do not reformat unrelated code.
- Keep each tool self-contained and offline: no CDN, no remote fonts, no telemetry.
- Prefer clear naming over comments; use comments only where the intent is not obvious.
- Repository scripts are zero-dependency Node.js ES modules (`.mjs`).

## Review process

A maintainer reviews every pull request. Reviewers may ask for changes, tests or documentation updates. Once approved and CI is green, the maintainer merges the pull request and deletes the topic branch.
