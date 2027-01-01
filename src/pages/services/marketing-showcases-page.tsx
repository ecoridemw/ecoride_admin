import { emergencyOrderQueryKey } from '../../utils/showcase-emergency';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { ConfigSwitch } from '../settings/driver-promotion-controls';
import {
  FORM_LABEL_CLASS,
  InputControl,
  SearchInputControl,
  TextAreaControl,
} from '../../components/form-controls';
import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
} from 'react';
import type React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createMarketingShowcase,
  deactivateMarketingShowcase,
  deleteMarketingShowcase,
  getCompanies,
  getMarketingColorOptions,
  getMarketingRouteOptions,
  getMarketingShowcases,
  getShowcaseEmergencyOrder,
  getMarketingShowcaseMetrics,
  removeMarketingShowcaseImage,
  updateMarketingShowcase,
  uploadMarketingShowcaseImage,
  UserFacingError,
  getUserFacingError,
} from '../../api';
import {
  DataCard,
  DataCardHeader,
  DataState,
  DateInputField,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  SelectorMenu,
  StatusPill,
  StandardActionsCell,
  StandardActionsHead,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TABLE_NUMERIC_CELL,
  TableSurface,
} from '../../components';
import { MarketingShowcaseImpressionsPanel } from '../../components/marketing-showcase-impressions-panel';
import {
  AdminPeriodSelector,
  useAdminPeriod,
} from '../../components/admin-period-selector';
import type { ShowcaseMeasurementScope } from '../../types';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import type {
  MarketingShowcaseCard,
  SaveMarketingShowcaseRequest,
} from '../../types';
import { formatDate, showcasePlacementLabel } from '../../utils/formatters';
import { getActionError } from '../../utils/answer-limit';
import {
  formatMarketingImageBytes,
  prepareMarketingImageSource,
  type MarketingImageSource,
  type ProcessedMarketingImage,
} from '../../utils/marketing-showcase-image';
import { bindToLogin, followLogin } from '../../utils/same-login';
import { MarketingShowcaseImageCropDialog } from '../../components/marketing-showcase-image-crop-dialog';
import { MarketingShowcaseDeleteDialog } from '../../components/marketing-showcase-delete-dialog';
import { EcorideAddIcon, EcorideCloseIcon } from '@/icons-barrel';
import {
  SUBTITLE_STYLE_3,
  PANEL_BOTTOM_STYLE,
} from '@/components/shared-classes-2';

const INTERNAL_INPUT_CLASS =
  'w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-40 transition-colors';
const INTERNAL_LABEL_CLASS = `${FORM_LABEL_CLASS} space-y-1`;
const INTERNAL_CARD_CLASS = 'space-y-2 border-b border-border px-4 -mx-4 pb-4';

const defaults: SaveMarketingShowcaseRequest = {
  heroText: '{sessionGreeting}',
  supportingText: 'Enjoy comfortable trips everywhere you go',
  backgroundStartColor: 'infoBlue',
  backgroundEndColor: 'infoBlueDark',
  textColor: 'white',
  displayOrder: 0,
  isEmergency: false,
  isActive: false,
  audienceMode: 'allRiders',
  audienceCompanyIds: [],
};

const CREATE_MARKETING_SHOWCASE_DRAFT_KEY =
  'ecoride_draft_create_marketing_showcase';
const CREATE_MARKETING_SHOWCASE_DRAFT_VERSION = 1;

export interface CreateMarketingShowcaseDraft {
  version: number;
  form: SaveMarketingShowcaseRequest;
  savedAt: string;
}

function hasMarketingShowcaseDraftContent(
  form: SaveMarketingShowcaseRequest,
): boolean {
  return Boolean(
    form.isEmergency ||
    (form.heroText && form.heroText !== defaults.heroText) ||
    (form.supportingText && form.supportingText !== defaults.supportingText) ||
    form.badgeText?.trim() ||
    form.eyebrowText?.trim() ||
    form.sponsorCompanyId?.trim() ||
    Boolean(form.action?.target?.trim()) ||
    form.startsAt ||
    form.endsAt ||
    form.audienceMode !== 'allRiders' ||
    (form.audienceCompanyIds && form.audienceCompanyIds.length > 0) ||
    form.minRating !== undefined ||
    form.maxRating !== undefined ||
    form.minCompletedRides !== undefined ||
    form.maxCompletedRides !== undefined ||
    form.minTotalSpentMwk !== undefined ||
    form.maxTotalSpentMwk !== undefined ||
    Boolean(form.maxAppVersion?.trim()),
  );
}

