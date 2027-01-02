import api from './api';
import type {
  CaseAction,
  CaseOutcome,
  CaseStep,
  RelatedCase,
  RelatedCases,
} from './utils/linked-cases';

const casePath = (id: string, rest: string) =>
  `/admin/criticality/cases/${encodeURIComponent(id)}/${rest}`;

export async function getLinkedCases(
  id: string,
  action?: CaseAction,
  signal?: AbortSignal,
): Promise<RelatedCases> {
  const response = await api.get<RelatedCases>(casePath(id, 'links'), {
    params: { action },
    signal,
  });
  return response.data;
}

export async function searchCasesToLink(
  id: string,
  q: string,
  signal?: AbortSignal,
): Promise<{ items: RelatedCase[]; totalCount: number }> {
  const response = await api.get<{ items: RelatedCase[]; totalCount: number }>(
    casePath(id, 'links/search'),
    { params: { q: q || undefined, page: 1 }, signal },
  );
  return response.data;
}

export async function linkCases(id: string, caseIds: string[]): Promise<void> {
  await api.post(casePath(id, 'links'), { caseIds });
}

export async function unlinkCase(id: string, otherId: string): Promise<void> {
  await api.delete(casePath(id, `links/${encodeURIComponent(otherId)}`));
}

export interface CreditTopUpResult {
  result: 'credited' | 'already_credited';
  amount: number;
  currency: string;
  cases: CaseOutcome[];
}

export async function creditTopUp(
  id: string,
  step: CaseStep,
  requestId: string,
  adminLoginSessionId?: string | null,
): Promise<CreditTopUpResult> {
  const response = await api.post<CreditTopUpResult>(
    casePath(id, 'actions/credit-topup'),
    step,
    { headers: { 'Idempotency-Key': requestId }, adminLoginSessionId },
  );
  return response.data;
}

export async function resolveWithLinkedCases(
  id: string,
  step: CaseStep,
  requestId: string,
  adminLoginSessionId?: string | null,
): Promise<{ cases?: CaseOutcome[] }> {
  const response = await api.post<{ cases?: CaseOutcome[] }>(
    casePath(id, 'transition'),
    {
      status: 'resolved',
      note: 'Financial remedy verified.',
      resolutionCode: 'remedied',
      closeCases: step.closeCases,
    },
    { headers: { 'Idempotency-Key': requestId }, adminLoginSessionId },
  );
  return response.data;
}
