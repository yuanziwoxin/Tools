# Releasing and Versioning Guide

This repository uses a **single repository with per-tool versions**: all tools share one Git repository and one `main` branch, while each tool owns its version number, tag namespace and GitHub Release. This guide covers both repository-level and tool-level workflows.

Other languages: [简体中文](../zh-CN/RELEASING.md)

## 1. Core rules

| Rule | Description |
| --- | --- |
| Version ownership | Each tool's version is stored in `<tool>/VERSION`, the single source of truth. The repository itself has no global version number. |
| Tag format | `<tool-directory>@v<semver>`, e.g. `mind-map@v1.0.0`, `schedule-manager@v0.2.0`, `mind-map@v1.1.0-beta.1` |
| Tag type | Always annotated tags (`git tag -a`), created by `scripts/release.mjs` |
| Directory boundary | A tool's code, docs and version file live inside its own directory. The repository root only holds shared configuration, scripts and indexes. |
| Commit convention | Conventional Commits with the tool id as scope: `feat(mind-map): ...`, `fix(schedule-manager): ...`, `chore(repo): ...` |
| Scratch files | Undecided, machine-specific or reference files go to the root `tmp/` directory, which is git-ignored and never committed |
| Release action | Pushing `main` and a tag makes the `Release` workflow verify the tag and create the GitHub Release |

## 2. Day-to-day development (repository level)

### 2.1 Start a change

```bash
git switch main
git pull --ff-only origin main
git switch -c feat/mind-map/<short-topic>    # or fix/<tool>/<topic>, docs/<topic>
```

Branch naming: `feat/<tool>/<topic>`, `fix/<tool>/<topic>`, `docs/<topic>`, `chore/<topic>`. Delete the branch after merging.

### 2.2 Commit

```bash
git add mind-map/                            # stage only the files of this change
git commit -m "feat(mind-map): support ..."
```

- One logical change per commit; split cross-tool changes into one commit per tool, or use `chore(repo): ...`.
- Never commit `tmp/`, `node_modules/`, personal configuration or build caches.
- **Rebuild after editing source:** every tool is assembled from `src/` fragments. After changing anything under `<tool>/src/`, run `node scripts/build.mjs` inside the tool directory and commit the regenerated `dist/<tool>.html` in the same commit. CI fails when `dist/` is out of date (`node scripts/build.mjs --check`).
- Run `node scripts/release.mjs check` before pushing to confirm layout, `VERSION` files and the README index are consistent.

### 2.3 Merge

Push the branch and open a pull request. The `CI` workflow runs `node scripts/release.mjs check` and the unit tests. After merging into `main`, delete the topic branch. `main` must always be releasable.

## 3. Releasing a single tool (tool level)

Example: release `schedule-manager` 0.2.0 from 0.1.0.

### 3.1 Prepare the changelog (recommended)

Each tool keeps `CHANGELOG.md` (English) and `CHANGELOG.zh-CN.md` (Chinese) in Keep a Changelog format. Add the new version section at the top and commit it first:

```bash
# edit schedule-manager/CHANGELOG.md and CHANGELOG.zh-CN.md
git add schedule-manager/CHANGELOG.md schedule-manager/CHANGELOG.zh-CN.md
git commit -m "docs(schedule-manager): add v0.2.0 changelog"
```

Heading matching: for `0.2.0` the release notes lookup tries `v0.2.0`, `0.2.0`, `v0.2` (only when patch is 0) and `v0` (only when minor and patch are 0). If no section matches, release notes fall back to the commit list touching that tool since its previous tag.

### 3.2 Dry run

```bash
node scripts/release.mjs schedule-manager minor --dry-run
# or an explicit version / pre-release version
node scripts/release.mjs schedule-manager 0.2.0 --dry-run
node scripts/release.mjs mind-map 1.1.0-beta.1 --dry-run
```

### 3.3 Release

```bash
node scripts/release.mjs schedule-manager minor
```

The script checks that the working tree is clean, computes the next version, rewrites `<tool>/VERSION`, commits `chore(release): schedule-manager v0.2.0` and creates the annotated tag `schedule-manager@v0.2.0`.

### 3.4 Push and trigger the Release workflow

```bash
git push origin main
git push origin schedule-manager@v0.2.0
```

Pushing the tag triggers `.github/workflows/release.yml`, which parses the tag, verifies it against `<tool>/VERSION`, builds release notes from the changelog (or commits) and creates the GitHub Release. Versions containing `-` (e.g. `1.1.0-beta.1`) are published as pre-releases.

To do commit, tag and push in one step: `node scripts/release.mjs schedule-manager minor --push`.

### 3.5 Version rules

- All tools follow Semantic Versioning `MAJOR.MINOR.PATCH`. The script accepts `major`, `minor`, `patch`, `premajor`, `preminor`, `prepatch`, `prerelease`, or an explicit `X.Y.Z` / `X.Y.Z-beta.1`.
- `mind-map` starts at `1.0.0` (its earlier `v1`–`v72` round numbers are archived in `mind-map/docs/en/CHANGELOG-history.md` and `mind-map/docs/zh-CN/CHANGELOG-history.md`).
- `json-toolkit` and `schedule-manager` start at `0.1.0`; while a tool is on `0.x`, breaking changes bump the minor version. `schedule-manager`'s earlier `v1.0`–`v2.52` rounds are archived in `schedule-manager/docs/*/CHANGELOG-history.md`.
- `CHANGELOG.md` only holds Semantic Versioning sections. Pre-versioning iteration history, when it exists, is archived under `<tool>/docs/<lang>/CHANGELOG-history.md` and linked from the top of the changelog; release notes matching only ever reads the main `CHANGELOG.md`.
- Pre-release versions only publish GitHub pre-releases and never replace a stable release.

