import { FieldHelpButton } from '../../components/field-help-button';
import {
  useVehicleCatalog,
  vehicleCatalogQueryKey,
} from '../../hooks/use-vehicle-catalog';
import { PhoneInputControl } from '@/components/phone-input-control';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { useId } from 'react';
import { useAdminDialog } from '../../context/admin-dialog-context';
import {
  FORM_LABEL_CLASS,
  InputControl,
  TextAreaControl,
} from '../../components/form-controls';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  registerDriver,
  refreshVehicleCatalogAssets,
  uploadDriverLicense,
  getInsuranceCompanies,
  uploadVehicleComplianceDocument,
  uploadAdminDriverProfilePicture,
  sendDriverAppUpdateSms,
  driverRegistrationError,
  getUserFacingError,
} from '../../api';
import CircularProgress from '@mui/material/CircularProgress';
import CropOutlinedIcon from '@mui/icons-material/CropOutlined';
import FileUploadOutlinedIcon from '@mui/icons-material/FileUploadOutlined';
import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import { EcorideDeleteIcon, EcorideSuccessIcon } from '@/icons-barrel';
import {
  DateInputField,
  InlineNotice,
  PageHeader,
  ScrollableTabNav,
  StatusPill,
} from '../../components';
import {
  PAGE_TAB_NAV,
  PAGE_TAB_WRAPPER,
} from '../../components/shared-classes-2';
import { CreationDrafts } from '../../components/creation-drafts';
import {
  creationDraftError,
  deleteCreationDraft,
  getCreationDrafts,
  saveCreationDraft,
  type CreationDraft,
} from '../../creation-drafts-api';
import { adminPollingTiers } from '../../utils/admin-query';
import { createRequestId } from '../../utils/request-id';
import {
  DRIVER_REGISTRATION_FILE_FIELDS,
  evictDriverRegistrationFiles,
  loadDriverRegistrationFiles,
  pruneDriverRegistrationFiles,
  storeDriverRegistrationFiles,
  type DriverRegistrationFileField,
} from '../../utils/driver-registration-file-cache';
import { SelectorMenu } from '../../components/selector-menu';
import { DriverDocumentCropDialog } from '../../components/driver-document-crop-dialog';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import type {
  RegisterDriverRequest,
  VehicleRequest,
  VehicleDocumentRequest,
  InsuranceCompany,
} from '../../types';
import {
  getCarMakes,
  getModelsForMake,
  findModelSpec,
} from '../../utils/car-makes-loader';
import { getLocalInsuranceCompanies } from '../../utils/insurance-companies-loader';
import {
  LICENSE_PLATE_COLOR_OPTIONS,
  PASSENGER_CAPACITY_OPTIONS,
  VEHICLE_TYPE_OPTIONS,
} from '../../utils/selector-options';
import { VEHICLE_COLORS } from '../../utils/vehicle-colors';
import {
  toTitleCase,
  toUpperCase,
  toLowerCase,
} from '../../utils/input-formatters';
import {
  prepareDriverDocumentImageSource,
  formatDocumentBytes,
  DRIVER_DOCUMENT_PRESETS,
  type DocumentImageSource,
  type ProcessedDocumentImage,
  type DriverDocumentCropPresetKey,
} from '../../utils/driver-document-image';
import { bindToLogin, followLogin } from '../../utils/same-login';
import { withAnswerLimit } from '../../utils/answer-limit';
import {
  summarizeUpdateSms,
  type UpdateSmsBatch,
} from '../../utils/update-sms';
import { useUpdateSmsDoubt } from '../../hooks/use-update-sms-doubt';

const DRIVER_REGISTRATION_DRAFT_KEY = 'ecoride_draft_driver_registration';
const DRIVER_REGISTRATION_DRAFT_VERSION = 1;
const SHARED_DRIVER_DRAFT_VERSION = 2;
const DRIVER_DRAFTS_QUERY_KEY = ['adminCreationDrafts', 'driver'] as const;
const DRIVER_FILE_LABELS: Record<DriverRegistrationFileField, string> = {
  license: 'license document',
  cof: 'COF file',
  insurance: 'insurance badge',
};
type RegisterDriverTab = 'register' | 'drafts';
const CARD_CLASS = '-mx-gutter border-t border-border px-gutter pt-4 pb-5';
const TIP_CLASS = 'mt-1 text-[11px] text-muted-foreground';
const FIELD_ERROR_CLASS = 'mt-1.5 text-xs text-red-600 font-medium';
// API field paths shown beside their inputs; any other field error is listed in the page error.
const PLACED_FIELD_ERRORS = new Set([
  'firstName',
  'lastName',
  'email',
  'phone',
  'nationalId',
  'licenseNumber',
  'licenseExpiry',
  'vehicle.make',
  'vehicle.model',
  'vehicle.year',
  'vehicle.color',
  'vehicle.licensePlate',
  'vehicle.licensePlateColor',
  'vehicle.vehicleType',
  'vehicle.capacity',
]);

export interface DriverRegistrationDraft {
  version: number;
  formData: RegisterDriverRequest;
  selectedMake: string;
  includeVehicle: boolean;
  includeComplianceDocs: boolean;
  cofData: VehicleDocumentRequest;
  insuranceData: VehicleDocumentRequest;
  notifyViaPhone: boolean;
  notifyViaEmail: boolean;
  savedAt: string;
  /** Shared draft this browser's form continues, kept so a reload does not start another one. */
  serverDraftId?: string;
  serverRevision?: number;
}

/** Shared draft payload. Files stay in the browser that saved them. */
interface SharedDriverRegistrationDraft {
  version: typeof SHARED_DRIVER_DRAFT_VERSION;
  formData: Omit<RegisterDriverRequest, 'creationDraftId' | 'draftRevision'>;
  selectedMake: string;
  includeVehicle: boolean;
  includeComplianceDocs: boolean;
  cofData: VehicleDocumentRequest;
  insuranceData: VehicleDocumentRequest;
  notifyViaPhone: boolean;
  notifyViaEmail: boolean;
  /** Document fields that had a file when the draft was saved. */
  files: DriverRegistrationFileField[];
}

type DraftFormState = Omit<
  DriverRegistrationDraft,
  'version' | 'savedAt' | 'serverDraftId' | 'serverRevision'
>;

function createEmptyCofData(): VehicleDocumentRequest {
  return {
    documentType: 'cof',
    cofNumber: '',
    cofExpiryDate: '',
    cofPictureUrl: '',
  };
}

function createEmptyInsuranceData(): VehicleDocumentRequest {
  return {
    documentType: 'insurance',
    insuranceNumber: '',
    insuranceProvider: '',
    insuranceExpiryDate: '',
    insurancePictureUrl: '',
  };
}

function createEmptyDriverFormData(): RegisterDriverRequest {
  return {
    email: '',
    phone: '',
    firstName: '',
    lastName: '',
    nationalId: '',
    licenseNumber: '',
    licenseExpiry: '',
    isCorporateDriver: false,
    registrationFeePaid: false,
    registrationFeeAmountMwk: undefined,
    registrationFeeNotes: '',
    vehicle: {
      make: '',
      model: '',
      year: new Date().getFullYear(),
      color: '',
      licensePlate: '',
      licensePlateColor: 'blackyellow',
      vehicleType: 'sedan',
      capacity: 4,
    },
  };
}

