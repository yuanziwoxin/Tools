import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildNotes,
  bumpVersion,
  compareSemver,
  hasToken,
  parseSemver,
  parseTag,
} from '../scripts/release.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('parseSemver parses stable and pre-release versions', () => {
  assert.deepEqual(parseSemver('1.2.3'), { major: 1, minor: 2, patch: 3, prerelease: [] });
  assert.deepEqual(parseSemver('1.0.0-beta.1'), { major: 1, minor: 0, patch: 0, prerelease: ['beta', '1'] });
  assert.equal(parseSemver('1.2'), null);
  assert.equal(parseSemver('v1.2.3'), null);
});

test('compareSemver orders versions correctly', () => {
  assert.ok(compareSemver('1.0.0', '1.0.1') < 0);
  assert.ok(compareSemver('1.0.0', '1.1.0') < 0);
  assert.ok(compareSemver('1.0.0-beta.1', '1.0.0') < 0);
  assert.ok(compareSemver('1.0.0-beta.1', '1.0.0-beta.2') < 0);
  assert.equal(compareSemver('1.0.0', '1.0.0'), 0);
});

test('bumpVersion supports semantic version bumps', () => {
  assert.equal(bumpVersion('1.0.0', 'major'), '2.0.0');
  assert.equal(bumpVersion('1.0.0', 'minor'), '1.1.0');
  assert.equal(bumpVersion('1.0.0', 'patch'), '1.0.1');
  assert.equal(bumpVersion('1.0.0', 'preminor'), '1.1.0-0');
  assert.equal(bumpVersion('1.0.0', 'prerelease'), '1.0.1-0');
  assert.equal(bumpVersion('1.0.0-beta.1', 'prerelease'), '1.0.0-beta.2');
});

test('bumpVersion accepts an explicit version', () => {
  assert.equal(bumpVersion('1.0.0', '2.0.0'), '2.0.0');
  assert.equal(bumpVersion('1.0.0', '1.1.0-beta.1'), '1.1.0-beta.1');
});

test('hasToken matches version tokens only on boundaries', () => {
  assert.equal(hasToken('## [1.0.0] - 2026-12-27', '1.0.0'), true);
  assert.equal(hasToken('## [1.0.0] - 2026-12-27', '1.0'), false);
  assert.equal(hasToken('## v72 · 2026-12-06', 'v72'), true);
  assert.equal(hasToken('## v720 · 2026-12-06', 'v72'), false);
  assert.equal(hasToken('## [0.1.0] - 2026-12-27', '0.1.0'), true);
});

test('parseTag accepts <tool>@v<semver>', () => {
  assert.deepEqual(parseTag('mind-map@v1.0.0'), { tool: 'mind-map', version: '1.0.0' });
  assert.deepEqual(parseTag('schedule-manager@v0.1.0'), { tool: 'schedule-manager', version: '0.1.0' });
  assert.deepEqual(parseTag('mind-map@v1.1.0-beta.1'), { tool: 'mind-map', version: '1.1.0-beta.1' });
});

test('repository layout check passes', () => {
  const output = execFileSync(process.execPath, ['scripts/release.mjs', 'check'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.match(output, /Repository check passed/);
});

test('every tool version has a matching changelog section', () => {
  const tools = readdirSync(ROOT).filter((name) => {
    const full = join(ROOT, name);
    return !name.startsWith('.') && statSync(full).isDirectory() && existsSync(join(full, 'VERSION'));
  });
  assert.ok(tools.length > 0, 'expected at least one tool');
  for (const tool of tools) {
    const version = readFileSync(join(ROOT, tool, 'VERSION'), 'utf8').trim();
    const notes = buildNotes(tool, version, `${tool}@v${version}`);
    assert.ok(notes.startsWith('## '), `${tool}@v${version} should resolve to a CHANGELOG section`);
    assert.ok(notes.includes(version), `${tool}@v${version} notes should mention the version`);
  }
});

test('README image references resolve to committed files', () => {
  const readmes = [join(ROOT, 'README.md'), join(ROOT, 'README.zh-CN.md')];
  const tools = readdirSync(ROOT).filter((name) => {
    const full = join(ROOT, name);
    return !name.startsWith('.') && statSync(full).isDirectory() && existsSync(join(full, 'VERSION'));
  });
  for (const tool of tools) {
    readmes.push(join(ROOT, tool, 'README.md'), join(ROOT, tool, 'README.zh-CN.md'));
  }
  let checked = 0;
  for (const file of readmes) {
    const text = readFileSync(file, 'utf8');
    const refs = [
      ...text.matchAll(/<img[^>]+src="([^"]+)"/g),
      ...text.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g),
    ].map((m) => m[1]);
    for (const ref of refs) {
      if (/^(https?:|data:)/.test(ref)) continue;
      const target = resolve(dirname(file), ref);
      assert.ok(existsSync(target), `${file} references missing image ${ref}`);
      const minBytes = ref.endsWith('.svg') ? 1000 : 10000;
      assert.ok(statSync(target).size > minBytes, `${file} image ${ref} looks empty`);
      checked++;
    }
  }
  assert.ok(checked >= 10, `expected the READMEs to embed local screenshots (found ${checked})`);
});

test('every tool ships a build script, source fragments and a committed artifact', () => {
  const tools = readdirSync(ROOT).filter((name) => {
    const full = join(ROOT, name);
    return !name.startsWith('.') && statSync(full).isDirectory() && existsSync(join(full, 'VERSION'));
  });
  assert.ok(tools.length > 0, 'expected at least one tool');
  for (const tool of tools) {
    assert.ok(existsSync(join(ROOT, tool, 'scripts', 'build.mjs')), `${tool}/scripts/build.mjs should exist`);
    assert.ok(existsSync(join(ROOT, tool, 'dist', `${tool}.html`)), `${tool}/dist/${tool}.html should be committed`);
    const fragments = readdirSync(join(ROOT, tool, 'src'));
    assert.ok(fragments.length > 1, `${tool}/src should hold numbered source fragments`);
    assert.ok(fragments.includes('00-head.html'), `${tool}/src should start with 00-head.html`);
    assert.ok(fragments.includes('99-tail.html'), `${tool}/src should end with 99-tail.html`);
  }
});
