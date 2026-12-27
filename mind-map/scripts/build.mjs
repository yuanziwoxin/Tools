#!/usr/bin/env node
// Build MindMap: concatenate the source fragments listed in MANIFEST
// (in order) into the single-file artifact dist/mind-map.html.
//
//   node scripts/build.mjs           build dist/mind-map.html
//   node scripts/build.mjs --check   verify dist/ matches src/ without writing

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MANIFEST = [
  '00-head.html',
  '10-i18n.js',
  '12-default-data.js',
  '14-doc-parse.js',
  '20-core-render.js',
  '22-page-isolation.js',
  '24-node-link.js',
  '26-text-style.js',
  '30-model.js',
  '32-prefs.js',
  '34-storage.js',
  '36-layout.js',
  '38-find.js',
  '40-bulk.js',
  '42-outline.js',
  '44-history-panel.js',
  '46-workspace.js',
  '50-boundary.js',
  '52-group-frame.js',
  '54-frame-unify.js',
  '56-relationship.js',
  '58-node-image.js',
  '60-summary.js',
  '62-drag-node.js',
  '64-topbar.js',
  '66-edit.js',
  '68-file.js',
  '70-export-zip-office.js',
  '71-xmind-bridge.js',
  '72-xmind-import.js',
  '74-export-ppt.js',
  '76-export-png.js',
  '78-export-formats.js',
  '79-print.js',
  '80-backup.js',
  '81-export-panel.js',
  '82-fullscreen.js',
  '83-guide.js',
  '84-interaction.js',
  '85-touch.js',
  '86-shortcuts.js',
  '87-a11y.js',
  '88-paste.js',
  '89-keyboard.js',
  '90-toolbar.js',
  '91-appearance.js',
  '92-fontstyle-panel.js',
  '93-inline-toolbar.js',
  '94-lang-runtime.js',
  '99-tail.html',
];

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = join(ROOT, 'src');
const OUT_FILE = join(ROOT, 'dist', 'mind-map.html');

export function build() {
  return MANIFEST.map((file) => readFileSync(join(SRC_DIR, file), 'utf8')).join('');
}

function main(argv) {
  const check = argv.includes('--check');
  const output = build();

  if (check) {
    if (!existsSync(OUT_FILE)) {
      console.error('error: dist/mind-map.html is missing; run `node scripts/build.mjs`');
      process.exit(1);
    }
    const current = readFileSync(OUT_FILE, 'utf8');
    if (current !== output) {
      console.error('error: dist/mind-map.html is out of date; run `node scripts/build.mjs`');
      process.exit(1);
    }
    console.log(`ok: dist/mind-map.html matches ${MANIFEST.length} source fragments`);
    return;
  }

  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, output, 'utf8');
  console.log(`built dist/mind-map.html from ${MANIFEST.length} fragments (${Buffer.byteLength(output)} bytes)`);
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) main(process.argv.slice(2));
