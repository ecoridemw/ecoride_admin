import { AdminSidePanel } from './admin-side-panel';
import { useEffect, useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import {
  getAdminDocumentLink,
  type AdminDocumentSlug,
} from '../api';
import { adminQueryKeys } from '../utils/admin-query';
import {
  AdminDocumentLoadError,
  loadAdminDocumentBlob,
} from '../utils/admin-document-cache';
import { formatDate } from '../utils/formatters';

const DOCUMENT_TITLES: Record<AdminDocumentSlug, string> = {
  'system-configs': 'System Configuration Reference',
  'pricing-rules': 'Pricing Rules Reference',
};

function adminDocumentError(error: unknown): string {
  if (error instanceof AdminDocumentLoadError)
    return error.message;
  if (axios.isAxiosError(error)) {
    if (error.response?.status === 403)
      return 'You do not have permission to view this document.';
    if (error.response?.status === 404)
      return 'This document has not been published yet.';
  }
  return 'Documentation is temporarily unavailable. Please try again later.';
}

/** Side panel that shows an admin reference PDF from the private documentation bucket. */
export function AdminDocumentPortal({
  slug,
  onClose,
}: {
  slug: AdminDocumentSlug;
  onClose: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const [objectUrl, setObjectUrl] = useState<string | null>(
    null,
  );

  // Presigned links expire within minutes, so a fresh link is requested each
  // time the panel opens. The PDF bytes themselves come from Cache Storage when
  // the published SHA-256 is unchanged.
  const documentQuery = useQuery({
    queryKey: adminQueryKeys.documents.link(slug),
    queryFn: async () => {
      const link = await getAdminDocumentLink(slug);
      return {
        link,
        blob: await loadAdminDocumentBlob(link),
      };
    },
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
    retry: false,
  });
  const blob = documentQuery.data?.blob ?? null;
  const link = documentQuery.data?.link ?? null;

  useEffect(() => {
    if (!blob) return;
    const url = window.URL.createObjectURL(blob);
    setObjectUrl(url);
    return () => {
      window.URL.revokeObjectURL(url);
      setObjectUrl(null);
    };
  }, [blob]);

  const title = link?.title || DOCUMENT_TITLES[slug];

  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={onClose}
      size="xl"
    >
      <div
        className="relative z-10 flex w-full flex-col overflow-hidden border border-border bg-card text-card-foreground min-h-full"
        aria-describedby={link ? descriptionId : undefined}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-base font-semibold text-foreground"
            >
              {title}
            </h2>
            {link ? (
              <p
                id={descriptionId}
                className="mt-1 truncate text-xs text-muted-foreground"
              >
                Published {formatDate(link.publishedAt)}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className="admin-icon-button shrink-0"
            onClick={onClose}
            aria-label={`Close ${title}`}
          >
            <CloseOutlinedIcon sx={{ fontSize: 18 }} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-auto bg-muted/40 p-4 sm:p-6">
          {documentQuery.isError ? (
            <div className="flex flex-col items-center gap-2 text-center">
              <p
                className="text-xs text-destructive"
                role="alert"
              >
                {adminDocumentError(documentQuery.error)}
              </p>
              <button
                type="button"
                className="btn-secondary"
                disabled={documentQuery.isFetching}
                onClick={() => {
                  void documentQuery.refetch();
                }}
              >
                {documentQuery.isFetching
                  ? 'Retrying…'
                  : 'Try again'}
              </button>
            </div>
          ) : objectUrl ? (
            <iframe
              title={title}
              src={objectUrl}
              className="min-h-[70vh] w-full flex-1 border-0 bg-white"
            />
          ) : (
            <p
              className="text-xs text-muted-foreground"
              role="status"
            >
              Loading document…
            </p>
          )}
        </div>

        <div className="flex min-h-[72px] items-center justify-end gap-2 border-t border-border bg-card px-5 py-4 sm:px-6">
          {objectUrl ? (
            <>
              <a
                href={objectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary inline-flex items-center gap-2"
              >
                <OpenInNewOutlinedIcon
                  sx={{ fontSize: 18 }}
                />
                Open in new tab
              </a>
              <a
                href={objectUrl}
                download={`ecoride-${slug}.pdf`}
                className="btn-secondary inline-flex items-center gap-2"
              >
                <DownloadOutlinedIcon
                  sx={{ fontSize: 18 }}
                />
                Download
              </a>
            </>
          ) : null}
        </div>
      </div>
    </AdminSidePanel>
  );
}