function readCreateMarketingShowcaseDraft(): CreateMarketingShowcaseDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(
      CREATE_MARKETING_SHOWCASE_DRAFT_KEY,
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CreateMarketingShowcaseDraft>;
    if (!parsed.form) return null;
    return {
      version: CREATE_MARKETING_SHOWCASE_DRAFT_VERSION,
      form: {
        ...defaults,
        ...parsed.form,
      },
      savedAt:
        typeof parsed.savedAt === 'string'
          ? parsed.savedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writeCreateMarketingShowcaseDraft(
  form: SaveMarketingShowcaseRequest,
): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(
      CREATE_MARKETING_SHOWCASE_DRAFT_KEY,
      JSON.stringify({
        form,
        version: CREATE_MARKETING_SHOWCASE_DRAFT_VERSION,
        savedAt: new Date().toISOString(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

function removeCreateMarketingShowcaseDraft(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(CREATE_MARKETING_SHOWCASE_DRAFT_KEY);
  } catch {
    // Ignore storage deletion errors
  }
}

type ShowcaseStatus = 'Active' | 'Scheduled' | 'Expired' | 'Inactive';
type AudienceFilter = 'all' | 'allRiders' | 'selectedCompanies';

function statusOf(card: MarketingShowcaseCard): ShowcaseStatus {
  const now = Date.now();
  if (!card.isActive) return 'Inactive';
  if (card.startsAt && new Date(card.startsAt).getTime() > now)
    return 'Scheduled';
  if (card.endsAt && new Date(card.endsAt).getTime() <= now) return 'Expired';
  return 'Active';
}

const FALLBACK_COLOR_MAP: Record<string, string> = {
  infoBlue: '#2563EB',
  infoBlueDark: '#1D4ED8',
  primary: '#16A34A',
  primaryDark: '#15803D',
  emerald: '#10B981',
  violet: '#7C3AED',
  amber: '#D97706',
  rose: '#E11D48',
  slate: '#334155',
  dark: '#0F172A',
  white: '#FFFFFF',
  black: '#000000',
};

function displayColor(
  value: string | undefined,
  options: Array<{ name: string; value: string }>,
  fallback: string,
) {
  if (!value) return fallback;
  const resolved =
    options.find((option) => option.name === value)?.value ??
    FALLBACK_COLOR_MAP[value] ??
    value;
  if (/^#[0-9a-f]{8}$/i.test(resolved)) return `#${resolved.slice(3)}`;
  return resolved;
}

function personalized(value: string | undefined) {
  if (!value) return '';
  return value
    .split('{firstName}')
    .join('Paul')
    .split('{sessionGreeting}')
    .join('Welcome to Ecoride, Paul!');
}

export interface RiderAppWidgetCardPreviewProps {
  card: {
    badgeText?: string;
    eyebrowText?: string;
    heroText: string;
    supportingText: string;
    backgroundStartColor?: string;
    backgroundStartColorToken?: string;
    backgroundEndColor?: string;
    backgroundEndColorToken?: string;
    textColor?: string;
    textColorToken?: string;
    action?: import('../../types').MarketingShowcaseAction;
    imageUrl?: string;
  };
  colorOptions?: Array<{ name: string; value: string }>;
  previewUrl?: string;
  showGuideLines?: boolean;
  className?: string;
}

export function RiderAppWidgetCardPreview({
  card,
  colorOptions = [],
  previewUrl,
  showGuideLines = false,
  className = '',
}: RiderAppWidgetCardPreviewProps) {
  const bgStartToken =
    card.backgroundStartColorToken ?? card.backgroundStartColor;
  const bgEndToken = card.backgroundEndColorToken ?? card.backgroundEndColor;
  const textColorToken = card.textColorToken ?? card.textColor;

  const bgStart = displayColor(bgStartToken, colorOptions, '#2563EB');
  const bgEnd = displayColor(bgEndToken, colorOptions, bgStart);
  const fgColor = displayColor(textColorToken, colorOptions, '#FFFFFF');

  const imageUrl = previewUrl ?? card.imageUrl;
  const hasImage = Boolean(imageUrl);

  return (
    <div
      className={`relative aspect-[2/1] min-h-[145px] w-full overflow-hidden rounded-[20px] shadow-md border border-white/10 select-none ${className}`}
      style={
        {
          '--preview-start': bgStart,
          '--preview-end': bgEnd,
          background: `linear-gradient(135deg, var(--preview-start), var(--preview-end))`,
        } as React.CSSProperties
      }
    >
      {hasImage && (
        <img
          className="absolute inset-0 h-full w-full object-cover"
          src={imageUrl}
          alt="Marketing preview"
        />
      )}
      {hasImage && (
        <div className="absolute inset-0 bg-black/40 backdrop-blur-[0.5px]" />
      )}

      {showGuideLines && (
        <div
          className="pointer-events-none absolute inset-x-[12.5%] inset-y-[10%] rounded border border-dashed border-white/40 z-10"
          aria-hidden="true"
        />
      )}

      <div
        className="relative z-10 flex h-full flex-col justify-between p-3.5 sm:p-4 text-left"
        style={{ color: fgColor }}
      >
        <div className="flex items-start justify-between gap-2 pr-7">
          {card.badgeText ? (
            <span className="inline-block max-w-[85%] truncate rounded-full border border-current/25 bg-current/15 px-2.5 py-0.5 admin-text-badge tracking-wide uppercase backdrop-blur-xs">
              {card.badgeText}
            </span>
          ) : (
            <div />
          )}
        </div>

        <div className="mt-auto space-y-0.5">
          {card.eyebrowText && (
            <p className="admin-text-badge uppercase tracking-wider opacity-90">
              {card.eyebrowText}
            </p>
          )}
          <h4 className="line-clamp-2 text-xs sm:text-sm font-medium leading-snug">
            {personalized(card.heroText)}
          </h4>
          {card.supportingText && (
            <p className="line-clamp-2 text-[11px] font-medium opacity-85 leading-snug pt-0.5">
              {personalized(card.supportingText)}
            </p>
          )}
        </div>

        {card.action && (
          <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-black/30 backdrop-blur-sm text-xs font-medium text-white shadow-sm border border-white/10">
            →
          </span>
        )}
      </div>
    </div>
  );
}

function contrastRatio(foreground: string, background: string) {
  const luminance = (hex: string) => {
    const color = hex.replace('#', '').slice(-6);
    const channels = [0, 2, 4]
      .map((index) => parseInt(color.slice(index, index + 2), 16) / 255)
      .map((value) =>
        value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
      );
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const [a, b] = [luminance(foreground), luminance(background)].sort(
    (x, y) => y - x,
  );
  return (a + 0.05) / (b + 0.05);
}

function toRequest(card: MarketingShowcaseCard): SaveMarketingShowcaseRequest {
  return {
    sponsorCompanyId: card.sponsorCompanyId,
    badgeText: card.badgeText,
    eyebrowText: card.eyebrowText,
    heroText: card.heroText,
    supportingText: card.supportingText,
    backgroundStartColor:
      card.backgroundStartColorToken ?? card.backgroundStartColor,
    backgroundEndColor: card.backgroundEndColorToken ?? card.backgroundEndColor,
    textColor: card.textColorToken ?? card.textColor,
    action: card.action,
    displayOrder: card.displayOrder,
    isEmergency: card.isEmergency ?? false,
    startsAt: card.startsAt,
    endsAt: card.endsAt,
    isActive: card.isActive,
    audienceMode: card.audienceMode,
    audienceCompanyIds: card.audienceCompanyIds,
    targetLatitude: card.targetLatitude,
    targetLongitude: card.targetLongitude,
    targetRadiusMeters: card.targetRadiusMeters,
    minRating: card.minRating,
    maxRating: card.maxRating,
    minCompletedRides: card.minCompletedRides,
    maxCompletedRides: card.maxCompletedRides,
    minTotalSpentMwk: card.minTotalSpentMwk,
    maxTotalSpentMwk: card.maxTotalSpentMwk,
    maxAppVersion: card.maxAppVersion,
  };
}

export default function MarketingShowcasesPage() {
  const queryClient = useQueryClient();
  const { data: cards = [], isLoading } = useQuery({
    queryKey: ['marketingShowcases'],
    queryFn: () => getMarketingShowcases(true),
  });
  const { data: companies = [] } = useQuery({
    queryKey: ['companies', 'marketingShowcases'],
    queryFn: getCompanies,
  });
  const { data: colorOptions = [] } = useQuery({
    queryKey: ['marketingShowcaseColors'],
    queryFn: getMarketingColorOptions,
  });

  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  const { period, setPeriod, bounds } = useAdminPeriod();
  const [measurementSponsor, setMeasurementSponsor] = useState('');
  const [measurementAudience, setMeasurementAudience] = useState('');
  const [measurementPlacement, setMeasurementPlacement] = useState('');
  const measurementSponsorMenu = useDropdownMenu();
  const measurementAudienceMenu = useDropdownMenu();
  const measurementPlacementMenu = useDropdownMenu();
  const scope: ShowcaseMeasurementScope = {
    fromUtc: bounds.fromUtc,
    toUtc: bounds.toUtc,
    sponsorId: measurementSponsor || undefined,
    audienceId: measurementAudience || undefined,
    placement: (measurementPlacement ||
      undefined) as ShowcaseMeasurementScope['placement'],
  };
  const measurements = useQuery({
    queryKey: ['marketingShowcaseMetrics', scope],
    queryFn: ({ signal }) => getMarketingShowcaseMetrics(scope, signal),
    enabled: !bounds.error,
    refetchInterval: 60_000,
  });
  const measuredMetrics =
    bounds.error || measurements.isError
      ? undefined
      : measurements.data?.metrics;
  const cardMetrics = new Map(
    measurements.data?.cards.map((card) => [card.cardId, card.metrics]),
  );
  const archivedMeasurements = measuredMetrics
    ? (measurements.data?.cards.filter(
        (measured) => !cards.some((card) => card.id === measured.cardId),
      ) ?? [])
    : [];
  const toggleImpressions = (id: string) =>
    setExpandedCardId((current) => (current === id ? null : id));
  const impressionsPanel = (id: string) =>
    !bounds.error ? (
      <MarketingShowcaseImpressionsPanel
        key={JSON.stringify([id, scope])}
        cardId={id}
        scope={scope}
      />
    ) : null;

  const routeCatalog = useQuery({
    queryKey: ['marketingShowcaseRoutes'],
    queryFn: getMarketingRouteOptions,
  });
  const routes = (routeCatalog.data ?? []).map((route) => ({
    value: route.path,
    label: route.label,
  }));

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [audienceFilter, setAudienceFilter] = useState<AudienceFilter>('all');

  const statusMenu = useDropdownMenu();
  // const audienceMenu = useDropdownMenu();
  const sponsorCompanyMenu = useDropdownMenu();
  const audienceModeMenu = useDropdownMenu();
  const actionTypeMenu = useDropdownMenu();
  const riderRouteMenu = useDropdownMenu();
  const startColorMenu = useDropdownMenu();
  const endColorMenu = useDropdownMenu();
  const textColorMenu = useDropdownMenu();

  const [editing, setEditing] = useState<MarketingShowcaseCard | 'new' | null>(
    null,
  );
  const [form, setForm] = useState<SaveMarketingShowcaseRequest>(defaults);
  const emergencyOrder = useQuery({
    queryKey: emergencyOrderQueryKey,
    queryFn: ({ signal }) => getShowcaseEmergencyOrder(signal),
    enabled: !!editing && !!form.isEmergency,
    staleTime: 0,
  });
  const holder = cards.find((card) =>
    card.isActive && card.isEmergency &&
    (editing === 'new' || card.id !== editing?.id),
  );
  const conflict = form.isActive && holder
    ? `${holder.heroText} already has emergency priority. Remove its priority before choosing another showcase.`
    : '';
  const [specialCase, setSpecialCase] = useState(false);
  const [draftStatus, setDraftStatus] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const [imageDetails, setImageDetails] =
    useState<ProcessedMarketingImage | null>(null);
  const [cropSource, setCropSource] = useState<MarketingImageSource | null>(
    null,
  );
  const [deleting, setDeleting] = useState<MarketingShowcaseCard | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [removeImage, setRemoveImage] = useState(false);
  const [error, setError] = useState('');
  const imageInputRef = useRef<HTMLInputElement>(null);

  const previewUrl = useMemo(
    () =>
      image
        ? URL.createObjectURL(image)
        : editing !== 'new'
          ? editing?.imageUrl
          : undefined,
    [image, editing],
  );

  useEffect(() => {
    return () => {
      if (image && previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [image, previewUrl]);

  useEffect(() => {
    return () => {
      if (cropSource) URL.revokeObjectURL(cropSource.objectUrl);
    };
  }, [cropSource]);

  useEffect(() => {
    if (editing !== 'new') return;

    const timer = window.setTimeout(() => {
      if (hasMarketingShowcaseDraftContent(form)) {
        writeCreateMarketingShowcaseDraft(form);
      } else {
        removeCreateMarketingShowcaseDraft();
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [form, editing]);

  const persistDraftNow = () => {
    if (!hasMarketingShowcaseDraftContent(form)) {
      removeCreateMarketingShowcaseDraft();
      setDraftStatus('Nothing to save');
      return;
    }
    const saved = writeCreateMarketingShowcaseDraft(form);
    setDraftStatus(saved ? 'Draft saved' : 'Draft could not be saved');
  };

  const clearDraft = () => {
    setSpecialCase(false);
    removeCreateMarketingShowcaseDraft();
    setForm(defaults);
    clearSelectedImage();
    setDraftStatus('Draft cleared');
  };

  const refresh = () => {
    queryClient.invalidateQueries({
      queryKey: ['marketingShowcases'],
    });
    queryClient.invalidateQueries({
      queryKey: ['adminCountMarketingShowcases'],
    });
  };

  const save = useMutation({
    onMutate: () => followLogin(),
    mutationFn: async () => {
      if (form.action?.type === 'internalRoute') {
        if (!routeCatalog.data || routeCatalog.isError) {
          throw new UserFacingError(
            'Rider routes are unavailable. Refresh the page and try again.',
          );
        }
        if (
          !routes.some((route) => route.value === form.action?.target.trim())
        ) {
          throw new UserFacingError(
            'Select a supported Rider route before saving.',
          );
        }
      }
      if (form.isEmergency && conflict) throw new UserFacingError(conflict, 409);
      const isSameLogin = followLogin();
      const checkLogin = bindToLogin();
      const requestedActive = form.isActive;
      const publication = {
        ...form,
        isActive: requestedActive,
        specialCase: requestedActive && lowContrast && specialCase,
      };
      let card =
        editing === 'new'
          ? await createMarketingShowcase({
              ...form,
              isActive: false,
            })
          : await updateMarketingShowcase(
              editing!.id,
              image || removeImage ? { ...form, isActive: false } : publication,
            );

      let imageSaved = false;
      try {
        if (removeImage && editing !== 'new') {
          checkLogin();
          await removeMarketingShowcaseImage(card.id);
        }
        if (image) {
          checkLogin();
          card = await uploadMarketingShowcaseImage(card.id, image);
        }
        imageSaved = true;
        if (requestedActive && !card.isActive) {
          checkLogin();
          card = await updateMarketingShowcase(card.id, publication);
        }
      } catch (reason) {
        // The inactive card and any uploaded image already exist. Retry by ID.
        if (editing === 'new' && isSameLogin())
          removeCreateMarketingShowcaseDraft();
        setEditing(card);
        if (imageSaved) {
          setImage(null);
          setImageDetails(null);
          setRemoveImage(false);
          if (imageInputRef.current) imageInputRef.current.value = '';
        }
        refresh();
        throw reason;
      }
      return card;
    },
    onSuccess: (_card, _variables, isSameLogin) => {
      // The draft can belong to the next person by now.
      if (editing === 'new' && isSameLogin()) {
        removeCreateMarketingShowcaseDraft();
      }
      refresh();
      setEditing(null);
      setImage(null);
      setImageDetails(null);
      setCropSource(null);
      setRemoveImage(false);
      setDraftStatus('');
      if (imageInputRef.current) imageInputRef.current.value = '';
      setError('');
    },
    onError: (reason) => {
      if (reason instanceof UserFacingError && reason.status === 409) refresh();
      setError(getUserFacingError(reason, 'Unable to save showcase'));
    },
  });

  const deactivate = useMutation({
    mutationFn: deactivateMarketingShowcase,
    onSettled: refresh,
  });
  const permanentlyDelete = useMutation({
    mutationFn: deleteMarketingShowcase,
    onSuccess: () => {
      refresh();
      setDeleting(null);
      setDeleteError('');
    },
    onError: (reason) => {
      setDeleteError(
        getUserFacingError(reason, 'Unable to delete this showcase.'),
      );
    },
  });

  const confirmDelete = (card: MarketingShowcaseCard) => {
    setDeleting(card);
    setDeleteError('');
  };

  const openModal = (card?: MarketingShowcaseCard) => {
    setSpecialCase(false);
    if (card) {
      setEditing(card);
      setForm(toRequest(card));
      setDraftStatus('');
    } else {
      const draft = readCreateMarketingShowcaseDraft();
      if (draft) {
        setForm(draft.form);
        setDraftStatus('Draft restored');
      } else {
        setForm(defaults);
        setDraftStatus('');
      }
      setEditing('new');
    }
    setImage(null);
    setImageDetails(null);
    setCropSource(null);
    setRemoveImage(false);
    if (imageInputRef.current) imageInputRef.current.value = '';
    setError('');
  };

  const closeModal = () => {
    setEditing(null);
    setImage(null);
    setImageDetails(null);
    setCropSource(null);
    setRemoveImage(false);
    setDraftStatus('');
    if (imageInputRef.current) imageInputRef.current.value = '';
    setError('');
  };

  const beginImageCrop = async (file: File) => {
    setError('');
    try {
      setCropSource(await prepareMarketingImageSource(file));
    } catch (selectionError) {
      setError(
        getUserFacingError(
          selectionError,
          'Unable to read the selected image.',
        ),
      );
    }
  };

  const acceptCroppedImage = (processedImage: ProcessedMarketingImage) => {
    setImage(processedImage.file);
    setImageDetails(processedImage);
    setCropSource(null);
    setRemoveImage(false);
    setError('');
  };

  const clearSelectedImage = () => {
    setImage(null);
    setImageDetails(null);
    if (imageInputRef.current) imageInputRef.current.value = '';
  };

  const filtered = useMemo(() => {
    return cards.filter((card) => {
      const searchTarget =
        `${card.heroText} ${card.supportingText} ${card.badgeText ?? ''} ${card.eyebrowText ?? ''}`.toLowerCase();
      const matchesSearch = searchTarget.includes(search.toLowerCase());
      const cardStatus = statusOf(card).toLowerCase();
      const matchesStatus =
        statusFilter.length === 0 || statusFilter.includes(cardStatus);
      const matchesAudience =
        audienceFilter === 'all' || card.audienceMode === audienceFilter;
      return matchesSearch && matchesStatus && matchesAudience;
    });
  }, [cards, search, statusFilter, audienceFilter]);

  const counts = useMemo(() => {
    return cards.reduce<Record<string, number>>((acc, card) => {
      const key = statusOf(card).toLowerCase();
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {});
  }, [cards]);

  const background = displayColor(
    form.backgroundStartColor,
    colorOptions,
    '#2563EB',
  );
  const foreground = displayColor(form.textColor, colorOptions, '#FFFFFF');
  const contrast = Math.min(
    contrastRatio(foreground, background),
    contrastRatio(
      foreground,
      displayColor(form.backgroundEndColor, colorOptions, background),
    ),
  );
  const imagePresent = Boolean(previewUrl && !removeImage);
  const lowContrast = !imagePresent && contrast < 4.5;
  useEffect(() => {
    if (!lowContrast) setSpecialCase(false);
  }, [lowContrast]);

  const field = (
    label: string,
    key: keyof SaveMarketingShowcaseRequest,
    inputOptions: InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label className={INTERNAL_LABEL_CLASS}>
      <span>{label}</span>
      <InputControl
        className={INTERNAL_INPUT_CLASS}
        {...inputOptions}
        value={(form[key] as string | number | undefined) ?? ''}
        onChange={(event) =>
          setForm({
            ...form,
            [key]:
              inputOptions.type === 'number'
                ? event.target.value === ''
                  ? undefined
                  : Number(event.target.value)
                : event.target.value,
          })
        }
      />
    </label>
  );

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <PageHeader
        title="Marketing Showcases"
        subtitle="Publish targeted Rider carousel content without an app release."
        right={
          <button
            onClick={() => openModal()}
            className="btn-green flex items-center gap-2"
          >
            <EcorideAddIcon sx={{ fontSize: 16 }} />
            New showcase
          </button>
        }
      />

      {/* Metrics Grid */}
      <MetricsGrid>
        <MetricCard
          label="Total Showcases"
          value={cards.length}
          note={<span className="max-sm:hidden">all registered cards</span>}
        />
        <MetricCard
          label="Active Showcases"
          value={counts.active ?? 0}
          note={<span className="max-sm:hidden">currently live on app</span>}
        />
        <MetricCard
          label="Scheduled"
          value={counts.scheduled ?? 0}
          note={<span className="max-sm:hidden">pending start date</span>}
        />
        <MetricCard
          label="Inactive / Expired"
          value={(counts.inactive ?? 0) + (counts.expired ?? 0)}
          note={<span className="max-sm:hidden">paused or ended</span>}
        />
        <MetricCard
          label="Impressions"
          value={measuredMetrics?.impressions.toLocaleString() ?? '—'}
          note={
            <span className="max-sm:hidden">qualified displays received</span>
          }
        />
        <MetricCard
          label="Unique Viewers"
          value={measuredMetrics?.uniqueViewers.toLocaleString() ?? '—'}
          note={
            <span className="max-sm:hidden">across all measured showcases</span>
          }
        />
        <MetricCard
          label="Interactions"
          value={measuredMetrics?.interactions.toLocaleString() ?? '—'}
          note={
            <span className="max-sm:hidden">showcase action taps received</span>
          }
        />
        <MetricCard
          label="CTR"
          value={
            measuredMetrics ? `${measuredMetrics.ctrPercent.toFixed(2)}%` : '—'
          }
          note={
            <span className="max-sm:hidden">
              interacted qualified impressions
            </span>
          }
        />
      </MetricsGrid>
      {/* <MetricsGrid>

        </MetricsGrid> */}

      <div className="space-y-2">
        <AdminPeriodSelector
          label="Showcase measurements"
          value={period}
          onChange={setPeriod}
        />
        {/* <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">

        </div> */}
        <p className="text-xs text-muted-foreground">
          Received measurements include archived showcases. Background uploads
          can arrive later; older Rider releases are unmeasured.
        </p>
        {deactivate.isError ? (
          <InlineNotice
            tone="error"
            className="mt-2"
          >
            {getActionError(
              deactivate.error,
              'The showcase could not be deactivated. Try again.',
            )}
          </InlineNotice>
        ) : null}
        {measurements.isError ? (
          <InlineNotice
            tone="error"
            action={{
              label: 'Retry',
              onClick: () => void measurements.refetch(),
            }}
          >
            Showcase measurements could not be loaded. Please try again.
          </InlineNotice>
        ) : null}
      </div>

      {/* Main Data Container */}
      <DataCard>
        <DataCardHeader>
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-1 gap-2 max-sm:grid-cols-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_124px_180px_204px_180px] lg:items-end">
              {/* Search Bar */}
              <SearchInputControl
                aria-label="Search showcases"
                placeholder="Search showcase copy or badges..."
                value={search}
                onValueChange={setSearch}
                wrapperClassName="max-sm:col-span-2"
              />

              {/* Status Filter */}
              <div>
                <SelectorMenu
                  menuRef={statusMenu.menuRef}
                  isOpen={statusMenu.isOpen}
                  multiple
                  selectedValue={statusFilter}
                  options={[
                    { value: 'all', label: 'All statuses' },
                    { value: 'active', label: 'Active' },
                    {
                      value: 'scheduled',
                      label: 'Scheduled',
                    },
                    {
                      value: 'inactive',
                      label: 'Inactive',
                    },
                    { value: 'expired', label: 'Expired' },
                  ]}
                  onToggle={statusMenu.toggleMenu}
                  onSelect={setStatusFilter}
                  wrapperClassName="w-full"
                />
              </div>
              {/* Audience Filter */}
              {/* <div>
                <SelectorMenu
                  menuRef={audienceMenu.menuRef}
                  isOpen={audienceMenu.isOpen}
                  selectedLabel={
                    {
                      all: 'All audiences',
                      allRiders: 'All riders',
                      selectedCompanies:
                        'Selected companies',
                    }[audienceFilter]
                  }
                  options={[
                    {
                      value: 'all',
                      label: 'All audiences',
                    },
                    {
                      value: 'allRiders',
                      label: 'All riders',
                    },
                    {
                      value: 'selectedCompanies',
                      label: 'Selected companies',
                    },
                  ]}
                  onToggle={audienceMenu.toggleMenu}
                  onSelect={(val) => {
                    setAudienceFilter(
                      val as AudienceFilter,
                    );
                    audienceMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
              </div> */}
              <div>
                <SelectorMenu
                  ariaLabel="Measurement sponsor"
                  menuRef={measurementSponsorMenu.menuRef}
                  isOpen={measurementSponsorMenu.isOpen}
                  onToggle={measurementSponsorMenu.toggleMenu}
                  selectedLabel={
                    companies.find((c) => c.id === measurementSponsor)
                      ?.companyName ?? 'All sponsors'
                  }
                  selectedValue={measurementSponsor}
                  options={[
                    { value: '', label: 'All sponsors' },
                    ...companies.map((c) => ({
                      value: c.id,
                      label: c.companyName,
                    })),
                  ]}
                  onSelect={(value) => {
                    setMeasurementSponsor(value);
                    measurementSponsorMenu.closeMenu();
                  }}
                />
              </div>
              <div>
                <SelectorMenu
                  ariaLabel="Measurement company audience"
                  menuRef={measurementAudienceMenu.menuRef}
                  isOpen={measurementAudienceMenu.isOpen}
                  onToggle={measurementAudienceMenu.toggleMenu}
                  selectedLabel={
                    companies.find((c) => c.id === measurementAudience)
                      ?.companyName ?? 'All company audiences'
                  }
                  selectedValue={measurementAudience}
                  options={[
                    {
                      value: '',
                      label: 'All company audiences',
                    },
                    ...companies.map((c) => ({
                      value: c.id,
                      label: c.companyName,
                    })),
                  ]}
                  onSelect={(value) => {
                    setMeasurementAudience(value);
                    measurementAudienceMenu.closeMenu();
                  }}
                />
              </div>
              <div>
                <SelectorMenu
                  ariaLabel="Measurement placement"
                  menuRef={measurementPlacementMenu.menuRef}
                  isOpen={measurementPlacementMenu.isOpen}
                  onToggle={measurementPlacementMenu.toggleMenu}
                  selectedLabel={
                    measurementPlacement
                      ? showcasePlacementLabel(measurementPlacement)
                      : 'All Rider placements'
                  }
                  selectedValue={measurementPlacement}
                  options={[
                    {
                      value: '',
                      label: 'All Rider placements',
                    },
                    {
                      value: 'mobile_home',
                      label: 'Mobile Rider',
                    },
                    {
                      value: 'web_home',
                      label: 'Web Rider',
                    },
                    {
                      value: 'mobile_ride',
                      label: 'Mobile ride tracking',
                    },
                  ]}
                  onSelect={(value) => {
                    setMeasurementPlacement(value);
                    measurementPlacementMenu.closeMenu();
                  }}
                />
              </div>
            </div>

            {/* Clear filters row */}
            {(search || statusFilter.length > 0 || audienceFilter !== 'all') && (
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter([]);
                    setAudienceFilter('all');
                  }}
                  className="btn-secondary text-xs"
                >
                  Clear filters
                </button>
                <span className="text-xs text-muted-foreground">
                  Showing {filtered.length} of {cards.length} showcases
                </span>
              </div>
            )}
          </div>
        </DataCardHeader>

        {/* Data Table Surface & Responsive Views */}
        {isLoading ? (
          <DataState
            kind="loading"
            label="Loading showcases"
          />
        ) : filtered.length === 0 ? (
          <DataState
            kind="empty"
            title="No marketing showcases found"
            description={
              search || statusFilter.length > 0 || audienceFilter !== 'all'
                ? 'Try adjusting your search criteria or filters.'
                : 'Create your first marketing showcase card to display in the rider app carousel.'
            }
            action={
              <button
                onClick={() => openModal()}
                className="btn-green flex items-center gap-2"
              >
                <EcorideAddIcon sx={{ fontSize: 16 }} />
                Create Showcase
              </button>
            }
          />
        ) : (
          <ResponsiveDataSurface
            className="border-0 bg-transparent shadow-none"
            mobile={
              <div className="divide-y divide-border">
                {filtered.map((card) => {
                  const status = statusOf(card);
                  const sponsor = companies.find(
                    (c) => c.id === card.sponsorCompanyId,
                  );
                  return (
                    <div
                      key={card.id}
                      className="admin-mobile-data-card cursor-pointer p-4 transition-colors hover:bg-muted/40 max-sm:!px-0"
                      onClick={() => openModal(card)}
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="space-y-1.5 flex-1 min-w-0">
                          <RiderAppWidgetCardPreview
                            card={card}
                            colorOptions={colorOptions}
                            className="max-w-sm"
                          />
                          {sponsor && (
                            <p className="text-xs text-muted-foreground pt-0.5">
                              Sponsored by{' '}
                              <span className="font-medium text-foreground">
                                {sponsor.companyName}
                              </span>
                            </p>
                          )}
                        </div>
                        <StatusPill status={status} />
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="admin-mobile-stat-label">Impressions</p>
                          <p className="admin-mobile-stat-value font-medium">
                            {measuredMetrics
                              ? (
                                  cardMetrics.get(card.id)?.impressions ?? 0
                                ).toLocaleString()
                              : '—'}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="admin-mobile-stat-label">
                            Unique viewers
                          </p>
                          <p className="admin-mobile-stat-value font-medium">
                            {measuredMetrics
                              ? (
                                  cardMetrics.get(card.id)?.uniqueViewers ?? 0
                                ).toLocaleString()
                              : '—'}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="admin-mobile-stat-label">
                            Interactions
                          </p>
                          <p className="admin-mobile-stat-value font-medium">
                            {measuredMetrics
                              ? (
                                  cardMetrics.get(card.id)?.interactions ?? 0
                                ).toLocaleString()
                              : '—'}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="admin-mobile-stat-label">CTR</p>
                          <p className="admin-mobile-stat-value font-medium">
                            {measuredMetrics
                              ? `${(cardMetrics.get(card.id)?.ctrPercent ?? 0).toFixed(2)}%`
                              : '—'}
                          </p>
                        </div>
                        <div className="col-span-2 min-w-0">
                          <p className="admin-mobile-stat-label">Schedule</p>
                          <p className="admin-mobile-stat-value font-mono">
                            {formatDate(card.startsAt, {
                              emptyText: 'Immediate',
                            })}{' '}
                            –{' '}
                            {formatDate(card.endsAt, {
                              emptyText: 'No expiry',
                            })}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground pt-3 border-t border-border mt-3">
                        <div className="flex items-center gap-2">
                          <span>
                            Audience:{' '}
                            <strong className="text-foreground">
                              {card.audienceMode === 'allRiders'
                                ? 'All riders'
                                : `${card.audienceCompanyIds.length} companies`}
                            </strong>
                          </span>
                          <span>
                            Order:{' '}
                            <strong className="text-foreground">
                              {card.displayOrder}
                            </strong>
                          </span>
                        </div>
                        <div
                          className="flex items-center gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <RowActionsMenu
                            items={[
                              {
                                label:
                                  expandedCardId === card.id
                                    ? 'Hide Impressions'
                                    : 'Show Impressions',
                                onSelect: () => toggleImpressions(card.id),
                              },
                              {
                                label: 'Edit Showcase',
                                onSelect: () => openModal(card),
                              },
                              card.isActive
                                ? {
                                    label: 'Deactivate',
                                    tone: 'danger',
                                    disabled: deactivate.isPending,
                                    onSelect: () => deactivate.mutate(card.id),
                                  }
                                : {
                                    label: 'Activate / Edit',
                                    onSelect: () => openModal(card),
                                  },
                              {
                                label: 'Delete permanently',
                                tone: 'danger',
                                onSelect: () => confirmDelete(card),
                              },
                            ]}
                          />
                        </div>
                      </div>
                      {expandedCardId === card.id
                        ? impressionsPanel(card.id)
                        : null}
                    </div>
                  );
                })}
              </div>
            }
            desktop={
              <TableSurface id="table-marketing-showcases">
                <StandardTable>
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell className="w-[256px]">
                        In-App Showcase Preview
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[88px]">
                        Status
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[102px]">
                        Target Audience
                      </StandardHeadCell>
                      <StandardHeadCell
                        numeric
                        className="w-[84px]"
                      >
                        Priority Order
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[140px]">
                        Schedule
                      </StandardHeadCell>
                      {/* <StandardHeadCell className="w-[72px]">
                        Media
                      </StandardHeadCell> */}
                      {[
                        'Impressions',
                        'Unique Viewers',
                        'Interactions',
                        'CTR',
                      ].map((label) => (
                        <StandardHeadCell
                          key={label}
                          numeric
                          className="w-[104px]"
                        >
                          {label}
                        </StandardHeadCell>
                      ))}
                      <StandardActionsHead />
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {filtered.map((card) => {
                      const status = statusOf(card);
                      const sponsor = companies.find(
                        (c) => c.id === card.sponsorCompanyId,
                      );
                      return (
                        <Fragment key={card.id}>
                          <tr
                            className="cursor-pointer text-xs hover:bg-muted/40"
                            onClick={() => toggleImpressions(card.id)}
                          >
                            <td className="px-4 py-2">
                              <div className="space-y-1.5 w-[320px] max-w-full">
                                <RiderAppWidgetCardPreview
                                  card={card}
                                  colorOptions={colorOptions}
                                />
                                {sponsor && (
                                  <p className="text-xs text-muted-foreground pl-0.5">
                                    Sponsored by{' '}
                                    <span className="font-medium text-foreground">
                                      {sponsor.companyName}
                                    </span>
                                  </p>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-2">
                              <StatusPill status={status} />
                            </td>
                            <td className="px-4 py-2 text-sm text-foreground">
                              {card.audienceMode === 'allRiders' ? (
                                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                                  All riders
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground bg-muted px-2 py-0.5 rounded">
                                  {card.audienceCompanyIds.length}{' '}
                                  {card.audienceCompanyIds.length === 1
                                    ? 'company'
                                    : 'companies'}
                                </span>
                              )}
                            </td>
                            {/* Priority order */}
                            <td className={`px-4 py-2 ${TABLE_NUMERIC_CELL}`}>
                              {card.displayOrder}
                            </td>
                            {/* Schedule times */}
                            <td
                              data-sort-type="date"
                              data-sort-value={card.startsAt ?? ''}
                              className="px-4 py-2 text-xs font-mono text-muted-foreground"
                            >
                              <div>
                                From:{' '}
                                {formatDate(card.startsAt, {
                                  emptyText: 'Immediate',
                                })}
                              </div>
                              <div>
                                Until:{' '}
                                {formatDate(card.endsAt, {
                                  emptyText: 'No expiry',
                                })}
                              </div>
                            </td>
                            {/* <td className="px-4 py-2">
                              {card.imageUrl ? (
                                <img
                                  src={card.imageUrl}
                                  alt="Showcase media"
                                  className="h-9 w-16 object-cover rounded border border-border"
                                />
                              ) : (
                                <span className="text-xs text-muted-foreground italic">
                                  Color card
                                </span>
                              )}
                            </td> */}
                            <td
                              className={`px-4 py-2 text-xs ${TABLE_NUMERIC_CELL}`}
                            >
                              {measuredMetrics
                                ? (
                                    cardMetrics.get(card.id)?.impressions ?? 0
                                  ).toLocaleString()
                                : '—'}
                            </td>
                            <td
                              className={`px-4 py-2 text-xs ${TABLE_NUMERIC_CELL}`}
                            >
                              {measuredMetrics
                                ? (
                                    cardMetrics.get(card.id)?.uniqueViewers ?? 0
                                  ).toLocaleString()
                                : '—'}
                            </td>
                            <td
                              className={`px-4 py-2 text-xs ${TABLE_NUMERIC_CELL}`}
                            >
                              {measuredMetrics
                                ? (
                                    cardMetrics.get(card.id)?.interactions ?? 0
                                  ).toLocaleString()
                                : '—'}
                            </td>
                            <td
                              className={`px-4 py-2 text-xs ${TABLE_NUMERIC_CELL}`}
                            >
                              {measuredMetrics
                                ? `${(cardMetrics.get(card.id)?.ctrPercent ?? 0).toFixed(2)}%`
                                : '—'}
                            </td>
                            <StandardActionsCell
                              onClick={(event) => event.stopPropagation()}
                            >
                              <RowActionsMenu
                                items={[
                                  {
                                    label:
                                      expandedCardId === card.id
                                        ? 'Hide Impressions'
                                        : 'Show Impressions',
                                    onSelect: () => toggleImpressions(card.id),
                                  },
                                  {
                                    label: 'Edit Showcase',
                                    onSelect: () => openModal(card),
                                  },
                                  card.isActive
                                    ? {
                                        label: 'Deactivate',
                                        tone: 'danger',
                                        disabled: deactivate.isPending,
                                        onSelect: () =>
                                          deactivate.mutate(card.id),
                                      }
                                    : {
                                        label: 'Activate / Edit',
                                        onSelect: () => openModal(card),
                                      },
                                  {
                                    label: 'Delete permanently',
                                    tone: 'danger',
                                    onSelect: () => confirmDelete(card),
                                  },
                                ]}
                              />
                            </StandardActionsCell>
                          </tr>
                          {expandedCardId === card.id ? (
                            <tr className="bg-muted/30">
                              <td
                                className="p-0 text-xs text-muted-foreground"
                                colSpan={10}
                              >
                                {impressionsPanel(card.id)}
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
      </DataCard>

      {archivedMeasurements.length > 0 ? (
        <DataCard>
          <DataCardHeader>
            <p className="text-xs font-medium text-foreground">
              Archived showcase measurements
            </p>
            <p className="text-xs text-muted-foreground">
              Measurements retained after a showcase was deleted.
            </p>
          </DataCardHeader>
          <ResponsiveDataSurface
            className="border-0 bg-transparent shadow-none"
            mobile={archivedMeasurements.map(({ cardId, metrics }) => (
              <div
                key={cardId}
                className="admin-mobile-data-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 break-all font-mono text-xs font-medium text-foreground">
                    {cardId}
                  </p>
                  <RowActionsMenu
                    items={[
                      {
                        label:
                          expandedCardId === cardId
                            ? 'Hide Impressions'
                            : 'Show Impressions',
                        onSelect: () => toggleImpressions(cardId),
                      },
                    ]}
                  />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Impressions</p>
                    <p className="admin-mobile-stat-value">
                      {metrics.impressions.toLocaleString()}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Unique viewers</p>
                    <p className="admin-mobile-stat-value">
                      {metrics.uniqueViewers.toLocaleString()}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Interactions</p>
                    <p className="admin-mobile-stat-value">
                      {metrics.interactions.toLocaleString()}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">CTR</p>
                    <p className="admin-mobile-stat-value">
                      {metrics.ctrPercent.toFixed(2)}%
                    </p>
                  </div>
                </div>
                {expandedCardId === cardId ? impressionsPanel(cardId) : null}
              </div>
            ))}
            desktop={
              <TableSurface>
                <StandardTable className="min-w-[900px]">
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell>Showcase ID</StandardHeadCell>
                      {[
                        'Impressions',
                        'Unique Viewers',
                        'Interactions',
                        'CTR',
                      ].map((label) => (
                        <StandardHeadCell
                          key={label}
                          numeric
                        >
                          {label}
                        </StandardHeadCell>
                      ))}
                      <StandardActionsHead />
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {archivedMeasurements.map(({ cardId, metrics }) => (
                      <Fragment key={cardId}>
                        <tr
                          className="cursor-pointer text-xs hover:bg-muted/40"
                          onClick={() => toggleImpressions(cardId)}
                        >
                          <td className="px-4 py-2 font-mono">{cardId}</td>
                          <td className={`px-4 py-2 ${TABLE_NUMERIC_CELL}`}>
                            {metrics.impressions.toLocaleString()}
                          </td>
                          <td className={`px-4 py-2 ${TABLE_NUMERIC_CELL}`}>
                            {metrics.uniqueViewers.toLocaleString()}
                          </td>
                          <td className={`px-4 py-2 ${TABLE_NUMERIC_CELL}`}>
                            {metrics.interactions.toLocaleString()}
                          </td>
                          <td className={`px-4 py-2 ${TABLE_NUMERIC_CELL}`}>
                            {metrics.ctrPercent.toFixed(2)}%
                          </td>
                          <StandardActionsCell
                            onClick={(event) => event.stopPropagation()}
                          >
                            <RowActionsMenu
                              items={[
                                {
                                  label:
                                    expandedCardId === cardId
                                      ? 'Hide Impressions'
                                      : 'Show Impressions',
                                  onSelect: () => toggleImpressions(cardId),
                                },
                              ]}
                            />
                          </StandardActionsCell>
                        </tr>
                        {expandedCardId === cardId ? (
                          <tr className="bg-muted/30">
                            <td
                              className="p-0 text-xs text-muted-foreground"
                              colSpan={6}
                            >
                              {impressionsPanel(cardId)}
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        </DataCard>
      ) : null}

      {/* Showcase Editor Modal Dialog */}
      {editing && (
        <AdminSidePanel
          labelledBy="showcase-title"
          closeDisabled={save.isPending}
          onClose={closeModal}
          size="xl"
        >
          <div className="w-full overflow-hidden flex flex-col my-auto min-h-full max-sm:overflow-visible">
            {/* Modal Header */}
            <div className="px-8 pt-4 -mx-4 pb-3 border-b border-border">
              <PageHeader
                title={
                  editing === 'new'
                    ? 'New Marketing Showcase'
                    : 'Edit Marketing Showcase'
                }
                subtitle={
                  <div className="flex items-center gap-2">
                    <p className="text-xs text-muted-foreground">
                      Configure copy, targeting rules, colors, and media for
                      rider app home carousel.
                    </p>
                    {editing === 'new' && draftStatus && (
                      <StatusPill tone="neutral">{draftStatus}</StatusPill>
                    )}
                  </div>
                }
                right={
                  <button
                    type="button"
                    className="btn-secondary-round transition"
                    aria-label="Close showcase editor"
                    disabled={save.isPending}
                    onClick={closeModal}
                  >
                    <EcorideCloseIcon sx={{ fontSize: 16 }} />
                  </button>
                }
              />
            </div>

            {/* <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-muted/20">
              <div>
                <div className="flex items-center gap-2">
                  <h2
                    id="showcase-title"
                    className="text-lg font-medium text-foreground"
                  >
                    {editing === 'new'
                      ? 'New Marketing Showcase'
                      : 'Edit Marketing Showcase'}
                  </h2>
                  {editing === 'new' && draftStatus && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-muted text-muted-foreground">
                      {draftStatus}
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Configure copy, targeting rules, colors,
                  and media for rider app home carousel.
                </p>
              </div>
              <button
                type="button"
                className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors"
                disabled={save.isPending}
                onClick={closeModal}
              >
                <EcorideCloseIcon sx={{ fontSize: 20 }} />
              </button>
            </div> */}

            {/* Modal Body */}
            <form
              className="flex-1"
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                if (form.isActive && lowContrast && !specialCase) {
                  setError(
                    'Increase text contrast to 4.5:1 or turn on Special case to publish.',
                  );
                  return;
                }
                save.mutate();
              }}
            >
              <div className="grid gap-0 lg:grid-cols-[1fr_380px]">
                {/* Form Controls Column */}
                <fieldset
                  disabled={save.isPending}
                  className="min-w-0 space-y-4 px-4 pt-4 border-r border-border"
                >
                  {/* Section 1: Copy & Text */}
                  <div className={INTERNAL_CARD_CLASS}>
                    <h3 className={SUBTITLE_STYLE_3}>1. Copy & Messaging</h3>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {field('Badge Text (Max 40)', 'badgeText', {
                        maxLength: 40,
                        placeholder: 'e.g. SPECIAL OFFER',
                      })}
                      {field('Eyebrow Text (Max 60)', 'eyebrowText', {
                        maxLength: 60,
                        placeholder: 'e.g. LIMITED TIME',
                      })}
                    </div>

                    <label className={INTERNAL_LABEL_CLASS}>
                      <span>Hero Copy (Max 120) *</span>
                      <TextAreaControl
                        className={INTERNAL_INPUT_CLASS}
                        maxLength={120}
                        required
                        rows={2}
                        placeholder="e.g. Enjoy 20% off your next 5 rides with Ecoride Fast"
                        value={form.heroText}
                        onChange={(event) =>
                          setForm({
                            ...form,
                            heroText: event.target.value,
                          })
                        }
                      />
                    </label>

                    <label className={INTERNAL_LABEL_CLASS}>
                      <span>Supporting Copy (Max 240) *</span>
                      <TextAreaControl
                        className={INTERNAL_INPUT_CLASS}
                        maxLength={240}
                        required
                        rows={2}
                        placeholder="e.g. Valid across all cities. Use code SAVE20 at checkout."
                        value={form.supportingText}
                        onChange={(event) =>
                          setForm({
                            ...form,
                            supportingText: event.target.value,
                          })
                        }
                      />
                    </label>
                  </div>

                  {/* Section 2: Colors & Styling Tokens */}
                  <div className={INTERNAL_CARD_CLASS}>
                    <h3 className={SUBTITLE_STYLE_3}>
                      2. Design Tokens & Colors
                    </h3>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <label className={INTERNAL_LABEL_CLASS}>
                        <span>Start Color / Token *</span>
                        <SelectorMenu
                          menuRef={startColorMenu.menuRef}
                          isOpen={startColorMenu.isOpen}
                          selectedLabel={
                            colorOptions.find(
                              (c) => c.name === form.backgroundStartColor,
                            )?.name ??
                            form.backgroundStartColor ??
                            'Select start color'
                          }
                          selectedColorSwatch={displayColor(
                            form.backgroundStartColor,
                            colorOptions,
                            '#2563EB',
                          )}
                          options={colorOptions.map((color) => ({
                            value: color.name,
                            label: `${color.name} (${color.value})`,
                            colorSwatch: displayColor(
                              color.name,
                              colorOptions,
                              color.value,
                            ),
                          }))}
                          onToggle={startColorMenu.toggleMenu}
                          onSelect={(value) => {
                            setForm({
                              ...form,
                              backgroundStartColor: value,
                            });
                            startColorMenu.closeMenu();
                          }}
                          wrapperClassName="w-full"
                        />
                      </label>

                      <label className={INTERNAL_LABEL_CLASS}>
                        <span>End Color / Token</span>
                        <SelectorMenu
                          menuRef={endColorMenu.menuRef}
                          isOpen={endColorMenu.isOpen}
                          selectedLabel={
                            colorOptions.find(
                              (c) => c.name === form.backgroundEndColor,
                            )?.name ??
                            form.backgroundEndColor ??
                            'Select end color (optional)'
                          }
                          selectedColorSwatch={
                            form.backgroundEndColor
                              ? displayColor(
                                  form.backgroundEndColor,
                                  colorOptions,
                                  '#1E40AF',
                                )
                              : undefined
                          }
                          options={[
                            {
                              value: '',
                              label: 'None (Solid Color)',
                            },
                            ...colorOptions.map((color) => ({
                              value: color.name,
                              label: `${color.name} (${color.value})`,
                              colorSwatch: displayColor(
                                color.name,
                                colorOptions,
                                color.value,
                              ),
                            })),
                          ]}
                          onToggle={endColorMenu.toggleMenu}
                          onSelect={(value) => {
                            setForm({
                              ...form,
                              backgroundEndColor: value || undefined,
                            });
                            endColorMenu.closeMenu();
                          }}
                          wrapperClassName="w-full"
                        />
                      </label>

                      <label className={INTERNAL_LABEL_CLASS}>
                        <span>Text Color / Token *</span>
                        <SelectorMenu
                          menuRef={textColorMenu.menuRef}
                          isOpen={textColorMenu.isOpen}
                          selectedLabel={
                            colorOptions.find((c) => c.name === form.textColor)
                              ?.name ??
                            form.textColor ??
                            'Select text color'
                          }
                          selectedColorSwatch={displayColor(
                            form.textColor,
                            colorOptions,
                            '#FFFFFF',
                          )}
                          options={colorOptions.map((color) => ({
                            value: color.name,
                            label: `${color.name} (${color.value})`,
                            colorSwatch: displayColor(
                              color.name,
                              colorOptions,
                              color.value,
                            ),
                          }))}
                          onToggle={textColorMenu.toggleMenu}
                          onSelect={(value) => {
                            setForm({
                              ...form,
                              textColor: value,
                            });
                            textColorMenu.closeMenu();
                          }}
                          wrapperClassName="w-full"
                        />
                      </label>
                    </div>
                    {lowContrast && (
                      <div className="mt-3 flex items-center justify-between gap-3">
                        <div>
                          <p className={FORM_LABEL_CLASS}>Special case</p>
                          <p className="text-xs text-muted-foreground">
                            Allow contrast below 4.5:1 for this save only.
                          </p>
                        </div>
                        <ConfigSwitch
                          label="Special case"
                          checked={specialCase}
                          disabled={save.isPending}
                          onClick={() => {
                            setSpecialCase(!specialCase);
                            setError('');
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Section 3: Sponsor & Audience */}
                  <div className={INTERNAL_CARD_CLASS}>
                    <h3 className={SUBTITLE_STYLE_3}>
                      3. Sponsor & Audience Targeting
                    </h3>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className={INTERNAL_LABEL_CLASS}>
                        <span>Sponsor Company</span>
                        <SelectorMenu
                          menuRef={sponsorCompanyMenu.menuRef}
                          isOpen={sponsorCompanyMenu.isOpen}
                          selectedLabel={
                            companies.find(
                              (c) => c.id === form.sponsorCompanyId,
                            )?.companyName ?? 'No sponsor'
                          }
                          options={[
                            {
                              value: '',
                              label: 'No sponsor',
                            },
                            ...companies.map((company) => ({
                              value: company.id,
                              label: company.companyName,
                            })),
                          ]}
                          onToggle={sponsorCompanyMenu.toggleMenu}
                          onSelect={(value) => {
                            setForm({
                              ...form,
                              sponsorCompanyId: value || undefined,
                            });
                            sponsorCompanyMenu.closeMenu();
                          }}
                          wrapperClassName="w-full"
                        />
                      </label>

                      <label className={INTERNAL_LABEL_CLASS}>
                        <span>Audience Mode</span>
                        <SelectorMenu
                          menuRef={audienceModeMenu.menuRef}
                          isOpen={audienceModeMenu.isOpen}
                          selectedLabel={
                            form.audienceMode === 'allRiders'
                              ? 'All riders'
                              : 'Selected companies'
                          }
                          options={[
                            {
                              value: 'allRiders',
                              label: 'All riders',
                            },
                            {
                              value: 'selectedCompanies',
                              label: 'Selected companies',
                            },
                          ]}
                          onToggle={audienceModeMenu.toggleMenu}
                          onSelect={(value) => {
                            setForm({
                              ...form,
                              audienceMode:
                                value as SaveMarketingShowcaseRequest['audienceMode'],
                              audienceCompanyIds: [],
                            });
                            audienceModeMenu.closeMenu();
                          }}
                          wrapperClassName="w-full"
                        />
                      </label>
                    </div>

                    {form.audienceMode === 'selectedCompanies' && (
                      <fieldset className="grid max-h-36 gap-2 overflow-y-auto border-y border-border py-3 sm:grid-cols-2">
                        <legend className="px-1 text-xs font-medium text-muted-foreground">
                          Audience Companies ({form.audienceCompanyIds.length}{' '}
                          selected)
                        </legend>
                        {companies.map((company) => (
                          <label
                            key={company.id}
                            className="flex items-center gap-2 text-xs cursor-pointer"
                          >
                            <InputControl
                              type="checkbox"
                              className="rounded border-border text-primary focus:ring-primary/30"
                              checked={form.audienceCompanyIds.includes(
                                company.id,
                              )}
                              onChange={(event) =>
                                setForm({
                                  ...form,
                                  audienceCompanyIds: event.target.checked
                                    ? [...form.audienceCompanyIds, company.id]
                                    : form.audienceCompanyIds.filter(
                                        (id) => id !== company.id,
                                      ),
                                })
                              }
                            />
                            <span className="text-foreground font-medium">
                              {company.companyName}
                            </span>
                          </label>
                        ))}
                      </fieldset>
                    )}
                  </div>

                  {/* Section 4: Location & Rating Rules */}
                  <div className={INTERNAL_CARD_CLASS}>
                    <h3 className={SUBTITLE_STYLE_3}>
                      4. Geofencing & Qualification Rules
                    </h3>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {field('Latitude', 'targetLatitude', {
                        type: 'number',
                        step: 'any',
                        placeholder: '-15.7861',
                      })}
                      {field('Longitude', 'targetLongitude', {
                        type: 'number',
                        step: 'any',
                        placeholder: '35.0058',
                      })}
                      {field('Radius (Meters)', 'targetRadiusMeters', {
                        type: 'number',
                        min: 1,
                        placeholder: '5000',
                      })}
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {field('Min Rating', 'minRating', {
                        type: 'number',
                        min: 0,
                        max: 5,
                        step: 0.01,
                      })}
                      {field('Max Rating', 'maxRating', {
                        type: 'number',
                        min: 0,
                        max: 5,
                        step: 0.01,
                      })}
                      {field('Min Rides', 'minCompletedRides', {
                        type: 'number',
                        min: 0,
                      })}
                      {field('Max Rides', 'maxCompletedRides', {
                        type: 'number',
                        min: 0,
                      })}
                      {field('Min Spend (MWK)', 'minTotalSpentMwk', {
                        type: 'number',
                        min: 0,
                      })}
                      {field('Max Spend (MWK)', 'maxTotalSpentMwk', {
                        type: 'number',
                        min: 0,
                      })}
                      <div className={INTERNAL_LABEL_CLASS}>
                        <label htmlFor="showcase-max-version">
                          Max App Version
                        </label>
                        <InputControl
                          id="showcase-max-version"
                          className={INTERNAL_INPUT_CLASS}
                          placeholder="e.g. 1.0.48.90"
                          maxLength={64}
                          pattern="[vV]?[0-9]+([.][0-9]+){1,3}([+][0-9]+)?"
                          value={form.maxAppVersion ?? ''}
                          onChange={(event) =>
                            setForm({
                              ...form,
                              maxAppVersion: event.target.value,
                            })
                          }
                          helpTitle="Max App Version"
                          helpText="Includes this version and older versions. Blank includes all versions. Uses the latest known mobile Rider app version; unknown versions are excluded when set."
                        />
                      </div>
                      {field('Display Order', 'displayOrder', {
                        type: 'number',
                      })}
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div>
                        <p className={FORM_LABEL_CLASS}>Emergency showcase</p>
                        <p className="text-xs text-muted-foreground">
                          {conflict || (form.isEmergency
                            ? 'Shown first, before verification and the wallet. Switch off to use Display Order again.'
                            : 'Show this card before the Rider wallet.')}
                        </p>
                        {form.isEmergency && (
                          <p className={FORM_LABEL_CLASS}>
                            Emergency order number: {emergencyOrder.isError
                              ? 'Unavailable'
                              : emergencyOrder.data ?? 'Loading…'}
                          </p>
                        )}
                      </div>
                      <ConfigSwitch
                        label="Emergency showcase"
                        checked={!!form.isEmergency}
                        disabled={save.isPending || (!!conflict && !form.isEmergency)}
                        onClick={() => {
                          setForm({ ...form, isEmergency: !form.isEmergency });
                          setError('');
                        }}
                      />
                    </div>
                  </div>

                  {/* Section 5: Schedule & Navigation Action */}
                  <div className={INTERNAL_CARD_CLASS}>
                    <h3 className={SUBTITLE_STYLE_3}>
                      5. Schedule & Tap Action
                    </h3>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <DateInputField
                        label="Starts At"
                        inputClassName={INTERNAL_INPUT_CLASS}
                        type="datetime-local"
                        value={form.startsAt?.slice(0, 16) ?? ''}
                        onChange={(value) =>
                          setForm({
                            ...form,
                            startsAt: value
                              ? new Date(value).toISOString()
                              : undefined,
                          })
                        }
                      />
                      <DateInputField
                        label="Ends At"
                        inputClassName={INTERNAL_INPUT_CLASS}
                        type="datetime-local"
                        value={form.endsAt?.slice(0, 16) ?? ''}
                        onChange={(value) =>
                          setForm({
                            ...form,
                            endsAt: value
                              ? new Date(value).toISOString()
                              : undefined,
                          })
                        }
                      />
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className={INTERNAL_LABEL_CLASS}>
                        <span>Action Type</span>
                        <SelectorMenu
                          menuRef={actionTypeMenu.menuRef}
                          isOpen={actionTypeMenu.isOpen}
                          selectedLabel={
                            form.action?.type === 'internalRoute'
                              ? 'Rider route'
                              : form.action?.type === 'externalUrl'
                                ? 'HTTPS URL'
                                : 'No action'
                          }
                          options={[
                            {
                              value: '',
                              label: 'No action',
                            },
                            {
                              value: 'internalRoute',
                              label: 'Rider route',
                            },
                            {
                              value: 'externalUrl',
                              label: 'HTTPS URL',
                            },
                          ]}
                          onToggle={actionTypeMenu.toggleMenu}
                          onSelect={(value) => {
                            setForm({
                              ...form,
                              action: value
                                ? {
                                    type: value as
                                      'internalRoute' | 'externalUrl',
                                    target:
                                      value === 'internalRoute'
                                        ? '/'
                                        : 'https://',
                                  }
                                : undefined,
                            });
                            actionTypeMenu.closeMenu();
                          }}
                          wrapperClassName="w-full"
                        />
                      </label>
                      {form.action?.type === 'internalRoute' ? (
                        <label className={INTERNAL_LABEL_CLASS}>
                          <span>Rider Route</span>
                          <SelectorMenu
                            menuRef={riderRouteMenu.menuRef}
                            isOpen={riderRouteMenu.isOpen}
                            selectedLabel={
                              routes.find(
                                (route) => route.value === form.action?.target,
                              )?.label ||
                              form.action?.target ||
                              '/ (Home)'
                            }
                            options={routes}
                            disabled={
                              routeCatalog.isPending || routeCatalog.isError
                            }
                            onToggle={riderRouteMenu.toggleMenu}
                            onSelect={(value) => {
                              setForm({
                                ...form,
                                action: {
                                  type: 'internalRoute',
                                  target: value,
                                },
                              });
                              riderRouteMenu.closeMenu();
                            }}
                            wrapperClassName="w-full"
                          />
                          {routeCatalog.isError ? (
                            <span
                              className="text-destructive"
                              role="alert"
                            >
                              Rider routes are unavailable. Refresh the page and
                              try again.
                            </span>
                          ) : routeCatalog.data &&
                            !routes.some(
                              (route) =>
                                route.value === form.action?.target.trim(),
                            ) ? (
                            <span
                              className="text-destructive"
                              role="alert"
                            >
                              Select a supported Rider route before saving.
                            </span>
                          ) : null}
                        </label>
                      ) : form.action?.type === 'externalUrl' ? (
                        <label className={INTERNAL_LABEL_CLASS}>
                          <span>External HTTPS URL</span>
                          <InputControl
                            className={INTERNAL_INPUT_CLASS}
                            type="url"
                            pattern="https://.*"
                            placeholder="https://..."
                            value={form.action.target}
                            onChange={(event) =>
                              setForm({
                                ...form,
                                action: {
                                  type: 'externalUrl',
                                  target: event.target.value,
                                },
                              })
                            }
                          />
                        </label>
                      ) : null}
                    </div>
                  </div>

                  {/* Section 6: Image Upload & Status */}
                  <div className="space-y-2">
                    <h3 className={SUBTITLE_STYLE_3}>
                      6. Media Upload & Status
                    </h3>
                    <label className={INTERNAL_LABEL_CLASS}>
                      <span>Marketing Image</span>
                      <InputControl
                        ref={imageInputRef}
                        className={INTERNAL_INPUT_CLASS}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => {
                          const selectedFile = event.target.files?.[0];
                          event.target.value = '';
                          if (selectedFile) void beginImageCrop(selectedFile);
                        }}
                      />
                      <span className="block text-xs font-normal text-muted-foreground mt-1">
                        Select an image to crop to 2:1 ratio (1200×600 px
                        recommended).
                      </span>
                    </label>

                    {image && imageDetails ? (
                      <div className="space-y-2 border-y border-border py-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-medium text-foreground">
                              {image.name}
                            </span>
                            <span className="mt-0.5 block text-xs text-muted-foreground">
                              {imageDetails.width}×{imageDetails.height} px ·{' '}
                              {formatMarketingImageBytes(image.size)} · WebP
                            </span>
                          </span>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => imageInputRef.current?.click()}
                            >
                              Choose another
                            </button>
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={clearSelectedImage}
                            >
                              Clear selected image
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {imageDetails.compressed
                            ? `Initial crop was ${formatMarketingImageBytes(imageDetails.initialExportBytes)}; compressed below the 5 MB limit.`
                            : 'Initial crop was below 5 MB; no additional compression was applied.'}
                        </p>
                      </div>
                    ) : null}

                    {editing !== 'new' && editing.imageUrl && (
                      <label className="flex items-center gap-2 text-xs font-medium cursor-pointer text-foreground">
                        <InputControl
                          type="checkbox"
                          className="rounded border-border text-primary focus:ring-primary/30"
                          checked={removeImage}
                          onChange={(event) =>
                            setRemoveImage(event.target.checked)
                          }
                        />
                        Remove current image
                      </label>
                    )}

                    <label className="flex items-center gap-2 text-xs font-medium cursor-pointer text-foreground pt-1">
                      <InputControl
                        type="checkbox"
                        className="rounded border-border text-primary focus:ring-primary/30"
                        checked={form.isActive}
                        onChange={(event) => {
                          setError('');
                          setForm({ ...form, isActive: event.target.checked });
                        }}
                      />
                      Publish card active after saving
                    </label>
                  </div>

                  {error && <InlineNotice tone="error">{error}</InlineNotice>}

                  {/* Submit Actions */}
                  <div className={`${PANEL_BOTTOM_STYLE} max-sm:flex-wrap`}>
                    <div className="mr-auto">
                      {editing === 'new' && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={persistDraftNow}
                            disabled={save.isPending}
                            className="btn-secondary text-xs py-1.5 px-3"
                            title="Save current progress as draft"
                          >
                            Save Draft
                          </button>
                          <button
                            type="button"
                            onClick={clearDraft}
                            disabled={save.isPending}
                            className="btn-secondary text-xs py-1.5 px-3 text-destructive hover:bg-destructive/10"
                            title="Clear saved draft"
                          >
                            Clear Draft
                          </button>
                        </div>
                      )}
                    </div>
                    <div className={'flex items-center gap-2'}>
                      <button
                        type="button"
                        className="btn-secondary text-sm max-sm:text-xs"
                        disabled={save.isPending}
                        onClick={closeModal}
                      >
                        Cancel
                      </button>
                      <button
                        disabled={save.isPending}
                        className="btn-green flex items-center gap-2 text-sm font-medium max-sm:text-xs disabled:opacity-40"
                      >
                        {save.isPending
                          ? 'Saving showcase...'
                          : 'Save showcase'}
                      </button>
                    </div>
                  </div>
                </fieldset>

                {/* Widget Live Preview Column */}
                <aside
                  className={`lg:sticky lg:top-0 lg:self-start space-y-4 border-b border-border p-4`}
                >
                  <h3 className={SUBTITLE_STYLE_3}>Rider App Widget Preview</h3>

                  <RiderAppWidgetCardPreview
                    card={{
                      badgeText: form.badgeText,
                      eyebrowText: form.eyebrowText,
                      heroText: form.heroText,
                      supportingText: form.supportingText,
                      backgroundStartColor: form.backgroundStartColor,
                      backgroundEndColor: form.backgroundEndColor,
                      textColor: form.textColor,
                      action: form.action,
                    }}
                    previewUrl={imagePresent ? previewUrl : undefined}
                    colorOptions={colorOptions}
                    showGuideLines={true}
                    className="shadow-xl"
                  />

                  <div className="space-y-1 border-y border-border py-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        Color-only Contrast:
                      </span>
                      <strong
                        className={
                          lowContrast
                            ? 'text-destructive font-medium'
                            : 'text-foreground'
                        }
                      >
                        {contrast.toFixed(2)}:1
                      </strong>
                    </div>
                    {lowContrast && (
                      <p className="text-xs text-destructive">
                        Contrast below 4.5:1 may make this text hard to read.{' '}
                        {specialCase
                          ? 'Special case allows publishing for this save only.'
                          : 'Increase contrast or turn on Special case to publish.'}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Dashed guide marks centered text-safe boundary. Images
                      will cover fill with auto overlay.
                    </p>
                  </div>
                </aside>
              </div>
            </form>
          </div>
        </AdminSidePanel>
      )}
      {cropSource ? (
        <MarketingShowcaseImageCropDialog
          source={cropSource}
          onCancel={() => setCropSource(null)}
          onConfirm={acceptCroppedImage}
        />
      ) : null}
      {deleting ? (
        <MarketingShowcaseDeleteDialog
          card={deleting}
          isDeleting={permanentlyDelete.isPending}
          error={deleteError}
          onCancel={() => {
            setDeleting(null);
            setDeleteError('');
          }}
          onConfirm={() => permanentlyDelete.mutate(deleting.id)}
        />
      ) : null}
    </div>
  );
}
