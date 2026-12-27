import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MANIFEST } from '../scripts/build.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist', 'mind-map.html');
const html = readFileSync(DIST, 'utf8');

test('build script reproduces the committed artifact', () => {
  const output = execFileSync(process.execPath, ['scripts/build.mjs', '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.match(output, /ok: dist\/mind-map\.html matches/);
});

test('every MANIFEST fragment exists under src/', () => {
  assert.ok(MANIFEST.length > 0);
  for (const file of MANIFEST) {
    assert.ok(existsSync(join(ROOT, 'src', file)), `missing source fragment src/${file}`);
  }
});

test('artifact is a substantial single-file app', () => {
  assert.ok(existsSync(DIST), 'dist/mind-map.html should exist');
  assert.ok(statSync(DIST).size > 500 * 1024, 'expected dist/mind-map.html to be larger than 500 KB');
  assert.match(html, /^<!DOCTYPE html>/i);
  assert.match(html, /<title>[^<]+<\/title>/);
  assert.match(html, /<\/html>\s*$/);
});

test('artifact is self-contained and offline', () => {
  assert.doesNotMatch(html, /<script[^>]+\bsrc=["']https?:/i);
  assert.doesNotMatch(html, /<link[^>]+\bhref=["']https?:/i);
  assert.doesNotMatch(html, /@import\s+(?:url\()?["']?https?:/i);
  assert.match(html, /XMind/);
  assert.match(html, /localStorage/);
});

test('VERSION matches the newest CHANGELOG entry', () => {
  const version = readFileSync(join(ROOT, 'VERSION'), 'utf8').trim();
  const changelog = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8');
  const firstHeading = changelog.split(/\r?\n/).find((line) => /^##\s+/.test(line));
  assert.ok(firstHeading, 'CHANGELOG.md should contain a version heading');
  assert.ok(firstHeading.includes(version), `top changelog heading "${firstHeading}" should mention ${version}`);
});

test('bilingual README files link to each other', () => {
  const en = readFileSync(join(ROOT, 'README.md'), 'utf8');
  const zh = readFileSync(join(ROOT, 'README.zh-CN.md'), 'utf8');
  assert.ok(en.includes('README.zh-CN.md'));
  assert.ok(zh.includes('(README.md)'));
});

test('documentation is organised in English and Chinese folders', () => {
  assert.ok(existsSync(join(ROOT, 'docs', 'en', 'USAGE.md')));
  assert.ok(existsSync(join(ROOT, 'docs', 'zh-CN', 'USAGE.md')));
  assert.ok(existsSync(join(ROOT, 'docs', 'en', 'feature-map.svg')));
  assert.ok(existsSync(join(ROOT, 'docs', 'zh-CN', 'feature-map.svg')));
});

test('pre-1.0.0 iteration history is archived under docs/', () => {
  const en = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8');
  const zh = readFileSync(join(ROOT, 'CHANGELOG.zh-CN.md'), 'utf8');
  const cases = [
    ['en', en, 'docs/en/CHANGELOG-history.md'],
    ['zh-CN', zh, 'docs/zh-CN/CHANGELOG-history.md'],
  ];
  for (const [lang, changelog, link] of cases) {
    const file = join(ROOT, 'docs', lang, 'CHANGELOG-history.md');
    assert.ok(existsSync(file), `docs/${lang}/CHANGELOG-history.md should exist`);
    const history = readFileSync(file, 'utf8');
    assert.match(history, /^## v72\b/m, 'archived history should start with round v72');
    assert.match(history, /^## v1\b/m, 'archived history should end with round v1');
    assert.ok(changelog.includes(link), `CHANGELOG should link to ${link}`);
    assert.doesNotMatch(changelog, /^## v\d+/m, 'main changelog should only contain SemVer sections');
  }
});