function hasDriverRegistrationDraftContent(draft: {
  formData: RegisterDriverRequest;
  selectedMake: string;
  cofData: VehicleDocumentRequest;
  insuranceData: VehicleDocumentRequest;
}): boolean {
  const { formData, selectedMake, cofData, insuranceData } = draft;
  return Boolean(
    formData.firstName?.trim() ||
    formData.lastName?.trim() ||
    formData.email?.trim() ||
    formData.phone?.trim() ||
    formData.nationalId?.trim() ||
    formData.licenseNumber?.trim() ||
    formData.licenseExpiry?.trim() ||
    formData.registrationFeeNotes?.trim() ||
    formData.registrationFeeAmountMwk !== undefined ||
    selectedMake ||
    formData.vehicle?.model ||
    formData.vehicle?.licensePlate ||
    cofData.cofNumber?.trim() ||
    cofData.cofExpiryDate?.trim() ||
    insuranceData.insuranceNumber?.trim() ||
    insuranceData.insuranceProvider?.trim() ||
    insuranceData.insuranceExpiryDate?.trim(),
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function textOr(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function optionOr<T extends string>(
  value: unknown,
  options: Array<{ value: string }>,
  fallback: T,
): T {
  return typeof value === 'string' &&
    options.some((option) => option.value === value)
    ? (value as T)
    : fallback;
}

// Browser storage and shared drafts are untrusted: keep only known fields of the expected types.
function sanitizeFormData(raw: unknown): RegisterDriverRequest | null {
  const form = asRecord(raw);
  if (!form) return null;
  const emptyForm = createEmptyDriverFormData();
  const defaultVehicle = emptyForm.vehicle!;
  const vehicle = asRecord(form.vehicle);
  const amount = form.registrationFeeAmountMwk;
  const numberOr = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return {
    ...emptyForm,
    email: textOr(form.email),
    phone: textOr(form.phone),
    firstName: textOr(form.firstName),
    lastName: textOr(form.lastName),
    nationalId: textOr(form.nationalId),
    licenseNumber: textOr(form.licenseNumber),
    licenseExpiry: textOr(form.licenseExpiry),
    isCorporateDriver: form.isCorporateDriver === true,
    registrationFeePaid: form.registrationFeePaid === true,
    registrationFeeAmountMwk:
      typeof amount === 'number' && Number.isFinite(amount)
        ? amount
        : undefined,
    registrationFeeNotes: textOr(form.registrationFeeNotes),
    vehicle: vehicle
      ? {
          make: textOr(vehicle.make, defaultVehicle.make),
          model: textOr(vehicle.model, defaultVehicle.model),
          year: numberOr(vehicle.year, defaultVehicle.year),
          color: textOr(vehicle.color, defaultVehicle.color),
          licensePlate: textOr(
            vehicle.licensePlate,
            defaultVehicle.licensePlate,
          ),
          licensePlateColor: optionOr(
            vehicle.licensePlateColor,
            LICENSE_PLATE_COLOR_OPTIONS,
            defaultVehicle.licensePlateColor,
          ),
          vehicleType: optionOr(
            vehicle.vehicleType,
            VEHICLE_TYPE_OPTIONS,
            defaultVehicle.vehicleType,
          ),
          capacity: numberOr(vehicle.capacity, defaultVehicle.capacity),
        }
      : defaultVehicle,
  };
}

function sanitizeDocument(
  raw: unknown,
  empty: VehicleDocumentRequest,
): VehicleDocumentRequest {
  const document = asRecord(raw);
  if (!document) return empty;
  const result: VehicleDocumentRequest = { ...empty };
  for (const key of Object.keys(empty) as Array<keyof VehicleDocumentRequest>) {
    if (key !== 'documentType' && typeof document[key] === 'string')
      (result as unknown as Record<string, string>)[key] = document[key];
  }
  return result;
}

function normalizeDraftState(raw: unknown): DraftFormState | null {
  const parsed = asRecord(raw);
  const formData = sanitizeFormData(parsed?.formData);
  if (!parsed || !formData) return null;
  return {
    formData,
    selectedMake: textOr(parsed.selectedMake, formData.vehicle?.make ?? ''),
    includeVehicle: parsed.includeVehicle !== false,
    includeComplianceDocs: parsed.includeComplianceDocs === true,
    cofData: sanitizeDocument(parsed.cofData, createEmptyCofData()),
    insuranceData: sanitizeDocument(
      parsed.insuranceData,
      createEmptyInsuranceData(),
    ),
    notifyViaPhone: parsed.notifyViaPhone !== false,
    notifyViaEmail: parsed.notifyViaEmail !== false,
  };
}

function parseSharedDriverDraft(
  payload: unknown,
): (DraftFormState & { files: DriverRegistrationFileField[] }) | null {
  const record = asRecord(payload);
  if (record?.version !== SHARED_DRIVER_DRAFT_VERSION) return null;
  const state = normalizeDraftState(record);
  if (!state) return null;
  const files = Array.isArray(record.files)
    ? DRIVER_REGISTRATION_FILE_FIELDS.filter((field) =>
        (record.files as unknown[]).includes(field),
      )
    : [];
  return { ...state, files };
}

function toSharedFormData(
  form: RegisterDriverRequest,
): SharedDriverRegistrationDraft['formData'] {
  const shared: Partial<RegisterDriverRequest> = { ...form };
  delete shared.creationDraftId;
  delete shared.draftRevision;
  return shared as SharedDriverRegistrationDraft['formData'];
}

function readDriverRegistrationDraft(): DriverRegistrationDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DRIVER_REGISTRATION_DRAFT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const state = normalizeDraftState(parsed);
    if (!state) return null;
    const record = asRecord(parsed)!;
    const serverRevision = record.serverRevision;
    return {
      version: DRIVER_REGISTRATION_DRAFT_VERSION,
      ...state,
      savedAt: textOr(record.savedAt, new Date().toISOString()),
      serverDraftId:
        typeof record.serverDraftId === 'string'
          ? record.serverDraftId
          : undefined,
      serverRevision:
        typeof serverRevision === 'number' && serverRevision > 0
          ? serverRevision
          : undefined,
    };
  } catch {
    return null;
  }
}
function writeDriverRegistrationDraft(
  draft: Omit<DriverRegistrationDraft, 'version' | 'savedAt'>,
): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(
      DRIVER_REGISTRATION_DRAFT_KEY,
      JSON.stringify({
        ...draft,
        version: DRIVER_REGISTRATION_DRAFT_VERSION,
        savedAt: new Date().toISOString(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

function removeDriverRegistrationDraft(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DRIVER_REGISTRATION_DRAFT_KEY);
  } catch {
    // Ignore storage deletion errors
  }
}

export default function RegisterDriverPage() {
  const panelTitleId = useId();
  const dialog = useAdminDialog();
  const queryClient = useQueryClient();
  const refreshAssets = useMutation({
    mutationFn: refreshVehicleCatalogAssets,
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({
        queryKey: vehicleCatalogQueryKey,
      });
      await dialog.alert(
        `Car assets ${result.changed ? 'refreshed' : 'are up to date'}: ${result.makeCount} makes and ${result.modelCount} models.`,
      );
    },
    onError: (error) => {
      void dialog.alert(
        getUserFacingError(
          error,
          'The car assets could not be refreshed. Try again.',
        ),
      );
    },
  });

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isModal = searchParams.get('modal') === '1';
  const registrationType = (
    searchParams.get('type') ?? 'individual'
  ).toLowerCase();
  const initialDraft = useMemo(() => readDriverRegistrationDraft(), []);
  const [draftStatus, setDraftStatus] = useState(
    initialDraft ? 'Draft restored' : '',
  );
  const [tab, setTab] = useState<RegisterDriverTab>('register');
  // Shared draft identity: revision 0 means this form has not been saved as a shared draft yet.
  const [draftId, setDraftId] = useState(
    () => initialDraft?.serverDraftId ?? createRequestId(),
  );
  const [draftRevision, setDraftRevision] = useState(
    () => initialDraft?.serverRevision ?? 0,
  );
  const [savingDraft, setSavingDraft] = useState(false);
  const drafts = useQuery({
    queryKey: DRIVER_DRAFTS_QUERY_KEY,
    queryFn: ({ signal }) => getCreationDrafts<unknown>('driver', signal),
    refetchInterval: adminPollingTiers.standard,
    refetchOnMount: true,
  });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [includeVehicle, setIncludeVehicle] = useState(
    () => initialDraft?.includeVehicle ?? true,
  );
  const [selectedMake, setSelectedMake] = useState(
    () => initialDraft?.selectedMake ?? '',
  );

  // Profile picture state
  const [profilePictureFile, setProfilePictureFile] = useState<File | null>(
    null,
  );
  const [profilePicturePreviewUrl, setProfilePicturePreviewUrl] = useState<
    string | null
  >(null);
  const [profilePictureSource, setProfilePictureSource] =
    useState<DocumentImageSource | null>(null);
  const [profilePictureUploadError, setProfilePictureUploadError] =
    useState<string>('');
  const profilePictureInputRef = useRef<HTMLInputElement>(null);

  // Notification channels state
  const [notifyViaPhone, setNotifyViaPhone] = useState<boolean>(
    () => initialDraft?.notifyViaPhone ?? true,
  );
  const [notifyViaEmail, setNotifyViaEmail] = useState<boolean>(
    () => initialDraft?.notifyViaEmail ?? true,
  );

  // License document state
  const [licenseFile, setLicenseFile] = useState<File | null>(null);
  const [licensePreviewUrl, setLicensePreviewUrl] = useState<string | null>(
    null,
  );
  const [licenseSource, setLicenseSource] =
    useState<DocumentImageSource | null>(null);
  const [licenseUploadError, setLicenseUploadError] = useState('');
  const licenseInputRef = useRef<HTMLInputElement>(null);

  // Compliance documents state
  const [includeComplianceDocs, setIncludeComplianceDocs] = useState(
    () => initialDraft?.includeComplianceDocs ?? false,
  );
  const [cofData, setCofData] = useState<VehicleDocumentRequest>(
    () =>
      initialDraft?.cofData ?? {
        documentType: 'cof',
        cofNumber: '',
        cofExpiryDate: '',
        cofPictureUrl: '',
      },
  );
  const [insuranceData, setInsuranceData] = useState<VehicleDocumentRequest>(
    () =>
      initialDraft?.insuranceData ?? {
        documentType: 'insurance',
        insuranceNumber: '',
        insuranceProvider: '',
        insuranceExpiryDate: '',
        insurancePictureUrl: '',
      },
  );

  const [cofFile, setCofFile] = useState<File | null>(null);
  const [cofPreviewUrl, setCofPreviewUrl] = useState<string | null>(null);
  const [cofSource, setCofSource] = useState<DocumentImageSource | null>(null);
  const [insuranceFile, setInsuranceFile] = useState<File | null>(null);
  const [insurancePreviewUrl, setInsurancePreviewUrl] = useState<string | null>(
    null,
  );
  const [insuranceSource, setInsuranceSource] =
    useState<DocumentImageSource | null>(null);
  const [cofUploadError, setCofUploadError] = useState('');
  const [insuranceUploadError, setInsuranceUploadError] = useState('');
  const cofInputRef = useRef<HTMLInputElement>(null);
  const insuranceInputRef = useRef<HTMLInputElement>(null);

  // Active crop dialog state
  const [activeCropTarget, setActiveCropTarget] = useState<{
    field: DriverDocumentCropPresetKey;
    source: DocumentImageSource;
  } | null>(null);

  const makeMenu = useDropdownMenu();
  const modelMenu = useDropdownMenu();
  const colorMenu = useDropdownMenu();
  const licensePlateColorMenu = useDropdownMenu();
  const vehicleTypeMenu = useDropdownMenu();
  const capacityMenu = useDropdownMenu();
  const insuranceProviderMenu = useDropdownMenu();

  // Fetch insurance companies from API (with local fallback)
  const { data: insuranceCompanies = [] } = useQuery<InsuranceCompany[]>({
    queryKey: ['insuranceCompanies'],
    queryFn: async () => {
      try {
        return await getInsuranceCompanies();
      } catch {
        // Fall back to local JSON files
        return getLocalInsuranceCompanies();
      }
    },
    staleTime: 1000 * 60 * 60, // Cache for 1 hour
  });

  // Get car makes from local JSON files
  const catalogue = useVehicleCatalog();
  const carMakes = useMemo(() => getCarMakes(catalogue.data), [catalogue.data]);

  // Get models for selected make
  const carModels = useMemo(() => {
    if (!selectedMake) return [];
    return getModelsForMake(selectedMake, catalogue.data);
  }, [selectedMake, catalogue.data]);

  const [formData, setFormData] = useState<RegisterDriverRequest>(
    () => initialDraft?.formData ?? createEmptyDriverFormData(),
  );

  const makeOptions = carMakes.map((make) => ({
    value: make.id,
    label: make.name,
  }));
  const modelOptions = carModels.map((model) => ({
    value: model.displayName,
    label: model.displayName,
  }));
  const vehicleColorOptions = VEHICLE_COLORS.map((color) => ({
    value: color,
    label: color,
  }));
  const insuranceProviderOptions = insuranceCompanies.map((company) => ({
    value: company.code,
    label: company.displayName,
  }));
  const selectedMakeLabel =
    makeOptions.find((option) => option.value === selectedMake)?.label ??
    'Select Make';
  const selectedModelLabel =
    modelOptions.find(
      (option) => option.value === (formData.vehicle?.model || ''),
    )?.label ?? (selectedMake ? 'Select Model' : 'Select Make first');
  const selectedColorLabel =
    vehicleColorOptions.find(
      (option) => option.value === (formData.vehicle?.color || ''),
    )?.label ?? 'Select Color';
  const selectedLicensePlateColorLabel =
    LICENSE_PLATE_COLOR_OPTIONS.find(
      (option) =>
        option.value === (formData.vehicle?.licensePlateColor || 'blackyellow'),
    )?.label ?? 'Black / Yellow';
  const selectedVehicleTypeLabel =
    VEHICLE_TYPE_OPTIONS.find(
      (option) => option.value === (formData.vehicle?.vehicleType || 'sedan'),
    )?.label ?? 'Sedan';
  const selectedCapacityLabel =
    PASSENGER_CAPACITY_OPTIONS.find(
      (option) => option.value === String(formData.vehicle?.capacity || 4),
    )?.label ?? `${formData.vehicle?.capacity ?? 4} passengers`;
  const selectedInsuranceProviderLabel =
    insuranceProviderOptions.find(
      (option) => option.value === (insuranceData.insuranceProvider || ''),
    )?.label ?? 'Select Provider';

  const welcomeSmsDoubt = useUpdateSmsDoubt();
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  const mutation = useMutation({
    onMutate: () => followLogin(),
    mutationFn: async (data: RegisterDriverRequest) => {
      const checkLogin = bindToLogin();
      const driver = await registerDriver(data);
      // Uploads are non-blocking because the driver is already registered, but every failure is shown.
      const uploadFailures: string[] = [];
      const uploadFailure = (label: string, err: unknown) =>
        `${label}: ${driverRegistrationError(err, 'the upload failed.').message}`;

      // Upload profile picture if provided (nullable)
      if (profilePictureFile) {
        try {
          checkLogin();
          await uploadAdminDriverProfilePicture(driver.id, profilePictureFile);
        } catch (err) {
          uploadFailures.push(uploadFailure('Profile picture', err));
        }
      }

      // Upload license file if provided
      if (licenseFile) {
        try {
          checkLogin();
          await uploadDriverLicense(driver.id, licenseFile);
        } catch (err) {
          uploadFailures.push(uploadFailure('License document', err));
        }
      }

      // Upload compliance documents to R2 (if provided)
      if (includeVehicle && includeComplianceDocs) {
        const vehicleId = driver.vehicles?.[0]?.id;

        if (!vehicleId) {
          console.warn(
            'Compliance upload skipped: no vehicle returned on driver registration response',
          );
        } else {
          if (cofFile && cofData.cofNumber && cofData.cofExpiryDate) {
            try {
              checkLogin();
              await uploadVehicleComplianceDocument(vehicleId, {
                documentType: 'cof',
                file: cofFile,
                cofNumber: cofData.cofNumber,
                cofExpiryDate: cofData.cofExpiryDate,
              });
            } catch (err) {
              uploadFailures.push(uploadFailure('COF', err));
            }
          }

          if (
            insuranceFile &&
            insuranceData.insuranceNumber &&
            insuranceData.insuranceProvider &&
            insuranceData.insuranceExpiryDate
          ) {
            try {
              checkLogin();
              await uploadVehicleComplianceDocument(vehicleId, {
                documentType: 'insurance',
                file: insuranceFile,
                insuranceNumber: insuranceData.insuranceNumber,
                insuranceProvider: insuranceData.insuranceProvider,
                insuranceExpiryDate: insuranceData.insuranceExpiryDate,
              });
            } catch (err) {
              uploadFailures.push(uploadFailure('Insurance', err));
            }
          }
        }
      }

      if (uploadFailures.length > 0) {
        // Non-blocking, but visible to the admin
        await dialog.alert(
          `Driver registered, but some document uploads failed. You can retry from the driver details page.\n\n- ${uploadFailures.join(
            '\n- ',
          )}`,
        );
      }

      // Send welcome notification to driver if selected
      if (notifyViaPhone) {
        const driverIds = [driver.id];
        const settleDoubt = welcomeSmsDoubt.start(driverIds);
        const batch: UpdateSmsBatch = { driverIds };
        try {
          checkLogin();
          const request = sendDriverAppUpdateSms({
            driverIds,
            messageText: `Welcome to Ecoride! Your driver account has been created. Download the Ecoride Driver app at https://ecoridemw.com/driver-download and sign in with your phone number using Login with OTP. To set a password, use Forgot Password? in the app.`,
          });
          batch.response = await withAnswerLimit(request, () => undefined);
        } catch (error) {
          batch.error = error;
        }
        const outcome = summarizeUpdateSms([batch]);
        settleDoubt(outcome);
        if (!outcome.isComplete)
          await dialog.alert(
            outcome.unknownIds.length
              ? "We don't know whether the SMS was sent."
              : outcome.text,
          );
      }

      return driver;
    },
    onSuccess: (driver, _, isSameLogin) => {
      // The draft and the page can belong to the next person by now.
      if (!isOpen.current && !isSameLogin()) return;
      removeDriverRegistrationDraft();
      void evictDriverRegistrationFiles(draftId);
      void queryClient.invalidateQueries({ queryKey: DRIVER_DRAFTS_QUERY_KEY });
      navigate(`/drivers/${driver.id}`);
    },
    onError: (err: Error) => {
      const details = driverRegistrationError(err);
      const unplaced = Object.entries(details.fieldErrors)
        .filter(([field]) => !PLACED_FIELD_ERRORS.has(field))
        .map(([, message]) => message);
      setFieldErrors(details.fieldErrors);
      setError([details.message, ...unplaced].join('\n'));
    },
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const draft = {
        formData,
        selectedMake,
        includeVehicle,
        includeComplianceDocs,
        cofData,
        insuranceData,
        notifyViaPhone,
        notifyViaEmail,
        ...(draftRevision > 0
          ? { serverDraftId: draftId, serverRevision: draftRevision }
          : {}),
      };

      if (
        hasDriverRegistrationDraftContent({
          formData,
          selectedMake,
          cofData,
          insuranceData,
        })
      ) {
        writeDriverRegistrationDraft(draft);
      } else {
        removeDriverRegistrationDraft();
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [
    cofData,
    formData,
    includeComplianceDocs,
    insuranceData,
    selectedMake,
    includeVehicle,
    notifyViaPhone,
    notifyViaEmail,
    draftId,
    draftRevision,
  ]);

  // Files of drafts that are no longer saved (registered elsewhere) are removed from this browser.
  useEffect(() => {
    if (drafts.data)
      void pruneDriverRegistrationFiles(drafts.data.map((draft) => draft.id));
  }, [drafts.data]);

  const persistDraftNow = async () => {
    const draft = {
      formData,
      selectedMake,
      includeVehicle,
      includeComplianceDocs,
      cofData,
      insuranceData,
      notifyViaPhone,
      notifyViaEmail,
    };

    if (
      !hasDriverRegistrationDraftContent({
        formData,
        selectedMake,
        cofData,
        insuranceData,
      })
    ) {
      removeDriverRegistrationDraft();
      setDraftStatus('Nothing to save');
      return;
    }

    writeDriverRegistrationDraft(
      draftRevision > 0
        ? { ...draft, serverDraftId: draftId, serverRevision: draftRevision }
        : draft,
    );
    const files = {
      license: licenseFile,
      cof: cofFile,
      insurance: insuranceFile,
    };
    // Files stay in this browser.
    const payload: SharedDriverRegistrationDraft = {
      version: SHARED_DRIVER_DRAFT_VERSION,
      ...draft,
      formData: toSharedFormData(formData),
      files: DRIVER_REGISTRATION_FILE_FIELDS.filter((field) => !!files[field]),
    };
    const title =
      `${formData.firstName ?? ''} ${formData.lastName ?? ''}`
        .trim()
        .slice(0, 120) || 'Untitled driver registration';

    setSavingDraft(true);
    setError('');
    try {
      const row = await saveCreationDraft(
        'driver',
        draftId,
        title,
        payload,
        draftRevision,
      );
      setDraftRevision(row.revision);
      writeDriverRegistrationDraft({
        ...draft,
        serverDraftId: row.id,
        serverRevision: row.revision,
      });
      const { skipped } = await storeDriverRegistrationFiles(row.id, files);
      void queryClient.invalidateQueries({ queryKey: DRIVER_DRAFTS_QUERY_KEY });
      setDraftStatus(
        skipped.length
          ? `Draft saved · the ${skipped
              .map((field) => DRIVER_FILE_LABELS[field])
              .join(
                ', ',
              )} could not be kept in this browser and must be chosen again`
          : 'Draft saved',
      );
    } catch (err) {
      const conflict =
        (err as { response?: { status?: number } })?.response?.status === 409;
      if (conflict) {
        // The shared draft changed or was registered elsewhere: the next save starts a new draft.
        setDraftId(createRequestId());
        setDraftRevision(0);
      }
      setError(
        conflict
          ? `${creationDraftError(err)} Save again to keep this form as a new draft.`
          : creationDraftError(err),
      );
      setDraftStatus('Draft could not be saved');
    } finally {
      setSavingDraft(false);
    }
  };

  const applyRestoredFile = (
    field: DriverRegistrationFileField,
    file: File,
  ) => {
    const previewUrl = file.type.startsWith('image/')
      ? URL.createObjectURL(file)
      : null;
    if (field === 'license') {
      setLicenseFile(file);
      setLicensePreviewUrl(previewUrl);
      setLicenseSource(null);
      setLicenseUploadError('');
    } else if (field === 'cof') {
      setCofFile(file);
      setCofPreviewUrl(previewUrl);
      setCofSource(null);
      setCofUploadError('');
    } else {
      setInsuranceFile(file);
      setInsurancePreviewUrl(previewUrl);
      setInsuranceSource(null);
      setInsuranceUploadError('');
    }
  };

  const markFileMissing = (field: DriverRegistrationFileField) => {
    const message = `Choose the ${DRIVER_FILE_LABELS[field]} again. It was not kept in this browser.`;
    if (field === 'license') setLicenseUploadError(message);
    else if (field === 'cof') setCofUploadError(message);
    else setInsuranceUploadError(message);
  };

  const restoreDraftFiles = async (
    id: string,
    fields: DriverRegistrationFileField[],
  ) => {
    const restored = await loadDriverRegistrationFiles(id);
    for (const field of fields) {
      const file = restored[field];
      if (file) applyRestoredFile(field, file);
      else markFileMissing(field);
    }
  };

  // A reloaded form that continues a shared draft gets its files back from this browser.
  useEffect(() => {
    if (initialDraft?.serverDraftId)
      void loadDriverRegistrationFiles(initialDraft.serverDraftId).then(
        (restored) => {
          for (const field of DRIVER_REGISTRATION_FILE_FIELDS) {
            const file = restored[field];
            if (file) applyRestoredFile(field, file);
          }
        },
      );
    // Runs once, for the draft restored on mount.
  }, []);

  const continueDraft = async (row: CreationDraft<unknown>) => {
    const parsed =
      row.kind === 'driver' ? parseSharedDriverDraft(row.payload) : null;
    if (!parsed) {
      setError(
        'This draft version is unsupported. Your current form has been kept.',
      );
      return;
    }
    if (
      hasDriverRegistrationDraftContent({
        formData,
        selectedMake,
        cofData,
        insuranceData,
      }) &&
      !(await dialog.confirm(
        'Replace the current registration form with this saved draft?',
        {
          title: 'Continue draft',
          confirmLabel: 'Continue draft',
        },
      ))
    )
      return;
    handleClearDocument('license');
    handleClearDocument('cof');
    handleClearDocument('insurance');
    handleClearDocument('profilePicture');
    setFormData(parsed.formData);
    setSelectedMake(parsed.selectedMake);
    setIncludeVehicle(parsed.includeVehicle);
    setIncludeComplianceDocs(parsed.includeComplianceDocs);
    setCofData(parsed.cofData);
    setInsuranceData(parsed.insuranceData);
    setNotifyViaPhone(parsed.notifyViaPhone);
    setNotifyViaEmail(parsed.notifyViaEmail);
    setDraftId(row.id);
    setDraftRevision(row.revision);
    setError('');
    setFieldErrors({});
    setDraftStatus('Draft restored');
    setTab('register');
    await restoreDraftFiles(row.id, parsed.files);
  };

  const deleteDraft = async (row: CreationDraft<unknown>) => {
    await deleteCreationDraft('driver', row.id);
    if (readDriverRegistrationDraft()?.serverDraftId === row.id) {
      removeDriverRegistrationDraft();
    }
    if (draftId === row.id) {
      removeDriverRegistrationDraft();
      setDraftId(createRequestId());
      setDraftRevision(0);
      setDraftStatus('Draft deleted');
    }
    await evictDriverRegistrationFiles(row.id);
    await queryClient.invalidateQueries({
      queryKey: DRIVER_DRAFTS_QUERY_KEY,
    });
  };

  const clearDraft = () => {
    removeDriverRegistrationDraft();
    setFormData(createEmptyDriverFormData());
    setSelectedMake('');
    setIncludeVehicle(true);
    setIncludeComplianceDocs(false);
    setCofData({
      documentType: 'cof',
      cofNumber: '',
      cofExpiryDate: '',
      cofPictureUrl: '',
    });
    setInsuranceData({
      documentType: 'insurance',
      insuranceNumber: '',
      insuranceProvider: '',
      insuranceExpiryDate: '',
      insurancePictureUrl: '',
    });
    setNotifyViaPhone(true);
    setNotifyViaEmail(true);
    handleClearDocument('license');
    handleClearDocument('cof');
    handleClearDocument('insurance');
    handleClearDocument('profilePicture');
    setError('');
    setFieldErrors({});
    // The shared draft stays listed; this form no longer continues it.
    setDraftId(createRequestId());
    setDraftRevision(0);
    setDraftStatus('Draft cleared');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    if (!notifyViaPhone && !notifyViaEmail) {
      setError(
        'Please select at least one notification channel (Phone or Email).',
      );
      return;
    }

    if (includeVehicle && formData.vehicle) {
      if (
        !formData.vehicle.make ||
        !formData.vehicle.model ||
        !formData.vehicle.color
      ) {
        setError(
          'Vehicle make, model and color are required when adding a vehicle.',
        );
        return;
      }
    }

    // Validate compliance docs before registration (so we don't create a driver and then immediately fail validation)
    if (includeVehicle && includeComplianceDocs) {
      const wantsCof = Boolean(
        cofData.cofNumber || cofData.cofExpiryDate || cofFile,
      );
      const wantsInsurance = Boolean(
        insuranceData.insuranceNumber ||
        insuranceData.insuranceProvider ||
        insuranceData.insuranceExpiryDate ||
        insuranceFile,
      );

      if (wantsCof) {
        if (!cofData.cofNumber || !cofData.cofExpiryDate) {
          setError(
            'COF number and expiry date are required when uploading COF.',
          );
          return;
        }
        if (!cofFile) {
          setError('Please select a COF file to upload.');
          return;
        }
        if (cofUploadError) {
          setError(cofUploadError);
          return;
        }
      }

      if (wantsInsurance) {
        if (
          !insuranceData.insuranceNumber ||
          !insuranceData.insuranceProvider ||
          !insuranceData.insuranceExpiryDate
        ) {
          setError(
            'Insurance number, provider and expiry date are required when uploading Insurance.',
          );
          return;
        }
        if (!insuranceFile) {
          setError('Please select an Insurance file to upload.');
          return;
        }
        if (insuranceUploadError) {
          setError(insuranceUploadError);
          return;
        }
      }
    }

    // Build vehicle with compliance documents if included
    let vehicleWithDocs: VehicleRequest | undefined = undefined;
    if (includeVehicle && formData.vehicle) {
      vehicleWithDocs = {
        ...formData.vehicle,
      };
    }

    const data: RegisterDriverRequest = {
      ...formData,
      vehicle: vehicleWithDocs,
      ...(draftRevision > 0 ? { creationDraftId: draftId, draftRevision } : {}),
    };

    mutation.mutate(data);
  };

  useEffect(() => {
    return () => {
      if (licenseSource?.objectUrl)
        URL.revokeObjectURL(licenseSource.objectUrl);
      if (cofSource?.objectUrl) URL.revokeObjectURL(cofSource.objectUrl);
      if (insuranceSource?.objectUrl)
        URL.revokeObjectURL(insuranceSource.objectUrl);
      if (profilePictureSource?.objectUrl)
        URL.revokeObjectURL(profilePictureSource.objectUrl);
    };
  }, [licenseSource, cofSource, insuranceSource, profilePictureSource]);

  const handleDocumentFilePick = async (
    file: File | undefined,
    field: DriverDocumentCropPresetKey,
    inputRef: React.RefObject<HTMLInputElement>,
  ) => {
    if (!file) return;

    if (field === 'license') setLicenseUploadError('');
    if (field === 'cof') setCofUploadError('');
    if (field === 'insurance') setInsuranceUploadError('');
    if (field === 'profilePicture') setProfilePictureUploadError('');

    // 10MB source limit. Images are cropped and compressed to the 2MB stored size before upload.
    if (file.size > 10 * 1024 * 1024) {
      const errorMsg = 'File size must be less than 10MB';
      if (field === 'license') setLicenseUploadError(errorMsg);
      if (field === 'cof') setCofUploadError(errorMsg);
      if (field === 'insurance') setInsuranceUploadError(errorMsg);
      if (field === 'profilePicture') setProfilePictureUploadError(errorMsg);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    // PDF files cannot be cropped in canvas
    if (
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf')
    ) {
      if (field === 'profilePicture') {
        setProfilePictureUploadError(
          'Profile picture must be an image file (JPEG, PNG, WebP).',
        );
        if (inputRef.current) inputRef.current.value = '';
        return;
      }
      // A PDF cannot be compressed here or by the API, so it must already fit the stored size.
      const pdfMaxBytes = DRIVER_DOCUMENT_PRESETS[field].maxBytes;
      if (file.size > pdfMaxBytes) {
        const errorMsg = `PDF files must be ${formatDocumentBytes(pdfMaxBytes)} or smaller because they cannot be compressed. Choose an image instead; images are compressed automatically.`;
        if (field === 'license') setLicenseUploadError(errorMsg);
        if (field === 'cof') setCofUploadError(errorMsg);
        if (field === 'insurance') setInsuranceUploadError(errorMsg);
        if (inputRef.current) inputRef.current.value = '';
        return;
      }
      if (field === 'license') {
        setLicenseFile(file);
        setLicensePreviewUrl(null);
        setLicenseSource(null);
      } else if (field === 'cof') {
        setCofFile(file);
        setCofPreviewUrl(null);
        setCofSource(null);
      } else if (field === 'insurance') {
        setInsuranceFile(file);
        setInsurancePreviewUrl(null);
        setInsuranceSource(null);
      }
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    // Images: decode and launch crop dialog
    try {
      const source = await prepareDriverDocumentImageSource(file);
      if (field === 'license') setLicenseSource(source);
      if (field === 'cof') setCofSource(source);
      if (field === 'insurance') setInsuranceSource(source);
      if (field === 'profilePicture') setProfilePictureSource(source);

      setActiveCropTarget({ field, source });
    } catch (err) {
      const errorMsg = getUserFacingError(err, 'Invalid image file');
      if (field === 'license') setLicenseUploadError(errorMsg);
      if (field === 'cof') setCofUploadError(errorMsg);
      if (field === 'insurance') setInsuranceUploadError(errorMsg);
      if (field === 'profilePicture') setProfilePictureUploadError(errorMsg);
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleCropConfirm = (processed: ProcessedDocumentImage) => {
    if (!activeCropTarget) return;
    const { field } = activeCropTarget;

    if (field === 'license') {
      setLicenseFile(processed.file);
      setLicensePreviewUrl(processed.previewUrl);
    } else if (field === 'cof') {
      setCofFile(processed.file);
      setCofPreviewUrl(processed.previewUrl);
    } else if (field === 'insurance') {
      setInsuranceFile(processed.file);
      setInsurancePreviewUrl(processed.previewUrl);
    } else if (field === 'profilePicture') {
      setProfilePictureFile(processed.file);
      setProfilePicturePreviewUrl(processed.previewUrl);
    }

    setActiveCropTarget(null);
  };

  const handleCropUseOriginal = (originalFile: File) => {
    if (!activeCropTarget) return;
    const { field, source } = activeCropTarget;

    if (field === 'license') {
      setLicenseFile(originalFile);
      setLicensePreviewUrl(source.objectUrl);
    } else if (field === 'cof') {
      setCofFile(originalFile);
      setCofPreviewUrl(source.objectUrl);
    } else if (field === 'insurance') {
      setInsuranceFile(originalFile);
      setInsurancePreviewUrl(source.objectUrl);
    } else if (field === 'profilePicture') {
      setProfilePictureFile(originalFile);
      setProfilePicturePreviewUrl(source.objectUrl);
    }

    setActiveCropTarget(null);
  };

  const handleReCrop = async (field: DriverDocumentCropPresetKey) => {
    let source: DocumentImageSource | null = null;
    if (field === 'license') source = licenseSource;
    else if (field === 'cof') source = cofSource;
    else if (field === 'insurance') source = insuranceSource;
    else if (field === 'profilePicture') source = profilePictureSource;

    if (source) {
      setActiveCropTarget({ field, source });
      return;
    }

    const currentFile =
      field === 'license'
        ? licenseFile
        : field === 'cof'
          ? cofFile
          : field === 'insurance'
            ? insuranceFile
            : profilePictureFile;

    if (currentFile && currentFile.type.startsWith('image/')) {
      try {
        const newSource = await prepareDriverDocumentImageSource(currentFile);
        if (field === 'license') setLicenseSource(newSource);
        if (field === 'cof') setCofSource(newSource);
        if (field === 'insurance') setInsuranceSource(newSource);
        if (field === 'profilePicture') setProfilePictureSource(newSource);
        setActiveCropTarget({ field, source: newSource });
      } catch {
        if (field === 'license' && licenseInputRef.current)
          licenseInputRef.current.click();
        if (field === 'cof' && cofInputRef.current) cofInputRef.current.click();
        if (field === 'insurance' && insuranceInputRef.current)
          insuranceInputRef.current.click();
        if (field === 'profilePicture' && profilePictureInputRef.current)
          profilePictureInputRef.current.click();
      }
    }
  };

  const handleClearDocument = (field: DriverDocumentCropPresetKey) => {
    if (field === 'license') {
      setLicenseFile(null);
      setLicensePreviewUrl(null);
      setLicenseSource(null);
      setLicenseUploadError('');
      if (licenseInputRef.current) licenseInputRef.current.value = '';
    } else if (field === 'cof') {
      setCofFile(null);
      setCofPreviewUrl(null);
      setCofSource(null);
      setCofUploadError('');
      if (cofInputRef.current) cofInputRef.current.value = '';
    } else if (field === 'insurance') {
      setInsuranceFile(null);
      setInsurancePreviewUrl(null);
      setInsuranceSource(null);
      setInsuranceUploadError('');
      if (insuranceInputRef.current) insuranceInputRef.current.value = '';
    } else if (field === 'profilePicture') {
      setProfilePictureFile(null);
      setProfilePicturePreviewUrl(null);
      setProfilePictureSource(null);
      setProfilePictureUploadError('');
      if (profilePictureInputRef.current)
        profilePictureInputRef.current.value = '';
    }
  };

  const updateField = (
    field: keyof RegisterDriverRequest,
    value: RegisterDriverRequest[keyof RegisterDriverRequest],
  ) => {
    setFormData(
      (prev) =>
        ({
          ...prev,
          [field]: value,
        }) as RegisterDriverRequest,
    );
    clearFieldError(field);
  };

  const clearFieldError = (field: string) =>
    setFieldErrors((prev) => {
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });

  const renderFieldError = (field: string) =>
    fieldErrors[field] ? (
      <p
        role="alert"
        className={FIELD_ERROR_CLASS}
      >
        {fieldErrors[field]}
      </p>
    ) : null;

  const updateVehicleField = (
    field: keyof VehicleRequest,
    value: string | number,
  ) => {
    setFormData((prev) => ({
      ...prev,
      vehicle: {
        ...(prev.vehicle ?? ({} as VehicleRequest)),
        [field]: value,
      },
    }));
    clearFieldError(`vehicle.${field}`);
  };

  // Handle make selection
  const handleMakeChange = (makeValue: string) => {
    setSelectedMake(makeValue);
    clearFieldError('vehicle.make');
    clearFieldError('vehicle.model');

    // Update make + reset model in one state update
    setFormData((prev) => ({
      ...prev,
      vehicle: {
        ...(prev.vehicle ?? ({} as VehicleRequest)),
        make: makeValue,
        model: '',
      },
    }));
  };

  // Handle model selection - auto-populate vehicle type and capacity
  const handleModelChange = (modelValue: string) => {
    clearFieldError('vehicle.model');
    setFormData((prev) => {
      const nextVehicle: VehicleRequest = {
        ...(prev.vehicle ?? ({} as VehicleRequest)),
        model: modelValue,
      };

      if (selectedMake && modelValue) {
        const spec = findModelSpec(selectedMake, modelValue, catalogue.data);
        if (spec) {
          const allowedVehicleTypes: Array<VehicleRequest['vehicleType']> = [
            'compact',
            'hatchback',
            'sedan',
            'suv',
            'van',
            'truck',
            'luxury',
            'other',
          ];
          const normalizedVehicleType = String(spec.vehicleType).toLowerCase();
          nextVehicle.vehicleType = allowedVehicleTypes.includes(
            normalizedVehicleType as VehicleRequest['vehicleType'],
          )
            ? (normalizedVehicleType as VehicleRequest['vehicleType'])
            : 'other';
          nextVehicle.capacity = spec.capacity;
        }
      }

      return {
        ...prev,
        vehicle: nextVehicle,
      };
    });
  };

  const handleClose = () => {
    navigate('/drivers');
  };

  const tabs: Array<{
    value: RegisterDriverTab;
    label: string;
    count?: number;
  }> = [
    { value: 'register', label: 'Register' },
    { value: 'drafts', label: 'Drafts', count: drafts.data?.length },
  ];

  const content = (
    <div className="">
      <div className={PAGE_TAB_WRAPPER}>
        <ScrollableTabNav
          className={PAGE_TAB_NAV}
          items={tabs}
          activeValue={tab}
          onChange={setTab}
          ariaLabel="Register driver"
        />
      </div>
      <div className="mt-4 mb-3">
        {/* Header */}
        <PageHeader
          title="Register New Driver"
          subtitle={`Type: ${registrationType.toUpperCase()}`}
          right={
            <div className="flex flex-wrap items-center gap-2">
              {draftStatus && (
                <span className="text-xs font-medium px-2 py-0.5 rounded bg-muted text-muted-foreground">
                  {draftStatus}
                </span>
              )}
              <button
                type="button"
                onClick={() => refreshAssets.mutate()}
                disabled={refreshAssets.isPending}
                className="btn-secondary text-xs py-1.5 px-3"
              >
                {refreshAssets.isPending
                  ? 'Refreshing car assets…'
                  : 'Refresh car assets'}
              </button>
              <button
                type="button"
                onClick={() => void persistDraftNow()}
                disabled={savingDraft}
                className="btn-secondary text-xs py-1.5 px-3"
                title="Save current progress as draft"
              >
                {savingDraft ? 'Saving draft…' : 'Save Draft'}
              </button>
              <button
                type="button"
                onClick={clearDraft}
                className="btn-secondary text-xs py-1.5 px-3 text-red-600 hover:text-red-700"
                title="Clear saved draft"
              >
                Clear Draft
              </button>
              {isModal && (
                <button
                  type="button"
                  disabled={mutation.isPending}
                  onClick={handleClose}
                  className="btn-secondary text-xs py-1.5 px-3"
                >
                  Close
                </button>
              )}
            </div>
          }
        />
      </div>

      {error && (
        <InlineNotice
          tone="error"
          className="mb-4 whitespace-pre-line"
        >
          {error}
        </InlineNotice>
      )}

      {tab === 'drafts' && (
        <CreationDrafts<unknown>
          kind="driver"
          onOpen={(draft) => void continueDraft(draft)}
          onDelete={deleteDraft}
          emptyMessage="No driver registration drafts yet. Fill in the form and save a draft to continue it later or share it with other platform administrators."
        />
      )}

      <form
        onSubmit={handleSubmit}
        className={tab === 'register' ? 'space-y-0' : 'hidden'}
      >
        {/* Personal Information */}
        <div className={`space-y-4 ${CARD_CLASS}`}>
          <div>
            <h2 className="text-base font-medium text-foreground">
              Personal Information
            </h2>
            <p className="text-xs text-muted-foreground">
              Provide personal details and optional profile photo for the
              driver.
            </p>
          </div>

          {/* Profile Picture Upload & Crop */}
          <div className="">
            <label className={`${FORM_LABEL_CLASS} mb-1`}>
              Driver Profile Picture (Optional)
            </label>
            <InputControl
              ref={profilePictureInputRef}
              id="profilePictureFile"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) =>
                void handleDocumentFilePick(
                  e.target.files?.[0],
                  'profilePicture',
                  profilePictureInputRef,
                )
              }
              className="hidden"
            />
            {profilePictureFile ? (
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-y border-border py-3">
                <div className="flex items-center gap-2">
                  {profilePicturePreviewUrl ? (
                    <div className="relative w-14 h-14 rounded-full overflow-hidden border-2 border-primary/20 bg-slate-900 shrink-0">
                      <img
                        src={profilePicturePreviewUrl}
                        alt="Profile avatar preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-muted text-foreground flex items-center justify-center font-medium text-xs shrink-0">
                      IMG
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-medium text-foreground truncate max-w-[160px] sm:max-w-[220px]">
                        {profilePictureFile.name}
                      </p>
                      <StatusPill tone="success">
                        {profilePicturePreviewUrl
                          ? 'Cropped Photo (1:1)'
                          : 'Image Attached'}
                      </StatusPill>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {formatDocumentBytes(profilePictureFile.size)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => void handleReCrop('profilePicture')}
                    className="btn-secondary text-xs flex items-center gap-2 py-1 px-2.5"
                    title="Adjust crop and zoom"
                  >
                    <CropOutlinedIcon
                      sx={{ fontSize: 16 }}
                      className="text-muted-foreground"
                    />
                    <span>Crop</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => profilePictureInputRef.current?.click()}
                    className="btn-secondary text-xs flex items-center gap-2 py-1 px-2.5"
                    title="Replace image"
                  >
                    <FileUploadOutlinedIcon
                      sx={{ fontSize: 16 }}
                      className="text-muted-foreground"
                    />
                    <span>Replace</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleClearDocument('profilePicture')}
                    className="admin-icon-button text-red-600 hover:text-red-700 hover:bg-red-50 p-1.5"
                    title="Remove profile picture"
                    aria-label="Remove profile picture"
                  >
                    <EcorideDeleteIcon sx={{ fontSize: 16 }} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <div className="w-14 h-14 rounded-full border border-dashed border-gray-300 flex items-center justify-center text-muted-foreground bg-card shrink-0">
                  <PersonOutlineOutlinedIcon sx={{ fontSize: 16 }} />
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => profilePictureInputRef.current?.click()}
                    className="btn-secondary inline-flex items-center gap-2 text-xs py-1.5 px-3"
                  >
                    <FileUploadOutlinedIcon
                      sx={{ fontSize: 16 }}
                      className="text-muted-foreground"
                    />
                    <span>Upload Profile Picture</span>
                  </button>
                  <div className="flex items-center gap-2">
                    <span className={TIP_CLASS}>
                      JPEG, PNG, WebP · compressed to 2MB
                    </span>
                    <FieldHelpButton
                      title="Profile picture upload"
                      description="JPEG, PNG or WebP (Max 10MB). Image will open in the 1:1 facial crop tool."
                    />
                  </div>
                </div>
              </div>
            )}
            {profilePictureUploadError && (
              <p className="mt-1.5 text-xs text-red-600 font-medium">
                {profilePictureUploadError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 max-sm:grid-cols-1 md:grid-cols-4 gap-2 pt-2">
            <div>
              <label className={`${FORM_LABEL_CLASS} mb-1`}>First Name *</label>
              <InputControl
                helpTitle="First Name"
                helpText="Auto-formatted to Title Case"
                type="text"
                required
                value={formData.firstName}
                onChange={(e) =>
                  updateField('firstName', toTitleCase(e.target.value))
                }
                className="input"
                placeholder="John"
              />
              {renderFieldError('firstName')}
            </div>
            <div>
              <label className={`${FORM_LABEL_CLASS} mb-1`}>Last Name *</label>
              <InputControl
                helpTitle="Last Name"
                helpText="Auto-formatted to Title Case"
                type="text"
                required
                value={formData.lastName}
                onChange={(e) =>
                  updateField('lastName', toTitleCase(e.target.value))
                }
                className="input"
                placeholder="Doe"
              />
              {renderFieldError('lastName')}
            </div>
            <div>
              <label className={`${FORM_LABEL_CLASS} mb-1`}>
                Email Address *
              </label>
              <InputControl
                helpTitle="Email Address"
                helpText="Auto-formatted to lowercase"
                type="email"
                required
                value={formData.email}
                onChange={(e) =>
                  updateField('email', toLowerCase(e.target.value))
                }
                className="input"
                placeholder="driver@example.com"
              />
              <p className={TIP_CLASS}>
                Sign-in instructions are sent here. The driver signs in with a
                one-time code; no password is set.
              </p>
              {renderFieldError('email')}
            </div>
            <div>
              <label className={`${FORM_LABEL_CLASS} mb-1`}>Phone Number</label>
              <PhoneInputControl
                aria-label="Phone number"
                value={formData.phone || ''}
                onChange={(phone) => updateField('phone', phone)}
                className="input"
                placeholder="+265912345678"
              />
              <p className={TIP_CLASS}>
                Choose a country, then enter the phone number
              </p>
              {renderFieldError('phone')}
            </div>

            <div>
              <label className={`${FORM_LABEL_CLASS} mb-1`}>
                National ID / Passport Number *
              </label>
              <InputControl
                helpTitle="National ID / Passport Number"
                helpText="Auto-formatted to UPPERCASE"
                type="text"
                required
                value={formData.nationalId}
                onChange={(e) =>
                  updateField('nationalId', toUpperCase(e.target.value))
                }
                className="input"
                placeholder="e.g., AB123456"
              />
              {renderFieldError('nationalId')}
            </div>
            <div className="md:col-span-2">
              <label className="flex items-center gap-2 py-3 sm:border-y sm:border-border">
                <InputControl
                  type="checkbox"
                  checked={Boolean(formData.isCorporateDriver)}
                  onChange={(e) =>
                    updateField('isCorporateDriver', e.target.checked)
                  }
                  className="h-4 w-4"
                />
                <div>
                  <div className="text-xs font-medium text-foreground">
                    Corporate driver
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Receives corporate ride requests
                  </div>
                </div>
              </label>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {/* License Information */}
          <div className={`space-y-4 ${CARD_CLASS} border-r border-borde`}>
            <h2 className="text-base font-medium text-foreground mb-3">
              License Information
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div>
                <label className={`${FORM_LABEL_CLASS} mb-1`}>
                  Driver License Number *
                </label>
                <InputControl
                  helpTitle="License Number"
                  helpText="Auto-formatted to UPPERCASE"
                  type="text"
                  required
                  value={formData.licenseNumber}
                  onChange={(e) =>
                    updateField('licenseNumber', toUpperCase(e.target.value))
                  }
                  className="input"
                  placeholder="DL1234567890"
                />
                {renderFieldError('licenseNumber')}
              </div>
              <div>
                <DateInputField
                  id="licenseExpiry"
                  label="License Expiry Date *"
                  required
                  value={formData.licenseExpiry}
                  onChange={(value) => updateField('licenseExpiry', value)}
                  inputClassName="input"
                  min={new Date().toISOString().split('T')[0]}
                />
                {renderFieldError('licenseExpiry')}
              </div>
              <div className="md:col-span-2">
                <label className={`${FORM_LABEL_CLASS} mb-1`}>
                  License Document Scan (Optional)
                </label>
                <InputControl
                  ref={licenseInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) =>
                    void handleDocumentFilePick(
                      e.target.files?.[0],
                      'license',
                      licenseInputRef,
                    )
                  }
                  className="hidden"
                  id="licenseFileInput"
                />
                {licenseFile ? (
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-y border-border py-3">
                    <div className="flex items-center gap-2">
                      {licensePreviewUrl ? (
                        <div className="relative w-20 aspect-[16/10] rounded-md overflow-hidden border border-border bg-slate-900 shrink-0">
                          <img
                            src={licensePreviewUrl}
                            alt="License scan preview"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-muted text-foreground flex items-center justify-center font-medium text-xs shrink-0">
                          PDF
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-medium text-foreground truncate max-w-[200px] sm:max-w-[280px]">
                            {licenseFile.name}
                          </p>
                          <StatusPill tone="success">
                            {licensePreviewUrl
                              ? 'Cropped (16:10)'
                              : 'PDF Attached'}
                          </StatusPill>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {formatDocumentBytes(licenseFile.size)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-end sm:self-center">
                      {licenseFile.type.startsWith('image/') ||
                      licenseSource ||
                      licensePreviewUrl ? (
                        <button
                          type="button"
                          onClick={() => void handleReCrop('license')}
                          className="btn-secondary text-xs flex items-center gap-2 py-1 px-2.5"
                          title="Adjust crop and rotation"
                        >
                          <CropOutlinedIcon
                            sx={{ fontSize: 16 }}
                            className="text-muted-foreground"
                          />
                          <span>Crop</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => licenseInputRef.current?.click()}
                        className="btn-secondary text-xs flex items-center gap-2 py-1 px-2.5"
                        title="Replace file"
                      >
                        <FileUploadOutlinedIcon
                          sx={{ fontSize: 16 }}
                          className="text-muted-foreground"
                        />
                        <span>Replace</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleClearDocument('license')}
                        className="admin-icon-button text-red-600 hover:text-red-700 hover:bg-red-50 p-1.5"
                        title="Remove document"
                        aria-label="Remove license file"
                      >
                        <EcorideDeleteIcon sx={{ fontSize: 16 }} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="licenseFileInput"
                      className="btn-secondary cursor-pointer inline-flex items-center gap-2"
                    >
                      <FileUploadOutlinedIcon
                        sx={{ fontSize: 16 }}
                        className="text-muted-foreground"
                      />
                      <span>Upload License Scan</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <span className={TIP_CLASS}>
                        JPEG, PNG, WebP, GIF · compressed to 2MB · PDF max 2MB
                      </span>
                      <FieldHelpButton
                        title="License scan upload"
                        description="Accepted formats: JPEG, PNG, WebP, GIF, PDF (Max 10MB). Image uploads will launch the 16:10 crop tool."
                      />
                    </div>
                  </div>
                )}
                {licenseUploadError && (
                  <p className="mt-1.5 text-xs text-red-600">
                    {licenseUploadError}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Registration Fee */}
          <div className={`space-y-4 ${CARD_CLASS} pl-12`}>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-medium text-foreground">
                Registration Fee
              </h2>
              <label className="flex items-center gap-2 cursor-pointer">
                <InputControl
                  type="checkbox"
                  checked={!!formData.registrationFeePaid}
                  onChange={(e) => {
                    const paid = e.target.checked;
                    updateField('registrationFeePaid', paid);
                    if (!paid) {
                      updateField('registrationFeeAmountMwk', undefined);
                    }
                  }}
                  className="w-4 h-4 text-primary-600 rounded focus:ring-primary-500"
                />
                <span className="text-xs text-muted-foreground">
                  Fee captured (MWK)
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex-col items-center gap-2">
                    <label className={`${FORM_LABEL_CLASS} mb-1`}>
                      Amount (MWK)
                    </label>
                    <InputControl
                      type="number"
                      value={formData.registrationFeeAmountMwk ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        updateField(
                          'registrationFeeAmountMwk',
                          raw === '' ? undefined : Number(raw),
                        );
                      }}
                      className="input"
                      min={0}
                      step={0.01}
                      disabled={!formData.registrationFeePaid}
                      placeholder="e.g., 5000"
                    />
                  </div>
                  {/* <div className="flex-1 md:col-span-2">
                    <label className="flex items-center gap-2 py-3 sm:border-y sm:border-border">
                      <InputControl
                        type="checkbox"
                        checked={!!formData.registrationFeePaid}
                        onChange={(e) => {
                          const paid = e.target.checked;
                          updateField('registrationFeePaid', paid);
                          if (!paid) {
                            updateField('registrationFeeAmountMwk', undefined);
                          }
                        }}
                        className="w-4 h-4 text-primary-600 rounded focus:ring-primary-500"
                      />
                      <span className="text-xs text-muted-foreground">Fee captured (MWK)</span>
                    </label>
                  </div> */}
                </div>
                <p className={TIP_CLASS}>
                  If not captured, the driver remains pending.
                </p>
              </div>
              <div className="md:col-span-2">
                <label className={`${FORM_LABEL_CLASS} mb-1`}>
                  Notes (optional)
                </label>
                <TextAreaControl
                  value={formData.registrationFeeNotes ?? ''}
                  onChange={(e) =>
                    updateField('registrationFeeNotes', e.target.value)
                  }
                  className="input w-full h-24 resize-y"
                  placeholder="Receipt number, payment method, etc."
                  disabled={!formData.registrationFeePaid}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Vehicle Information */}
        <div className={`space-y-4 ${CARD_CLASS}`}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-medium text-foreground">
              Vehicle Information
            </h2>
            <label className="flex items-center gap-2 cursor-pointer">
              <InputControl
                type="checkbox"
                checked={includeVehicle}
                onChange={(e) => setIncludeVehicle(e.target.checked)}
                className="w-4 h-4 text-primary-600 rounded focus:ring-primary-500"
              />
              <span className="text-xs text-muted-foreground">
                Add vehicle now
              </span>
            </label>
          </div>

          {includeVehicle && (
            <div className="grid grid-cols-2 max-sm:grid-cols-1 md:grid-cols-4 gap-2">
              {/* Make Dropdown */}
              <div>
                <label
                  htmlFor="vehicleMake"
                  className={`${FORM_LABEL_CLASS} mb-1`}
                >
                  Make *
                </label>
                <SelectorMenu
                  menuRef={makeMenu.menuRef}
                  isOpen={makeMenu.isOpen}
                  selectedLabel={selectedMakeLabel}
                  disabled={!catalogue.data}
                  options={makeOptions}
                  onToggle={makeMenu.toggleMenu}
                  onSelect={(value) => {
                    handleMakeChange(value);
                    makeMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
                {!catalogue.data && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {catalogue.isPending
                      ? 'Loading car assets…'
                      : 'Car assets could not be loaded.'}
                  </p>
                )}
                {catalogue.isError && (
                  <button
                    type="button"
                    className="btn-secondary text-xs mt-1"
                    onClick={() => void catalogue.refetch()}
                  >
                    Retry car assets
                  </button>
                )}
                {renderFieldError('vehicle.make')}
              </div>

              {/* Model Dropdown */}
              <div>
                <label
                  htmlFor="vehicleModel"
                  className={`${FORM_LABEL_CLASS} mb-1`}
                >
                  Model *
                </label>
                <SelectorMenu
                  menuRef={modelMenu.menuRef}
                  isOpen={modelMenu.isOpen}
                  selectedLabel={selectedModelLabel}
                  options={modelOptions}
                  onToggle={modelMenu.toggleMenu}
                  onSelect={(value) => {
                    handleModelChange(value);
                    modelMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                  disabled={!catalogue.data || !selectedMake}
                />
                {!selectedMake && (
                  <p className={TIP_CLASS}>Select a make first to see models</p>
                )}
                {renderFieldError('vehicle.model')}
              </div>

              {/* Year */}
              <div>
                <label
                  htmlFor="vehicleYear"
                  className={`${FORM_LABEL_CLASS} mb-1`}
                >
                  Year *
                </label>
                <InputControl
                  id="vehicleYear"
                  type="number"
                  required={includeVehicle}
                  value={formData.vehicle?.year || ''}
                  onChange={(e) =>
                    updateVehicleField('year', parseInt(e.target.value))
                  }
                  className="input"
                  min={2000}
                  max={new Date().getFullYear() + 1}
                />
                {renderFieldError('vehicle.year')}
              </div>

              {/* Color Dropdown */}
              <div>
                <label
                  htmlFor="vehicleColor"
                  className={`${FORM_LABEL_CLASS} mb-1`}
                >
                  Color *
                </label>
                <SelectorMenu
                  menuRef={colorMenu.menuRef}
                  isOpen={colorMenu.isOpen}
                  selectedLabel={selectedColorLabel}
                  options={vehicleColorOptions}
                  onToggle={colorMenu.toggleMenu}
                  onSelect={(value) => {
                    updateVehicleField('color', value);
                    colorMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
                {renderFieldError('vehicle.color')}
              </div>

              {/* License Plate */}
              <div>
                <label className={`${FORM_LABEL_CLASS} mb-1`}>
                  License Plate *
                </label>
                <InputControl
                  helpTitle="License Plate"
                  helpText="Auto-formatted to UPPERCASE"
                  type="text"
                  required={includeVehicle}
                  value={formData.vehicle?.licensePlate || ''}
                  onChange={(e) =>
                    updateVehicleField(
                      'licensePlate',
                      toUpperCase(e.target.value),
                    )
                  }
                  className="input"
                  placeholder="ABC 123 GP"
                />
                {renderFieldError('vehicle.licensePlate')}
              </div>

              {/* License Plate Color */}
              <div>
                <label
                  htmlFor="licensePlateColor"
                  className={`${FORM_LABEL_CLASS} mb-1`}
                >
                  License Plate Color *
                </label>
                <SelectorMenu
                  menuRef={licensePlateColorMenu.menuRef}
                  isOpen={licensePlateColorMenu.isOpen}
                  selectedLabel={selectedLicensePlateColorLabel}
                  options={LICENSE_PLATE_COLOR_OPTIONS}
                  onToggle={licensePlateColorMenu.toggleMenu}
                  onSelect={(value) => {
                    updateVehicleField(
                      'licensePlateColor',
                      value as VehicleRequest['licensePlateColor'],
                    );
                    licensePlateColorMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
                {renderFieldError('vehicle.licensePlateColor')}
              </div>

              {/* Vehicle Type */}
              <div>
                <label
                  htmlFor="vehicleType"
                  className={`${FORM_LABEL_CLASS} mb-1`}
                >
                  Vehicle Type *
                </label>
                <SelectorMenu
                  menuRef={vehicleTypeMenu.menuRef}
                  isOpen={vehicleTypeMenu.isOpen}
                  selectedLabel={selectedVehicleTypeLabel}
                  options={VEHICLE_TYPE_OPTIONS}
                  onToggle={vehicleTypeMenu.toggleMenu}
                  onSelect={(value) => {
                    updateVehicleField(
                      'vehicleType',
                      value as VehicleRequest['vehicleType'],
                    );
                    vehicleTypeMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
                {selectedMake && formData.vehicle?.model && (
                  <p className="mt-1 text-xs text-green-600">
                    Auto-selected based on model
                  </p>
                )}
                {renderFieldError('vehicle.vehicleType')}
              </div>

              {/* Passenger Capacity */}
              <div>
                <label
                  htmlFor="vehicleCapacity"
                  className={`${FORM_LABEL_CLASS} mb-1`}
                >
                  Passenger Capacity *
                </label>
                <SelectorMenu
                  menuRef={capacityMenu.menuRef}
                  isOpen={capacityMenu.isOpen}
                  selectedLabel={selectedCapacityLabel}
                  options={PASSENGER_CAPACITY_OPTIONS}
                  onToggle={capacityMenu.toggleMenu}
                  onSelect={(value) => {
                    updateVehicleField('capacity', parseInt(value, 10));
                    capacityMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
                {selectedMake && formData.vehicle?.model && (
                  <p className="mt-1 text-xs text-green-600">
                    Auto-selected based on model
                  </p>
                )}
                {renderFieldError('vehicle.capacity')}
              </div>
            </div>
          )}

          {!includeVehicle && (
            <p className="text-xs text-muted-foreground">
              You can add vehicles later from the driver&apos;s detail page.
            </p>
          )}
        </div>

        {/* Compliance Documents */}
        {includeVehicle && (
          <div className={`space-y-4 ${CARD_CLASS}`}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-medium text-foreground">
                  Compliance Documents
                </h2>
                <p className="text-xs text-muted-foreground">
                  Certificate of Fitness & Insurance Badge
                </p>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <InputControl
                  type="checkbox"
                  checked={includeComplianceDocs}
                  onChange={(e) => setIncludeComplianceDocs(e.target.checked)}
                  className="w-4 h-4 text-primary-600 rounded focus:ring-primary-500"
                />
                <span className="text-xs text-muted-foreground">
                  Add documents now
                </span>
              </label>
            </div>

            {includeComplianceDocs && (
              <div className="space-y-4">
                {/* Certificate of Fitness (COF) */}
                <div className="border-y border-border py-4">
                  <h3 className="text-md font-medium text-foreground mb-3 flex items-center gap-2">
                    <EcorideSuccessIcon
                      sx={{ fontSize: 16 }}
                      className="text-muted-foreground"
                    />
                    Certificate of Fitness (COF)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="cofNumber"
                        className={`${FORM_LABEL_CLASS} mb-1`}
                      >
                        COF Number
                      </label>
                      <InputControl
                        id="cofNumber"
                        type="text"
                        value={cofData.cofNumber || ''}
                        onChange={(e) =>
                          setCofData((prev) => ({
                            ...prev,
                            cofNumber: toUpperCase(e.target.value),
                          }))
                        }
                        className="input"
                        placeholder="COF-123456"
                      />
                    </div>
                    <DateInputField
                      id="cofExpiryDate"
                      label="COF Expiry Date"
                      value={cofData.cofExpiryDate || ''}
                      onChange={(value) =>
                        setCofData((prev) => ({
                          ...prev,
                          cofExpiryDate: value,
                        }))
                      }
                      inputClassName="input"
                      min={new Date().toISOString().split('T')[0]}
                    />
                    <div className="md:col-span-2">
                      <label
                        htmlFor="cofFile"
                        className={`${FORM_LABEL_CLASS} mb-1`}
                      >
                        COF File (Image or PDF)
                      </label>
                      <InputControl
                        ref={cofInputRef}
                        id="cofFile"
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={(e) =>
                          void handleDocumentFilePick(
                            e.target.files?.[0],
                            'cof',
                            cofInputRef,
                          )
                        }
                        className="hidden"
                      />
                      {cofFile ? (
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-y border-border py-3">
                          <div className="flex items-center gap-2">
                            {cofPreviewUrl ? (
                              <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-border bg-slate-900 shrink-0">
                                <img
                                  src={cofPreviewUrl}
                                  alt="COF badge preview"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-muted text-foreground flex items-center justify-center font-medium text-xs shrink-0">
                                PDF
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-xs font-medium text-foreground truncate max-w-[200px] sm:max-w-[280px]">
                                  {cofFile.name}
                                </p>
                                <StatusPill tone="success">
                                  {cofPreviewUrl
                                    ? 'Cropped Badge (1:1)'
                                    : 'PDF Attached'}
                                </StatusPill>
                              </div>
                              <p className="text-[11px] text-muted-foreground mt-0.5">
                                {formatDocumentBytes(cofFile.size)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 self-end sm:self-center">
                            {cofFile.type.startsWith('image/') ||
                            cofSource ||
                            cofPreviewUrl ? (
                              <button
                                type="button"
                                onClick={() => void handleReCrop('cof')}
                                className="btn-secondary text-xs flex items-center gap-2 py-1 px-2.5"
                                title="Adjust crop and rotation"
                              >
                                <CropOutlinedIcon
                                  sx={{ fontSize: 16 }}
                                  className="text-muted-foreground"
                                />
                                <span>Crop</span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => cofInputRef.current?.click()}
                              className="btn-secondary text-xs flex items-center gap-2 py-1 px-2.5"
                              title="Replace file"
                            >
                              <FileUploadOutlinedIcon
                                sx={{ fontSize: 16 }}
                                className="text-muted-foreground"
                              />
                              <span>Replace</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleClearDocument('cof')}
                              className="admin-icon-button text-red-600 hover:text-red-700 hover:bg-red-50 p-1.5"
                              title="Remove document"
                              aria-label="Remove COF file"
                            >
                              <EcorideDeleteIcon sx={{ fontSize: 16 }} />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <button
                            type="button"
                            onClick={() => cofInputRef.current?.click()}
                            className="btn-secondary inline-flex items-center gap-2"
                          >
                            <FileUploadOutlinedIcon
                              sx={{ fontSize: 16 }}
                              className="text-muted-foreground"
                            />
                            <span>Upload COF Document</span>
                          </button>
                          <div className="flex items-center gap-2">
                            <span className={TIP_CLASS}>
                              JPEG, PNG, WebP, GIF · compressed to 2MB · PDF max
                              2MB
                            </span>
                            <FieldHelpButton
                              title="COF document upload"
                              description="Accepted formats: JPEG, PNG, WebP, GIF, PDF (Max 10MB). Image uploads will launch the 1:1 badge crop tool."
                            />
                          </div>
                        </div>
                      )}
                      {cofUploadError && (
                        <p className="mt-1.5 text-xs text-red-600">
                          {cofUploadError}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Insurance Badge */}
                <div className="border-y border-border py-4">
                  <h3 className="text-md font-medium text-foreground mb-3 flex items-center gap-2">
                    <VerifiedUserOutlinedIcon
                      sx={{ fontSize: 16 }}
                      className="text-muted-foreground"
                    />
                    Insurance Badge
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="insuranceNumber"
                        className={`${FORM_LABEL_CLASS} mb-1`}
                      >
                        Insurance Number
                      </label>
                      <InputControl
                        id="insuranceNumber"
                        type="text"
                        value={insuranceData.insuranceNumber || ''}
                        onChange={(e) =>
                          setInsuranceData((prev) => ({
                            ...prev,
                            insuranceNumber: toUpperCase(e.target.value),
                          }))
                        }
                        className="input"
                        placeholder="INS-123456"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="insuranceProvider"
                        className={`${FORM_LABEL_CLASS} mb-1`}
                      >
                        Insurance Provider
                      </label>
                      <SelectorMenu
                        menuRef={insuranceProviderMenu.menuRef}
                        isOpen={insuranceProviderMenu.isOpen}
                        selectedLabel={selectedInsuranceProviderLabel}
                        options={insuranceProviderOptions}
                        onToggle={insuranceProviderMenu.toggleMenu}
                        onSelect={(value) => {
                          setInsuranceData((prev) => ({
                            ...prev,
                            insuranceProvider: value,
                          }));
                          insuranceProviderMenu.closeMenu();
                        }}
                        wrapperClassName="w-full"
                      />
                    </div>
                    <DateInputField
                      id="insuranceExpiryDate"
                      label="Insurance Expiry Date"
                      value={insuranceData.insuranceExpiryDate || ''}
                      onChange={(value) =>
                        setInsuranceData((prev) => ({
                          ...prev,
                          insuranceExpiryDate: value,
                        }))
                      }
                      inputClassName="input"
                      min={new Date().toISOString().split('T')[0]}
                    />
                    <div>
                      <label
                        htmlFor="insuranceFile"
                        className={`${FORM_LABEL_CLASS} mb-1`}
                      >
                        Insurance File (Image or PDF)
                      </label>
                      <InputControl
                        ref={insuranceInputRef}
                        id="insuranceFile"
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={(e) =>
                          void handleDocumentFilePick(
                            e.target.files?.[0],
                            'insurance',
                            insuranceInputRef,
                          )
                        }
                        className="hidden"
                      />
                      {insuranceFile ? (
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-y border-border py-3">
                          <div className="flex items-center gap-2">
                            {insurancePreviewUrl ? (
                              <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-border bg-slate-900 shrink-0">
                                <img
                                  src={insurancePreviewUrl}
                                  alt="Insurance badge preview"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-muted text-foreground flex items-center justify-center font-medium text-xs shrink-0">
                                PDF
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-xs font-medium text-foreground truncate max-w-[160px] sm:max-w-[220px]">
                                  {insuranceFile.name}
                                </p>
                                <StatusPill tone="success">
                                  {insurancePreviewUrl
                                    ? 'Cropped Badge (1:1)'
                                    : 'PDF Attached'}
                                </StatusPill>
                              </div>
                              <p className="text-[11px] text-muted-foreground mt-0.5">
                                {formatDocumentBytes(insuranceFile.size)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 self-end sm:self-center">
                            {insuranceFile.type.startsWith('image/') ||
                            insuranceSource ||
                            insurancePreviewUrl ? (
                              <button
                                type="button"
                                onClick={() => void handleReCrop('insurance')}
                                className="btn-secondary text-xs flex items-center gap-2 py-1 px-2.5"
                                title="Adjust crop and rotation"
                              >
                                <CropOutlinedIcon
                                  sx={{ fontSize: 16 }}
                                  className="text-muted-foreground"
                                />
                                <span>Crop</span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => insuranceInputRef.current?.click()}
                              className="btn-secondary text-xs flex items-center gap-2 py-1 px-2.5"
                              title="Replace file"
                            >
                              <FileUploadOutlinedIcon
                                sx={{ fontSize: 16 }}
                                className="text-muted-foreground"
                              />
                              <span>Replace</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleClearDocument('insurance')}
                              className="admin-icon-button text-red-600 hover:text-red-700 hover:bg-red-50 p-1.5"
                              title="Remove document"
                              aria-label="Remove insurance file"
                            >
                              <EcorideDeleteIcon sx={{ fontSize: 16 }} />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <button
                            type="button"
                            onClick={() => insuranceInputRef.current?.click()}
                            className="btn-secondary inline-flex items-center gap-2"
                          >
                            <FileUploadOutlinedIcon
                              sx={{ fontSize: 16 }}
                              className="text-muted-foreground"
                            />
                            <span>Upload Insurance Badge</span>
                          </button>
                          <div className="flex items-center gap-2">
                            <span className={TIP_CLASS}>
                              JPEG, PNG, WebP, GIF · compressed to 2MB · PDF max
                              2MB
                            </span>
                            <FieldHelpButton
                              title="Insurance badge upload"
                              description="Accepted formats: JPEG, PNG, WebP, GIF, PDF (Max 10MB). Image uploads will launch the 1:1 badge crop tool."
                            />
                          </div>
                        </div>
                      )}
                      {insuranceUploadError && (
                        <p className="mt-1.5 text-xs text-red-600">
                          {insuranceUploadError}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <InlineNotice tone="warning">
                  <strong>Note:</strong> Documents added during registration
                  will require admin approval before the driver can go online.
                  Drivers must have valid COF and Insurance documents to accept
                  rides.
                </InlineNotice>
              </div>
            )}

            {!includeComplianceDocs && (
              <p className="text-xs text-muted-foreground">
                *Compliance documents can be added later. Drivers cannot go
                online until documents are uploaded and approved.
              </p>
            )}
          </div>
        )}

        {/* Welcome Notification Channels */}
        <div className={`space-y-4 ${CARD_CLASS}`}>
          <div>
            <h2 className="text-base font-medium text-foreground">
              Send Notification to Driver via
            </h2>
            <p className="text-xs text-muted-foreground">
              Notify the driver with registration confirmation and instructions
              to log into the Ecoride Driver app.
            </p>
          </div>

          <div className="space-y-3 border-y border-border py-3.5">
            <div className="flex flex-wrap items-center gap-12">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-foreground select-none">
                <InputControl
                  type="checkbox"
                  checked={notifyViaPhone}
                  onChange={(e) => setNotifyViaPhone(e.target.checked)}
                  className="rounded border-gray-300 text-primary-600 focus:ring-primary-500 h-4 w-4"
                />
                <div className="flex items-center gap-2">
                  {/* <EcoridePhoneIcon sx={{ fontSize: 16 }} className="text-muted-foreground" /> */}
                  <span>Phone (SMS)</span>
                </div>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-foreground select-none">
                <InputControl
                  type="checkbox"
                  checked={notifyViaEmail}
                  onChange={(e) => setNotifyViaEmail(e.target.checked)}
                  className="rounded border-gray-300 text-primary-600 focus:ring-primary-500 h-4 w-4"
                />
                <div className="flex items-center gap-2">
                  {/* <EcorideEmailOutlinedIcon sx={{ fontSize: 16 }} className="text-muted-foreground" /> */}
                  <span>Email</span>
                </div>
              </label>
            </div>

            {!notifyViaPhone && !notifyViaEmail && (
              <p className="text-xs text-red-600 font-medium pt-1">
                At least one notification method (Phone or Email) must be
                selected.
              </p>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 max-sm:[&>button]:flex-1">
          <button
            type="button"
            onClick={() => navigate('/drivers')}
            className="btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="btn-primary flex items-center gap-2"
          >
            {mutation.isPending ? (
              <>
                <CircularProgress
                  size={16}
                  color="inherit"
                />
                Registering...
              </>
            ) : (
              'Finalise Registration'
            )}
          </button>
        </div>
      </form>
    </div>
  );

  return (
    <>
      {activeCropTarget ? (
        <DriverDocumentCropDialog
          source={activeCropTarget.source}
          presetKey={activeCropTarget.field}
          onCancel={() => setActiveCropTarget(null)}
          onConfirm={handleCropConfirm}
          onUseOriginal={handleCropUseOriginal}
        />
      ) : null}

      {!isModal ? (
        content
      ) : (
        <AdminSidePanel
          labelledBy={panelTitleId + '-1'}
          onClose={handleClose}
          closeDisabled={mutation.isPending}
          size="xl"
        >
          <h2
            id={panelTitleId + '-1'}
            className="sr-only"
          >
            Register driver
          </h2>
          <div
            className="w-full overflow-y-auto bg-card p-4 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            {content}
          </div>
        </AdminSidePanel>
      )}
    </>
  );
}
