#!/usr/bin/env node
// Release tooling for the Tools monorepo.
//
//   node scripts/release.mjs check
//   node scripts/release.mjs verify <tool>@v<semver>
//   node scripts/release.mjs notes  <tool>@v<semver>
//   node scripts/release.mjs <tool> <major|minor|patch|premajor|preminor|prepatch|prerelease|X.Y.Z[-pre]> [--push] [--dry-run]
//
// Zero dependencies, Node.js 18+.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TOOL_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/;
const TAG_RE = /^([a-z0-9]+(?:-[a-z0-9]+)*)@v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;
const IGNORED_DIRS = new Set(['tmp', 'node_modules', 'scripts', 'docs', 'dist', 'build', 'coverage']);

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function parseSemver(version) {
  const match = SEMVER_RE.exec(version);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  for (const key of ['major', 'minor', 'patch']) {
    if (pa[key] !== pb[key]) return pa[key] - pb[key];
  }
  if (pa.prerelease.length === 0 && pb.prerelease.length === 0) return 0;
  if (pa.prerelease.length === 0) return 1;
  if (pb.prerelease.length === 0) return -1;
  const len = Math.max(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < len; i += 1) {
    const x = pa.prerelease[i];
    const y = pb.prerelease[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const nx = /^\d+$/.test(x);
    const ny = /^\d+$/.test(y);
    if (nx && ny) {
      if (Number(x) !== Number(y)) return Number(x) - Number(y);
    } else if (nx !== ny) {
      return nx ? -1 : 1;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

function readVersion(tool) {
  const file = join(ROOT, tool, 'VERSION');
  if (!existsSync(file)) fail(`missing ${tool}/VERSION`);
  const version = readFileSync(file, 'utf8').trim();
  if (!parseSemver(version)) fail(`${tool}/VERSION is not a semver version: "${version}"`);
  return version;
}

function listTools() {
  return readdirSync(ROOT)
    .filter((name) => {
      if (name.startsWith('.') || IGNORED_DIRS.has(name)) return false;
      const full = join(ROOT, name);
      return statSync(full).isDirectory() && existsSync(join(full, 'VERSION'));
    })
    .sort();
}

function bumpVersion(current, bump) {
  const cur = parseSemver(current);
  const bumpPrerelease = (core, pre) => {
    const parts = [...pre];
    if (parts.length === 0) return `${core}-0`;
    let i = parts.length - 1;
    while (i >= 0 && !/^\d+$/.test(parts[i])) i -= 1;
    if (i >= 0) {
      parts[i] = String(Number(parts[i]) + 1);
      return `${core}-${parts.slice(0, i + 1).join('.')}`;
    }
    return `${core}-${parts.join('.')}.0`;
  };

  switch (bump) {
    case 'major':
      return `${cur.major + 1}.0.0`;
    case 'minor':
      return `${cur.major}.${cur.minor + 1}.0`;
    case 'patch':
      return `${cur.major}.${cur.minor}.${cur.patch + 1}`;
    case 'premajor':
      return `${cur.major + 1}.0.0-0`;
    case 'preminor':
      return `${cur.major}.${cur.minor + 1}.0-0`;
    case 'prepatch':
      return `${cur.major}.${cur.minor}.${cur.patch + 1}-0`;
    case 'prerelease': {
      const core = `${cur.major}.${cur.minor}.${cur.patch}`;
      if (cur.prerelease.length === 0) return `${cur.major}.${cur.minor}.${cur.patch + 1}-0`;
      return bumpPrerelease(core, cur.prerelease);
    }
    default:
      if (parseSemver(bump)) return bump;
      return fail(`unknown version bump "${bump}" (use major|minor|patch|prerelease|X.Y.Z[-pre])`);
  }
}

function parseTag(tag) {
  const match = TAG_RE.exec(tag);
  if (!match) fail(`tag "${tag}" is not in <tool>@v<semver> form`);
  return { tool: match[1], version: match[2] };
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasToken(haystack, token) {
  const re = new RegExp(`(^|[^0-9A-Za-z.])${escapeRegExp(token)}(?![0-9A-Za-z.])`);
  return re.test(haystack);
}

// Reads the section for `version` from <tool>/CHANGELOG.md.
// Heading styles supported: "## v72 · ...", "## v2.52 ...", "## [2.1.0] - ...", "## 2.1.0".
function changelogSection(tool, version) {
  const file = join(ROOT, tool, 'CHANGELOG.md');
  if (!existsSync(file)) return null;
  const parsed = parseSemver(version);
  const tokens = [`v${version}`, version];
  if (parsed.prerelease.length === 0) {
    if (parsed.patch === 0) tokens.push(`v${parsed.major}.${parsed.minor}`);
    if (parsed.minor === 0 && parsed.patch === 0) tokens.push(`v${parsed.major}`);
  }
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  const headings = [];
  lines.forEach((line, index) => {
    if (/^##\s+/.test(line)) headings.push({ index, text: line });
  });
  for (const token of tokens) {
    const hit = headings.find((h) => hasToken(h.text, token));
    if (!hit) continue;
    const next = headings.find((h) => h.index > hit.index);
    const body = lines
      .slice(hit.index + 1, next ? next.index : lines.length)
      .join('\n')
      .replace(/\n-{3,}\s*$/g, '')
      .trim();
    return { heading: hit.text.replace(/^##\s+/, ''), body };
  }
  return null;
}

function previousTag(tool, version) {
  const tags = git(['tag', '-l', `${tool}@v*`])
    .split(/\r?\n/)
    .filter(Boolean)
    .map((tag) => ({ tag, version: tag.slice(`${tool}@v`.length) }))
    .filter((item) => parseSemver(item.version) && compareSemver(item.version, version) < 0)
    .sort((a, b) => compareSemver(b.version, a.version));
  return tags.length > 0 ? tags[0].tag : null;
}

function commitNotes(tool, version, tag) {
  const prev = previousTag(tool, version);
  const range = prev ? `${prev}..${tag}` : tag;
  let log = '';
  try {
    log = git(['log', '--no-merges', '--pretty=format:- %s (%h)', range, '--', `${tool}/`]);
  } catch {
    log = '';
  }
  return log
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^- chore\(release\):/.test(line))
    .join('\n');
}

function buildNotes(tool, version, tag) {
  const section = changelogSection(tool, version);
  if (section && section.body) {
    return `## ${section.heading}\n\n${section.body}`;
  }
  const commits = commitNotes(tool, version, tag);
  return commits || `- ${tool} v${version}`;
}

function cmdCheck() {
  const tools = listTools();
  const errors = [];
  if (tools.length === 0) errors.push('no tool directories with a VERSION file found');
  const rootReadme = existsSync(join(ROOT, 'README.md')) ? readFileSync(join(ROOT, 'README.md'), 'utf8') : '';
  const rootReadmeZh = existsSync(join(ROOT, 'README.zh-CN.md')) ? readFileSync(join(ROOT, 'README.zh-CN.md'), 'utf8') : '';
  if (!rootReadme) errors.push('missing root README.md');
  if (!rootReadmeZh) errors.push('missing root README.zh-CN.md');

  const rows = [];
  for (const tool of tools) {
    const dir = join(ROOT, tool);
    if (!TOOL_RE.test(tool)) errors.push(`${tool}: directory name must be kebab-case`);
    const version = readVersion(tool);
    for (const doc of ['README.md', 'README.zh-CN.md', 'CHANGELOG.md', 'CHANGELOG.zh-CN.md']) {
      if (!existsSync(join(dir, doc))) errors.push(`${tool}: missing ${doc}`);
    }
    const srcDir = join(dir, 'src');
    if (!existsSync(srcDir) || !statSync(srcDir).isDirectory()) errors.push(`${tool}: missing src/ directory`);
    const testsDir = join(dir, 'tests');
    const testFiles = existsSync(testsDir)
      ? readdirSync(testsDir).filter((name) => name.endsWith('.test.mjs'))
      : [];
    if (testFiles.length === 0) errors.push(`${tool}: missing tests/*.test.mjs`);
    const entry = [`src/${tool}.html`, `dist/${tool}.html`].find((rel) => existsSync(join(dir, rel)));
    if (!entry) errors.push(`${tool}: missing entry file (expected src/${tool}.html or dist/${tool}.html)`);
    const buildScript = join(dir, 'scripts', 'build.mjs');
    if (existsSync(buildScript)) {
      const fragments = existsSync(srcDir) ? readdirSync(srcDir) : [];
      if (fragments.length === 0) errors.push(`${tool}: scripts/build.mjs exists but src/ has no source fragments`);
      if (!existsSync(join(dir, 'dist', `${tool}.html`))) {
        errors.push(`${tool}: scripts/build.mjs exists but dist/${tool}.html is missing`);
      }
    }
    if (!rootReadme.includes(`\`${tool}/\``)) errors.push(`${tool}: not listed in root README.md tools table`);
    if (!rootReadmeZh.includes(`\`${tool}/\``)) errors.push(`${tool}: not listed in root README.zh-CN.md tools table`);
    rows.push(`  ${tool.padEnd(20)} ${version.padEnd(10)} ${(entry || '-').padEnd(32)} ${testFiles.length} test file(s)`);
  }

  if (errors.length > 0) {
    for (const error of errors) console.error(`error: ${error}`);
    process.exit(1);
  }
  console.log('Repository check passed:');
  console.log(`  ${'tool'.padEnd(20)} ${'version'.padEnd(10)} ${'entry'.padEnd(32)} tests`);
  for (const row of rows) console.log(row);
}

function cmdVerify(tag) {
  if (!tag) fail('usage: release.mjs verify <tool>@v<semver>');
  const { tool, version } = parseTag(tag);
  if (!existsSync(join(ROOT, tool))) fail(`tag "${tag}" points to unknown tool directory "${tool}"`);
  const current = readVersion(tool);
  if (current !== version) {
    fail(`tag "${tag}" says ${version}, but ${tool}/VERSION says ${current}`);
  }
  console.log(`ok: ${tag} matches ${tool}/VERSION (${current})`);
}

function cmdNotes(tag) {
  if (!tag) fail('usage: release.mjs notes <tool>@v<semver>');
  const { tool, version } = parseTag(tag);
  process.stdout.write(`${buildNotes(tool, version, tag)}\n`);
}

function cmdRelease(tool, bump, flags) {
  if (!tool || !bump) fail('usage: release.mjs <tool> <bump> [--push] [--dry-run]');
  if (!TOOL_RE.test(tool)) fail(`"${tool}" is not a valid tool id`);
  if (!existsSync(join(ROOT, tool, 'VERSION'))) fail(`unknown tool "${tool}" (no ${tool}/VERSION)`);

  const status = git(['status', '--porcelain']);
  if (status) fail('working tree is not clean; commit or stash your changes first');

  const current = readVersion(tool);
  const next = bumpVersion(current, bump);
  const tag = `${tool}@v${next}`;
  if (git(['tag', '-l', tag])) fail(`tag "${tag}" already exists`);

  const notes = buildNotes(tool, next, tag);
  const hasChangelog = Boolean(changelogSection(tool, next));

  if (flags.dryRun) {
    console.log(`[dry-run] ${tool}: ${current} -> ${next}`);
    console.log(`[dry-run] would write ${tool}/VERSION`);
    console.log(`[dry-run] would commit "chore(release): ${tool} v${next}"`);
    console.log(`[dry-run] would create annotated tag ${tag}`);
    console.log(`[dry-run] release notes ${hasChangelog ? 'from CHANGELOG.md' : 'from commits touching ' + tool + '/'}`);
    return;
  }

  writeFileSync(join(ROOT, tool, 'VERSION'), `${next}\n`, 'utf8');
  git(['add', `${tool}/VERSION`]);
  git(['commit', '-m', `chore(release): ${tool} v${next}`]);
  git(['tag', '-a', tag, '-m', `${tool} v${next}\n\n${notes}`]);

  if (!hasChangelog) {
    console.warn(`warning: ${tool}/CHANGELOG.md has no section for v${next}; release notes will list commits instead`);
  }
  console.log(`released ${tag} (${current} -> ${next})`);

  if (flags.push) {
    git(['push', 'origin', 'HEAD']);
    git(['push', 'origin', tag]);
    console.log(`pushed ${tag} to origin`);
  } else {
    console.log('next: git push origin HEAD && git push origin ' + tag);
  }
}

function main(argv) {
  const [command, ...rest] = argv;
  const flags = {
    push: rest.includes('--push'),
    dryRun: rest.includes('--dry-run'),
  };
  const positional = rest.filter((arg) => !arg.startsWith('--'));

  if (!command || command === '--help' || command === '-h') {
    console.log(`Usage:
  node scripts/release.mjs check
  node scripts/release.mjs verify <tool>@v<semver>
  node scripts/release.mjs notes  <tool>@v<semver>
  node scripts/release.mjs <tool> <bump> [--push] [--dry-run]`);
  } else if (command === 'check') {
    cmdCheck();
  } else if (command === 'verify') {
    cmdVerify(positional[0]);
  } else if (command === 'notes') {
    cmdNotes(positional[0]);
  } else {
    cmdRelease(command, positional[0], flags);
  }
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) main(process.argv.slice(2));

export { parseSemver, compareSemver, bumpVersion, hasToken, parseTag, changelogSection, buildNotes, cmdCheck, main };
