import { useDeferredValue, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { searchWalletAllocationAudience } from '../api';
import type { WalletAudienceMember } from '../types';
import { formatMoney } from '../utils/formatters';
import {
  InputControl,
  TextInputField,
} from './form-controls';
import { DataPagination } from './data-page-primitives';

/** Uses the allocation panel's cross-page selection and recipient row shell. */
export function WalletRecipientSelector({
  value,
  onChange,
  disabled = false,
}: {
  value: WalletAudienceMember[];
  onChange: (members: WalletAudienceMember[]) => void;
  disabled?: boolean;
}) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const term = useDeferredValue(search);
  const filter = { search: term.trim() || undefined };
  const audience = useQuery({
    queryKey: [
      'adminWallets',
      'allocationAudience',
      filter,
      page,
    ],
    queryFn: ({ signal }) =>
      searchWalletAllocationAudience(filter, page, signal),
  });
  const totalCount = audience.data?.totalCount ?? 0;
  return (
    <fieldset
      disabled={disabled}
      className="space-y-3"
    >
      <TextInputField
        label="Search name, wallet handle, phone, email or user ID"
        value={search}
        onChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
      />
      <div
        className="flex flex-wrap gap-2"
        aria-label="Selected riders"
      >
        {value.map((member) => (
          <button
            key={member.userId}
            type="button"
            className="btn-secondary"
            aria-label={`Remove ${member.name}`}
            onClick={() =>
              onChange(
                value.filter(
                  (item) => item.userId !== member.userId,
                ),
              )
            }
          >
            {member.name} ×
          </button>
        ))}
      </div>
      {audience.isFetching ? (
        <p
          role="status"
          className="text-xs"
        >
          Searching riders…
        </p>
      ) : audience.isError ? (
        <p
          role="alert"
          className="text-xs text-destructive"
        >
          Rider search is unavailable. Try again.
        </p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {totalCount.toLocaleString()} eligible active
            riders. {value.length} selected across pages.
          </p>
          <div className="divide-y divide-border rounded-md border border-border">
            {audience.data?.items.map((member) => (
              <label
                key={member.userId}
                className="flex items-start gap-2 p-3 text-xs"
              >
                <InputControl
                  type="checkbox"
                  checked={value.some(
                    (item) => item.userId === member.userId,
                  )}
                  onChange={(event) =>
                    onChange(
                      event.target.checked
                        ? [...value, member]
                        : value.filter(
                            (item) =>
                              item.userId !== member.userId,
                          ),
                    )
                  }
                />
                <span className="min-w-0">
                  <span className="font-medium">
                    {member.name}
                  </span>{' '}
                  <span className="text-muted-foreground">
                    @{member.walletHandle}
                  </span>
                  <span className="mt-1 block text-muted-foreground">
                    Balance {formatMoney(member.balance)} ·
                    Rating {member.rating} · {member.trips}{' '}
                    trips · Spend{' '}
                    {formatMoney(member.spend)}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <DataPagination
            page={page}
            pageSize={20}
            totalCount={totalCount}
            totalPages={Math.max(
              1,
              Math.ceil(totalCount / 20),
            )}
            canPrev={page > 1}
            canNext={page * 20 < totalCount}
            onPrev={() => setPage(page - 1)}
            onNext={() => setPage(page + 1)}
          />
        </>
      )}
    </fieldset>
  );
}
