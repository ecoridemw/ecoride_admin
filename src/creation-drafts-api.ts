import api from './api';

export type CreationDraftKind =
  'promotion' | 'reward' | 'analytics';
export interface CreationDraft<T> {
  id: string;
  kind: CreationDraftKind;
  title: string;
  payload: T;
  revision: number;
  createdById: string;
  updatedById: string;
  updatedAt: string;
  publishedEntityId?: string | null;
}
export async function getCreationDrafts<T>(
  kind: CreationDraftKind,
  signal?: AbortSignal,
) {
  return (
    await api.get<CreationDraft<T>[]>(
      `/admin/creation-drafts/${kind}`,
      {
        signal,
      },
    )
  ).data;
}
export async function saveCreationDraft<T>(
  kind: CreationDraftKind,
  id: string,
  title: string,
  payload: T,
  revision: number,
) {
  return (
    await api.put<CreationDraft<T>>(
      `/admin/creation-drafts/${kind}/${encodeURIComponent(id)}`,
      {
        title,
        payload,
        revision,
      },
    )
  ).data;
}
export function creationDraftError(error: unknown): string {
  const response = (
    error as {
      response?: {
        status?: number;
        data?: { error?: string };
      };
    }
  )?.response;
  return response?.status &&
    [400, 403, 409].includes(response.status)
    ? (response.data?.error ??
        'Check the draft and try again.')
    : 'The draft could not be saved. Your form is still open; please try again.';
}
