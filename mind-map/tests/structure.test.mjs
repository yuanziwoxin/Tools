import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENTRY = join(ROOT, 'src', 'mind-map.html');
const html = readFileSync(ENTRY, 'utf8');

test('entry file is a substantial single-file app', () => {
  assert.ok(existsSync(ENTRY), 'src/mind-map.html should exist');
  assert.ok(statSync(ENTRY).size > 500 * 1024, 'expected src/mind-map.html to be larger than 500 KB');
  assert.match(html, /^<!DOCTYPE html>/i);
  assert.match(html, /<title>[^<]+<\/title>/);
  assert.match(html, /<\/html>\s*$/);
});

test('entry file is self-contained and offline', () => {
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
