import { CreationDrafts } from '../../components/creation-drafts';
import { useNavigate } from 'react-router-dom';
import {
  AdminPeriodSelector,
  useAdminPeriod,
} from '../../components/admin-period-selector';
import {
  saveCreationDraft,
  creationDraftError,
  type CreationDraft,
} from '../../creation-drafts-api';
import { createRequestId } from '../../utils/request-id';
import { Fragment, useId } from 'react';
import { CampaignAuditLog } from '../../components/campaign-audit-log';
import useMediaQuery from '@mui/material/useMediaQuery';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { useAdminDialog } from '../../context/admin-dialog-context';
import {
  InputControl,
  TextAreaControl,
} from '../../components/form-controls';
import { TABLE_STYLE_ROW_ACTIONS } from '@/components/row-actions-menu';
import { useEffect, useMemo, useState } from 'react';
import {
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import {
  getPromotions,
  createPromotion,
  updatePromotion,
  stopPromotion,
  getPromoStats,
} from '../../api';
import {
  DataCard,
  DataCardHeader,
  DateInputField,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  SelectorMenu,
  SplitDateTimeField,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../../components';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import type {
  Promotion,
  CreatePromotionRequest,
  UpdatePromotionRequest,
  PromotionDiscountType,
  PromotionCadenceType,
  PromotionPaymentMethods,
} from '../../types';
import {
  formatDate,
  formatDateForInput,
  formatLocalDateTimeForInput,
  formatMoney,
} from '../../utils/formatters';
import {
  adminQueryKeys,
  adminPollingTiers,
} from '../../utils/admin-query';
import { EcorideSearchIcon } from '@/icons-barrel';
import {
  PANEL_BOTTOM_STYLE,
  // SUBTITLE_STYLE_3,
  SUBTITLE_STYLE_4_SUPER,
  GRID_STYLE_PROMOS,
  SUBTITLE_STYLE_2,
} from '@/components/shared-classes-2';

// Some important enums and types for the promotions page
type ModalMode = 'closed' | 'create' | 'edit' | 'view';
type RideTypeView =
  | 'all_normal'
  | 'ecoride_fast'
  | 'ecoride_luxury'
  | 'ecoride_corporate'
  | 'all';
type PromotionStatusFilter =
  | 'all'
  | 'active'
  | 'paused'
  | 'stopped'
  | 'expired'
  | 'scheduled';

// Data structure for the promotion form, used for both creating and editing promotions
interface PromotionFormData {
  code: string;
  title: string;
  description: string;
  discountType: PromotionDiscountType;
  discountValue: string;
  maxDiscount: string;
  minRideFare: string;
  maxUsesPerUser: string;
  maxUsesPerUserPerCadence: string;
  cadenceType: PromotionCadenceType;
  startsOnDayPeriod: string;
  endsOnDayPeriod: string;
  minCompletedRidesForPush: string;
  totalMaxUses: string;
  icon: string;
  startsAt: string;
  expiresAt: string;
  eligibleRideTypes: string;
  eligiblePaymentMethods: PromotionPaymentMethods;
  isReferralPromo: boolean;
  sendRiderPushOverride: boolean;
}

// Default values for the promotion form when creating a new promotion
const defaultFormData: PromotionFormData = {
  code: '',
  title: '',
  description: '',
  discountType: 'percentage',
  discountValue: '',
  maxDiscount: '',
  minRideFare: '',
  maxUsesPerUser: '',
  maxUsesPerUserPerCadence: '',
  cadenceType: 'none',
  startsOnDayPeriod: '',
  endsOnDayPeriod: '',
  minCompletedRidesForPush: '5',
  totalMaxUses: '',
  icon: '🎉',
  startsAt: formatLocalDateTimeForInput(new Date()),
  expiresAt: '',
  eligibleRideTypes: 'all_normal',
  eligiblePaymentMethods: 'all',
  isReferralPromo: false,
  sendRiderPushOverride: true,
};

const CREATE_PROMOTION_DRAFT_KEY =
  'ecoride_draft_create_promotion';
const CREATE_PROMOTION_DRAFT_VERSION = 1;

export interface CreatePromotionDraft {
  version: number;
  formData: PromotionFormData;
  savedAt: string;
  sharedDraft?: CreationDraft<PromotionFormData>;
}

function hasPromotionDraftContent(
  form: PromotionFormData,
): boolean {
  return Boolean(
    form.code.trim() ||
    form.title.trim() ||
    form.description.trim() ||
    form.discountValue.trim() ||
    form.maxDiscount.trim() ||
    form.minRideFare.trim() ||
    form.maxUsesPerUser.trim() ||
    form.maxUsesPerUserPerCadence.trim() ||
    form.totalMaxUses.trim() ||
    form.expiresAt.trim() ||
    form.isReferralPromo ||
    form.eligiblePaymentMethods !== 'all',
  );
}

function readCreatePromotionDraft(): CreatePromotionDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(
      CREATE_PROMOTION_DRAFT_KEY,
    );
    if (!raw) return null;
    const parsed = JSON.parse(
      raw,
    ) as Partial<CreatePromotionDraft>;
    if (!parsed.formData) return null;
    return {
      version: CREATE_PROMOTION_DRAFT_VERSION,
      formData: {
        ...defaultFormData,
        ...parsed.formData,
      },
      sharedDraft: parsed.sharedDraft,
      savedAt:
        typeof parsed.savedAt === 'string'
          ? parsed.savedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writeCreatePromotionDraft(
  formData: PromotionFormData,
  sharedDraft?: CreationDraft<PromotionFormData>,
): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(
      CREATE_PROMOTION_DRAFT_KEY,
      JSON.stringify({
        formData,
        sharedDraft,
        version: CREATE_PROMOTION_DRAFT_VERSION,
        savedAt: new Date().toISOString(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

function removeCreatePromotionDraft(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(
      CREATE_PROMOTION_DRAFT_KEY,
    );
  } catch {
    // Ignore storage deletion errors
  }
}

// Options for the ride type filter in the promotion form, with labels and descriptions for each option
const rideTypeOptions: Array<{
  value: RideTypeView;
  label: string;
  description: string;
}> = [
  {
    value: 'all_normal',
    label: 'All Normal (Fast & Luxury)',
    description: 'Ecoride Fast and Luxury rides',
  },
  {
    value: 'ecoride_fast',
    label: 'Fast Only',
    description: 'Ecoride Fast rides only',
  },
  {
    value: 'ecoride_luxury',
    label: 'Luxury Only',
    description: 'Ecoride Luxury rides only',
  },
  {
    value: 'ecoride_corporate',
    label: 'Corporate Only',
    description: 'Ecoride Corporate rides only',
  },
  {
    value: 'all',
    label: 'All Rides (Fast, Luxury & Corporate)',
    description:
      'Includes all ride types: Fast, Luxury, and Corporate',
  },
];

const paymentMethodOptions: Array<{
  value: PromotionPaymentMethods;
  label: string;
  description: string;
}> = [
  {
    value: 'all',
    label: 'All Payment Methods',
    description: 'Cash, wallet and mobile money rides',
  },
  {
    value: 'cash',
    label: 'Cash Only',
    description:
      'Cash rides, including partial wallet payments',
  },
  {
    value: 'wallet',
    label: 'Wallet Only',
    description:
      'Wallet credit covers the full discounted fare',
  },
  {
    value: 'mobile_money',
    label: 'Mobile Money Only',
    description:
      'Mobile money rides, including partial wallet payments',
  },
];

const discountTypeOptions: Array<{
  value: PromotionDiscountType;
  label: string;
}> = [
  { value: 'percentage', label: 'Percentage (%)' },
  { value: 'fixed', label: 'Fixed Amount (K)' },
  { value: 'upgrade', label: 'Free Upgrade' },
];

const cadenceTypeOptions: Array<{
  value: PromotionCadenceType;
  label: string;
}> = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'daily', label: 'Daily' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'none', label: 'None' },
];

// Helper function to format promotion expiry dates in a user-friendly way,
// showing "No expiry" if there is no expiry date set
const formatPromotionDate = (dateStr: string | undefined) =>
  formatDate(dateStr, { emptyText: 'No expiry' });

function splitLocalDateTime(value: string): {
  date: string;
  time: string;
} {
  if (!value) return { date: '', time: '' };
  const [date, time] = value.split('T');
  return {
    date: date || '',
    time: (time || '').slice(0, 5),
  };
}

function mergeLocalDateTime(
  date: string,
  time: string,
): string {
  if (!date) return '';
  const normalizedTime = time || '00:00';
  return `${date}T${normalizedTime}`;
}

function promotionRideTypesLabel(value?: string): string {
  const normalized = value ?? 'all_normal';
  return (
    rideTypeOptions.find(
      (option) => option.value === normalized,
    )?.label ?? normalized.replace(/_/g, ' ')
  );
}

function promotionPaymentMethodsLabel(
  value?: PromotionPaymentMethods,
): string {
  return (
    paymentMethodOptions.find(
      (option) => option.value === (value ?? 'all'),
    )?.label ?? 'All Payment Methods'
  );
}

// Helper function to generate a badge text based on the promotion's discount type and value
function getDiscountBadge(
  type: PromotionDiscountType,
  value: number,
): string {
  switch (type) {
    case 'percentage':
      return `${value}% OFF`;
    case 'fixed':
      return `K${value} OFF`;
    case 'upgrade':
      return 'FREE UPGRADE';
    default:
      return `${value}`;
  }
}

// Helper function to determine the status of a promotion based on its properties and the current date
function getStatusBadge(promo: Promotion): {
  text: string;
  className: string;
} {
  const now = new Date();
  const startsAt = new Date(promo.startsAt);
  const expiresAt = promo.expiresAt
    ? new Date(promo.expiresAt)
    : null;

  if (promo.stoppedAt)
    return { text: 'Stopped', className: 'badge-red' };
  if (!promo.isActive) {
    return { text: 'Paused', className: 'badge-yellow' };
  }
  if (startsAt > now) {
    return { text: 'Scheduled', className: 'badge-blue' };
  }
  if (expiresAt && expiresAt < now) {
    return { text: 'Expired', className: 'badge-red' };
  }
  if (
    promo.totalMaxUses &&
    promo.usageCount >= promo.totalMaxUses
  ) {
    return {
      text: 'Limit Reached',
      className: 'badge-yellow',
    };
  }
  return { text: 'Active', className: 'badge-green' };
}

// Helper function to determine if a click event target is an interactive element
// (like a button or link) to prevent triggering row clicks when interacting with these elements
function isInteractiveTarget(
  target: EventTarget | null,
): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return Boolean(
    target.closest(
      'button, a, input, select, textarea, label',
    ),
  );
}

function PromotionSummary({
  promotion,
}: {
  promotion: Promotion;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span className="text-3xl">
          {promotion.icon || '🎉'}
        </span>
        <div>
          <h4 className={SUBTITLE_STYLE_4_SUPER}>
            {promotion.title}
            <span className="text-xs font-medium ml-2">
              {promotion.code}
            </span>
          </h4>
          <span
            className={`badge ${getStatusBadge(promotion).className} ml-auto`}
          >
            {getStatusBadge(promotion).text}
          </span>
          {/* <code className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded">
                      {promotion.code}
                    </code> */}
        </div>
      </div>
      <p className="pb-2 text-xs text-muted-foreground">
        {promotion.description}
      </p>
      <div className={GRID_STYLE_PROMOS}>
        <div>
          <div className="text-xs text-muted-foreground">
            Discount
          </div>
          <div className="font-medium">
            {getDiscountBadge(
              promotion.discountType,
              promotion.discountValue,
            )}
          </div>
        </div>
        {promotion.maxDiscount && (
          <div>
            <div className="text-xs text-muted-foreground">
              Max Discount
            </div>
            <div className="font-medium">
              K{promotion.maxDiscount}
            </div>
          </div>
        )}
        {promotion.minRideFare && (
          <div>
            <div className="text-xs text-muted-foreground">
              Min Ride Fare
            </div>
            <div className="font-medium">
              K{promotion.minRideFare}
            </div>
          </div>
        )}
        <div>
          <div className="text-xs text-muted-foreground">
            Usage Count
          </div>
          <div className="font-medium">
            {promotion.usageCount}
            {promotion.totalMaxUses &&
              ` / ${promotion.totalMaxUses}`}
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">
            Maximum Uses Per Rider Overall
          </div>
          <div className="font-medium">
            {promotion.maxUsesPerUser ?? 'Unlimited'}
          </div>
        </div>
        {promotion.cadenceType &&
          promotion.cadenceType !== 'none' && (
            <div>
              <div className="text-xs text-muted-foreground">
                Uses Per Rider Each Recurrence
              </div>
              <div className="font-medium">
                {promotion.maxUsesPerUserPerCadence ??
                  'Unlimited'}
              </div>
            </div>
          )}
        <div>
          <div className="text-xs text-muted-foreground">
            Starts At
          </div>
          <div className="font-medium">
            {formatPromotionDate(promotion.startsAt)}
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">
            Expires At
          </div>
          <div className="font-medium">
            {formatPromotionDate(promotion.expiresAt)}
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">
            Eligible Ride Types
          </div>
          <div className="font-medium capitalize">
            {(
              promotion.eligibleRideTypes || 'all_normal'
            ).replace(/_/g, ' ')}
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">
            Eligible Payment Methods
          </div>
          <div className="font-medium">
            {
              paymentMethodOptions.find(
                (option) =>
                  option.value ===
                  (promotion.eligiblePaymentMethods ||
                    'all'),
              )?.label
            }
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">
            Min Completed Rides For Push
          </div>
          <div className="font-medium">
            {promotion.minCompletedRidesForPush}
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">
            Referral Promo
          </div>
          <div className="font-medium">
            {promotion.isReferralPromo ? 'Yes' : 'No'}
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">
            Recurring Cadence
          </div>
          <div className="font-medium">
            {promotion.cadenceType === 'weekly' &&
            promotion.startsOnDayPeriod &&
            promotion.endsOnDayPeriod
              ? `Weekly (${
                  [
                    'Mon',
                    'Tue',
                    'Wed',
                    'Thu',
                    'Fri',
                    'Sat',
                    'Sun',
                  ][promotion.startsOnDayPeriod - 1] ??
                  promotion.startsOnDayPeriod
                } – ${
                  [
                    'Mon',
                    'Tue',
                    'Wed',
                    'Thu',
                    'Fri',
                    'Sat',
                    'Sun',
                  ][promotion.endsOnDayPeriod - 1] ??
                  promotion.endsOnDayPeriod
                })`
              : promotion.cadenceType === 'monthly' &&
                  promotion.startsOnDayPeriod &&
                  promotion.endsOnDayPeriod
                ? `Monthly (Days ${promotion.startsOnDayPeriod} – ${promotion.endsOnDayPeriod})`
                : promotion.cadenceType === 'daily'
                  ? 'Daily'
                  : 'None'}
          </div>
        </div>
      </div>
    </div>
  );
}

// The main promotions management page component
function NormalPromotionsPage() {
  const desktopLayout = useMediaQuery('(min-width: 640px)');
  const panelTitleId = useId();
  const [expandedId, setExpandedId] = useState<string>();
  const dialog = useAdminDialog();
  const queryClient = useQueryClient();

  // State for controlling which modal is open (create, edit, view, or closed)
  const [modalMode, setModalMode] =
    useState<ModalMode>('closed');

  // State for the currently selected promotion when viewing or editing,
  // the form data for the create/edit form, and whether to include inactive promotions in the list
  const [selectedPromotion, setSelectedPromotion] =
    useState<Promotion | null>(null);
  const [formData, setFormData] =
    useState<PromotionFormData>(defaultFormData);
  const [draftStatus, setDraftStatus] = useState('');
  const [formError, setFormError] = useState<string | null>(
    null,
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] =
    useState<PromotionStatusFilter>('all');
  const [sharedDraft, setSharedDraft] =
    useState<CreationDraft<PromotionFormData>>();
  const [sharedDraftId, setSharedDraftId] =
    useState(createRequestId);
  const saveDraft = useMutation({
    mutationFn: () =>
      saveCreationDraft(
        'promotion',
        sharedDraftId,
        formData.title || formData.code,
        formData,
        sharedDraft?.revision ?? 0,
      ),
    onSuccess: (value) => {
      setSharedDraft(value);
      setDraftStatus(
        'Draft saved and shared with administrators.',
      );
      void queryClient.invalidateQueries({
        queryKey: ['adminCreationDrafts'],
      });
    },
    onError: (error) =>
      setFormError(creationDraftError(error)),
  });
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const rideTypeMenu = useDropdownMenu();
  const paymentMethodMenu = useDropdownMenu();
  const discountTypeMenu = useDropdownMenu();
  const cadenceTypeMenu = useDropdownMenu();
  const statusFilterMenu = useDropdownMenu();

  useEffect(() => {
    if (modalMode !== 'create') return;

    const timer = window.setTimeout(() => {
      if (hasPromotionDraftContent(formData)) {
        writeCreatePromotionDraft(formData, sharedDraft);
      } else {
        removeCreatePromotionDraft();
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [formData, modalMode, sharedDraft]);

  // Derive labels for the currently selected options to display in the UI
  const rideTypeLabel =
    rideTypeOptions.find(
      (option) =>
        option.value === formData.eligibleRideTypes,
    )?.label ?? 'All ride types';
  const paymentMethodLabel =
    paymentMethodOptions.find(
      (option) =>
        option.value === formData.eligiblePaymentMethods,
    )?.label ?? 'All Payment Methods';
  const discountTypeLabel =
    discountTypeOptions.find(
      (option) => option.value === formData.discountType,
    )?.label ?? 'Percentage (%)';
  const cadenceTypeLabel =
    cadenceTypeOptions.find(
      (option) => option.value === formData.cadenceType,
    )?.label ?? 'None';

  // Fetch promotions from the server, including inactive ones based on the filter state
  const {
    data: promotions = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ['promotions'],
    queryFn: () => getPromotions(true),
  });

  const navigate = useNavigate();
  const {
    period: impactPeriod,
    setPeriod: setImpactPeriod,
    bounds: impactBounds,
  } = useAdminPeriod({ preset: 'month', from: '', to: '' });
  const impactError =
    impactBounds.error ??
    (impactPeriod.preset === 'custom' &&
    (!impactPeriod.from || !impactPeriod.to)
      ? 'Choose both dates for completed-promotion reporting.'
      : undefined);

  const promoStatsQuery = useQuery({
    queryKey: [
      ...adminQueryKeys.rideActivity.all,
      'promotionCompletedImpact',
      impactBounds.fromUtc,
      impactBounds.toUtc,
    ],
    queryFn: async ({ signal }) => {
      const result = await getPromoStats(
        30,
        {
          mode: 'completed_impact',
          dateBasis: 'completion',
          fromUtc: impactBounds.fromUtc,
          toUtc: impactBounds.toUtc,
        },
        signal,
      );
      if (result.mode !== 'completed_impact')
        throw new Error(
          'Completed-impact reporting is unavailable.',
        );
      return result;
    },
    enabled: !impactError,
    staleTime: 60_000,
    refetchInterval: adminPollingTiers.frequent,
  });

  const filteredPromotions = useMemo(() => {
    const normalizedSearch = searchTerm
      .trim()
      .toLowerCase();
    const fromBoundary = fromDate
      ? new Date(`${fromDate}T00:00:00`)
      : null;
    const toBoundary = toDate
      ? new Date(`${toDate}T23:59:59.999`)
      : null;

    return promotions.filter((promo) => {
      if (fromBoundary || toBoundary) {
        const startsAt = new Date(promo.startsAt);
        if (Number.isNaN(startsAt.getTime())) return false;
        if (fromBoundary && startsAt < fromBoundary)
          return false;
        if (toBoundary && startsAt > toBoundary)
          return false;
      }

      if (normalizedSearch) {
        const searchableText = [
          promo.code,
          promo.title,
          promo.description,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!searchableText.includes(normalizedSearch))
          return false;
      }

      if (statusFilter !== 'all') {
        const statusText =
          getStatusBadge(promo).text.toLowerCase();
        if (
          statusFilter === 'active' &&
          statusText !== 'active'
        )
          return false;
        if (
          statusFilter === 'paused' &&
          statusText !== 'paused'
        )
          return false;
        if (
          statusFilter === 'stopped' &&
          statusText !== 'stopped'
        )
          return false;
        if (
          statusFilter === 'expired' &&
          statusText !== 'expired'
        )
          return false;
        if (
          statusFilter === 'scheduled' &&
          statusText !== 'scheduled'
        )
          return false;
      }

      return true;
    });
  }, [
    promotions,
    searchTerm,
    statusFilter,
    fromDate,
    toDate,
  ]);

  const persistDraftNow = () => {
    setFormError(null);
    saveDraft.mutate();
  };

  const clearDraft = () => {
    removeCreatePromotionDraft();
    setFormData(defaultFormData);
    setSharedDraft(undefined);
    setSharedDraftId(createRequestId());
    setDraftStatus(
      'Form cleared. Shared saved drafts remain available.',
    );
  };

  const createMutation = useMutation({
    mutationFn: createPromotion,
    onSuccess: () => {
      removeCreatePromotionDraft();
      void queryClient.invalidateQueries({
        queryKey: ['adminActions', 'campaign'],
      });
      queryClient.invalidateQueries({
        queryKey: ['promotions'],
      });
      queryClient.invalidateQueries({
        queryKey: ['adminCreationDrafts'],
      });
      closeModal();
    },
    onError: (err: Error) => {
      setFormError(creationDraftError(err));
    },
  });

  // Mutation for updating a promotion, which takes the promotion ID and the updated data,
  // and invalidates the promotions query on success to refresh the list
  const updateMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: UpdatePromotionRequest;
    }) => updatePromotion(id, data),
    onSuccess: (value) => {
      void queryClient.invalidateQueries({
        queryKey: ['adminActions', 'campaign'],
      });
      queryClient.invalidateQueries({
        queryKey: ['promotions'],
      });
      setSelectedPromotion((current) =>
        current?.id === value.id ? value : current,
      );
      closeModal();
    },
    onError: (err: Error) => {
      setFormError(
        err.message || 'Failed to update promotion',
      );
    },
  });

  const lifecycle = useMutation({
    mutationFn: ({
      promo,
      action,
      notify = false,
    }: {
      promo: Promotion;
      action: 'pause' | 'resume' | 'stop';
      notify?: boolean;
    }) =>
      action === 'stop'
        ? stopPromotion(promo.id)
        : updatePromotion(promo.id, {
            isActive: action === 'resume',
            sendRiderPushOverride: notify,
          }),
    onSuccess: (value) => {
      void queryClient.invalidateQueries({
        queryKey: ['adminActions', 'campaign'],
      });
      void queryClient.invalidateQueries({
        queryKey: ['promotions'],
      });
      setSelectedPromotion((current) =>
        current?.id === value.id ? value : current,
      );
    },
  });

  // Close the create/edit/view modal and reset all related state to default values
  const closeModal = () => {
    if (saveDraft.isPending) return;
    setModalMode('closed');
    setSelectedPromotion(null);
    setFormData(defaultFormData);
    setDraftStatus('');
    setFormError(null);
  };

  const openCreateModal = () => {
    const draft = readCreatePromotionDraft();
    setSharedDraft(draft?.sharedDraft);
    setSharedDraftId(
      draft?.sharedDraft?.id ?? createRequestId(),
    );
    if (draft) {
      setFormData(draft.formData);
      setDraftStatus(
        'Local recovery restored. Save draft to share it with administrators.',
      );
    } else {
      setFormData(defaultFormData);
      setDraftStatus('');
    }
    setModalMode('create');
  };

  // Open the edit modal for a specific promotion, populating the form with the promotion's current data
  const openEditModal = (promo: Promotion) => {
    setSelectedPromotion(promo);
    setFormData({
      code: promo.code,
      title: promo.title,
      description: promo.description,
      discountType: promo.discountType,
      discountValue: promo.discountValue.toString(),
      maxDiscount: promo.maxDiscount?.toString() || '',
      minRideFare: promo.minRideFare?.toString() || '',
      maxUsesPerUser:
        promo.maxUsesPerUser?.toString() || '',
      maxUsesPerUserPerCadence:
        promo.maxUsesPerUserPerCadence?.toString() || '',
      cadenceType:
        (promo.cadenceType?.toLowerCase() as PromotionCadenceType) ||
        'none',
      startsOnDayPeriod:
        promo.startsOnDayPeriod != null
          ? promo.startsOnDayPeriod.toString()
          : '',
      endsOnDayPeriod:
        promo.endsOnDayPeriod != null
          ? promo.endsOnDayPeriod.toString()
          : '',
      minCompletedRidesForPush:
        promo.minCompletedRidesForPush.toString(),
      totalMaxUses: promo.totalMaxUses?.toString() || '',
      icon: promo.icon || '🎉',
      startsAt: formatDateForInput(promo.startsAt),
      expiresAt: formatDateForInput(promo.expiresAt),
      eligibleRideTypes:
        promo.eligibleRideTypes || 'all_normal',
      eligiblePaymentMethods:
        promo.eligiblePaymentMethods || 'all',
      isReferralPromo: promo.isReferralPromo,
      sendRiderPushOverride: false,
    });
    setModalMode('edit');
  };

  const openViewModal = (promo: Promotion) => {
    setSelectedPromotion(promo);
    setModalMode('view');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formData.code.trim() || !formData.title.trim()) {
      setFormError('Code and Title are required');
      return;
    }

    const discountValue = parseFloat(
      formData.discountValue,
    );
    if (isNaN(discountValue) || discountValue <= 0) {
      setFormError(
        'Discount value must be a positive number',
      );
      return;
    }

    const minCompletedRidesForPush = parseInt(
      formData.minCompletedRidesForPush,
      10,
    );
    if (
      Number.isNaN(minCompletedRidesForPush) ||
      minCompletedRidesForPush < 0
    ) {
      setFormError(
        'Minimum completed rides for push must be zero or greater',
      );
      return;
    }

    const lifetimeLimit = formData.maxUsesPerUser.trim()
      ? Number(formData.maxUsesPerUser)
      : undefined;
    const recurrenceLimit =
      formData.cadenceType !== 'none' &&
      formData.maxUsesPerUserPerCadence.trim()
        ? Number(formData.maxUsesPerUserPerCadence)
        : undefined;
    if (
      [lifetimeLimit, recurrenceLimit].some(
        (limit) =>
          limit !== undefined &&
          (!Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > 2147483647),
      )
    ) {
      setFormError(
        'Usage limits must be positive whole numbers, or blank for unlimited.',
      );
      return;
    }

    if (formData.cadenceType === 'weekly') {
      const start = parseInt(
        formData.startsOnDayPeriod,
        10,
      );
      const end = parseInt(formData.endsOnDayPeriod, 10);
      if (
        isNaN(start) ||
        start < 1 ||
        start > 7 ||
        isNaN(end) ||
        end < 1 ||
        end > 7
      ) {
        setFormError(
          'Weekly cadence requires Start Day and End Day between 1 (Monday) and 7 (Sunday)',
        );
        return;
      }
    } else if (formData.cadenceType === 'monthly') {
      const start = parseInt(
        formData.startsOnDayPeriod,
        10,
      );
      const end = parseInt(formData.endsOnDayPeriod, 10);
      if (
        isNaN(start) ||
        start < 1 ||
        start > 31 ||
        isNaN(end) ||
        end < 1 ||
        end > 31
      ) {
        setFormError(
          'Monthly cadence requires Start Day and End Day between 1 and 31',
        );
        return;
      }
    }

    if (modalMode === 'create') {
      const request: CreatePromotionRequest = {
        creationDraftId: sharedDraft?.id,
        draftRevision: sharedDraft?.revision,
        code: formData.code.toUpperCase().trim(),
        title: formData.title.trim(),
        description: formData.description.trim(),
        discountType: formData.discountType,
        discountValue,
        maxDiscount: formData.maxDiscount
          ? parseFloat(formData.maxDiscount)
          : undefined,
        minRideFare: formData.minRideFare
          ? parseFloat(formData.minRideFare)
          : undefined,
        maxUsesPerUser: lifetimeLimit,
        maxUsesPerUserPerCadence: recurrenceLimit,
        cadenceType: formData.cadenceType || 'none',
        startsOnDayPeriod:
          formData.cadenceType === 'weekly' ||
          formData.cadenceType === 'monthly'
            ? formData.startsOnDayPeriod
              ? parseInt(formData.startsOnDayPeriod, 10)
              : undefined
            : undefined,
        endsOnDayPeriod:
          formData.cadenceType === 'weekly' ||
          formData.cadenceType === 'monthly'
            ? formData.endsOnDayPeriod
              ? parseInt(formData.endsOnDayPeriod, 10)
              : undefined
            : undefined,
        minCompletedRidesForPush,
        totalMaxUses: formData.totalMaxUses
          ? parseInt(formData.totalMaxUses, 10)
          : undefined,
        icon: formData.icon || undefined,
        startsAt: formData.startsAt
          ? new Date(formData.startsAt).toISOString()
          : undefined,
        expiresAt: formData.expiresAt
          ? new Date(formData.expiresAt).toISOString()
          : undefined,
        eligibleRideTypes: formData.eligibleRideTypes,
        eligiblePaymentMethods:
          formData.eligiblePaymentMethods,
        isReferralPromo: formData.isReferralPromo,
        sendRiderPushOverride: formData.isReferralPromo
          ? false
          : formData.sendRiderPushOverride,
      };
      createMutation.mutate(request);
    } else if (modalMode === 'edit' && selectedPromotion) {
      const request: UpdatePromotionRequest = {
        title: formData.title.trim(),
        description: formData.description.trim(),
        discountValue,
        maxDiscount: formData.maxDiscount
          ? parseFloat(formData.maxDiscount)
          : undefined,
        minRideFare: formData.minRideFare
          ? parseFloat(formData.minRideFare)
          : undefined,
        maxUsesPerUser: lifetimeLimit,
        maxUsesPerUserPerCadence: recurrenceLimit,
        clearMaxUsesPerUser: lifetimeLimit === undefined,
        clearMaxUsesPerUserPerCadence:
          recurrenceLimit === undefined,
        cadenceType: formData.cadenceType || 'none',
        startsOnDayPeriod:
          formData.cadenceType === 'weekly' ||
          formData.cadenceType === 'monthly'
            ? formData.startsOnDayPeriod
              ? parseInt(formData.startsOnDayPeriod, 10)
              : undefined
            : undefined,
        endsOnDayPeriod:
          formData.cadenceType === 'weekly' ||
          formData.cadenceType === 'monthly'
            ? formData.endsOnDayPeriod
              ? parseInt(formData.endsOnDayPeriod, 10)
              : undefined
            : undefined,
        minCompletedRidesForPush,
        totalMaxUses: formData.totalMaxUses
          ? parseInt(formData.totalMaxUses, 10)
          : undefined,
        icon: formData.icon || undefined,
        startsAt: formData.startsAt
          ? new Date(formData.startsAt).toISOString()
          : undefined,
        expiresAt: formData.expiresAt
          ? new Date(formData.expiresAt).toISOString()
          : undefined,
        eligibleRideTypes: formData.eligibleRideTypes,
        eligiblePaymentMethods:
          formData.eligiblePaymentMethods,
        sendRiderPushOverride:
          formData.sendRiderPushOverride,
      };
      updateMutation.mutate({
        id: selectedPromotion.id,
        data: request,
      });
    }
  };

  const handleToggleActive = async (promo: Promotion) => {
    if (promo.stoppedAt || lifecycle.isPending) return;
    const action = promo.isActive ? 'pause' : 'resume';
    if (
      !(await dialog.confirm(
        `${promo.isActive ? 'Pause' : 'Resume'} promotion "${promo.title}"? Pausing preserves its remaining uses and original dates.`,
      ))
    )
      return;
    let notify = false;
    if (action === 'resume') {
      const choice = await dialog.confirm(
        'Choose whether to notify eligible riders when this promotion resumes.',
        {
          title: 'Resume promotion',
          confirmLabel: 'Resume and notify riders',
          secondaryLabel: 'Resume silently',
        },
      );
      if (choice === null) return;
      notify = choice;
    }
    lifecycle.mutate({ promo, action, notify });
  };

  const handleStop = async (promo: Promotion) => {
    if (promo.stoppedAt || lifecycle.isPending) return;
    if (
      await dialog.confirm(
        `Permanently stop promotion "${promo.title}"? All remaining uses will become unavailable. It cannot be resumed.`,
        {
          title: 'Stop promotion',
          confirmLabel: 'Stop promotion',
        },
      )
    )
      lifecycle.mutate({ promo, action: 'stop' });
  };

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-red-600">
          Failed to load promotions
        </p>
      </div>
    );
  }

  const activeCount = filteredPromotions.filter(
    (p) => getStatusBadge(p).text === 'Active',
  ).length;
  const expiredCount = filteredPromotions.filter(
    (p) => getStatusBadge(p).text === 'Expired',
  ).length;
  const completedImpact =
    impactError || promoStatsQuery.isError
      ? undefined
      : promoStatsQuery.data;
  const totalRedemptions = filteredPromotions.reduce(
    (sum, promo) => sum + promo.usageCount,
    0,
  );
  const performanceAction = (promo: Promotion) => ({
    label: 'Open performance report',
    disabled: !!impactError,
    onSelect: () => {
      const params = new URLSearchParams({
        preset: 'promotion-performance',
        promotionId: promo.id,
      });
      if (impactBounds.fromUtc)
        params.set('fromUtc', impactBounds.fromUtc);
      if (impactBounds.toUtc)
        params.set('toUtc', impactBounds.toUtc);
      navigate(`/analytics?${params.toString()}`);
    },
  });

  const inlineDetails = (promo: Promotion) => (
    <div
      className="space-y-5 bg-background/80 p-4 text-foreground"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn-secondary"
          onClick={() => openViewModal(promo)}
        >
          View promotion details
        </button>
        <RowActionsMenu
          triggerLabel="Promotion actions"
          ariaLabel="Promotion actions"
          triggerClassName="btn-secondary inline-flex items-center gap-2"
          items={[
            performanceAction(promo),
            {
              label: 'Edit promotion',
              disabled:
                Boolean(promo.stoppedAt) ||
                lifecycle.isPending,
              onSelect: () => openEditModal(promo),
            },
            {
              label: promo.isActive
                ? 'Pause promo'
                : 'Resume promo',
              disabled:
                Boolean(promo.stoppedAt) ||
                lifecycle.isPending,
              onSelect: () => {
                void handleToggleActive(promo);
              },
            },
            {
              label: 'Stop promo',
              tone: 'danger',
              disabled:
                Boolean(promo.stoppedAt) ||
                lifecycle.isPending,
              onSelect: () => {
                void handleStop(promo);
              },
            },
          ]}
        />
      </div>
      <PromotionSummary promotion={promo} />
      <CampaignAuditLog entityId={promo.id} />
    </div>
  );
  const auditAction = (promo: Promotion) => ({
    label:
      expandedId === promo.id
        ? 'Hide Audit Log'
        : 'Show Audit Log',
    onSelect: () =>
      setExpandedId((current) =>
        current === promo.id ? undefined : promo.id,
      ),
  });

  return (
    <div className="space-y-4">
      <MetricsGrid>
        <MetricCard
          label="Visible Promotions"
          value={filteredPromotions.length}
          note="based on current filters"
        />
        <MetricCard
          label="Active Promotions"
          value={activeCount}
          note="currently redeemable"
        />
        <MetricCard
          label="Expired Promos"
          value={expiredCount}
          note="past expiry date"
        />
        <MetricCard
          label="Lifetime allowance uses"
          value={
            isLoading
              ? '—'
              : totalRedemptions.toLocaleString()
          }
          note="current counters for visible promotions"
        />
        <MetricCard
          label="Completed promo rides"
          value={
            completedImpact?.totalRedemptions.toLocaleString() ??
            '—'
          }
          note="within the selected completion period"
        />
        <MetricCard
          label="Promotion discount granted"
          value={
            completedImpact
              ? formatMoney(
                  completedImpact.totalDiscountMwk,
                )
              : '—'
          }
          note="nominal discount on completed rides"
        />
        <MetricCard
          label="Completed service fare"
          value={
            completedImpact?.completedServiceFareMwk ==
            null
              ? '—'
              : formatMoney(
                  completedImpact.completedServiceFareMwk,
                )
          }
          note="gross service fare before funding"
        />
        <MetricCard
          label="Completed rider payable"
          value={
            completedImpact?.completedRiderPayableMwk ==
            null
              ? '—'
              : formatMoney(
                  completedImpact.completedRiderPayableMwk,
                )
          }
          note="recorded payable after funding"
        />
      </MetricsGrid>
      <AdminPeriodSelector
        label="Completed promotion impact"
        value={impactPeriod}
        onChange={setImpactPeriod}
      />
      <div className="space-y-0">
        {!impactError && promoStatsQuery.isPending && (
          <p
            role="status"
            className="text-xs text-muted-foreground"
          >
            Loading completed promotion impact…
          </p>
        )}
        {promoStatsQuery.isError && !impactError && (
          <p
            role="alert"
            className="text-xs text-destructive"
          >
            Completed promotion impact could not be
            loaded.{' '}
            <button
              className="btn-secondary"
              onClick={() =>
                void promoStatsQuery.refetch()
              }
            >
              Retry completed impact
            </button>
          </p>
        )}
      </div>

      {/* <DataCard>
        <DataCardHeader>
          <h2 className="text-sm font-semibold">
            Completed promotion impact
          </h2>
          <p className="text-xs text-muted-foreground">
            All promotions, on completed ride dates in
            Malawi time. Campaign list filters below apply
            to the campaign list and its current counters.
          </p>
          <MetricsGrid>

          </MetricsGrid>

          <AdminPeriodSelector
            label="Completed promotion impact"
            value={impactPeriod}
            onChange={setImpactPeriod}
          />
          {impactError && !impactBounds.error && (
            <p
              role="alert"
              className="text-xs text-red-700 dark:text-red-400"
            >
              {impactError}
            </p>
          )}
        </DataCardHeader>
      </DataCard> */}

      <DataCard>
        <DataCardHeader>
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-[192px_minmax(0,1fr)_140px_176px_176px_96px] lg:items-end">
              <button
                onClick={openCreateModal}
                className="btn-green flex items-center gap-2"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                  />
                </svg>
                Create New Promotion
              </button>
              <div className="relative w-full">
                <InputControl
                  type="text"
                  placeholder="Search by code, title, or description..."
                  value={searchTerm}
                  onChange={(event) =>
                    setSearchTerm(event.target.value)
                  }
                  className="input-corporate rounded-full"
                  style={{ paddingLeft: '2.6rem' }}
                />
                <EcorideSearchIcon
                  sx={{ fontSize: 16 }}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
              </div>

              <div>
                <SelectorMenu
                  menuRef={statusFilterMenu.menuRef}
                  isOpen={statusFilterMenu.isOpen}
                  selectedLabel={
                    {
                      all: 'All statuses',
                      active: 'Active',
                      paused: 'Paused',
                      stopped: 'Stopped',
                      expired: 'Expired',
                      scheduled: 'Scheduled',
                    }[statusFilter]
                  }
                  options={[
                    { value: 'all', label: 'All statuses' },
                    { value: 'active', label: 'Active' },
                    { value: 'paused', label: 'Paused' },
                    { value: 'stopped', label: 'Stopped' },
                    { value: 'expired', label: 'Expired' },
                    {
                      value: 'scheduled',
                      label: 'Scheduled',
                    },
                  ]}
                  onToggle={statusFilterMenu.toggleMenu}
                  onSelect={(value) => {
                    setStatusFilter(
                      value as PromotionStatusFilter,
                    );
                    statusFilterMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
              </div>

              <DateInputField
                id="promotions-from-date"
                label="Campaign starts from"
                value={fromDate}
                onChange={setFromDate}
                inputClassName="input h-10"
                containerClassName="w-full"
              />
              <DateInputField
                id="promotions-to-date"
                label="Campaign starts through"
                value={toDate}
                onChange={setToDate}
                inputClassName="input h-10"
                containerClassName="w-full"
              />
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setStatusFilter('all');
                  setFromDate('');
                  setToDate('');
                }}
                className="btn-secondary text-xs"
              >
                Clear filters
              </button>
            </div>

            {/* <div className="flex flex-wrap items-center justify-between gap-3">

            </div> */}
          </div>
        </DataCardHeader>

        {lifecycle.isError && (
          <p
            role="alert"
            className="text-xs text-destructive px-4 py-3"
          >
            The promotion could not be updated. Refresh its
            status and try again.
          </p>
        )}

        {!!completedImpact?.missingRequiredDateRides && (
          <p className="text-xs text-muted-foreground">
            Missing completion dates:{' '}
            {completedImpact.missingRequiredDateRides}.
            These rides cannot be assigned to a bounded
            period.
          </p>
        )}
        {!!completedImpact?.missingFareEvidenceRides && (
          <p className="text-xs text-muted-foreground">
            Completed rides with incomplete fare evidence:{' '}
            {completedImpact.missingFareEvidenceRides}.
            Affected totals remain unavailable.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Open a promotion's performance report for frozen
          commission, recorded subsidy and snapshot
          coverage. Commission less recorded subsidy
          excludes unrecorded provider and operating
          costs.
        </p>

        {/* Promotions Table */}
        {isLoading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
          </div>
        ) : filteredPromotions.length === 0 ? (
          <div className="card text-center py-12">
            <div className="text-4xl mb-4">🎉</div>
            <h3 className="text-lg font-medium text-foreground mb-2">
              No promotions yet
            </h3>
            <p className="text-muted-foreground mb-4">
              Create your first promotional code to get
              started
            </p>
            <button
              onClick={openCreateModal}
              className="btn-green flex items-center gap-2"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                />
              </svg>
              Create New Promotion
            </button>
          </div>
        ) : (
          <ResponsiveDataSurface
            mobile={filteredPromotions.map((promo) => {
              const status = getStatusBadge(promo);
              return (
                <Fragment key={promo.id}>
                  <div
                    className="admin-mobile-data-card cursor-pointer"
                    onClick={() => openViewModal(promo)}
                    onKeyDown={(e) => {
                      if (isInteractiveTarget(e.target)) {
                        return;
                      }

                      if (
                        e.key === 'Enter' ||
                        e.key === ' '
                      ) {
                        e.preventDefault();
                        openViewModal(promo);
                      }
                    }}
                    tabIndex={0}
                    role="button"
                    aria-label={`View promotion ${promo.title}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="text-2xl">
                          {promo.icon || '🎉'}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-foreground">
                            {promo.title}
                          </div>
                          <div className="mt-1 truncate text-xs text-muted-foreground">
                            {promo.description}
                          </div>
                          <code className="mt-2 inline-flex rounded bg-gray-700 px-2 py-0.5 font-mono text-xs text-gray-700">
                            {promo.code}
                          </code>
                        </div>
                      </div>
                      {/* Status */}
                      <span
                        className={`badge ${status.className}`}
                      >
                        {status.text}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <p className="admin-mobile-stat-label">
                          Discount
                        </p>
                        <p className="admin-mobile-stat-value font-medium">
                          {getDiscountBadge(
                            promo.discountType,
                            promo.discountValue,
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">
                          Valid Until
                        </p>
                        <p className="admin-mobile-stat-value font-mono">
                          {formatPromotionDate(
                            promo.expiresAt,
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <p className="admin-mobile-stat-label">
                          Eligible Ride Types
                        </p>
                        <p className="admin-mobile-stat-value">
                          {promotionRideTypesLabel(
                            promo.eligibleRideTypes,
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">
                          Eligible Payment Methods
                        </p>
                        <p className="admin-mobile-stat-value">
                          {promotionPaymentMethodsLabel(
                            promo.eligiblePaymentMethods,
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">
                          Redemptions
                        </p>
                        <p className="admin-mobile-stat-value">
                          {promo.usageCount.toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3">
                      <p className="admin-mobile-stat-label">
                        Discount Impact · Lifetime completed
                        rides
                      </p>
                      <p className="admin-mobile-stat-value">
                        {promo.discountImpactMwk == null
                          ? '—'
                          : formatMoney(
                              promo.discountImpactMwk,
                            )}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-end border-t border-gray-700 pt-3">
                      <RowActionsMenu
                        items={[
                          auditAction(promo),
                          performanceAction(promo),
                          {
                            label: 'View details',
                            onSelect: () =>
                              openViewModal(promo),
                          },
                          {
                            label: 'Edit',
                            disabled:
                              Boolean(promo.stoppedAt) ||
                              lifecycle.isPending,
                            onSelect: () =>
                              openEditModal(promo),
                          },
                          {
                            label: promo.isActive
                              ? 'Pause promo'
                              : 'Resume promo',
                            disabled:
                              Boolean(promo.stoppedAt) ||
                              lifecycle.isPending,
                            onSelect: () => {
                              void handleToggleActive(
                                promo,
                              );
                            },
                          },
                          {
                            label: 'Stop promo',
                            disabled:
                              Boolean(promo.stoppedAt) ||
                              lifecycle.isPending,
                            tone: 'danger',
                            onSelect: () => {
                              void handleStop(promo);
                            },
                          },
                        ]}
                      />
                    </div>
                  </div>
                  {expandedId === promo.id &&
                    !desktopLayout &&
                    inlineDetails(promo)}
                </Fragment>
              );
            })}
            desktop={
              <TableSurface id="table-promotions-list">
                <StandardTable className="w-full min-w-[1780px] table-fixed text-sm">
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell className="w-[320px]">
                        Promotion
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[150px]">
                        Code
                      </StandardHeadCell>
                      {/* <th className="px-4 py-4 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Discount
                  </th>
                  <th className="px-4 py-4 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Usage
                  </th> */}
                      <StandardHeadCell className="w-[140px]">
                        Status
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[140px]">
                        Redemptions
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[240px]">
                        Eligible Ride Types
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[210px]">
                        Eligible Payment Methods
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[160px]">
                        <span title="Lifetime discounts on completed rides">
                          Discount Impact
                        </span>
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[150px]">
                        Valid Until
                      </StandardHeadCell>
                      <StandardHeadCell
                        className={TABLE_STYLE_ROW_ACTIONS}
                      >
                        Actions
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {filteredPromotions.map((promo) => {
                      const status = getStatusBadge(promo);
                      return (
                        <Fragment key={promo.id}>
                          <tr
                            className="cursor-pointer hover:bg-gray-50"
                            onClick={() =>
                              openViewModal(promo)
                            }
                            onKeyDown={(e) => {
                              if (
                                isInteractiveTarget(
                                  e.target,
                                )
                              ) {
                                return;
                              }

                              if (
                                e.key === 'Enter' ||
                                e.key === ' '
                              ) {
                                e.preventDefault();
                                openViewModal(promo);
                              }
                            }}
                            tabIndex={0}
                            role="button"
                            aria-label={`View promotion ${promo.title}`}
                          >
                            <td className="px-4 py-2 whitespace-nowrap">
                              <div className="flex items-center">
                                <span className="text-2xl mr-3">
                                  {promo.icon || '🎉'}
                                </span>
                                <div>
                                  <div className="font-medium text-foreground">
                                    {promo.title}
                                  </div>
                                  <div className="text-xs text-muted-foreground max-w-xs truncate">
                                    {promo.description}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-2 whitespace-nowrap">
                              <code className="px-2 py-0.5 bg-muted rounded text-xs font-mono text-foreground">
                                {promo.code}
                              </code>
                            </td>
                            {/* <td className="px-4 py-2 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary-100 text-primary-800">
                          {getDiscountBadge(promo.discountType, promo.discountValue)}
                        </span>
                      </td>
                      <td className="px-4 py-2 whitespace-nowrap text-xs text-foreground">
                        {promo.usageCount}
                        {promo.totalMaxUses && (
                          <span className="text-muted-foreground">/{promo.totalMaxUses}</span>
                        )}
                      </td> */}
                            {/* Status pill */}
                            <td className="px-4 py-2 whitespace-nowrap">
                              <span
                                className={`badge ${status.className}`}
                              >
                                {status.text}
                              </span>
                            </td>
                            <td
                              className="px-4 py-2 whitespace-nowrap text-xs"
                              data-sort-type="number"
                              data-sort-value={
                                promo.usageCount
                              }
                            >
                              {promo.usageCount.toLocaleString()}
                            </td>
                            <td className="px-4 py-2 text-xs">
                              {promotionRideTypesLabel(
                                promo.eligibleRideTypes,
                              )}
                            </td>
                            <td className="px-4 py-2 text-xs">
                              {promotionPaymentMethodsLabel(
                                promo.eligiblePaymentMethods,
                              )}
                            </td>
                            <td
                              className="px-4 py-2 whitespace-nowrap text-xs"
                              data-sort-type="number"
                              data-sort-value={
                                promo.discountImpactMwk ??
                                ''
                              }
                              title="Lifetime discounts on completed rides"
                            >
                              {promo.discountImpactMwk ==
                              null
                                ? '—'
                                : formatMoney(
                                    promo.discountImpactMwk,
                                  )}
                            </td>
                            <td
                              data-sort-type="date"
                              data-sort-value={
                                promo.expiresAt ?? ''
                              }
                              className="px-4 py-2 whitespace-nowrap text-xs font-mono text-muted-foreground"
                            >
                              {formatPromotionDate(
                                promo.expiresAt,
                              )}
                            </td>
                            <td className="sticky-actions-cell px-4 py-2 whitespace-nowrap text-right text-xs font-medium">
                              <RowActionsMenu
                                items={[
                                  auditAction(promo),
                                  performanceAction(promo),
                                  {
                                    label: 'View details',
                                    onSelect: () =>
                                      openViewModal(promo),
                                  },
                                  {
                                    label: 'Edit',
                                    disabled:
                                      Boolean(
                                        promo.stoppedAt,
                                      ) ||
                                      lifecycle.isPending,
                                    onSelect: () =>
                                      openEditModal(promo),
                                  },
                                  {
                                    label: promo.isActive
                                      ? 'Pause promo'
                                      : 'Resume promo',
                                    disabled:
                                      Boolean(
                                        promo.stoppedAt,
                                      ) ||
                                      lifecycle.isPending,
                                    onSelect: () => {
                                      void handleToggleActive(
                                        promo,
                                      );
                                    },
                                  },
                                  {
                                    label: 'Stop promo',
                                    disabled:
                                      Boolean(
                                        promo.stoppedAt,
                                      ) ||
                                      lifecycle.isPending,
                                    tone: 'danger',
                                    onSelect: () => {
                                      void handleStop(
                                        promo,
                                      );
                                    },
                                  },
                                ]}
                              />
                            </td>
                          </tr>
                          {expandedId === promo.id &&
                            desktopLayout && (
                              <tr className="bg-muted/30">
                                <td
                                  className="p-0 text-xs text-muted-foreground"
                                  colSpan={9}
                                >
                                  {inlineDetails(promo)}
                                </td>
                              </tr>
                            )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        )}
      </DataCard>

      <CreationDrafts<PromotionFormData>
        kind="promotion"
        onOpen={(draft) => {
          setSharedDraft(draft);
          setSharedDraftId(draft.id);
          setFormData({
            ...defaultFormData,
            ...draft.payload,
          });
          setFormError(null);
          setDraftStatus(
            'Shared draft opened. Save changes before handing it to another administrator.',
          );
          setModalMode('create');
        }}
      />

      {/* Modal/Edit or Add Promotion Overlay */}
      {modalMode !== 'closed' && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-1'}
          onClose={closeModal}
          closeDisabled={saveDraft.isPending}
          size="lg"
        >
          <div
            className="relative w-full overflow-y-auto bg-white p-4 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between mb-4 border-b border-border -mx-4 px-4 pb-4">
              <div className="flex items-center gap-2">
                <h3
                  id={panelTitleId + '-1'}
                  className={SUBTITLE_STYLE_2}
                >
                  {modalMode === 'create' &&
                    'Create New Promotion'}
                  {modalMode === 'edit' && 'Edit Promotion'}
                  {modalMode === 'view' &&
                    'Promotion Details'}
                </h3>
                {modalMode === 'create' && draftStatus && (
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-muted text-muted-foreground">
                    {draftStatus}
                  </span>
                )}
              </div>
              {/* <button
                onClick={closeModal}
                aria-label="Close"
                className="text-muted-foreground hover:text-muted-foreground"
              >
                <svg
                  className="w-6 h-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button> */}
            </div>

            {/* View Mode */}
            {modalMode === 'view' && selectedPromotion && (
              <div className="space-y-2">
                <PromotionSummary
                  promotion={selectedPromotion}
                />
                <div className={PANEL_BOTTOM_STYLE}>
                  <button
                    onClick={closeModal}
                    className="btn-secondary"
                  >
                    Close
                  </button>
                  <button
                    disabled={Boolean(
                      selectedPromotion.stoppedAt,
                    )}
                    onClick={() =>
                      openEditModal(selectedPromotion)
                    }
                    className="btn-green"
                  >
                    Edit Promotion
                  </button>
                </div>
              </div>
            )}

            {/* Create/Edit Form */}
            {(modalMode === 'create' ||
              modalMode === 'edit') && (
              <form
                onSubmit={handleSubmit}
                className="space-y-3"
              >
                {formError && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-red-600 text-xs">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  {/* Code - only editable on create */}
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Promo Code{' '}
                      <span className="text-red-500">
                        *
                      </span>
                    </label>
                    <InputControl
                      type="text"
                      value={formData.code}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          code: e.target.value.toUpperCase(),
                        })
                      }
                      disabled={modalMode === 'edit'}
                      className="input-promotion"
                      placeholder="SAVE20"
                      maxLength={20}
                    />
                  </div>

                  {/* Icon */}
                  <div className="text-xs">
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Icon
                    </label>
                    <InputControl
                      type="text"
                      value={formData.icon}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          icon: e.target.value,
                        })
                      }
                      className="input-promotion"
                      placeholder="🎉"
                      maxLength={4}
                    />
                  </div>
                </div>

                {/* Title */}
                <div className="text-xs">
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Title{' '}
                    <span className="text-red-500">*</span>
                  </label>
                  <InputControl
                    type="text"
                    value={formData.title}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        title: e.target.value,
                      })
                    }
                    className="input-promotion"
                    placeholder="First Ride Discount"
                  />
                </div>

                {/* Description */}
                <div className="text-xs">
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Description
                  </label>
                  <TextAreaControl
                    value={formData.description}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        description: e.target.value,
                      })
                    }
                    rows={2}
                    className="input-promotion"
                    placeholder="Get a discount on your first ride!"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  {/* Discount Type */}
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Discount Type{' '}
                      <span className="text-red-500">
                        *
                      </span>
                    </label>
                    <SelectorMenu
                      menuRef={discountTypeMenu.menuRef}
                      isOpen={discountTypeMenu.isOpen}
                      selectedLabel={discountTypeLabel}
                      options={discountTypeOptions}
                      onToggle={discountTypeMenu.toggleMenu}
                      onSelect={(value) => {
                        setFormData({
                          ...formData,
                          discountType:
                            value as PromotionDiscountType,
                        });
                        discountTypeMenu.closeMenu();
                      }}
                      wrapperClassName="w-full"
                    />
                  </div>

                  {/* Discount Value */}
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Discount Value{' '}
                      <span className="text-red-500">
                        *
                      </span>
                    </label>
                    <InputControl
                      type="number"
                      value={formData.discountValue}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          discountValue: e.target.value,
                        })
                      }
                      className="input-promotion"
                      placeholder={
                        formData.discountType ===
                        'percentage'
                          ? '20'
                          : '500'
                      }
                      min="0"
                      step="0.01"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  {/* Max Discount */}
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Max Discount (K)
                    </label>
                    <InputControl
                      type="number"
                      value={formData.maxDiscount}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          maxDiscount: e.target.value,
                        })
                      }
                      className="input-promotion"
                      placeholder="1000"
                      min="0"
                    />
                  </div>

                  {/* Min Ride Fare */}
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Min Ride Fare (K)
                    </label>
                    <InputControl
                      type="number"
                      value={formData.minRideFare}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          minRideFare: e.target.value,
                        })
                      }
                      className="input-promotion"
                      placeholder="500"
                      min="0"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  {/* Max Uses Per User */}
                  <div>
                    <label
                      htmlFor="promotion-lifetime-uses"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      Maximum uses per rider overall
                    </label>
                    <InputControl
                      id="promotion-lifetime-uses"
                      type="number"
                      value={formData.maxUsesPerUser}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          maxUsesPerUser: e.target.value,
                        })
                      }
                      className="input-promotion"
                      placeholder="1"
                      min="1"
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      Lifetime maximum across all
                      recurrences. Blank means unlimited.
                    </p>
                  </div>

                  {/* Total Max Uses */}
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Total Max Uses
                    </label>
                    <InputControl
                      type="number"
                      value={formData.totalMaxUses}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          totalMaxUses: e.target.value,
                        })
                      }
                      className="input-promotion"
                      placeholder="1000"
                      min="1"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Recurring Cadence
                    </label>
                    <SelectorMenu
                      menuRef={cadenceTypeMenu.menuRef}
                      isOpen={cadenceTypeMenu.isOpen}
                      selectedLabel={cadenceTypeLabel}
                      options={cadenceTypeOptions}
                      onToggle={cadenceTypeMenu.toggleMenu}
                      onSelect={(value) => {
                        const newCadence =
                          value as PromotionCadenceType;
                        setFormData({
                          ...formData,
                          cadenceType: newCadence,
                          maxUsesPerUserPerCadence:
                            newCadence === 'none'
                              ? ''
                              : formData.maxUsesPerUserPerCadence,
                          startsOnDayPeriod:
                            newCadence === 'none' ||
                            newCadence === 'daily'
                              ? ''
                              : formData.startsOnDayPeriod,
                          endsOnDayPeriod:
                            newCadence === 'none' ||
                            newCadence === 'daily'
                              ? ''
                              : formData.endsOnDayPeriod,
                        });
                        cadenceTypeMenu.closeMenu();
                      }}
                      wrapperClassName="w-full"
                    />
                  </div>

                  {formData.cadenceType !== 'none' && (
                    <div>
                      <label
                        htmlFor="promotion-recurrence-uses"
                        className="block text-xs font-semibold text-foreground mb-1"
                      >
                        Uses per rider each recurrence
                      </label>
                      <InputControl
                        id="promotion-recurrence-uses"
                        type="number"
                        value={
                          formData.maxUsesPerUserPerCadence
                        }
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            maxUsesPerUserPerCadence:
                              e.target.value,
                          })
                        }
                        className="input-promotion"
                        min="1"
                        step="1"
                        placeholder="Unlimited"
                      />
                      <p className="mt-1 text-xs text-muted-foreground">
                        Renews each{' '}
                        {formData.cadenceType === 'daily'
                          ? 'day'
                          : formData.cadenceType ===
                              'weekly'
                            ? 'weekly window'
                            : 'monthly window'}
                        . The lifetime maximum still
                        applies.
                      </p>
                    </div>
                  )}

                  {formData.cadenceType === 'weekly' && (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          Start Day (1–7)
                        </label>
                        <InputControl
                          type="number"
                          value={formData.startsOnDayPeriod}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              startsOnDayPeriod:
                                e.target.value,
                            })
                          }
                          className="input-promotion"
                          placeholder="4"
                          min="1"
                          max="7"
                          required
                        />
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          1=Mon, 4=Thu, 7=Sun
                        </p>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          End Day (1–7)
                        </label>
                        <InputControl
                          type="number"
                          value={formData.endsOnDayPeriod}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              endsOnDayPeriod:
                                e.target.value,
                            })
                          }
                          className="input-promotion"
                          placeholder="7"
                          min="1"
                          max="7"
                          required
                        />
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          e.g. 4 to 7 = Thu–Sun
                        </p>
                      </div>
                    </div>
                  )}

                  {formData.cadenceType === 'monthly' && (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          Start Day (1–31)
                        </label>
                        <InputControl
                          type="number"
                          value={formData.startsOnDayPeriod}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              startsOnDayPeriod:
                                e.target.value,
                            })
                          }
                          className="input-promotion"
                          placeholder="4"
                          min="1"
                          max="31"
                          required
                        />
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          Day of month (1–31)
                        </p>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          End Day (1–31)
                        </label>
                        <InputControl
                          type="number"
                          value={formData.endsOnDayPeriod}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              endsOnDayPeriod:
                                e.target.value,
                            })
                          }
                          className="input-promotion"
                          placeholder="15"
                          min="1"
                          max="31"
                          required
                        />
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          Days 28–31 end month
                        </p>
                      </div>
                    </div>
                  )}

                  {formData.cadenceType === 'daily' && (
                    <div className="flex items-center text-xs text-muted-foreground pt-4">
                      Recurs daily across all days of the
                      week.
                    </div>
                  )}

                  {formData.cadenceType === 'none' && (
                    <div className="flex items-center text-xs text-muted-foreground pt-4">
                      Standard promotion; no recurring
                      cadence restrictions.
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  {/* Min Completed Rides For Push */}
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Minimum Completed Rides to Send Push
                      Notification
                    </label>
                    <InputControl
                      type="number"
                      value={
                        formData.minCompletedRidesForPush
                      }
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          minCompletedRidesForPush:
                            e.target.value,
                        })
                      }
                      className="input-promotion"
                      placeholder="5"
                      min="0"
                    />
                    <div className="flex items-center gap-2 mt-2 ml-2">
                      <InputControl
                        type="checkbox"
                        id="sendRiderPushOverride"
                        checked={
                          formData.sendRiderPushOverride
                        }
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            sendRiderPushOverride:
                              e.target.checked,
                          })
                        }
                        disabled={formData.isReferralPromo}
                        className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <label
                        htmlFor="sendRiderPushOverride"
                        className="text-xs text-gray-700"
                      >
                        {modalMode === 'create'
                          ? 'Notify eligible riders after creating this promo'
                          : 'Send rider push with this save'}
                      </label>
                    </div>
                  </div>
                  {/* 
                    <div className="flex items-center gap-2 rounded-lg border border-border px-3 py-2">

                    </div> */}
                </div>

                <div className="grid grid-cols-1 gap-2 text-xs xl:grid-cols-2">
                  <SplitDateTimeField
                    label="Starts At"
                    dateId="promoStartsAtDate"
                    timeId="promoStartsAtTime"
                    dateValue={
                      splitLocalDateTime(formData.startsAt)
                        .date
                    }
                    timeValue={
                      splitLocalDateTime(formData.startsAt)
                        .time
                    }
                    onDateChange={(value) => {
                      const next = mergeLocalDateTime(
                        value,
                        splitLocalDateTime(
                          formData.startsAt,
                        ).time,
                      );
                      setFormData({
                        ...formData,
                        startsAt: next,
                      });
                    }}
                    onTimeChange={(value) => {
                      const next = mergeLocalDateTime(
                        splitLocalDateTime(
                          formData.startsAt,
                        ).date,
                        value,
                      );
                      setFormData({
                        ...formData,
                        startsAt: next,
                      });
                    }}
                    helperText="You can type the time directly (HH:MM)"
                    dateInputClassName="input-promotion"
                    timeInputClassName="input-promotion"
                    timeInputProps={{
                      step: 60,
                      'aria-label': 'Starts at time',
                    }}
                  />
                  <SplitDateTimeField
                    label="Expires At"
                    dateId="promoExpiresAtDate"
                    timeId="promoExpiresAtTime"
                    dateValue={
                      splitLocalDateTime(formData.expiresAt)
                        .date
                    }
                    timeValue={
                      splitLocalDateTime(formData.expiresAt)
                        .time
                    }
                    onDateChange={(value) => {
                      const current = splitLocalDateTime(
                        formData.expiresAt,
                      );
                      const next = value
                        ? mergeLocalDateTime(
                            value,
                            current.time,
                          )
                        : '';
                      setFormData({
                        ...formData,
                        expiresAt: next,
                      });
                    }}
                    onTimeChange={(value) => {
                      const current = splitLocalDateTime(
                        formData.expiresAt,
                      );
                      const next = current.date
                        ? mergeLocalDateTime(
                            current.date,
                            value,
                          )
                        : '';
                      setFormData({
                        ...formData,
                        expiresAt: next,
                      });
                    }}
                    helperText="Leave blank for no expiry"
                    dateInputClassName="input-promotion"
                    timeInputClassName="input-promotion"
                    timeInputProps={{
                      step: 60,
                      'aria-label': 'Expires at time',
                      disabled: !splitLocalDateTime(
                        formData.expiresAt,
                      ).date,
                    }}
                  />
                </div>

                {/* Eligible Ride Types */}
                <div>
                  <label
                    htmlFor="promoEligibleRideTypes"
                    className="block text-xs font-medium text-gray-700 mb-1"
                  >
                    Eligible Ride Types
                  </label>
                  {/* Selector Menu */}
                  <div className="w-full">
                    <SelectorMenu
                      menuRef={rideTypeMenu.menuRef}
                      isOpen={rideTypeMenu.isOpen}
                      selectedLabel={rideTypeLabel}
                      helpTitle="Eligible Ride Types"
                      helpText={
                        '"All Normal" excludes corporate rides. Use "Corporate Only" for corporate-exclusive promos.'
                      }
                      options={rideTypeOptions}
                      onToggle={rideTypeMenu.toggleMenu}
                      onSelect={(value) => {
                        setFormData({
                          ...formData,
                          eligibleRideTypes: value,
                        });
                        rideTypeMenu.closeMenu();
                      }}
                      wrapperClassName="w-full"
                    />
                  </div>
                </div>

                {/* Eligible Payment Methods */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Eligible Payment Methods
                  </label>
                  <div className="w-full">
                    <SelectorMenu
                      menuRef={paymentMethodMenu.menuRef}
                      isOpen={paymentMethodMenu.isOpen}
                      selectedLabel={paymentMethodLabel}
                      helpTitle="Eligible Payment Methods"
                      helpText="Wallet Only requires wallet credit to cover the full discounted fare. Partial wallet payments follow the remaining cash or mobile money method."
                      options={paymentMethodOptions}
                      onToggle={
                        paymentMethodMenu.toggleMenu
                      }
                      onSelect={(value) => {
                        const option =
                          paymentMethodOptions.find(
                            (item) => item.value === value,
                          );
                        if (option) {
                          setFormData({
                            ...formData,
                            eligiblePaymentMethods:
                              option.value,
                          });
                        }
                        paymentMethodMenu.closeMenu();
                      }}
                      wrapperClassName="w-full"
                      ariaLabel="Eligible Payment Methods"
                    />
                  </div>
                </div>

                {/* Referral Promo - only on create */}
                {modalMode === 'create' && (
                  <div className="flex items-center gap-2">
                    <InputControl
                      type="checkbox"
                      id="isReferralPromo"
                      checked={formData.isReferralPromo}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          isReferralPromo: e.target.checked,
                          sendRiderPushOverride: e.target
                            .checked
                            ? false
                            : formData.sendRiderPushOverride,
                        })
                      }
                      className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                    />
                    <label
                      htmlFor="isReferralPromo"
                      className="text-xs text-gray-700"
                    >
                      This is a referral promotion
                      (auto-granted to referred users)
                    </label>
                  </div>
                )}

                {/* Form Actions */}
                <div className={PANEL_BOTTOM_STYLE}>
                  <div>
                    {modalMode === 'create' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={persistDraftNow}
                          disabled={
                            saveDraft.isPending ||
                            createMutation.isPending
                          }
                          className="btn-secondary text-xs py-1.5 px-3"
                          title="Save current progress as draft"
                        >
                          Save Draft
                        </button>
                        <button
                          type="button"
                          onClick={clearDraft}
                          disabled={
                            saveDraft.isPending ||
                            createMutation.isPending
                          }
                          className="btn-secondary text-xs py-1.5 px-3 text-red-600 hover:text-red-700"
                          title="Clear the form without deleting shared drafts"
                        >
                          Clear Form
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={closeModal}
                      className="btn-secondary"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={
                        createMutation.isPending ||
                        updateMutation.isPending ||
                        saveDraft.isPending
                      }
                      className="btn-green"
                    >
                      {(createMutation.isPending ||
                        updateMutation.isPending ||
                        saveDraft.isPending) && (
                        <svg
                          className="animate-spin -ml-1 mr-2 h-4 w-4 text-white inline"
                          fill="none"
                          viewBox="0 0 24 24"
                        >
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          ></circle>
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          ></path>
                        </svg>
                      )}
                      {modalMode === 'create'
                        ? 'Create New Promotion'
                        : 'Save Changes'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </AdminSidePanel>
      )}
    </div>
  );
}

export default function PromotionsPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="Promotions & Discounts"
        subtitle="Manage promotional codes and ride discounts."
      />
      <NormalPromotionsPage />
    </div>
  );
}
