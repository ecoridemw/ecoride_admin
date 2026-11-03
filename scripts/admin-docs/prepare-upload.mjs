#!/usr/bin/env node
// Prepares exported admin documentation PDFs for the private R2 bucket.
// Each PDF is stored under a content-addressed key, <slug>/<sha256>.pdf, and
// manifest.json maps every slug to its current key and hash. The API reads the
// manifest and returns short-lived presigned links; the admin portal caches each
// PDF in the browser by hash, so an unchanged document is never downloaded twice.
//
// This script only writes files locally and prints the upload commands. It never
// uploads anything.
//
// Usage:
//   node scripts/admin-docs/prepare-upload.mjs system-configs=docs/admin-docs/system-configs.pdf \
//     pricing-rules=docs/admin-docs/pricing-rules.pdf [--out artifacts/admin-docs] [--bucket ecoride-admin-docs]

import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const TITLES = {
  'system-configs': 'System Configuration Reference',
  'pricing-rules': 'Pricing Rules Reference',
};

function parseArgs(argv) {
  const options = { out: 'artifacts/admin-docs', bucket: 'ecoride-admin-docs', documents: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out') options.out = argv[++i];
    else if (arg === '--bucket') options.bucket = argv[++i];
    else {
      const separator = arg.indexOf('=');
      if (separator <= 0) throw new Error(`Expected <slug>=<file.pdf>, got "${arg}"`);
      const slug = arg.slice(0, separator);
      if (!Object.hasOwn(TITLES, slug)) {
        throw new Error(`Unknown slug "${slug}". Allowed: ${Object.keys(TITLES).join(', ')}`);
      }
      options.documents.push({ slug, file: arg.slice(separator + 1) });
    }
  }
  if (options.documents.length === 0) throw new Error('Pass at least one <slug>=<file.pdf> pair.');
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const manifestPath = join(options.out, 'manifest.json');

  let manifest = { version: 1, documents: {} };
  try {
    manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const uploads = [];
  for (const { slug, file } of options.documents) {
    const bytes = await readFile(file);
    if (bytes.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Error(`${file} is not a PDF`);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const key = `${slug}/${sha256}.pdf`;
    await mkdir(join(options.out, slug), { recursive: true });
    await copyFile(file, join(options.out, key));
    const previous = manifest.documents[slug];
    manifest.documents[slug] = {
      key,
      sha256,
      bytes: bytes.length,
      title: TITLES[slug],
      publishedAt: previous?.sha256 === sha256 ? previous.publishedAt : new Date().toISOString(),
    };
    uploads.push(key);
    console.log(`${slug}: ${sha256} (${bytes.length} bytes)${previous?.sha256 === sha256 ? ' unchanged' : ''}`);
  }

  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`\nWrote ${manifestPath}`);

  console.log('\nUpload the PDFs first, then the manifest (Wrangler):');
  for (const key of uploads) {
    console.log(
      `  npx wrangler r2 object put ${options.bucket}/${key} --file ${join(options.out, key)} --content-type application/pdf --remote`,
    );
  }
  console.log(
    `  npx wrangler r2 object put ${options.bucket}/manifest.json --file ${manifestPath} --content-type application/json --cache-control no-store --remote`,
  );
  console.log('\nOr with the AWS CLI against the R2 endpoint:');
  for (const key of uploads) {
    console.log(
      `  aws s3 cp ${join(options.out, key)} s3://${options.bucket}/${key} --endpoint-url "$AWS_SERVICEURL" --content-type application/pdf`,
    );
  }
  console.log(
    `  aws s3 cp ${manifestPath} s3://${options.bucket}/manifest.json --endpoint-url "$AWS_SERVICEURL" --content-type application/json --cache-control no-store`,
  );
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
