import { Fragment, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AdminPeriodSelector,
  useAdminPeriod,
} from '../../components/admin-period-selector';
import { AdminUserDetailsDialog } from '../../components/admin-user-details-dialog';
import { DetailItem } from '../../components/detail-item';
import { InputControl } from '../../components/form-controls';
import { TABLE_STYLE_ROW_ACTIONS } from '@/components/row-actions-menu';
import {
  DataCard,
  DataCardHeader,
  DataPagination,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../../components';
import type { StandardTableSort } from '../../components/data-page-primitives';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import {
  getAdminActions,
  type AdminActionLogEntry,
  type GetAdminActionsQuery,
} from '../../api';
import { formatDate } from '../../utils/formatters';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';
import { EcorideSearchIcon } from '@/icons-barrel';

// Entity types written by admin actions (audit_logs.entity_type and ride events).
const entityTypeOptions = [
  { value: '', label: 'All entities' },
  { value: 'Ride', label: 'Rides' },
  { value: 'driver', label: 'Drivers' },
  { value: 'Vehicle', label: 'Vehicles' },
  { value: 'VehicleDocument', label: 'Vehicle documents' },
  { value: 'Promotion', label: 'Promotions' },
  {
    value: 'SpecialRewardCampaign',
    label: 'Special rewards',
  },
  {
    value: 'WalletAllocationBatch',
    label: 'Wallet allocations',
  },
  {
    value: 'WalletDeallocation',
    label: 'Wallet deallocations',
  },
  {
    value: 'RestrictedCreditReconciliation',
    label: 'Restricted credit',
  },
  {
    value: 'DriverOwingForgivenessOperation',
    label: 'Owing forgiveness',
  },
  {
    value: 'DriverBalanceAdjustment',
    label: 'Driver balance adjustments',
  },
  {
    value: 'system_configuration',
    label: 'System configurations',
  },
  { value: 'pricing_rule', label: 'Pricing rules' },
  {
    value: 'corporate_invoice',
    label: 'Corporate invoices',
  },
  {
    value: 'corporate_payment',
    label: 'Corporate payments',
  },
  {
    value: 'AdminMessageCampaign',
    label: 'Message campaigns',
  },
  {
    value: 'AdminMessageWidgetImage',
    label: 'Message widget images',
  },
  { value: 'RiderImportReview', label: 'Rider imports' },
  {
    value: 'MarketingShowcaseCard',
    label: 'Marketing showcases',
  },
  {
    value: 'DriverTracking',
    label: 'Driver tracking access',
  },
  { value: 'PlatformFunding', label: 'Platform funding' },
];

const TABLE_COLUMN_COUNT = 6;

function formatLabel(value: string): string {
  const words = value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function formatJsonValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value || '—';
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  return JSON.stringify(value);
}

// Server JSON is untrusted: render plain objects as label/value pairs and anything else as one value.
function JsonDetails({
  value,
  emptyText,
}: {
  value: unknown;
  emptyText: string;
}) {
  if (
    value === null ||
    value === undefined ||
    (isRecord(value) && Object.keys(value).length === 0)
  ) {
    return <p className="text-xs text-muted-foreground">{emptyText}</p>;
  }
  if (!isRecord(value)) {
    return (
      <p className="break-words font-mono text-[12px] text-foreground">
        {formatJsonValue(value)}
      </p>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 xl:grid-cols-4">
      {Object.entries(value).map(([key, entry]) => (
        <DetailItem
          key={key}
          label={formatLabel(key)}
          value={formatJsonValue(entry)}
          mono={!isRecord(entry) && typeof entry !== 'string'}
        />
      ))}
    </div>
  );
}

function DetailSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-foreground">{title}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {children}
      </div>
    </div>
  );
}

function JsonSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-foreground">{title}</p>
      {children}
    </div>
  );
}

function isSafeLink(url: string | null): url is string {
  return url !== null && /^https?:\/\//i.test(url);
}