## 4. Maintaining an old version (maintenance branch)

Only create a maintenance branch when an older line still needs fixes:

```bash
git switch -c release/schedule-manager/0.1 schedule-manager@v0.1.0
# fix and commit: fix(schedule-manager): ...
node scripts/release.mjs schedule-manager patch      # 0.1.1
git push origin release/schedule-manager/0.1
git push origin schedule-manager@v0.1.1
```

Bring fixes back to `main` with `git cherry-pick <sha>`; do not merge the whole maintenance branch.

## 5. Undo or correct a release

**Not pushed yet (local only):**

```bash
git tag -d schedule-manager@v0.2.0
git reset --hard HEAD~1        # discard the release commit; make sure nothing else is in the working tree
```

**Pushed, but the release must be withdrawn:**

```bash
gh release delete schedule-manager@v0.2.0 --yes
git push origin :refs/tags/schedule-manager@v0.2.0
git tag -d schedule-manager@v0.2.0
git revert <release-commit-sha>   # or reset + force-with-lease (use with care)
git push origin main
```

**A published version has a bug:** do not delete the tag; release a new `patch` version instead.

## 6. Repository-wide version control quick reference

```bash
# List all versions of one tool (newest first)
git tag -l 'mind-map@v*' --sort=-v:refname

# History of one tool only
git log --oneline -- mind-map/
git log --oneline -- mind-map/src/          # source fragments only (dist/ is generated)

# Diff one tool between two versions
git diff mind-map@v1.0.0 mind-map@v1.1.0 -- mind-map/

# List every tool baseline
git tag -l --sort=refname

# Export one tool at one version (only that directory)
git archive --format=zip --prefix=mind-map/ -o mind-map-v1.0.0.zip mind-map@v1.0.0 mind-map/

# Restore one tool in the working tree to a tagged version (overwrites the directory)
git restore --source=mind-map@v1.0.0 -- mind-map/
```

Download links on GitHub:

- Release page: `https://github.com/yuanziwoxin/Tools/releases/tag/mind-map%40v1.0.0`
- Source archive: `https://github.com/yuanziwoxin/Tools/archive/refs/tags/mind-map@v1.0.0.zip`

## 7. Adding a new tool

1. Create a kebab-case directory, e.g. `new-tool/`.
2. Follow the standard tool layout: `src/` with numbered fragments (`00-head.html`, `10-*.js`, …, `99-tail.html`), `scripts/build.mjs` (concatenates the `MANIFEST` into `dist/new-tool.html`), the committed `dist/new-tool.html` artifact, `tests/` (at least one `*.test.mjs` runnable with `node --test`, including a `build --check` test), `README.md` (English), `README.zh-CN.md` (Chinese), `CHANGELOG.md`, `CHANGELOG.zh-CN.md` and `VERSION` (start at `0.1.0`). The changelog starts with the first SemVer section; any pre-versioning iteration history goes to `docs/<lang>/CHANGELOG-history.md`. Add `docs/`, `assets/` or `examples/` when the tool needs them. A minimal tool that truly fits in one small HTML file may still keep a single `src/new-tool.html`; `scripts/release.mjs check` accepts either `src/<tool>.html` or `dist/<tool>.html` as the entry.
3. Add a row to the tools table in the root `README.md` and `README.zh-CN.md` (directory written as `` `new-tool/` ``).
4. Run `node scripts/release.mjs check` and `node --test tests/*.test.mjs */tests/*.test.mjs`, and make sure both pass.
5. Commit and create the baseline tag:

```bash
git add new-tool README.md README.zh-CN.md
git commit -m "feat(new-tool): import baseline"
git tag -a new-tool@v0.1.0 -m "new-tool v0.1.0"
git push origin main
git push origin new-tool@v0.1.0
```

## 8. First-time GitHub Actions checklist

- Repository Settings → Actions → General: Actions must be enabled, and Workflow permissions must allow `GITHUB_TOKEN` to write (the workflow declares `permissions: contents: write`).
- After pushing the first tool tag, confirm the `Release` workflow succeeds and the release appears on the Releases page.
- Optional: add a tag protection rule for `*@v*` under Settings → Tags.

## 9. FAQ

| Symptom | Cause and fix |
| --- | --- |
| `Release` workflow fails with a tag / VERSION mismatch | The release was not cut with `scripts/release.mjs`, or `VERSION` was edited afterwards. Re-run the script, or delete and recreate the tag. |
| Script reports `working tree is not clean` | Commit or stash pending changes before releasing. |
| Release notes only list commits | The tool's `CHANGELOG.md` has no heading matching the new version. Add the section and re-release. |
| A reference repository ended up in the main tree | Move it to `tmp/`; `tmp/` is ignored and never committed. |
| Need to keep a draft | Put it in `tmp/` or on a branch that will not be merged; never release from a dirty working tree. |
