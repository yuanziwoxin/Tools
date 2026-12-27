import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MANIFEST } from '../scripts/build.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist', 'json-toolkit.html');
const html = readFileSync(DIST, 'utf8');

test('build script reproduces the committed artifact', () => {
  const output = execFileSync(process.execPath, ['scripts/build.mjs', '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.match(output, /ok: dist\/json-toolkit\.html matches/);
});

test('every MANIFEST fragment exists under src/', () => {
  assert.ok(MANIFEST.length > 0);
  for (const file of MANIFEST) {
    assert.ok(existsSync(join(ROOT, 'src', file)), `missing source fragment src/${file}`);
  }
});

test('artifact is a substantial single-file app', () => {
  assert.ok(existsSync(DIST), 'dist/json-toolkit.html should exist');
  assert.ok(statSync(DIST).size > 150 * 1024, 'expected dist/json-toolkit.html to be larger than 150 KB');
  assert.match(html, /^<!DOCTYPE html>/i);
  assert.match(html, /<title>[^<]+<\/title>/);
  assert.match(html, /<\/html>\s*$/);
});

test('artifact is self-contained and offline', () => {
  assert.doesNotMatch(html, /<script[^>]+\bsrc=["']https?:/i);
  assert.doesNotMatch(html, /<link[^>]+\bhref=["']https?:/i);
  assert.doesNotMatch(html, /@import\s+(?:url\()?["']?https?:/i);
  assert.match(html, /JSON/);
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

test('changelog is a single complete 0.1.0 record', () => {
  for (const file of ['CHANGELOG.md', 'CHANGELOG.zh-CN.md']) {
    const text = readFileSync(join(ROOT, file), 'utf8');
    const headings = text.split(/\r?\n/).filter((line) => /^##\s+/.test(line));
    assert.equal(headings.length, 1, `${file} should hold exactly one version section`);
    assert.match(headings[0], /0\.1\.0/, `${file} should document 0.1.0`);
    assert.doesNotMatch(text, /^## v\d+/m, `${file} should not keep legacy round headings`);
  }
});
