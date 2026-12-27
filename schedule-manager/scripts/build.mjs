#!/usr/bin/env node
// Build Schedule Manager: concatenate the source fragments listed in MANIFEST
// (in order) into the single-file artifact dist/schedule-manager.html.
//
//   node scripts/build.mjs           build dist/schedule-manager.html
//   node scripts/build.mjs --check   verify dist/ matches src/ without writing

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MANIFEST = [
  '00-head.html',
  '10-core.js',
  '20-remind.js',
  '22-notif.js',
  '24-timer.js',
  '25-keys.js',
  '26-batch.js',
  '27-print.js',
  '30-data.js',
  '32-recur.js',
  '35-priority.js',
  '40-render.js',
  '45-remind-ui.js',
  '50-views.js',
  '52-stats.js',
  '55-dialogs.js',
  '58-health.js',
  '60-export-ui.js',
  '65-exportfile.js',
  '66-export-ics.js',
  '70-search.js',
  '72-backup.js',
  '74-report.js',
  '76-trash.js',
  '77-chain.js',
  '78-drag.js',
  '79-gantt.js',
  '80-progress.js',
  '85-events.js',
  '90-import.js',
  '95-boot.js',
  '99-tail.html',
];

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = join(ROOT, 'src');
const OUT_FILE = join(ROOT, 'dist', 'schedule-manager.html');

export function build() {
  return MANIFEST.map((file) => readFileSync(join(SRC_DIR, file), 'utf8')).join('');
}

function main(argv) {
  const check = argv.includes('--check');
  const output = build();

  if (check) {
    if (!existsSync(OUT_FILE)) {
      console.error('error: dist/schedule-manager.html is missing; run `node scripts/build.mjs`');
      process.exit(1);
    }
    const current = readFileSync(OUT_FILE, 'utf8');
    if (current !== output) {
      console.error('error: dist/schedule-manager.html is out of date; run `node scripts/build.mjs`');
      process.exit(1);
    }
    console.log(`ok: dist/schedule-manager.html matches ${MANIFEST.length} source fragments`);
    return;
  }

  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, output, 'utf8');
  console.log(`built dist/schedule-manager.html from ${MANIFEST.length} fragments (${Buffer.byteLength(output)} bytes)`);
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) main(process.argv.slice(2));
