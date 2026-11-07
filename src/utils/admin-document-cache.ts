import type { AdminDocumentLink } from '../api';

/**
 * Browser cache for admin reference PDFs. Entries are keyed by slug and SHA-256,
 * so an unchanged document is downloaded once and a republished one replaces it.
 * Only verified PDF bytes are stored; links, tokens and API responses never are.
 */
const CACHE_NAME = 'ecoride-admin-docs-v1';
const SHA256_PATTERN = /^[0-9a-f]{64}$/;
const SLUG_PATTERN = /^[a-z0-9-]+$/;

export const ADMIN_DOCUMENT_DOWNLOAD_ERROR =
  'The document could not be downloaded. Please try again.';
export const ADMIN_DOCUMENT_INTEGRITY_ERROR =
  'The downloaded document did not match the published version. Please try again later.';

/** Stable, user-facing failure raised while loading a document file. */
export class AdminDocumentLoadError extends Error {}

function cacheKeyPrefix(slug: string): string {
  return `/admin-docs/${slug}/`;
}

async function sha256Hex(
  buffer: ArrayBuffer,
): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    buffer,
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

async function openDocumentCache(): Promise<Cache | null> {
  // Cache Storage is missing outside secure contexts and can be blocked by
  // browser privacy settings. The document then loads without caching.
  if (typeof caches === 'undefined') return null;
  try {
    return await caches.open(CACHE_NAME);
  } catch {
    return null;
  }
}

async function storeVerifiedDocument(
  cache: Cache,
  slug: string,
  key: string,
  blob: Blob,
): Promise<void> {
  try {
    await cache.put(
      key,
      new Response(blob, {
        headers: { 'Content-Type': 'application/pdf' },
      }),
    );
    const prefix = cacheKeyPrefix(slug);
    const entries = await cache.keys();
    await Promise.all(
      entries
        .filter((request) => {
          const path = new URL(request.url).pathname;
          return path.startsWith(prefix) && path !== key;
        })
        .map((request) => cache.delete(request)),
    );
  } catch {
    // Storage quota or eviction errors only cost a future re-download;
    // the verified document is still returned to the caller.
    return;
  }
}

/**
 * Returns the PDF for a presigned link. A cached copy with the same SHA-256 is
 * returned without a network request. Downloaded bytes are hashed and must match
 * `link.sha256` before they are shown or cached.
 */
export async function loadAdminDocumentBlob(
  link: AdminDocumentLink,
): Promise<Blob> {
  if (
    !SLUG_PATTERN.test(link.slug) ||
    !SHA256_PATTERN.test(link.sha256)
  )
    throw new AdminDocumentLoadError(
      ADMIN_DOCUMENT_DOWNLOAD_ERROR,
    );

  const key = `${cacheKeyPrefix(link.slug)}${link.sha256}.pdf`;
  const cache = await openDocumentCache();
  const cached = cache ? await cache.match(key) : undefined;
  if (cached) {
    return new Blob([await cached.arrayBuffer()], {
      type: 'application/pdf',
    });
  }

  let buffer: ArrayBuffer;
  try {
    const response = await fetch(link.url, {
      credentials: 'omit',
      cache: 'no-store',
    });
    if (!response.ok)
      throw new AdminDocumentLoadError(
        ADMIN_DOCUMENT_DOWNLOAD_ERROR,
      );
    buffer = await response.arrayBuffer();
  } catch {
    throw new AdminDocumentLoadError(
      ADMIN_DOCUMENT_DOWNLOAD_ERROR,
    );
  }

  if (
    typeof crypto === 'undefined' ||
    !crypto.subtle ||
    (await sha256Hex(buffer)) !== link.sha256
  )
    throw new AdminDocumentLoadError(
      ADMIN_DOCUMENT_INTEGRITY_ERROR,
    );

  const blob = new Blob([buffer], {
    type: 'application/pdf',
  });
  if (cache)
    await storeVerifiedDocument(
      cache,
      link.slug,
      key,
      blob,
    );
  return blob;
}
