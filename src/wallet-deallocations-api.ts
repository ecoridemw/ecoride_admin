import api from './api';
import type { WalletAllocationOtp } from './types';
export type WalletGrant = {
  id: string;
  userId: string;
  recipientId?: string;
  campaignId?: string;
  ledgerId?: string;
  name: string;
  source: string;
  reconciliationStatus: string;
  issued: number;
  consumed: number;
  reserved: number;
  deallocated: number;
  available: number;
  issuedAt: string;
  canDeallocate: boolean;
};
export type DeallocationItem = Pick<
  WalletGrant,
  | 'userId'
  | 'issued'
  | 'consumed'
  | 'reserved'
  | 'deallocated'
  | 'available'
> & { grantId: string; amount: number; ledgerId?: string };
export type WalletDeallocation = {
  allocationId?: string;
  recipients?: {
    id: string;
    name: string;
    status: string;
    ledgerId?: string;
    amount: number;
  }[];
  id: string;
  actorId: string;
  approverId?: string;
  reason: string;
  status: string;
  requiresApproval: boolean;
  snapshotHash: string;
  createdAt: string;
  expiresAt: string;
  completedAt?: string;
  items: DeallocationItem[];
};
const route = '/admin/wallets/deallocations';
export async function previewAllocationRevocation(request: {
  requestId: string;
  allocationId: string;
  recipientIds?: string[];
  reason: string;
}): Promise<WalletDeallocation> {
  return (
    await api.post<WalletDeallocation>(
      `${route}/allocation-preview`,
      request,
    )
  ).data;
}
export async function listWalletGrants(
  userId?: string,
  recipientId?: string,
  signal?: AbortSignal,
): Promise<WalletGrant[]> {
  return (
    await api.get<WalletGrant[]>(`${route}/grants`, {
      params: { userId, recipientId },
      signal,
    })
  ).data;
}
export async function listWalletDeallocations(
  signal?: AbortSignal,
): Promise<WalletDeallocation[]> {
  return (
    await api.get<WalletDeallocation[]>(route, { signal })
  ).data;
}
export async function getWalletDeallocation(
  id: string,
  signal?: AbortSignal,
): Promise<WalletDeallocation> {
  return (
    await api.get<WalletDeallocation>(
      `${route}/${encodeURIComponent(id)}`,
      {
        signal,
      },
    )
  ).data;
}
export async function previewWalletDeallocation(request: {
  requestId: string;
  reason: string;
  items: { grantId: string; amount: number }[];
}): Promise<WalletDeallocation> {
  return (
    await api.post<WalletDeallocation>(
      `${route}/preview`,
      request,
    )
  ).data;
}
export async function requestWalletDeallocationOtp(
  id: string,
): Promise<WalletAllocationOtp> {
  return (
    await api.post<WalletAllocationOtp>(
      `${route}/${encodeURIComponent(id)}/otp`,
    )
  ).data;
}
export async function submitWalletDeallocation(
  id: string,
  request: {
    otpId: string;
    otpCode: string;
    snapshotHash: string;
  },
): Promise<WalletDeallocation> {
  return (
    await api.post<WalletDeallocation>(
      `${route}/${encodeURIComponent(id)}/submit`,
      request,
    )
  ).data;
}
export async function approveWalletDeallocation(
  id: string,
): Promise<WalletDeallocation> {
  return (
    await api.post<WalletDeallocation>(
      `${route}/${encodeURIComponent(id)}/approve`,
    )
  ).data;
}
export async function reconcileWalletGrants(
  userId: string,
  apply = false,
): Promise<{
  status: string;
  detail: string;
  balance: number;
  reserved: number;
}> {
  return (
    await api.post<{
      status: string;
      detail: string;
      balance: number;
      reserved: number;
    }>(
      `${route}/reconcile/${encodeURIComponent(userId)}`,
      undefined,
      {
        params: { apply },
      },
    )
  ).data;
}
