# Admin reference documents

Source for the reference PDFs that administrators open from **System Configurations > Documentation**. The PDFs live in the private R2 bucket `ecoride-admin-docs`. The admin portal never stores a bucket URL. It asks the API for a short-lived presigned link, downloads the PDF once, checks its SHA-256, and keeps it in the browser's Cache Storage until a new version is published.

| Slug | Source | Opened from |
| --- | --- | --- |
| `system-configs` | `system-configs.md` | General Settings tab |
| `pricing-rules` | `pricing-rules.md` | Pricing Rules tab |

The endpoint, bucket rules and CORS policy are described in `ecoride/docs/api/AdminDocuments.md`.

## Files

- `system-configs.md`, `pricing-rules.md`: the documents.
- `letterhead/header.html`, `letterhead/footer.html`: page header and footer copied from `private/docs/template/ecoride-letterhead.docx`. The artwork is inlined as base64 because Chrome does not load external files in header templates. The originals are in `letterhead/assets/`.
- `letterhead/letterhead.css`: print styles loaded after the markdown-pdf defaults.

## Editing a document

1. Edit the Markdown. Keep the numbered headings (`## 3. Rider App`, `### 3.1 ...`): the table of contents and the cross-references use them.
2. Each configuration entry ends with a facts line: **Type**, **Default**, **Range** where it applies, and **Applies to** (Rider app, Driver app, Rider and driver apps, Admin portal or Backend only).
3. Regenerate the table of contents:

   ```bash
   node scripts/admin-docs/update-toc.mjs docs/admin-docs/system-configs.md docs/admin-docs/pricing-rules.md
   ```

4. Update the version and date (`DD-MM-YYYY`) in the title block.

## Exporting to PDF

Export uses the [Markdown PDF](https://marketplace.visualstudio.com/items?itemName=yzane.markdown-pdf) extension by yzane.

1. Write the letterhead settings into the workspace `.vscode/settings.json` (gitignored). Existing settings are kept.

   ```bash
   node scripts/admin-docs/write-vscode-settings.mjs
   ```

   If your `settings.json` contains comments, run it with `--print` and merge the output by hand.

2. Open the Markdown file in VS Code and run **Markdown PDF: Export (pdf)**. The PDF is written next to the source. PDFs are gitignored.
3. Check the first pages: the letterhead appears on every page, the contents links jump to the right section, and no table is cut off.

## Publishing to R2

1. Prepare the upload. The script hashes each PDF, copies it to `artifacts/admin-docs/<slug>/<sha256>.pdf`, updates `artifacts/admin-docs/manifest.json`, and prints the upload commands. It does not upload anything.

   ```bash
   node scripts/admin-docs/prepare-upload.mjs \
     system-configs=docs/admin-docs/system-configs.pdf \
     pricing-rules=docs/admin-docs/pricing-rules.pdf
   ```

2. Upload the PDFs first and `manifest.json` last, using the printed `wrangler` or `aws s3` commands. In that order the manifest never points at a file that is not there yet.
3. The API caches the manifest for 60 seconds. After that, the next time someone opens the Documentation panel, the new version downloads once and replaces the cached copy.

Old PDF objects can stay in the bucket. Only the manifest decides which version is current. Remove superseded objects when they are no longer needed for reference.

### Manifest format

```json
{
  "version": 1,
  "documents": {
    "system-configs": {
      "key": "system-configs/<sha256>.pdf",
      "sha256": "<sha256 of the PDF, lowercase hex>",
      "bytes": 123456,
      "title": "System Configuration Reference",
      "publishedAt": "2026-11-03T10:00:00.000Z"
    }
  }
}
```

The API rejects an entry whose `key` is not exactly `<slug>/<sha256>.pdf`. The portal rejects a download whose hash does not match `sha256`.
