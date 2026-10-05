import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getSpecialRewardRecipients } from '../api';
import type {
  SpecialRewardCampaign,
  WalletAllocationRecipient,
} from '../types';
import { AdminSidePanel } from './admin-side-panel';
import {
  DataPagination,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from './data-page-primitives';
import { RowActionsMenu } from './row-actions-menu';
import { StatusPill } from './status-pill';
import { WalletAuditDrawer } from './wallet-audit-drawer';
import { WalletDeallocationPanel } from './wallet-deallocation-panel';
import { WalletAllocationPanel } from './wallet-allocation-panel';
import { RiderDetailsDialog } from './rider-details-dialog';
import { EcorideCloseIcon } from '@/icons-barrel';
import {
  LINK_STYLE_1,
  SUBTITLE_STYLE_3,
} from './shared-classes-2';
import {
  formatDate,
  formatMoney,
  formatStatus,
} from '../utils/formatters';

export function RewardRecipientsPanel({
  campaign,
  onClose,
}: {
  campaign: SpecialRewardCampaign;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const [batchId, setBatchId] = useState<string>();
  const [riderId, setRiderId] = useState<string>();
  const [inspectedWallet, setInspectedWallet] =
    useState<WalletAllocationRecipient>();
  const [deallocation, setDeallocation] = useState<{
    userId: string;
    recipientId: string;
  }>();
  const recipients = useQuery({
    queryKey: [
      'adminWallets',
      'rewardRecipients',
      campaign.id,
      page,
    ],
    queryFn: ({ signal }) =>
      getSpecialRewardRecipients(campaign.id, page, signal),
    refetchInterval: 5000,
  });
  const count = recipients.data?.totalCount ?? 0;
  return (
    <>
      <AdminSidePanel
        labelledBy="reward-recipients-title"
        onClose={onClose}
        size="xl"
      >
        <header className="flex items-center justify-between gap-2 px-4 pt-4 mb-4">
          <div>
            <h3
              id="reward-recipients-title"
              className={SUBTITLE_STYLE_3}
            >
              Reward recipients
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {campaign.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="admin-icon-button shrink-0"
            aria-label="Close reward recipients panel"
          >
            <EcorideCloseIcon sx={{ fontSize: 24 }} />
          </button>
        </header>
        <div className="space-y-2 px-4 pb-4">
          {recipients.isPending ? (
            <p role="status">Loading reward recipients…</p>
          ) : recipients.isError ? (
            <div
              role="alert"
              className="rounded-md border border-destructive p-3 text-xs text-destructive"
            >
              <p>
                Could not load reward recipients. Please try
                again.
              </p>
              <button
                type="button"
                className="btn-secondary mt-2"
                onClick={() => void recipients.refetch()}
              >
                Retry
              </button>
            </div>
          ) : (
            recipients.data && (
              <>
                <p className={SUBTITLE_STYLE_3}>
                  Rider Allocation Table
                </p>
                <p className="text-xs text-muted-foreground">
                  <strong>{count.toLocaleString()}</strong>{' '}
                  recipients across this reward’s
                  allocations. Push accepted means queued
                  for delivery; it does not confirm display
                  on a handset.
                </p>
                {count === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No recipients yet.
                  </p>
                ) : (
                  <>
                    <TableSurface id="table-allocation-recipients">
                      <StandardTable>
                        <StandardTableHead>
                          <tr>
                            <StandardHeadCell className="w-[148px]">
                              Rider
                            </StandardHeadCell>
                            <StandardHeadCell>
                              Wallet
                            </StandardHeadCell>
                            <StandardHeadCell>
                              Amount
                            </StandardHeadCell>
                            <StandardHeadCell>
                              Credit
                            </StandardHeadCell>
                            <StandardHeadCell>
                              Push
                            </StandardHeadCell>
                            <StandardHeadCell>
                              Contact
                            </StandardHeadCell>
                            <StandardHeadCell className="sticky-actions-head text-right">
                              Actions
                            </StandardHeadCell>
                          </tr>
                        </StandardTableHead>
                        <tbody className="divide-y divide-border">
                          {recipients.data.items.map(
                            ({
                              batchId,
                              recipient: item,
                            }) => (
                              <tr
                                key={item.id}
                                className="hover:bg-muted/40"
                              >
                                <td className="px-4 py-2 text-xs font-medium text-foreground">
                                  <button
                                    type="button"
                                    className={`text-left ${LINK_STYLE_1}`}
                                    onClick={() =>
                                      setRiderId(
                                        item.userId,
                                      )
                                    }
                                    aria-label={`View ${item.name}`}
                                  >
                                    {item.name}
                                  </button>
                                </td>
                                <td className="px-4 py-2 whitespace-nowrap">
                                  <button
                                    type="button"
                                    className={`font-mono ${LINK_STYLE_1}`}
                                    aria-label={`Audit wallet ${item.walletHandle ?? item.name}`}
                                    onClick={() =>
                                      setInspectedWallet(
                                        item,
                                      )
                                    }
                                  >
                                    {item.walletHandle
                                      ? `@${item.walletHandle}`
                                      : 'View wallet'}
                                  </button>
                                </td>
                                <td
                                  className="px-4 py-2 whitespace-nowrap text-xs"
                                  title={
                                    item.ledgerId
                                      ? `Ledger ${item.ledgerId}`
                                      : undefined
                                  }
                                >
                                  {formatMoney(item.amount)}
                                </td>
                                <td className="px-4 py-2 text-xs">
                                  <StatusPill
                                    status={item.status}
                                    tone={
                                      item.status ===
                                      'credited'
                                        ? 'success'
                                        : undefined
                                    }
                                  />
                                  {item.failureCode && (
                                    <p className="mt-1 text-muted-foreground">
                                      {formatStatus(
                                        item.failureCode,
                                      )}
                                    </p>
                                  )}
                                  {item.claimExpiresAt && (
                                    <p className="mt-1 text-muted-foreground">
                                      Claim by{' '}
                                      {formatDate(
                                        item.claimExpiresAt,
                                      )}
                                    </p>
                                  )}
                                </td>
                                <td className="px-4 py-2 text-xs">
                                  <StatusPill
                                    status={item.pushStatus}
                                  />
                                </td>
                                <td className="px-4 py-2 text-xs">
                                  {item.contactStatus ? (
                                    <>
                                      <StatusPill
                                        status={
                                          item.contactStatus
                                        }
                                      />
                                      <span className="mt-1 ml-1 text-foreground">
                                        {formatStatus(
                                          item.contactChannel?.toLocaleUpperCase() ??
                                            'NOT SELECTED',
                                          'Not selected',
                                        )}
                                      </span>
                                    </>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className="sticky-actions-cell px-4 py-2 text-right text-xs">
                                  <RowActionsMenu
                                    items={[
                                      {
                                        label:
                                          'Review allocation',
                                        onSelect: () =>
                                          setBatchId(
                                            batchId,
                                          ),
                                      },
                                      {
                                        label:
                                          'View Wallet',
                                        onSelect: () =>
                                          setInspectedWallet(
                                            item,
                                          ),
                                      },
                                      ...(item.status ===
                                      'credited'
                                        ? [
                                            {
                                              label:
                                                'Inspect / deallocate unused credit',

                                              onSelect:
                                                () =>
                                                  setDeallocation(
                                                    {
                                                      userId:
                                                        item.userId,
                                                      recipientId:
                                                        item.id,
                                                    },
                                                  ),
                                            },
                                          ]
                                        : []),
                                    ]}
                                  />
                                </td>
                              </tr>
                            ),
                          )}
                        </tbody>
                      </StandardTable>
                    </TableSurface>
                  </>
                )}
                <DataPagination
                  page={page}
                  pageSize={20}
                  totalCount={count}
                  totalPages={Math.max(
                    1,
                    Math.ceil(count / 20),
                  )}
                  canPrev={page > 1}
                  canNext={page * 20 < count}
                  onPrev={() => setPage(page - 1)}
                  onNext={() => setPage(page + 1)}
                />
              </>
            )
          )}
          <div className="flex justify-end gap-3 pt-4 border-t">
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>
      </AdminSidePanel>
      {batchId && (
        <WalletAllocationPanel
          key={batchId}
          initialBatchId={batchId}
          onClose={() => {
            setBatchId(undefined);
            void recipients.refetch();
          }}
        />
      )}
      {inspectedWallet && (
        <WalletAuditDrawer
          wallet={inspectedWallet}
          onClose={() => setInspectedWallet(undefined)}
        />
      )}
      {deallocation && (
        <WalletDeallocationPanel
          {...deallocation}
          onClose={() => {
            setDeallocation(undefined);
            void recipients.refetch();
          }}
        />
      )}
      {riderId && (
        <RiderDetailsDialog
          riderId={riderId}
          onClose={() => setRiderId(undefined)}
        />
      )}
    </>
  );
}