function ActionDetailsPanel({ action }: { action: AdminActionLogEntry }) {
  return (
    <div className="space-y-5 bg-background/80 p-4 max-sm:px-0">
      <DetailSection title="Action">
        <DetailItem
          label="Action"
          value={formatLabel(action.action)}
        />
        <DetailItem
          label="Acted At"
          value={formatDate(action.actedAt)}
          mono
        />
        <DetailItem
          label="Entity"
          value={formatLabel(action.entityType)}
        />
        <DetailItem
          label="Entity ID"
          value={action.entityId}
          mono
        />
        {action.oldStatus || action.newStatus ? (
          <DetailItem
            label="Status Change"
            value={`${formatLabel(action.oldStatus ?? 'unknown')} → ${formatLabel(action.newStatus ?? 'unknown')}`}
          />
        ) : null}
        <DetailItem
          label="Source"
          value={
            action.source === 'ride_event'
              ? 'Ride event log'
              : 'Admin audit log'
          }
        />
        <DetailItem
          label="Log ID"
          value={action.id}
          mono
        />
      </DetailSection>

      <DetailSection title="Actor">
        <DetailItem
          label="Name"
          value={action.actorName}
        />
        <DetailItem
          label="Email"
          value={action.actorEmail}
        />
        <DetailItem
          label="Actor ID"
          value={action.actorId}
          mono
        />
        <DetailItem
          label="IP Address"
          value={action.ipAddress}
          mono
        />
        <DetailItem
          label="User Agent"
          value={action.userAgent}
        />
      </DetailSection>

      <JsonSection title="Comment">
        <p className="whitespace-pre-wrap break-words text-xs text-foreground">
          {action.comment || '—'}
        </p>
      </JsonSection>

      <JsonSection title="State before action">
        <JsonDetails
          value={action.beforeState}
          emptyText="No prior state was recorded for this action."
        />
      </JsonSection>

      <JsonSection title="Recorded changes">
        <JsonDetails
          value={action.changes}
          emptyText="No change details were recorded."
        />
      </JsonSection>

      <JsonSection title="Attachments">
        {action.attachments.length === 0 ? (
          <p className="text-xs text-muted-foreground">No attachments.</p>
        ) : (
          <ul className="space-y-1 text-xs">
            {action.attachments.map((attachment, index) => (
              <li key={`${attachment.name}-${index}`}>
                {isSafeLink(attachment.url) ? (
                  <a
                    href={attachment.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                  >
                    {attachment.name}
                  </a>
                ) : (
                  <span className="text-foreground">{attachment.name}</span>
                )}
                {attachment.contentType ? (
                  <span className="pl-2 text-muted-foreground">
                    {attachment.contentType}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </JsonSection>
    </div>
  );
}

export default function AdminActionsPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [entityType, setEntityType] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [sort, setSort] = useState<StandardTableSort>({
    key: 'actedAt',
    direction: 'descending',
  });
  const { period, setPeriod, bounds } = useAdminPeriod({
    preset: 'month',
    from: '',
    to: '',
  });
  const [expandedActionId, setExpandedActionId] = useState<string | null>(null);
  const [adminId, setAdminId] = useState<string>();
  const entityMenu = useDropdownMenu();
  const { fromUtc, toUtc } = bounds;

  const resetView = () => {
    setPage(1);
    setExpandedActionId(null);
  };

  const filters: GetAdminActionsQuery = {
    page,
    pageSize,
    entityType: entityType || undefined,
    search: searchTerm.trim() || undefined,
    fromUtc,
    toUtc,
    sort: sort.key as GetAdminActionsQuery['sort'],
    direction: sort.direction === 'ascending' ? 'asc' : 'desc',
  };
  const query = useQuery({
    queryKey: adminQueryKeys.adminActions.list(filters),
    queryFn: ({ signal }) => getAdminActions(filters, signal),
    enabled: !bounds.error,
    refetchInterval: adminPollingTiers.standard,
  });

  const actions = query.data?.items ?? [];
  const totalCount = query.data?.totalCount ?? 0;
  const totalPages = Math.ceil(totalCount / pageSize) || 1;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Admin Actions"
        subtitle="Every administrator action, with the entity state before it, the actor and any comment or attachment."
      />

      {query.data && !query.data.canViewAllActions ? (
        <p
          className="rounded-md border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0"
          role="status"
        >
          You can see all administrator ride actions and your own account-level
          actions. Super administrators can see every action.
        </p>
      ) : null}

      <DataCard>
        <DataCardHeader>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-[220px_minmax(0,1fr)_auto] lg:items-end">
            <SelectorMenu
              menuRef={entityMenu.menuRef}
              isOpen={entityMenu.isOpen}
              ariaLabel="Filter by entity"
              selectedValue={entityType}
              selectedLabel={
                entityTypeOptions.find((option) => option.value === entityType)
                  ?.label ?? 'All entities'
              }
              options={entityTypeOptions}
              menuClassName="max-h-72 overflow-y-auto"
              onToggle={entityMenu.toggleMenu}
              onSelect={(value) => {
                setEntityType(value);
                resetView();
                entityMenu.closeMenu();
              }}
              wrapperClassName="w-full"
            />

            <div className="relative">
              <InputControl
                type="text"
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  resetView();
                }}
                placeholder="Search action, entity, comment, admin name or email, or an ID"
                className="input-corporate rounded-full"
                style={{ paddingLeft: '2.6rem' }}
              />
              <EcorideSearchIcon
                sx={{ fontSize: 16 }}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setEntityType('');
                setSearchTerm('');
                setPeriod({
                  preset: 'month',
                  from: '',
                  to: '',
                });
                resetView();
              }}
              className="h-9 rounded-md border border-border bg-background px-4 text-xs font-medium text-foreground hover:bg-muted max-sm:min-h-11"
            >
              Reset
            </button>
          </div>

          <AdminPeriodSelector
            label="Admin actions"
            value={period}
            onChange={(next) => {
              setPeriod(next);
              resetView();
            }}
          />
        </DataCardHeader>

        {bounds.error ? null : query.isLoading ? (
          <div className="p-6 text-xs text-muted-foreground">
            Loading admin actions...
          </div>
        ) : query.isError ? (
          <div className="p-6 text-xs text-red-600">
            Failed to load admin actions.
          </div>
        ) : actions.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-10 text-center text-xs text-muted-foreground max-sm:rounded-none max-sm:border-0 max-sm:p-4">
            No admin actions found for this filter set.
          </div>
        ) : (
          <ResponsiveDataSurface
            className="border-0 bg-transparent shadow-none"
            mobile={actions.map((action) => {
              const rowId = `${action.source}:${action.id}`;
              const isExpanded = expandedActionId === rowId;
              const toggle = () =>
                setExpandedActionId((current) =>
                  current === rowId ? null : rowId,
                );
              return (
                <Fragment key={rowId}>
                  <div
                    className="admin-mobile-data-card cursor-pointer"
                    role="button"
                    tabIndex={0}
                    aria-expanded={isExpanded}
                    onClick={toggle}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        toggle();
                      }
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 break-words text-xs font-medium text-foreground">
                        {formatLabel(action.action)}
                      </p>
                      <p className="shrink-0 font-mono text-xs text-muted-foreground">
                        {formatDate(action.actedAt)}
                      </p>
                    </div>
                    <p className="admin-mobile-stat-value">
                      {formatLabel(action.entityType)}
                    </p>
                    <p className="admin-mobile-stat-label break-all font-mono">
                      {action.entityId}
                    </p>
                    <p className="admin-mobile-stat-value">
                      {action.actorId ? (
                        <button
                          type="button"
                          className="text-left font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                          onClick={(event) => {
                            event.stopPropagation();
                            setAdminId(action.actorId ?? undefined);
                          }}
                        >
                          {action.actorName || 'Unknown admin'}
                        </button>
                      ) : (
                        'System'
                      )}
                    </p>
                    <p className="admin-mobile-stat-label break-words">
                      {action.comment || '—'}
                      {action.attachments.length > 0
                        ? ` · ${action.attachments.length} attachment${action.attachments.length === 1 ? '' : 's'}`
                        : ''}
                    </p>
                  </div>
                  {isExpanded ? <ActionDetailsPanel action={action} /> : null}
                </Fragment>
              );
            })}
            desktop={
              <TableSurface id="table-admin-actions-log">
                <StandardTable
                  sortMode="server"
                  sort={sort}
                  onSortChange={(next) => {
                    setSort(next);
                    resetView();
                  }}
                >
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell
                        sortKey="actedAt"
                        className="w-[150px]"
                      >
                        Acted At
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="action"
                        className="w-[190px]"
                      >
                        Action
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="entityType"
                        className="w-[170px]"
                      >
                        Entity
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortable={false}
                        className="w-[150px]"
                      >
                        Actor
                      </StandardHeadCell>
                      <StandardHeadCell sortable={false}>
                        Comment
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortable={false}
                        className={TABLE_STYLE_ROW_ACTIONS}
                      >
                        Actions
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {actions.map((action) => {
                      const rowId = `${action.source}:${action.id}`;
                      const isExpanded = expandedActionId === rowId;
                      const toggle = () =>
                        setExpandedActionId((current) =>
                          current === rowId ? null : rowId,
                        );
                      return (
                        <Fragment key={rowId}>
                          <tr
                            className="cursor-pointer text-xs hover:bg-muted/40"
                            onClick={toggle}
                          >
                            <td className="px-4 py-2 font-mono text-xs text-muted-foreground">
                              {formatDate(action.actedAt)}
                            </td>
                            <td className="px-4 py-2 font-medium text-foreground">
                              {formatLabel(action.action)}
                            </td>
                            <td className="px-4 py-2 text-foreground">
                              <span className="block">
                                {formatLabel(action.entityType)}
                              </span>
                              <span className="block truncate font-mono text-[11px] text-muted-foreground">
                                {action.entityId}
                              </span>
                            </td>
                            <td className="px-4 py-2 text-foreground">
                              {action.actorId ? (
                                <button
                                  type="button"
                                  className="text-left font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setAdminId(action.actorId ?? undefined);
                                  }}
                                >
                                  {action.actorName || 'Unknown admin'}
                                </button>
                              ) : (
                                'System'
                              )}
                            </td>
                            <td className="truncate px-4 py-2 text-muted-foreground">
                              {action.comment || '—'}
                              {action.attachments.length > 0
                                ? ` · ${action.attachments.length} attachment${action.attachments.length === 1 ? '' : 's'}`
                                : ''}
                            </td>
                            <td className="sticky-actions-cell px-4 py-2 text-right">
                              <RowActionsMenu
                                items={[
                                  {
                                    label: isExpanded
                                      ? 'Hide Details'
                                      : 'View Details',
                                    onSelect: toggle,
                                  },
                                ]}
                              />
                            </td>
                          </tr>
                          {isExpanded ? (
                            <tr className="bg-muted/30">
                              <td
                                className="p-0 text-xs text-muted-foreground"
                                colSpan={TABLE_COLUMN_COUNT}
                              >
                                <ActionDetailsPanel action={action} />
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        )}

        <DataPagination
          page={page}
          totalPages={totalPages}
          canPrev={page > 1}
          canNext={page < totalPages}
          onPrev={() => {
            setPage((current) => Math.max(1, current - 1));
            setExpandedActionId(null);
          }}
          onNext={() => {
            setPage((current) => Math.min(totalPages, current + 1));
            setExpandedActionId(null);
          }}
          pageSize={pageSize}
          onPageSizeChange={(size) => {
            setPageSize(size);
            resetView();
          }}
          pageSizeOptions={[10, 20, 50, 100]}
          totalCount={totalCount}
        />
      </DataCard>

      {adminId ? (
        <AdminUserDetailsDialog
          key={adminId}
          userId={adminId}
          onClose={() => setAdminId(undefined)}
        />
      ) : null}
    </div>
  );
}
