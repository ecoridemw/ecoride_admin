#!/usr/bin/env node
// Writes the markdown-pdf (yzane) settings for the Ecoride letterhead into the
// workspace .vscode/settings.json (gitignored), so "Markdown PDF: Export (pdf)"
// produces letterhead PDFs. Existing settings are kept; only markdown-pdf.* keys
// listed below are replaced. The file must be plain JSON (no comments).
//
// Usage: node scripts/admin-docs/write-vscode-settings.mjs [--print]

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const letterhead = join(root, 'docs', 'admin-docs', 'letterhead');

export async function markdownPdfSettings() {
  const [header, footer] = await Promise.all([
    readFile(join(letterhead, 'header.html'), 'utf8'),
    readFile(join(letterhead, 'footer.html'), 'utf8'),
  ]);
  const stripComments = (html) => html.replace(/<!--[\s\S]*?-->/g, '').trim();
  return {
    'markdown-pdf.type': ['pdf'],
    'markdown-pdf.format': 'A4',
    'markdown-pdf.orientation': 'portrait',
    'markdown-pdf.printBackground': true,
    'markdown-pdf.displayHeaderFooter': true,
    'markdown-pdf.headerTemplate': stripComments(header),
    'markdown-pdf.footerTemplate': stripComments(footer),
    // Matches the .docx page margins: top 3000tw, right 936tw, bottom 1560tw, left 800tw.
    'markdown-pdf.margin.top': '53mm',
    'markdown-pdf.margin.right': '16.5mm',
    'markdown-pdf.margin.bottom': '27.5mm',
    'markdown-pdf.margin.left': '14mm',
    'markdown-pdf.styles': [join(letterhead, 'letterhead.css')],
    'markdown-pdf.includeDefaultStyles': true,
    'markdown-pdf.breaks': false,
    'markdown-pdf.emoji': false,
  };
}

async function main() {
  const settings = await markdownPdfSettings();
  if (process.argv.includes('--print')) {
    console.log(JSON.stringify(settings, null, 2));
    return;
  }
  const target = join(root, '.vscode', 'settings.json');
  let current = {};
  try {
    current = JSON.parse(await readFile(target, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw new Error(`${target} is not plain JSON. Merge the output of --print by hand.`);
    }
  }
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, `${JSON.stringify({ ...current, ...settings }, null, 2)}\n`, 'utf8');
  console.log(`Updated ${target}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
