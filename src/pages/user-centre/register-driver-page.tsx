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
  InputControl,
  TextAreaControl,
} from '../../components/form-controls';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  registerDriver,
  refreshVehicleCatalogAssets,
  uploadDriverLicense,
  getInsuranceCompanies,
  uploadVehicleComplianceDocument,
  uploadAdminProfilePicture,
  sendDriverAppUpdateSms,
} from '../../api';
import {
  DateInputField,
  PageHeader,
} from '../../components';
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
import { getPasswordStrengthUI } from '../../utils/password-strength';
import {
  toTitleCase,
  toUpperCase,
  toLowerCase,
} from '../../utils/input-formatters';
import {
  prepareDriverDocumentImageSource,
  formatDocumentBytes,
  type DocumentImageSource,
  type ProcessedDocumentImage,
  type DriverDocumentCropPresetKey,
} from '../../utils/driver-document-image';

const DRIVER_REGISTRATION_DRAFT_KEY =
  'ecoride_draft_driver_registration';
const DRIVER_REGISTRATION_DRAFT_VERSION = 1;
const CARD_CLASS =
  '-mx-5 border-t border-border px-5 pt-4 pb-5';
const TIP_CLASS = 'mt-1 text-[11px] text-muted-foreground';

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
}

function createEmptyDriverFormData(): RegisterDriverRequest {
  return {
    email: '',
    phone: '',
    password: '',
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
  const { formData, selectedMake, cofData, insuranceData } =
    draft;
  return Boolean(
    formData.firstName?.trim() ||
    formData.lastName?.trim() ||
    formData.email?.trim() ||
    formData.phone?.trim() ||
    formData.nationalId?.trim() ||
    formData.licenseNumber?.trim() ||
    formData.licenseExpiry?.trim() ||
    formData.password?.trim() ||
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

function readDriverRegistrationDraft(): DriverRegistrationDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(
      DRIVER_REGISTRATION_DRAFT_KEY,
    );
    if (!raw) return null;
    const parsed = JSON.parse(
      raw,
    ) as Partial<DriverRegistrationDraft>;
    if (!parsed.formData) return null;
    const emptyForm = createEmptyDriverFormData();
    const defaultVehicle = emptyForm.vehicle!;
    const draftVehicle = parsed.formData.vehicle;
    return {
      version: DRIVER_REGISTRATION_DRAFT_VERSION,
      formData: {
        ...emptyForm,
        ...parsed.formData,
        vehicle: draftVehicle
          ? {
              make:
                draftVehicle.make ?? defaultVehicle.make,
              model:
                draftVehicle.model ?? defaultVehicle.model,
              year:
                draftVehicle.year ?? defaultVehicle.year,
              color:
                draftVehicle.color ?? defaultVehicle.color,
              licensePlate:
                draftVehicle.licensePlate ??
                defaultVehicle.licensePlate,
              licensePlateColor:
                draftVehicle.licensePlateColor ??
                defaultVehicle.licensePlateColor,
              vehicleType:
                draftVehicle.vehicleType ??
                defaultVehicle.vehicleType,
              capacity:
                draftVehicle.capacity ??
                defaultVehicle.capacity,
            }
          : defaultVehicle,
      },
      selectedMake:
        parsed.selectedMake ??
        parsed.formData.vehicle?.make ??
        '',
      includeVehicle: Boolean(
        parsed.includeVehicle ?? true,
      ),
      includeComplianceDocs: Boolean(
        parsed.includeComplianceDocs ?? false,
      ),
      cofData: parsed.cofData ?? {
        documentType: 'cof',
        cofNumber: '',
        cofExpiryDate: '',
        cofPictureUrl: '',
      },
      insuranceData: parsed.insuranceData ?? {
        documentType: 'insurance',
        insuranceNumber: '',
        insuranceProvider: '',
        insuranceExpiryDate: '',
        insurancePictureUrl: '',
      },
      notifyViaPhone: parsed.notifyViaPhone !== false,
      notifyViaEmail: parsed.notifyViaEmail !== false,
      savedAt:
        typeof parsed.savedAt === 'string'
          ? parsed.savedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writeDriverRegistrationDraft(
  draft: Omit<
    DriverRegistrationDraft,
    'version' | 'savedAt'
  >,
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
    window.localStorage.removeItem(
      DRIVER_REGISTRATION_DRAFT_KEY,
    );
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
    onError: (error: Error) => {
      void dialog.alert(error.message);
    },
  });

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isModal = searchParams.get('modal') === '1';
  const registrationType = (
    searchParams.get('type') ?? 'individual'
  ).toLowerCase();
  const initialDraft = useMemo(
    () => readDriverRegistrationDraft(),
    [],
  );
  const [draftStatus, setDraftStatus] = useState(
    initialDraft ? 'Draft restored' : '',
  );
  const [error, setError] = useState('');
  const [includeVehicle, setIncludeVehicle] = useState(
    () => initialDraft?.includeVehicle ?? true,
  );
  const [selectedMake, setSelectedMake] = useState(
    () => initialDraft?.selectedMake ?? '',
  );
  const [showPassword, setShowPassword] = useState(false);

  // Profile picture state
  const [profilePictureFile, setProfilePictureFile] =
    useState<File | null>(null);
  const [
    profilePicturePreviewUrl,
    setProfilePicturePreviewUrl,
  ] = useState<string | null>(null);
  const [profilePictureSource, setProfilePictureSource] =
    useState<DocumentImageSource | null>(null);
  const [
    profilePictureUploadError,
    setProfilePictureUploadError,
  ] = useState<string>('');
  const profilePictureInputRef =
    useRef<HTMLInputElement>(null);

  // Notification channels state
  const [notifyViaPhone, setNotifyViaPhone] =
    useState<boolean>(
      () => initialDraft?.notifyViaPhone ?? true,
    );
  const [notifyViaEmail, setNotifyViaEmail] =
    useState<boolean>(
      () => initialDraft?.notifyViaEmail ?? true,
    );

  // License document state
  const [licenseFile, setLicenseFile] =
    useState<File | null>(null);
  const [licensePreviewUrl, setLicensePreviewUrl] =
    useState<string | null>(null);
  const [licenseSource, setLicenseSource] =
    useState<DocumentImageSource | null>(null);
  const [licenseUploadError, setLicenseUploadError] =
    useState('');
  const licenseInputRef = useRef<HTMLInputElement>(null);

  // Compliance documents state
  const [includeComplianceDocs, setIncludeComplianceDocs] =
    useState(
      () => initialDraft?.includeComplianceDocs ?? false,
    );
  const [cofData, setCofData] =
    useState<VehicleDocumentRequest>(
      () =>
        initialDraft?.cofData ?? {
          documentType: 'cof',
          cofNumber: '',
          cofExpiryDate: '',
          cofPictureUrl: '',
        },
    );
  const [insuranceData, setInsuranceData] =
    useState<VehicleDocumentRequest>(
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
  const [cofPreviewUrl, setCofPreviewUrl] = useState<
    string | null
  >(null);
  const [cofSource, setCofSource] =
    useState<DocumentImageSource | null>(null);
  const [insuranceFile, setInsuranceFile] =
    useState<File | null>(null);
  const [insurancePreviewUrl, setInsurancePreviewUrl] =
    useState<string | null>(null);
  const [insuranceSource, setInsuranceSource] =
    useState<DocumentImageSource | null>(null);
  const [cofUploadError, setCofUploadError] = useState('');
  const [insuranceUploadError, setInsuranceUploadError] =
    useState('');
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
  const { data: insuranceCompanies = [] } = useQuery<
    InsuranceCompany[]
  >({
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
  const carMakes = useMemo(
    () => getCarMakes(catalogue.data),
    [catalogue.data],
  );

  // Get models for selected make
  const carModels = useMemo(() => {
    if (!selectedMake) return [];
    return getModelsForMake(selectedMake, catalogue.data);
  }, [selectedMake, catalogue.data]);

  const [formData, setFormData] =
    useState<RegisterDriverRequest>(
      () =>
        initialDraft?.formData ??
        createEmptyDriverFormData(),
    );

  const makeOptions = carMakes.map((make) => ({
    value: make.id,
    label: make.name,
  }));
  const modelOptions = carModels.map((model) => ({
    value: model.displayName,
    label: model.displayName,
  }));
  const vehicleColorOptions = VEHICLE_COLORS.map(
    (color) => ({
      value: color,
      label: color,
    }),
  );
  const insuranceProviderOptions = insuranceCompanies.map(
    (company) => ({
      value: company.code,
      label: company.displayName,
    }),
  );
  const selectedMakeLabel =
    makeOptions.find(
      (option) => option.value === selectedMake,
    )?.label ?? 'Select Make';
  const selectedModelLabel =
    modelOptions.find(
      (option) =>
        option.value === (formData.vehicle?.model || ''),
    )?.label ??
    (selectedMake ? 'Select Model' : 'Select Make first');
  const selectedColorLabel =
    vehicleColorOptions.find(
      (option) =>
        option.value === (formData.vehicle?.color || ''),
    )?.label ?? 'Select Color';
  const selectedLicensePlateColorLabel =
    LICENSE_PLATE_COLOR_OPTIONS.find(
      (option) =>
        option.value ===
        (formData.vehicle?.licensePlateColor ||
          'blackyellow'),
    )?.label ?? 'Black / Yellow';
  const selectedVehicleTypeLabel =
    VEHICLE_TYPE_OPTIONS.find(
      (option) =>
        option.value ===
        (formData.vehicle?.vehicleType || 'sedan'),
    )?.label ?? 'Sedan';
  const selectedCapacityLabel =
    PASSENGER_CAPACITY_OPTIONS.find(
      (option) =>
        option.value ===
        String(formData.vehicle?.capacity || 4),
    )?.label ??
    `${formData.vehicle?.capacity ?? 4} passengers`;
  const selectedInsuranceProviderLabel =
    insuranceProviderOptions.find(
      (option) =>
        option.value ===
        (insuranceData.insuranceProvider || ''),
    )?.label ?? 'Select Provider';

  // Password strength UI
  const passwordStrength = useMemo(
    () => getPasswordStrengthUI(formData.password),
    [formData.password],
  );

  const mutation = useMutation({
    mutationFn: async (data: RegisterDriverRequest) => {
      const driver = await registerDriver(data);

      // Upload profile picture if provided (nullable)
      if (profilePictureFile) {
        try {
          const targetUserId = driver.userId || driver.id;
          await uploadAdminProfilePicture(
            targetUserId,
            profilePictureFile,
          );
        } catch (err) {
          console.error(
            'Profile picture upload failed:',
            err,
          );
          // Non-blocking
        }
      }

      // Upload license file if provided
      if (licenseFile) {
        try {
          await uploadDriverLicense(driver.id, licenseFile);
        } catch (err) {
          console.error('License upload failed:', err);
          // Non-blocking - driver is already registered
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
          const uploadFailures: string[] = [];

          if (
            cofFile &&
            cofData.cofNumber &&
            cofData.cofExpiryDate
          ) {
            try {
              await uploadVehicleComplianceDocument(
                vehicleId,
                {
                  documentType: 'cof',
                  file: cofFile,
                  cofNumber: cofData.cofNumber,
                  cofExpiryDate: cofData.cofExpiryDate,
                },
              );
            } catch (err) {
              console.error('COF upload failed:', err);
              uploadFailures.push('COF upload failed');
            }
          }

          if (
            insuranceFile &&
            insuranceData.insuranceNumber &&
            insuranceData.insuranceProvider &&
            insuranceData.insuranceExpiryDate
          ) {
            try {
              await uploadVehicleComplianceDocument(
                vehicleId,
                {
                  documentType: 'insurance',
                  file: insuranceFile,
                  insuranceNumber:
                    insuranceData.insuranceNumber,
                  insuranceProvider:
                    insuranceData.insuranceProvider,
                  insuranceExpiryDate:
                    insuranceData.insuranceExpiryDate,
                },
              );
            } catch (err) {
              console.error(
                'Insurance upload failed:',
                err,
              );
              uploadFailures.push(
                'Insurance upload failed',
              );
            }
          }

          if (uploadFailures.length > 0) {
            // Non-blocking, but visible to the admin
            await dialog.alert(
              `Driver registered, but some compliance uploads failed. You can retry from the driver details page.\n\n- ${uploadFailures.join(
                '\n- ',
              )}`,
            );
          }
        }
      }

      // Send welcome notification to driver if selected
      if (notifyViaPhone) {
        try {
          await sendDriverAppUpdateSms({
            driverIds: [driver.id],
            messageText: `Welcome to Ecoride! Your driver account is active. Download the Ecoride Driver app at https://ecoridemw.com/driver-download and log in with your phone number to get started.`,
          });
        } catch (notifyErr) {
          console.warn(
            'Driver welcome notification dispatch failed:',
            notifyErr,
          );
        }
      }

      return driver;
    },
    onSuccess: (driver) => {
      removeDriverRegistrationDraft();
      navigate(`/drivers/${driver.id}`);
    },
    onError: (err: Error) => {
      setError(err.message || 'Failed to register driver');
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
  ]);

  const persistDraftNow = () => {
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

    const saved = writeDriverRegistrationDraft(draft);
    setDraftStatus(
      saved ? 'Draft saved' : 'Draft could not be saved',
    );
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
    setDraftStatus('Draft cleared');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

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
        cofData.cofNumber ||
        cofData.cofExpiryDate ||
        cofFile,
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
          setError(
            'Please select an Insurance file to upload.',
          );
          return;
        }
        if (insuranceUploadError) {
          setError(insuranceUploadError);
          return;
        }
      }
    }

    // Build vehicle with compliance documents if included
    let vehicleWithDocs: VehicleRequest | undefined =
      undefined;
    if (includeVehicle && formData.vehicle) {
      vehicleWithDocs = {
        ...formData.vehicle,
      };
    }

    const data: RegisterDriverRequest = {
      ...formData,
      vehicle: vehicleWithDocs,
    };

    mutation.mutate(data);
  };

  useEffect(() => {
    return () => {
      if (licenseSource?.objectUrl)
        URL.revokeObjectURL(licenseSource.objectUrl);
      if (cofSource?.objectUrl)
        URL.revokeObjectURL(cofSource.objectUrl);
      if (insuranceSource?.objectUrl)
        URL.revokeObjectURL(insuranceSource.objectUrl);
      if (profilePictureSource?.objectUrl)
        URL.revokeObjectURL(profilePictureSource.objectUrl);
    };
  }, [
    licenseSource,
    cofSource,
    insuranceSource,
    profilePictureSource,
  ]);

  const handleDocumentFilePick = async (
    file: File | undefined,
    field: DriverDocumentCropPresetKey,
    inputRef: React.RefObject<HTMLInputElement>,
  ) => {
    if (!file) return;

    if (field === 'license') setLicenseUploadError('');
    if (field === 'cof') setCofUploadError('');
    if (field === 'insurance') setInsuranceUploadError('');
    if (field === 'profilePicture')
      setProfilePictureUploadError('');

    // 10MB limit (matches backend limit)
    if (file.size > 10 * 1024 * 1024) {
      const errorMsg = 'File size must be less than 10MB';
      if (field === 'license')
        setLicenseUploadError(errorMsg);
      if (field === 'cof') setCofUploadError(errorMsg);
      if (field === 'insurance')
        setInsuranceUploadError(errorMsg);
      if (field === 'profilePicture')
        setProfilePictureUploadError(errorMsg);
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
      const source =
        await prepareDriverDocumentImageSource(file);
      if (field === 'license') setLicenseSource(source);
      if (field === 'cof') setCofSource(source);
      if (field === 'insurance') setInsuranceSource(source);
      if (field === 'profilePicture')
        setProfilePictureSource(source);

      setActiveCropTarget({ field, source });
    } catch (err) {
      const errorMsg =
        err instanceof Error
          ? err.message
          : 'Invalid image file';
      if (field === 'license')
        setLicenseUploadError(errorMsg);
      if (field === 'cof') setCofUploadError(errorMsg);
      if (field === 'insurance')
        setInsuranceUploadError(errorMsg);
      if (field === 'profilePicture')
        setProfilePictureUploadError(errorMsg);
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleCropConfirm = (
    processed: ProcessedDocumentImage,
  ) => {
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

  const handleReCrop = async (
    field: DriverDocumentCropPresetKey,
  ) => {
    let source: DocumentImageSource | null = null;
    if (field === 'license') source = licenseSource;
    else if (field === 'cof') source = cofSource;
    else if (field === 'insurance')
      source = insuranceSource;
    else if (field === 'profilePicture')
      source = profilePictureSource;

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

    if (
      currentFile &&
      currentFile.type.startsWith('image/')
    ) {
      try {
        const newSource =
          await prepareDriverDocumentImageSource(
            currentFile,
          );
        if (field === 'license')
          setLicenseSource(newSource);
        if (field === 'cof') setCofSource(newSource);
        if (field === 'insurance')
          setInsuranceSource(newSource);
        if (field === 'profilePicture')
          setProfilePictureSource(newSource);
        setActiveCropTarget({ field, source: newSource });
      } catch {
        if (field === 'license' && licenseInputRef.current)
          licenseInputRef.current.click();
        if (field === 'cof' && cofInputRef.current)
          cofInputRef.current.click();
        if (
          field === 'insurance' &&
          insuranceInputRef.current
        )
          insuranceInputRef.current.click();
        if (
          field === 'profilePicture' &&
          profilePictureInputRef.current
        )
          profilePictureInputRef.current.click();
      }
    }
  };

  const handleClearDocument = (
    field: DriverDocumentCropPresetKey,
  ) => {
    if (field === 'license') {
      setLicenseFile(null);
      setLicensePreviewUrl(null);
      setLicenseSource(null);
      setLicenseUploadError('');
      if (licenseInputRef.current)
        licenseInputRef.current.value = '';
    } else if (field === 'cof') {
      setCofFile(null);
      setCofPreviewUrl(null);
      setCofSource(null);
      setCofUploadError('');
      if (cofInputRef.current)
        cofInputRef.current.value = '';
    } else if (field === 'insurance') {
      setInsuranceFile(null);
      setInsurancePreviewUrl(null);
      setInsuranceSource(null);
      setInsuranceUploadError('');
      if (insuranceInputRef.current)
        insuranceInputRef.current.value = '';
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
  };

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
  };

  // Handle make selection
  const handleMakeChange = (makeValue: string) => {
    setSelectedMake(makeValue);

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
    setFormData((prev) => {
      const nextVehicle: VehicleRequest = {
        ...(prev.vehicle ?? ({} as VehicleRequest)),
        model: modelValue,
      };

      if (selectedMake && modelValue) {
        const spec = findModelSpec(
          selectedMake,
          modelValue,
          catalogue.data,
        );
        if (spec) {
          const allowedVehicleTypes: Array<
            VehicleRequest['vehicleType']
          > = [
            'compact',
            'hatchback',
            'sedan',
            'suv',
            'van',
            'truck',
            'luxury',
            'other',
          ];
          const normalizedVehicleType = String(
            spec.vehicleType,
          ).toLowerCase();
          nextVehicle.vehicleType =
            allowedVehicleTypes.includes(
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

  const content = (
    <div className="">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        {/* Header */}
        <div>
          <PageHeader
            title="Register New Driver"
            subtitle={`Type: ${registrationType.toUpperCase()}`}
          />
        </div>
        <div className="flex items-center gap-2">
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
            onClick={persistDraftNow}
            className="btn-secondary text-xs py-1.5 px-3"
            title="Save current progress as draft"
          >
            Save Draft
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
              onClick={handleClose}
              className="btn-secondary text-xs py-1.5 px-3"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-xs text-red-600">{error}</p>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-0"
      >
        {/* Personal Information */}
        <div className={`space-y-4 ${CARD_CLASS}`}>
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Personal Information
            </h2>
            <p className="text-xs text-muted-foreground">
              Provide personal details and optional profile
              photo for the driver.
            </p>
          </div>

          {/* Profile Picture Upload & Crop */}
          <div className="">
            <label className="block text-xs font-medium text-foreground mb-1">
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
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 rounded-xl border border-border bg-card">
                <div className="flex items-center gap-3">
                  {profilePicturePreviewUrl ? (
                    <div className="relative w-14 h-14 rounded-full overflow-hidden border-2 border-primary/20 bg-slate-900 shrink-0">
                      <img
                        src={profilePicturePreviewUrl}
                        alt="Profile avatar preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-semibold text-xs shrink-0">
                      IMG
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-semibold text-foreground truncate max-w-[160px] sm:max-w-[220px]">
                        {profilePictureFile.name}
                      </p>
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-green-100 text-green-800">
                        {profilePicturePreviewUrl
                          ? 'Cropped Photo (1:1)'
                          : 'Image Attached'}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {formatDocumentBytes(
                        profilePictureFile.size,
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() =>
                      void handleReCrop('profilePicture')
                    }
                    className="btn-secondary text-xs flex items-center gap-3 py-1 px-2.5"
                    title="Adjust crop and zoom"
                  >
                    <svg
                      className="w-3.5 h-3.5 text-muted-foreground"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                      />
                    </svg>
                    <span>Crop</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      profilePictureInputRef.current?.click()
                    }
                    className="btn-secondary text-xs flex items-center gap-3 py-1 px-2.5"
                    title="Replace image"
                  >
                    <svg
                      className="w-3.5 h-3.5 text-muted-foreground"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                      />
                    </svg>
                    <span>Replace</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleClearDocument('profilePicture')
                    }
                    className="admin-icon-button text-red-600 hover:text-red-700 hover:bg-red-50 p-1.5"
                    title="Remove profile picture"
                    aria-label="Remove profile picture"
                  >
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-full border border-dashed border-gray-300 flex items-center justify-center text-muted-foreground bg-white shrink-0">
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                    />
                  </svg>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      profilePictureInputRef.current?.click()
                    }
                    className="btn-secondary inline-flex items-center gap-2 text-xs py-1.5 px-3"
                  >
                    <svg
                      className="w-3.5 h-3.5 text-muted-foreground"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                      />
                    </svg>
                    <span>Upload Profile Picture</span>
                  </button>
                  <div className="flex items-center gap-2">
                    <span className={TIP_CLASS}>
                      JPEG, PNG, WebP · max 10MB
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

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2">
            <div>
              <label className="block text-xs font-medium text-foreground mb-1">
                First Name *
              </label>
              <InputControl
                helpTitle="First Name"
                helpText="Auto-formatted to Title Case"
                type="text"
                required
                value={formData.firstName}
                onChange={(e) =>
                  updateField(
                    'firstName',
                    toTitleCase(e.target.value),
                  )
                }
                className="input"
                placeholder="John"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-foreground mb-1">
                Last Name *
              </label>
              <InputControl
                helpTitle="Last Name"
                helpText="Auto-formatted to Title Case"
                type="text"
                required
                value={formData.lastName}
                onChange={(e) =>
                  updateField(
                    'lastName',
                    toTitleCase(e.target.value),
                  )
                }
                className="input"
                placeholder="Doe"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-foreground mb-1">
                Email Address *
              </label>
              <InputControl
                helpTitle="Email Address"
                helpText="Auto-formatted to lowercase"
                type="email"
                required
                value={formData.email}
                onChange={(e) =>
                  updateField(
                    'email',
                    toLowerCase(e.target.value),
                  )
                }
                className="input"
                placeholder="driver@example.com"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-foreground mb-1">
                Phone Number
              </label>
              <PhoneInputControl
                aria-label="Phone number"
                value={formData.phone || ''}
                onChange={(phone) =>
                  updateField('phone', phone)
                }
                className="input"
                placeholder="+265912345678"
              />
              <p className={TIP_CLASS}>
                Choose a country, then enter the phone
                number
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-foreground mb-1">
                National ID / Passport Number *
              </label>
              <InputControl
                helpTitle="National ID / Passport Number"
                helpText="Auto-formatted to UPPERCASE"
                type="text"
                required
                value={formData.nationalId}
                onChange={(e) =>
                  updateField(
                    'nationalId',
                    toUpperCase(e.target.value),
                  )
                }
                className="input"
                placeholder="e.g., AB123456"
              />
            </div>
            <div className="">
              <label className="block text-xs font-medium text-foreground mb-1">
                Password *
              </label>
              <div className="relative">
                <InputControl
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={formData.password}
                  onChange={(e) =>
                    updateField('password', e.target.value)
                  }
                  className="input pr-10"
                  placeholder="Min 8 characters"
                  minLength={8}
                />
                <button
                  type="button"
                  onClick={() =>
                    setShowPassword(!showPassword)
                  }
                  aria-label={
                    showPassword
                      ? 'Hide password'
                      : 'Show password'
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-muted-foreground"
                >
                  {showPassword ? (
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
                        d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                      />
                    </svg>
                  ) : (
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
                        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                      />
                    </svg>
                  )}
                </button>
              </div>
              {/* Password strength indicator */}
              {formData.password && (
                <div className="mt-2">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 flex gap-1">
                      <div
                        className={`h-2 flex-1 rounded-full ${
                          passwordStrength.score >= 1
                            ? 'bg-red-500'
                            : 'bg-gray-200'
                        }`}
                      />
                      <div
                        className={`h-2 flex-1 rounded-full ${
                          passwordStrength.score >= 2
                            ? 'bg-amber-500'
                            : 'bg-gray-200'
                        }`}
                      />
                      <div
                        className={`h-2 flex-1 rounded-full ${
                          passwordStrength.score >= 3
                            ? 'bg-green-500'
                            : 'bg-gray-200'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-xs font-medium ${
                        passwordStrength.score >= 3
                          ? 'text-green-600'
                          : passwordStrength.score === 2
                            ? 'text-amber-600'
                            : passwordStrength.score === 1
                              ? 'text-red-600'
                              : 'text-muted-foreground'
                      }`}
                    >
                      {passwordStrength.label}
                    </span>
                  </div>
                </div>
              )}
              <p className={TIP_CLASS}>
                The driver will use this password to log in.
                A welcome email with credentials will be
                sent automatically.
              </p>
            </div>
            <div className="md:col-span-2">
              <label className="flex items-center gap-3 p-3 rounded-lg border border-border bg-gray-50">
                <InputControl
                  type="checkbox"
                  checked={Boolean(
                    formData.isCorporateDriver,
                  )}
                  onChange={(e) =>
                    updateField(
                      'isCorporateDriver',
                      e.target.checked,
                    )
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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* License Information */}
          <div
            className={`space-y-4 ${CARD_CLASS} border-r border-borde`}
          >
            <h2 className="text-base font-semibold text-foreground mb-3">
              License Information
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Driver License Number *
                </label>
                <InputControl
                  helpTitle="License Number"
                  helpText="Auto-formatted to UPPERCASE"
                  type="text"
                  required
                  value={formData.licenseNumber}
                  onChange={(e) =>
                    updateField(
                      'licenseNumber',
                      toUpperCase(e.target.value),
                    )
                  }
                  className="input"
                  placeholder="DL1234567890"
                />
              </div>
              <DateInputField
                id="licenseExpiry"
                label="License Expiry Date *"
                required
                value={formData.licenseExpiry}
                onChange={(value) =>
                  updateField('licenseExpiry', value)
                }
                inputClassName="input"
                min={new Date().toISOString().split('T')[0]}
              />
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-foreground mb-1">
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
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 rounded-xl border border-border bg-gray-50">
                    <div className="flex items-center gap-3">
                      {licensePreviewUrl ? (
                        <div className="relative w-20 aspect-[16/10] rounded-md overflow-hidden border border-border bg-slate-900 shrink-0">
                          <img
                            src={licensePreviewUrl}
                            alt="License scan preview"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-semibold text-xs shrink-0">
                          PDF
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-semibold text-foreground truncate max-w-[200px] sm:max-w-[280px]">
                            {licenseFile.name}
                          </p>
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-green-100 text-green-800">
                            {licensePreviewUrl
                              ? 'Cropped (16:10)'
                              : 'PDF Attached'}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {formatDocumentBytes(
                            licenseFile.size,
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-end sm:self-center">
                      {licenseFile.type.startsWith(
                        'image/',
                      ) ||
                      licenseSource ||
                      licensePreviewUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            void handleReCrop('license')
                          }
                          className="btn-secondary text-xs flex items-center gap-3 py-1 px-2.5"
                          title="Adjust crop and rotation"
                        >
                          <svg
                            className="w-3.5 h-3.5 text-muted-foreground"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                            />
                          </svg>
                          <span>Crop</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() =>
                          licenseInputRef.current?.click()
                        }
                        className="btn-secondary text-xs flex items-center gap-3 py-1 px-2.5"
                        title="Replace file"
                      >
                        <svg
                          className="w-3.5 h-3.5 text-muted-foreground"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                          />
                        </svg>
                        <span>Replace</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleClearDocument('license')
                        }
                        className="admin-icon-button text-red-600 hover:text-red-700 hover:bg-red-50 p-1.5"
                        title="Remove document"
                        aria-label="Remove license file"
                      >
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                          />
                        </svg>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="licenseFileInput"
                      className="btn-secondary cursor-pointer inline-flex items-center gap-2"
                    >
                      <svg
                        className="w-4 h-4 text-muted-foreground"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                        />
                      </svg>
                      <span>Upload License Scan</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <span className={TIP_CLASS}>
                        JPEG, PNG, WebP, GIF, PDF · max 10MB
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
              <h2 className="text-base font-semibold text-foreground">
                Registration Fee
              </h2>
              <label className="flex items-center gap-2 cursor-pointer">
                <InputControl
                  type="checkbox"
                  checked={!!formData.registrationFeePaid}
                  onChange={(e) => {
                    const paid = e.target.checked;
                    updateField(
                      'registrationFeePaid',
                      paid,
                    );
                    if (!paid) {
                      updateField(
                        'registrationFeeAmountMwk',
                        undefined,
                      );
                    }
                  }}
                  className="w-4 h-4 text-primary-600 rounded focus:ring-primary-500"
                />
                <span className="text-xs text-muted-foreground">
                  Fee captured (MWK)
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center gap-3">
                  <div className="flex-1 flex-col items-center gap-3">
                    <label className="block text-xs font-medium text-foreground mb-1">
                      Amount (MWK)
                    </label>
                    <InputControl
                      type="number"
                      value={
                        formData.registrationFeeAmountMwk ??
                        ''
                      }
                      onChange={(e) => {
                        const raw = e.target.value;
                        updateField(
                          'registrationFeeAmountMwk',
                          raw === ''
                            ? undefined
                            : Number(raw),
                        );
                      }}
                      className="input"
                      min={0}
                      step={0.01}
                      disabled={
                        !formData.registrationFeePaid
                      }
                      placeholder="e.g., 5000"
                    />
                  </div>
                  {/* <div className="flex-1 md:col-span-2">
                    <label className="flex items-center gap-3 p-3 rounded-lg border border-border bg-gray-50">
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
                  If not captured, the driver remains
                  pending.
                </p>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-foreground mb-1">
                  Notes (optional)
                </label>
                <TextAreaControl
                  value={
                    formData.registrationFeeNotes ?? ''
                  }
                  onChange={(e) =>
                    updateField(
                      'registrationFeeNotes',
                      e.target.value,
                    )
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
            <h2 className="text-base font-semibold text-foreground">
              Vehicle Information
            </h2>
            <label className="flex items-center gap-2 cursor-pointer">
              <InputControl
                type="checkbox"
                checked={includeVehicle}
                onChange={(e) =>
                  setIncludeVehicle(e.target.checked)
                }
                className="w-4 h-4 text-primary-600 rounded focus:ring-primary-500"
              />
              <span className="text-xs text-muted-foreground">
                Add vehicle now
              </span>
            </label>
          </div>

          {includeVehicle && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {/* Make Dropdown */}
              <div>
                <label
                  htmlFor="vehicleMake"
                  className="block text-xs font-medium text-foreground mb-1"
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
              </div>

              {/* Model Dropdown */}
              <div>
                <label
                  htmlFor="vehicleModel"
                  className="block text-xs font-medium text-foreground mb-1"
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
                  disabled={
                    !catalogue.data || !selectedMake
                  }
                />
                {!selectedMake && (
                  <p className={TIP_CLASS}>
                    Select a make first to see models
                  </p>
                )}
              </div>

              {/* Year */}
              <div>
                <label
                  htmlFor="vehicleYear"
                  className="block text-xs font-medium text-foreground mb-1"
                >
                  Year *
                </label>
                <InputControl
                  id="vehicleYear"
                  type="number"
                  required={includeVehicle}
                  value={formData.vehicle?.year || ''}
                  onChange={(e) =>
                    updateVehicleField(
                      'year',
                      parseInt(e.target.value),
                    )
                  }
                  className="input"
                  min={2000}
                  max={new Date().getFullYear() + 1}
                />
              </div>

              {/* Color Dropdown */}
              <div>
                <label
                  htmlFor="vehicleColor"
                  className="block text-xs font-medium text-foreground mb-1"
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
              </div>

              {/* License Plate */}
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  License Plate *
                </label>
                <InputControl
                  helpTitle="License Plate"
                  helpText="Auto-formatted to UPPERCASE"
                  type="text"
                  required={includeVehicle}
                  value={
                    formData.vehicle?.licensePlate || ''
                  }
                  onChange={(e) =>
                    updateVehicleField(
                      'licensePlate',
                      toUpperCase(e.target.value),
                    )
                  }
                  className="input"
                  placeholder="ABC 123 GP"
                />
              </div>

              {/* License Plate Color */}
              <div>
                <label
                  htmlFor="licensePlateColor"
                  className="block text-xs font-medium text-foreground mb-1"
                >
                  License Plate Color *
                </label>
                <SelectorMenu
                  menuRef={licensePlateColorMenu.menuRef}
                  isOpen={licensePlateColorMenu.isOpen}
                  selectedLabel={
                    selectedLicensePlateColorLabel
                  }
                  options={LICENSE_PLATE_COLOR_OPTIONS}
                  onToggle={
                    licensePlateColorMenu.toggleMenu
                  }
                  onSelect={(value) => {
                    updateVehicleField(
                      'licensePlateColor',
                      value as VehicleRequest['licensePlateColor'],
                    );
                    licensePlateColorMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
              </div>

              {/* Vehicle Type */}
              <div>
                <label
                  htmlFor="vehicleType"
                  className="block text-xs font-medium text-foreground mb-1"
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
                {selectedMake &&
                  formData.vehicle?.model && (
                    <p className="mt-1 text-xs text-green-600">
                      Auto-selected based on model
                    </p>
                  )}
              </div>

              {/* Passenger Capacity */}
              <div>
                <label
                  htmlFor="vehicleCapacity"
                  className="block text-xs font-medium text-foreground mb-1"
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
                    updateVehicleField(
                      'capacity',
                      parseInt(value, 10),
                    );
                    capacityMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
                {selectedMake &&
                  formData.vehicle?.model && (
                    <p className="mt-1 text-xs text-green-600">
                      Auto-selected based on model
                    </p>
                  )}
              </div>
            </div>
          )}

          {!includeVehicle && (
            <p className="text-xs text-muted-foreground">
              You can add vehicles later from the
              driver&apos;s detail page.
            </p>
          )}
        </div>

        {/* Compliance Documents */}
        {includeVehicle && (
          <div className={`space-y-4 ${CARD_CLASS}`}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">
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
                  onChange={(e) =>
                    setIncludeComplianceDocs(
                      e.target.checked,
                    )
                  }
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
                <div className="p-4 bg-gray-50 rounded-lg border border-border">
                  <h3 className="text-md font-medium text-foreground mb-3 flex items-center gap-2">
                    <svg
                      className="w-5 h-5 text-blue-600"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                    Certificate of Fitness (COF)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="cofNumber"
                        className="block text-xs font-medium text-foreground mb-1"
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
                            cofNumber: toUpperCase(
                              e.target.value,
                            ),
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
                      min={
                        new Date()
                          .toISOString()
                          .split('T')[0]
                      }
                    />
                    <div className="md:col-span-2">
                      <label
                        htmlFor="cofFile"
                        className="block text-xs font-medium text-foreground mb-1"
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
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 rounded-xl border border-border bg-white">
                          <div className="flex items-center gap-3">
                            {cofPreviewUrl ? (
                              <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-border bg-slate-900 shrink-0">
                                <img
                                  src={cofPreviewUrl}
                                  alt="COF badge preview"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-semibold text-xs shrink-0">
                                PDF
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-xs font-semibold text-foreground truncate max-w-[200px] sm:max-w-[280px]">
                                  {cofFile.name}
                                </p>
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-green-100 text-green-800">
                                  {cofPreviewUrl
                                    ? 'Cropped Badge (1:1)'
                                    : 'PDF Attached'}
                                </span>
                              </div>
                              <p className="text-[11px] text-muted-foreground mt-0.5">
                                {formatDocumentBytes(
                                  cofFile.size,
                                )}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 self-end sm:self-center">
                            {cofFile.type.startsWith(
                              'image/',
                            ) ||
                            cofSource ||
                            cofPreviewUrl ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleReCrop('cof')
                                }
                                className="btn-secondary text-xs flex items-center gap-3 py-1 px-2.5"
                                title="Adjust crop and rotation"
                              >
                                <svg
                                  className="w-3.5 h-3.5 text-muted-foreground"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                                  />
                                </svg>
                                <span>Crop</span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() =>
                                cofInputRef.current?.click()
                              }
                              className="btn-secondary text-xs flex items-center gap-3 py-1 px-2.5"
                              title="Replace file"
                            >
                              <svg
                                className="w-3.5 h-3.5 text-muted-foreground"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                                />
                              </svg>
                              <span>Replace</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleClearDocument('cof')
                              }
                              className="admin-icon-button text-red-600 hover:text-red-700 hover:bg-red-50 p-1.5"
                              title="Remove document"
                              aria-label="Remove COF file"
                            >
                              <svg
                                className="w-4 h-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                />
                              </svg>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              cofInputRef.current?.click()
                            }
                            className="btn-secondary inline-flex items-center gap-2"
                          >
                            <svg
                              className="w-4 h-4 text-muted-foreground"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                              />
                            </svg>
                            <span>Upload COF Document</span>
                          </button>
                          <div className="flex items-center gap-2">
                            <span className={TIP_CLASS}>
                              JPEG, PNG, WebP, GIF, PDF ·
                              max 10MB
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
                <div className="p-4 bg-gray-50 rounded-lg border border-border">
                  <h3 className="text-md font-medium text-foreground mb-3 flex items-center gap-2">
                    <svg
                      className="w-5 h-5 text-green-600"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                      />
                    </svg>
                    Insurance Badge
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="insuranceNumber"
                        className="block text-xs font-medium text-foreground mb-1"
                      >
                        Insurance Number
                      </label>
                      <InputControl
                        id="insuranceNumber"
                        type="text"
                        value={
                          insuranceData.insuranceNumber ||
                          ''
                        }
                        onChange={(e) =>
                          setInsuranceData((prev) => ({
                            ...prev,
                            insuranceNumber: toUpperCase(
                              e.target.value,
                            ),
                          }))
                        }
                        className="input"
                        placeholder="INS-123456"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="insuranceProvider"
                        className="block text-xs font-medium text-foreground mb-1"
                      >
                        Insurance Provider
                      </label>
                      <SelectorMenu
                        menuRef={
                          insuranceProviderMenu.menuRef
                        }
                        isOpen={
                          insuranceProviderMenu.isOpen
                        }
                        selectedLabel={
                          selectedInsuranceProviderLabel
                        }
                        options={insuranceProviderOptions}
                        onToggle={
                          insuranceProviderMenu.toggleMenu
                        }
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
                      value={
                        insuranceData.insuranceExpiryDate ||
                        ''
                      }
                      onChange={(value) =>
                        setInsuranceData((prev) => ({
                          ...prev,
                          insuranceExpiryDate: value,
                        }))
                      }
                      inputClassName="input"
                      min={
                        new Date()
                          .toISOString()
                          .split('T')[0]
                      }
                    />
                    <div>
                      <label
                        htmlFor="insuranceFile"
                        className="block text-xs font-medium text-foreground mb-1"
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
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 rounded-xl border border-border bg-white">
                          <div className="flex items-center gap-3">
                            {insurancePreviewUrl ? (
                              <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-border bg-slate-900 shrink-0">
                                <img
                                  src={insurancePreviewUrl}
                                  alt="Insurance badge preview"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-semibold text-xs shrink-0">
                                PDF
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-xs font-semibold text-foreground truncate max-w-[160px] sm:max-w-[220px]">
                                  {insuranceFile.name}
                                </p>
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-green-100 text-green-800">
                                  {insurancePreviewUrl
                                    ? 'Cropped Badge (1:1)'
                                    : 'PDF Attached'}
                                </span>
                              </div>
                              <p className="text-[11px] text-muted-foreground mt-0.5">
                                {formatDocumentBytes(
                                  insuranceFile.size,
                                )}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 self-end sm:self-center">
                            {insuranceFile.type.startsWith(
                              'image/',
                            ) ||
                            insuranceSource ||
                            insurancePreviewUrl ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleReCrop(
                                    'insurance',
                                  )
                                }
                                className="btn-secondary text-xs flex items-center gap-3 py-1 px-2.5"
                                title="Adjust crop and rotation"
                              >
                                <svg
                                  className="w-3.5 h-3.5 text-muted-foreground"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                                  />
                                </svg>
                                <span>Crop</span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() =>
                                insuranceInputRef.current?.click()
                              }
                              className="btn-secondary text-xs flex items-center gap-3 py-1 px-2.5"
                              title="Replace file"
                            >
                              <svg
                                className="w-3.5 h-3.5 text-muted-foreground"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                                />
                              </svg>
                              <span>Replace</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleClearDocument(
                                  'insurance',
                                )
                              }
                              className="admin-icon-button text-red-600 hover:text-red-700 hover:bg-red-50 p-1.5"
                              title="Remove document"
                              aria-label="Remove insurance file"
                            >
                              <svg
                                className="w-4 h-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                />
                              </svg>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              insuranceInputRef.current?.click()
                            }
                            className="btn-secondary inline-flex items-center gap-2"
                          >
                            <svg
                              className="w-4 h-4 text-muted-foreground"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                              />
                            </svg>
                            <span>
                              Upload Insurance Badge
                            </span>
                          </button>
                          <div className="flex items-center gap-2">
                            <span className={TIP_CLASS}>
                              JPEG, PNG, WebP, GIF, PDF ·
                              max 10MB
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

                <div className="p-3 bg-amber-50 rounded-lg border border-amber-200">
                  <p className="text-xs text-amber-800">
                    <strong>Note:</strong> Documents added
                    during registration will require admin
                    approval before the driver can go
                    online. Drivers must have valid COF and
                    Insurance documents to accept rides.
                  </p>
                </div>
              </div>
            )}

            {!includeComplianceDocs && (
              <p className="text-xs text-muted-foreground">
                *Compliance documents can be added later.
                Drivers cannot go online until documents are
                uploaded and approved.
              </p>
            )}
          </div>
        )}

        {/* Welcome Notification Channels */}
        <div className={`space-y-4 ${CARD_CLASS}`}>
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Send Notification to Driver via
            </h2>
            <p className="text-xs text-muted-foreground">
              Notify the driver with registration
              confirmation and instructions to log into the
              Ecoride Driver app.
            </p>
          </div>

          <div className="p-3.5 bg-muted/40 rounded-xl border border-border space-y-3">
            <div className="flex flex-wrap items-center gap-12">
              <label className="flex items-center gap-3 cursor-pointer text-xs font-medium text-foreground select-none">
                <InputControl
                  type="checkbox"
                  checked={notifyViaPhone}
                  onChange={(e) =>
                    setNotifyViaPhone(e.target.checked)
                  }
                  className="rounded border-gray-300 text-primary-600 focus:ring-primary-500 h-4 w-4"
                />
                <div className="flex items-center gap-3">
                  {/* <svg className="w-4 h-4 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                  </svg> */}
                  <span>Phone (SMS)</span>
                </div>
              </label>

              <label className="flex items-center gap-3 cursor-pointer text-xs font-medium text-foreground select-none">
                <InputControl
                  type="checkbox"
                  checked={notifyViaEmail}
                  onChange={(e) =>
                    setNotifyViaEmail(e.target.checked)
                  }
                  className="rounded border-gray-300 text-primary-600 focus:ring-primary-500 h-4 w-4"
                />
                <div className="flex items-center gap-3">
                  {/* <svg className="w-4 h-4 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg> */}
                  <span>Email</span>
                </div>
              </label>
            </div>

            {!notifyViaPhone && !notifyViaEmail && (
              <p className="text-xs text-red-600 font-medium pt-1">
                At least one notification method (Phone or
                Email) must be selected.
              </p>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2">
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
                <svg
                  className="animate-spin h-5 w-5"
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
          size="xl"
        >
          <h2
            id={panelTitleId + '-1'}
            className="sr-only"
          >
            Register driver
          </h2>
          <div
            className="w-full overflow-y-auto bg-white p-4 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            {content}
          </div>
        </AdminSidePanel>
      )}
    </>
  );
}
