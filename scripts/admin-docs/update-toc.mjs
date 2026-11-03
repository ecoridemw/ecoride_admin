#!/usr/bin/env node
// Regenerates the table of contents between <!-- toc --> and <!-- /toc --> in admin
// documentation Markdown files. Covers heading levels 1 to 3 and uses the same
// GitHub-style anchors as the markdown-pdf (yzane) extension, so links work in the PDF.
//
// Usage: node scripts/admin-docs/update-toc.mjs docs/admin-docs/system-configs.md [...more.md]

import { readFile, writeFile } from 'node:fs/promises';

const START = '<!-- toc -->';
const END = '<!-- /toc -->';
const MAX_DEPTH = 3;

function plainHeadingText(raw) {
  return raw
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .trim();
}

function githubSlug(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\p{Pc}\s-]/gu, '')
    .replace(/\s/g, '-');
}

function escapeLinkText(text) {
  return text.replace(/[[\]]/g, '\\$&');
}

export function buildToc(markdown) {
  const counts = new Map();
  const lines = [];
  let inFence = false;
  let inToc = false;

  for (const line of markdown.split('\n')) {
    if (line.trim() === START) inToc = true;
    if (line.trim() === END) {
      inToc = false;
      continue;
    }
    if (inToc) continue;
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!match) continue;

    const depth = match[1].length;
    const text = plainHeadingText(match[2]);
    const base = githubSlug(text);
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    const slug = seen === 0 ? base : `${base}-${seen}`;

    if (depth > MAX_DEPTH || text === 'Contents') continue;
    lines.push(`${'  '.repeat(depth - 1)}- [${escapeLinkText(text)}](#${slug})`);
  }

  return lines.join('\n');
}

async function updateFile(path) {
  const source = await readFile(path, 'utf8');
  const start = source.indexOf(START);
  const end = source.indexOf(END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`${path}: missing ${START} ... ${END} markers`);
  }
  const toc = buildToc(source);
  const next = `${source.slice(0, start + START.length)}\n${toc}\n${source.slice(end)}`;
  if (next !== source) await writeFile(path, next, 'utf8');
  console.log(`${path}: ${toc.split('\n').length} entries`);
}

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Usage: node scripts/admin-docs/update-toc.mjs <file.md> [...]');
  process.exit(1);
}
for (const file of files) await updateFile(file);
