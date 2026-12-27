#!/usr/bin/env node
// Build JSON Toolkit: concatenate the source fragments listed in MANIFEST
// (in order) into the single-file artifact dist/json-toolkit.html.
//
//   node scripts/build.mjs           build dist/json-toolkit.html
//   node scripts/build.mjs --check   verify dist/ matches src/ without writing

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MANIFEST = [
  '00-head.html',
  '10-limits.js',
  '12-parse-strict.js',
  '14-parse-loose.js',
  '16-json-pointer.js',
  '18-jsonpath.js',
  '20-decode.js',
  '22-diff.js',
  '24-yaml.js',
  '26-csv.js',
  '28-highlight.js',
  '30-dom-state.js',
  '32-tree.js',
  '34-get-stats.js',
  '36-theme.js',
  '38-compare.js',
  '40-decode-panel.js',
  '42-storage-history.js',
  '50-ext-diff.js',
  '52-ext-patch.js',
  '54-ext-jwt.js',
  '56-ext-search.js',
  '58-ext-xml.js',
  '60-ext-mask.js',
  '62-ext-schema.js',
  '64-ext-options.js',
  '66-ext-events.js',
  '70-v2-precision.js',
  '72-v2-input-prefs.js',
  '74-v2-palette.js',
  '76-v2-search-replace.js',
  '78-v2-ndjson-quality.js',
  '80-v2-mask-compare.js',
  '82-v2-render.js',
  '84-v2-output-edit.js',
  '86-v2-query-toml.js',
  '88-v2-mock.js',
  '89-v2-yaml-decode.js',
  '90-v2-workspace.js',
  '92-v2-history-a11y.js',
  '94-v2-about.js',
  '96-boot.js',
  '99-tail.html',
];

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = join(ROOT, 'src');
const OUT_FILE = join(ROOT, 'dist', 'json-toolkit.html');

export function build() {
  return MANIFEST.map((file) => readFileSync(join(SRC_DIR, file), 'utf8')).join('');
}

function main(argv) {
  const check = argv.includes('--check');
  const output = build();

  if (check) {
    if (!existsSync(OUT_FILE)) {
      console.error('error: dist/json-toolkit.html is missing; run `node scripts/build.mjs`');
      process.exit(1);
    }
    const current = readFileSync(OUT_FILE, 'utf8');
    if (current !== output) {
      console.error('error: dist/json-toolkit.html is out of date; run `node scripts/build.mjs`');
      process.exit(1);
    }
    console.log(`ok: dist/json-toolkit.html matches ${MANIFEST.length} source fragments`);
    return;
  }

  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, output, 'utf8');
  console.log(`built dist/json-toolkit.html from ${MANIFEST.length} fragments (${Buffer.byteLength(output)} bytes)`);
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) main(process.argv.slice(2));
