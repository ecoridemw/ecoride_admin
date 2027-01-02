import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getPayChanguAccountBalanceHealth,
  getPlatformFunding,
  getPlatformFundingOptions,
  initiatePlatformFunding,
  listPlatformFunding,
  verifyPlatformFunding,
} from '../api';
import type { PlatformFundingRequest } from '../types';
import { useAuth } from '../context/auth-context';
import { hasAdminTier } from '../utils/admin-access';
import { formatDate, formatMoney } from '../utils/formatters';
import { createRequestId } from '../utils/request-id';
import { AdminSidePanel } from './admin-side-panel';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';
import { ClickableSelectorTab } from './clickable-selector-tabs';
import { DataSelector } from './data-selector';
import { TextInputField } from './form-controls';

function fundingError(error: unknown) {
  const response = (
    error as {
      response?: {
        status?: number;
        data?: { error?: string };
      };
    }
  )?.response;
  return response?.status && [400, 403, 409, 429].includes(response.status)
    ? (response.data?.error ?? 'Check the deposit details.')
    : 'The deposit request could not be confirmed. Check recent deposits or retry this same request before starting another.';
}

export function PlatformFundingPanel({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const canDeposit = hasAdminTier(user, 'super_admin');
  const cache = useQueryClient();
  const [tab, setTab] = useState<'momo' | 'bank' | 'recent'>('momo');
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState('');
  const [provider, setProvider] = useState('');
  const [review, setReview] = useState<PlatformFundingRequest>();
  const [paymentId, setPaymentId] = useState<string>();
  const [copyMessage, setCopyMessage] = useState('');
  const options = useQuery({
    queryKey: ['platformFunding', 'options'],
    queryFn: ({ signal }) => getPlatformFundingOptions(signal),
  });
  const recent = useQuery({
    queryKey: ['platformFunding', 'recent'],
    queryFn: ({ signal }) => listPlatformFunding(signal),
    enabled: tab === 'recent',
    refetchInterval: 10000,
  });
  const payment = useQuery({
    queryKey: ['platformFunding', 'payment', paymentId],
    enabled: !!paymentId,
    refetchInterval: 5000,
    queryFn: ({ signal }) => {
      if (!paymentId) throw new Error('No deposit selected');
      return getPlatformFunding(paymentId, signal);
    },
  });
  const balance = useQuery({
    queryKey: ['payChanguAccountBalance'],
    queryFn: getPayChanguAccountBalanceHealth,
    staleTime: 60000,
  });
  const deposit = useMutation({
    mutationFn: initiatePlatformFunding,
    onSuccess: (value) => {
      cache.setQueryData(
        ['platformFunding', 'payment', value.paymentId],
        value,
      );
      setPaymentId(value.paymentId);
      void cache.invalidateQueries({
        queryKey: ['platformFunding', 'recent'],
      });
    },
  });
  const verify = useMutation({
    mutationFn: verifyPlatformFunding,
    onSuccess: (value) => {
      cache.setQueryData(
        ['platformFunding', 'payment', value.paymentId],
        value,
      );
      void cache.invalidateQueries({
        queryKey: ['payChanguAccountBalance'],
      });
    },
  });
  const busy = deposit.isPending || verify.isPending;
  const error = deposit.error || verify.error;
  const paymentTerminal =
    !!payment.data &&
    ['completed', 'failed', 'cancelled'].includes(payment.data.status);
  return (
    <AdminSidePanel
      labelledBy="platform-funding-title"
      onClose={onClose}
      closeDisabled={busy}
      size="md"
    >
      <header className="flex items-start justify-between gap-2 border-b border-border p-4">
        <div className="min-w-0">
          <h2
            id="platform-funding-title"
            className="text-base font-medium"
          >
            Deposit Into Wallet
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Add money to our account at our payment provider.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="btn-secondary shrink-0"
        >
          Close
        </button>
      </header>
      <div className="space-y-4 p-4 text-sm max-sm:text-xs">
        <section
          className="rounded-md border border-border p-3 text-xs max-sm:!rounded-none max-sm:border-0 max-sm:p-0"
          aria-label="Merchant balance"
        >
          <p>
            Main balance:{' '}
            {balance.data?.mainBalance == null
              ? 'Unavailable'
              : formatMoney(balance.data.mainBalance)}
          </p>
          <p>
            Collection balance:{' '}
            {balance.data?.collectionBalance == null
              ? 'Unavailable'
              : formatMoney(balance.data.collectionBalance)}
          </p>
          <p className="my-2 text-muted-foreground">
            Mobile-money collection may require settlement before funds become
            available for payouts. Bank deposits use the static merchant account
            below.
          </p>
          <button
            type="button"
            className="btn-secondary"
            disabled={balance.isFetching}
            onClick={() => void balance.refetch()}
          >
            Refresh merchant balance
          </button>
        </section>
        {options.isError ? (
          <p role="alert">
            Deposit options are unavailable. The API or merchant configuration
            may need updating.
          </p>
        ) : options.isPending ? (
          <p role="status">Loading deposit options…</p>
        ) : (
          <>
            {options.data.mockMode && (
              <p
                role="status"
                className="rounded-md border border-border p-3 max-sm:!rounded-none max-sm:border-0 max-sm:p-0"
              >
                Test mode: these payment requests do not fund the live merchant
                account.
              </p>
            )}
            <ClickableSelectorTab
              items={[
                { value: 'momo', label: 'Mobile money' },
                { value: 'bank', label: 'Bank deposit' },
                {
                  value: 'recent',
                  label: 'Recent deposits',
                },
              ]}
              activeValue={tab}
              onChange={(value) => {
                if (!busy) {
                  setTab(value);
                  verify.reset();
                }
              }}
              ariaLabel="Platform deposit method"
            />
            {error && (
              <p
                role="alert"
                className="text-xs text-destructive"
              >
                {fundingError(error)}
              </p>
            )}
            {tab === 'bank' &&
              (options.data.bankDepositEnabled && options.data.bankDetails ? (
                <section className="space-y-3">
                  <h3 className="font-medium">
                    Our account at our payment provider
                  </h3>
                  <dl className="space-y-2 rounded-md border border-border p-4 text-xs max-sm:!rounded-none max-sm:border-0 max-sm:p-0">
                    <div>
                      <dt className="text-muted-foreground">Bank</dt>
                      <dd>{options.data.bankDetails.bankName}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Account name</dt>
                      <dd>{options.data.bankDetails.accountName}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Account number</dt>
                      <dd className="break-all font-mono">
                        {options.data.bankDetails.accountNumber}
                      </dd>
                    </div>
                    {options.data.bankDetails.reference && (
                      <div>
                        <dt className="text-muted-foreground">
                          Transfer reference
                        </dt>
                        <dd>{options.data.bankDetails.reference}</dd>
                      </div>
                    )}
                  </dl>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          options.data.bankDetails?.accountNumber ?? '',
                        );
                        setCopyMessage('Account number copied.');
                      } catch {
                        setCopyMessage(
                          'Copy is unavailable. Select and copy the account number above.',
                        );
                      }
                    }}
                  >
                    Copy account number
                  </button>
                  {copyMessage && (
                    <p
                      role="status"
                      className="text-xs"
                    >
                      {copyMessage}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Use an instant bank transfer. These details belong to the
                    platform merchant account and do not expire per deposit.
                    After sending funds, refresh the merchant balance and check
                    the provider’s transaction record.
                  </p>
                </section>
              ) : (
                <p
                  className="text-xs"
                  role="status"
                >
                  Our bank details for deposits are missing. Before you enable
                  bank deposits, add the verified ones from our payment provider
                  (Balances → Bank Details).
                </p>
              ))}
            {tab === 'momo' &&
              !paymentId &&
              (!options.data.mobileMoneyEnabled ? (
                <p
                  role="status"
                  className="text-xs"
                >
                  Platform mobile-money deposits are not enabled in this
                  environment.
                </p>
              ) : !canDeposit ? (
                <p className="text-xs">
                  A super administrator is required to initiate a mobile-money
                  deposit.
                </p>
              ) : review ? (
                <section className="space-y-4">
                  <h3 className="font-medium">Confirm platform deposit</h3>
                  <p>
                    Request {formatMoney(review.amount)} from{' '}
                    {review.phoneNumber} using{' '}
                    {
                      options.data.providers.find(
                        (item) => item.code === review.providerCode,
                      )?.name
                    }
                    .
                  </p>
                  <p className="text-xs text-muted-foreground">
                    When you confirm, we send a mobile-money prompt to this
                    number. The money goes to our collection account at our
                    payment provider.
                  </p>
                </section>
              ) : (
                <form
                  id="platform-deposit-form"
                  className="space-y-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    setReview({
                      requestId: createRequestId(),
                      amount: Number(amount),
                      phoneNumber: phone,
                      providerCode: provider,
                    });
                    deposit.reset();
                  }}
                >
                  <TextInputField
                    label="Deposit amount (MWK)"
                    type="number"
                    min="0.01"
                    max={options.data.maxAmount}
                    step="0.01"
                    required
                    value={amount}
                    onChange={setAmount}
                  />
                  <DataSelector
                    label="Mobile-money provider"
                    value={provider}
                    onChange={setProvider}
                    options={options.data.providers.map((item) => ({
                      value: item.code,
                      label: item.name,
                    }))}
                  />
                  <TextInputField
                    label="Mobile-money number"
                    type="tel"
                    required
                    value={phone}
                    onChange={setPhone}
                    placeholder="+265…"
                  />
                </form>
              ))}
            {tab === 'recent' &&
              (recent.isPending ? (
                <p role="status">Loading deposits…</p>
              ) : recent.isError ? (
                <p role="alert">Recent deposits are unavailable.</p>
              ) : (
                <section>
                  <p className="mb-2 text-xs text-muted-foreground">
                    Latest 50 mobile-money platform deposits. The Transactions
                    page contains the full audit history. Bank transfers are
                    tracked in the provider’s merchant account.
                  </p>
                  {recent.data.length === 0 && (
                    <p className="text-xs">No platform deposits yet.</p>
                  )}
                  <div className="divide-y divide-border">
                    {recent.data.map((item) => (
                      <button
                        key={item.paymentId}
                        type="button"
                        className="block w-full py-3 text-left text-xs hover:bg-muted"
                        onClick={() => {
                          setPaymentId(item.paymentId);
                          setTab('momo');
                          verify.reset();
                        }}
                      >
                        <span className="font-medium">
                          {formatMoney(item.amount)} ·{' '}
                          {item.status.replace(/_/g, ' ')}
                        </span>
                        <span className="block">
                          {formatDate(item.createdAt)} · {item.reference}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            {tab === 'momo' && paymentId && (
              <section className="space-y-3 rounded-md border border-border p-4 max-sm:!rounded-none max-sm:border-0 max-sm:p-0">
                {payment.isPending ? (
                  <p role="status">Loading deposit…</p>
                ) : payment.isError ? (
                  <p role="alert">
                    Deposit status is unavailable. Retry checking this deposit
                    before starting another.
                  </p>
                ) : (
                  <>
                    <h3 className="font-medium">
                      {formatMoney(payment.data.amount)} ·{' '}
                      {payment.data.status.replace(/_/g, ' ')}
                    </h3>
                    <p className="text-xs">{payment.data.message}</p>
                    <p className="break-all font-mono text-xs">
                      Reference: {payment.data.reference}
                    </p>
                  </>
                )}
              </section>
            )}
            {tab === 'momo' &&
              (paymentId
                ? canDeposit || paymentTerminal
                : options.data.mobileMoneyEnabled && canDeposit) && (
                <div className={`${PANEL_BOTTOM_STYLE} max-sm:flex-wrap`}>
                  {!paymentId && review && (
                    <>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={busy || deposit.isError}
                        onClick={() => setReview(undefined)}
                      >
                        Edit details
                      </button>
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={busy}
                        onClick={() => deposit.mutate(review)}
                      >
                        {deposit.isPending
                          ? 'Sending request…'
                          : deposit.isError
                            ? 'Retry same deposit request'
                            : 'Confirm and send mobile-money prompt'}
                      </button>
                    </>
                  )}
                  {!paymentId && !review && (
                    <button
                      type="submit"
                      form="platform-deposit-form"
                      className="btn-primary"
                      disabled={!provider || !phone}
                    >
                      Review deposit
                    </button>
                  )}
                  {paymentId && canDeposit && (
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={busy}
                      onClick={() => verify.mutate(paymentId)}
                    >
                      {verify.isPending
                        ? 'Checking provider…'
                        : 'Check with our payment provider'}
                    </button>
                  )}
                  {paymentId && paymentTerminal && (
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={busy}
                      onClick={() => {
                        setPaymentId(undefined);
                        setReview(undefined);
                        deposit.reset();
                        verify.reset();
                      }}
                    >
                      Start another deposit
                    </button>
                  )}
                </div>
              )}
          </>
        )}
      </div>
    </AdminSidePanel>
  );
}
