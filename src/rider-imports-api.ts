import api from './api';
import type { ParsedRiderRow } from './utils/rider-phone-normalizer';

export type RiderImportRow = {
  id: string;
  rowNumber: number;
  sheet: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  normalizedPhone?: string | null;
  normalizedEmail?: string | null;
  userId?: string | null;
  status:
    | 'matched'
    | 'prepared'
    | 'unmatched'
    | 'invalid'
    | 'conflict'
    | 'duplicate'
    | 'ineligible';
  reason: string;
  duplicateOf?: string | null;
};
export type RiderImportReview = {
  id: string;
  snapshotHash: string;
  expiresAt: string;
  canPrepareAccounts: boolean;
  defaultClaimDays: number;
  rows: RiderImportRow[];
};
export type RiderImportSelection = {
  importReviewId: string;
  importSnapshotHash: string;
  importRowIds: string[];
  recipientCount: number;
  preparedCount: number;
  defaultClaimDays: number;
};
export async function previewRiderImport(
  requestId: string,
  rows: ParsedRiderRow[],
  signal?: AbortSignal,
): Promise<RiderImportReview> {
  return (
    await api.post<RiderImportReview>(
      '/admin/rider-imports/preview',
      { requestId, rows },
      { signal },
    )
  ).data;
}
export async function prepareRiderImport(
  id: string,
  requestId: string,
  snapshotHash: string,
  rowIds: string[],
): Promise<RiderImportReview> {
  return (
    await api.post<RiderImportReview>(
      `/admin/rider-imports/${encodeURIComponent(id)}/prepare`,
      {
        requestId,
        snapshotHash,
        rowIds,
      },
    )
  ).data;
}
