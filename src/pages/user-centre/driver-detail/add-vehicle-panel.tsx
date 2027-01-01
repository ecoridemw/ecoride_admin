import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { EcorideSuccessIcon } from '@/icons-barrel';
import {
  addVehicle,
  getInsuranceCompanies,
  getUserFacingError,
  uploadVehicleComplianceDocument,
} from '../../../api';
import { DateInputField, InlineNotice, PageHeader } from '../../../components';
import { AdminSidePanel } from '../../../components/admin-side-panel';
import {
  FORM_LABEL_CLASS,
  InputControl,
} from '../../../components/form-controls';
import { SelectorMenu } from '../../../components/selector-menu';
import { PANEL_BOTTOM_STYLE } from '../../../components/shared-classes-2';
import { useAdminDialog } from '../../../context/admin-dialog-context';
import { useDropdownMenu } from '../../../hooks/use-dropdown-menu';
import { useVehicleCatalog } from '../../../hooks/use-vehicle-catalog';
import type {
  InsuranceCompany,
  VehicleDocumentRequest,
  VehicleRequest,
} from '../../../types';
import {
  findModelSpec,
  getCarMakes,
  getModelsForMake,
} from '../../../utils/car-makes-loader';
import { toUpperCase } from '../../../utils/input-formatters';
import { getLocalInsuranceCompanies } from '../../../utils/insurance-companies-loader';
import {
  LICENSE_PLATE_COLOR_OPTIONS,
  PASSENGER_CAPACITY_OPTIONS,
  VEHICLE_TYPE_OPTIONS,
} from '../../../utils/selector-options';
import { VEHICLE_COLORS } from '../../../utils/vehicle-colors';
import { bindToLogin } from '../../../utils/same-login';

const ADD_VEHICLE_DRAFT_VERSION = 1;

type AddVehicleDraft = {
  version: number;
  form: VehicleRequest;
  selectedMake: string;
  includeComplianceDocs: boolean;
  cofData: VehicleDocumentRequest;
  insuranceData: VehicleDocumentRequest;
  savedAt: string;
};

function createEmptyVehicleForm(): VehicleRequest {
  return {
    make: '',
    model: '',
    year: new Date().getFullYear(),
    color: '',
    licensePlate: '',
    licensePlateColor: 'blackyellow',
    vehicleType: 'sedan',
    capacity: 4,
  };
}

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

function getAddVehicleDraftKey(driverId: string) {
  return `ecoride_admin:add_vehicle_draft:${driverId}`;
}

function isLicensePlateColor(
  value: unknown,
): value is VehicleRequest['licensePlateColor'] {
  return LICENSE_PLATE_COLOR_OPTIONS.some((option) => option.value === value);
}

function isVehicleType(value: unknown): value is VehicleRequest['vehicleType'] {
  return VEHICLE_TYPE_OPTIONS.some((option) => option.value === value);
}

function normalizeVehicleDraftForm(raw: unknown): VehicleRequest {
  const defaults = createEmptyVehicleForm();
  if (!raw || typeof raw !== 'object') return defaults;

  const source = raw as Partial<VehicleRequest>;
  const parsedYear = Number(source.year);
  const parsedCapacity = Number(source.capacity);

  return {
    make: typeof source.make === 'string' ? source.make : defaults.make,
    model: typeof source.model === 'string' ? source.model : defaults.model,
    year: Number.isFinite(parsedYear) ? parsedYear : defaults.year,
    color: typeof source.color === 'string' ? source.color : defaults.color,
    licensePlate:
      typeof source.licensePlate === 'string'
        ? source.licensePlate
        : defaults.licensePlate,
    licensePlateColor: isLicensePlateColor(source.licensePlateColor)
      ? source.licensePlateColor
      : defaults.licensePlateColor,
    vehicleType: isVehicleType(source.vehicleType)
      ? source.vehicleType
      : defaults.vehicleType,
    capacity: Number.isFinite(parsedCapacity)
      ? parsedCapacity
      : defaults.capacity,
  };
}

function normalizeCofDraftData(raw: unknown): VehicleDocumentRequest {
  const defaults = createEmptyCofData();
  if (!raw || typeof raw !== 'object') return defaults;

  const source = raw as Partial<VehicleDocumentRequest>;
  return {
    documentType: 'cof',
    cofNumber:
      typeof source.cofNumber === 'string'
        ? source.cofNumber
        : defaults.cofNumber,
    cofExpiryDate:
      typeof source.cofExpiryDate === 'string'
        ? source.cofExpiryDate
        : defaults.cofExpiryDate,
    cofPictureUrl:
      typeof source.cofPictureUrl === 'string'
        ? source.cofPictureUrl
        : defaults.cofPictureUrl,
  };
}

function normalizeInsuranceDraftData(raw: unknown): VehicleDocumentRequest {
  const defaults = createEmptyInsuranceData();
  if (!raw || typeof raw !== 'object') return defaults;

  const source = raw as Partial<VehicleDocumentRequest>;
  return {
    documentType: 'insurance',
    insuranceNumber:
      typeof source.insuranceNumber === 'string'
        ? source.insuranceNumber
        : defaults.insuranceNumber,
    insuranceProvider:
      typeof source.insuranceProvider === 'string'
        ? source.insuranceProvider
        : defaults.insuranceProvider,
    insuranceExpiryDate:
      typeof source.insuranceExpiryDate === 'string'
        ? source.insuranceExpiryDate
        : defaults.insuranceExpiryDate,
    insurancePictureUrl:
      typeof source.insurancePictureUrl === 'string'
        ? source.insurancePictureUrl
        : defaults.insurancePictureUrl,
  };
}

function hasAddVehicleDraftContent(
  draft: Pick<AddVehicleDraft, 'form' | 'cofData' | 'insuranceData'>,
) {
  const { form, cofData, insuranceData } = draft;
  return Boolean(
    form.make ||
    form.model ||
    form.color ||
    form.licensePlate ||
    cofData.cofNumber ||
    cofData.cofExpiryDate ||
    insuranceData.insuranceNumber ||
    insuranceData.insuranceProvider ||
    insuranceData.insuranceExpiryDate,
  );
}

export function readAddVehicleDraft(driverId: string): AddVehicleDraft | null {
  if (typeof window === 'undefined') return null;

  try {
    const raw = window.localStorage.getItem(getAddVehicleDraftKey(driverId));
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<AddVehicleDraft>;
    const form = normalizeVehicleDraftForm(parsed.form);
    const cofData = normalizeCofDraftData(parsed.cofData);
    const insuranceData = normalizeInsuranceDraftData(parsed.insuranceData);
    const selectedMake =
      typeof parsed.selectedMake === 'string' ? parsed.selectedMake : form.make;

    return {
      version: ADD_VEHICLE_DRAFT_VERSION,
      form,
      selectedMake,
      includeComplianceDocs: Boolean(parsed.includeComplianceDocs),
      cofData,
      insuranceData,
      savedAt:
        typeof parsed.savedAt === 'string'
          ? parsed.savedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writeAddVehicleDraft(
  driverId: string,
  draft: Omit<AddVehicleDraft, 'version' | 'savedAt'>,
) {
  if (typeof window === 'undefined') return false;

  try {
    window.localStorage.setItem(
      getAddVehicleDraftKey(driverId),
      JSON.stringify({
        ...draft,
        version: ADD_VEHICLE_DRAFT_VERSION,
        savedAt: new Date().toISOString(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

function removeAddVehicleDraft(driverId: string) {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.removeItem(getAddVehicleDraftKey(driverId));
  } catch {
    // Ignore local storage failures.
  }
}

// Add Vehicle Modal
export function AddVehiclePanel({
  driverId,
  onClose,
  onSuccess,
  onRefused,
}: {
  driverId: string;
  onClose: () => void;
  onSuccess: () => void;
  /** The text of a refusal, also when we have left the page. */
  onRefused: (reason: string) => void;
}) {
  const panelTitleId = useId();
  const dialog = useAdminDialog();
  const initialDraft = useMemo(() => readAddVehicleDraft(driverId), [driverId]);
  const [form, setForm] = useState<VehicleRequest>(
    () => initialDraft?.form ?? createEmptyVehicleForm(),
  );
  const [error, setError] = useState('');
  const [draftStatus, setDraftStatus] = useState(
    initialDraft ? 'Draft restored' : '',
  );
  const [includeComplianceDocs, setIncludeComplianceDocs] = useState(
    () => initialDraft?.includeComplianceDocs ?? false,
  );
  const [selectedMake, setSelectedMake] = useState(
    () => initialDraft?.selectedMake ?? initialDraft?.form.make ?? '',
  );
  const [cofData, setCofData] = useState<VehicleDocumentRequest>(
    () => initialDraft?.cofData ?? createEmptyCofData(),
  );
  const [insuranceData, setInsuranceData] = useState<VehicleDocumentRequest>(
    () => initialDraft?.insuranceData ?? createEmptyInsuranceData(),
  );
  const [cofFile, setCofFile] = useState<File | null>(null);
  const [insuranceFile, setInsuranceFile] = useState<File | null>(null);
  const [cofUploadError, setCofUploadError] = useState('');
  const [insuranceUploadError, setInsuranceUploadError] = useState('');
  const cofInputRef = useRef<HTMLInputElement>(null);
  const insuranceInputRef = useRef<HTMLInputElement>(null);
  const makeMenu = useDropdownMenu();
  const modelMenu = useDropdownMenu();
  const colorMenu = useDropdownMenu();
  const licensePlateColorMenu = useDropdownMenu();
  const vehicleTypeMenu = useDropdownMenu();
  const capacityMenu = useDropdownMenu();
  const insuranceProviderMenu = useDropdownMenu();

  const { data: insuranceCompanies = [] } = useQuery<InsuranceCompany[]>({
    queryKey: ['insuranceCompanies'],
    queryFn: async () => {
      try {
        return await getInsuranceCompanies();
      } catch {
        return getLocalInsuranceCompanies();
      }
    },
    staleTime: 1000 * 60 * 60,
  });

  const catalogue = useVehicleCatalog();
  const carMakes = useMemo(() => getCarMakes(catalogue.data), [catalogue.data]);
  const carModels = useMemo(() => {
    if (!selectedMake) return [];
    return getModelsForMake(selectedMake, catalogue.data);
  }, [selectedMake, catalogue.data]);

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
    modelOptions.find((option) => option.value === form.model)?.label ??
    (selectedMake ? 'Select Model' : 'Select Make first');
  const selectedColorLabel =
    vehicleColorOptions.find((option) => option.value === form.color)?.label ??
    'Select Color';
  const licensePlateColorLabel =
    LICENSE_PLATE_COLOR_OPTIONS.find(
      (option) => option.value === form.licensePlateColor,
    )?.label ?? 'Black / Yellow';
  const vehicleTypeLabel =
    VEHICLE_TYPE_OPTIONS.find((option) => option.value === form.vehicleType)
      ?.label ?? 'Sedan';
  const capacityLabel =
    PASSENGER_CAPACITY_OPTIONS.find(
      (option) => option.value === String(form.capacity),
    )?.label ?? `${form.capacity ?? 4} passengers`;
  const insuranceProviderLabel =
    insuranceProviderOptions.find(
      (option) => option.value === (insuranceData.insuranceProvider || ''),
    )?.label ?? 'Select Provider';

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const draft = {
        form,
        selectedMake,
        includeComplianceDocs,
        cofData,
        insuranceData,
      };

      if (hasAddVehicleDraftContent(draft)) {
        writeAddVehicleDraft(driverId, draft);
      } else {
        removeAddVehicleDraft(driverId);
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [
    cofData,
    driverId,
    form,
    includeComplianceDocs,
    insuranceData,
    selectedMake,
  ]);

  const persistDraftNow = () => {
    const draft = {
      form,
      selectedMake,
      includeComplianceDocs,
      cofData,
      insuranceData,
    };

    if (!hasAddVehicleDraftContent(draft)) {
      removeAddVehicleDraft(driverId);
      setDraftStatus('Nothing to save');
      return;
    }

    const saved = writeAddVehicleDraft(driverId, draft);
    setDraftStatus(saved ? 'Draft saved' : 'Draft could not be saved');
  };

  const clearDraft = () => {
    removeAddVehicleDraft(driverId);
    setForm(createEmptyVehicleForm());
    setSelectedMake('');
    setIncludeComplianceDocs(false);
    setCofData(createEmptyCofData());
    setInsuranceData(createEmptyInsuranceData());
    setCofFile(null);
    setInsuranceFile(null);
    setCofUploadError('');
    setInsuranceUploadError('');
    setError('');
    setDraftStatus('Draft cleared');
    if (cofInputRef.current) cofInputRef.current.value = '';
    if (insuranceInputRef.current) insuranceInputRef.current.value = '';
  };

  const handleClose = () => {
    persistDraftNow();
    onClose();
  };

  const validateAndSetFile = (
    file: File | undefined,
    setFile: (value: File | null) => void,
    setFileError: (message: string) => void,
    inputRef: { current: HTMLInputElement | null },
  ) => {
    setFileError('');

    if (!file) {
      setFile(null);
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setFileError('File size must be less than 10MB');
      setFile(null);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    const validTypes = [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
      'application/pdf',
    ];
    if (!validTypes.includes(file.type)) {
      setFileError(
        'Only images (JPEG, PNG, GIF, WebP) or PDF files are allowed',
      );
      setFile(null);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setFile(file);
  };

  const updateVehicleField = (
    field: keyof VehicleRequest,
    value: string | number,
  ) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleMakeChange = (makeValue: string) => {
    setSelectedMake(makeValue);
    setForm((current) => ({
      ...current,
      make: makeValue,
      model: '',
    }));
  };

  const handleModelChange = (modelValue: string) => {
    setForm((current) => {
      const nextVehicle: VehicleRequest = {
        ...current,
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

      return nextVehicle;
    });
  };

  const mutation = useMutation({
    mutationFn: async (data: VehicleRequest) => {
      const checkLogin = bindToLogin();
      const vehicle = await addVehicle(driverId, data);
      const uploadFailures: string[] = [];

      if (includeComplianceDocs) {
        if (cofFile && cofData.cofNumber && cofData.cofExpiryDate) {
          try {
            checkLogin();
            await uploadVehicleComplianceDocument(vehicle.id, {
              documentType: 'cof',
              file: cofFile,
              cofNumber: cofData.cofNumber,
              cofExpiryDate: cofData.cofExpiryDate,
            });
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
            checkLogin();
            await uploadVehicleComplianceDocument(vehicle.id, {
              documentType: 'insurance',
              file: insuranceFile,
              insuranceNumber: insuranceData.insuranceNumber,
              insuranceProvider: insuranceData.insuranceProvider,
              insuranceExpiryDate: insuranceData.insuranceExpiryDate,
            });
          } catch (err) {
            console.error('Insurance upload failed:', err);
            uploadFailures.push('Insurance upload failed');
          }
        }
      }

      return { vehicle, uploadFailures };
    },
    onSuccess: async ({ uploadFailures }) => {
      removeAddVehicleDraft(driverId);
      if (uploadFailures.length > 0) {
        await dialog.alert(
          `Vehicle added, but some compliance uploads failed. You can retry from the vehicle section.\n\n- ${uploadFailures.join(
            '\n- ',
          )}`,
        );
      }

      onSuccess();
    },
    onError: (err) => {
      const reason = getUserFacingError(
        err,
        'The vehicle could not be added. Try again.',
      );
      setError(reason);
      onRefused(reason);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!form.make || !form.model || !form.color) {
      setError(
        'Vehicle make, model and color are required when adding a vehicle.',
      );
      return;
    }

    if (includeComplianceDocs) {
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

    mutation.mutate(form);
  };

  return (
    <AdminSidePanel
      labelledBy={panelTitleId + '-3'}
      onClose={handleClose}
      closeDisabled={mutation.isPending}
      size="lg"
    >
      <div
        className="w-full bg-card p-4 min-h-full"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 gap-2 sm:flex-row sm:items-start sm:justify-between">
          <PageHeader
            title="Add Vehicle"
            subtitle="Capture vehicle information and optionally upload compliance documents now."
            right={
              <div className="flex flex-wrap items-center gap-2">
                {draftStatus ? (
                  <span className="text-xs text-muted-foreground">
                    {draftStatus}
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={persistDraftNow}
                  className="btn-secondary text-xs"
                >
                  Save draft
                </button>
                <button
                  type="button"
                  onClick={clearDraft}
                  className="btn-secondary text-xs"
                >
                  Clear draft
                </button>
              </div>
            }
          />
        </div>

        {error ? (
          <InlineNotice
            tone="error"
            className="mb-4"
          >
            {error}
          </InlineNotice>
        ) : null}

        <form
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <div className="-mx-4 px-4 border-t border-border">
            <div className="my-4 flex items-center justify-between">
              <h2 className="text-sm font-medium text-foreground">
                Vehicle Information
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div>
                <label className={`${FORM_LABEL_CLASS} mb-1`}>Make *</label>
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

              <div>
                <label className={`${FORM_LABEL_CLASS} mb-1`}>Model *</label>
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
                {!selectedMake ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Select a make first to see models
                  </p>
                ) : null}
              </div>

              <div>
                <label className={`${FORM_LABEL_CLASS} mb-1`}>Year *</label>
                <InputControl
                  type="number"
                  required
                  value={form.year}
                  onChange={(e) =>
                    updateVehicleField('year', parseInt(e.target.value, 10))
                  }
                  className="input"
                  min={2000}
                  max={new Date().getFullYear() + 1}
                />
              </div>

              <div>
                <label className={`${FORM_LABEL_CLASS} mb-1`}>Color *</label>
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

              <div>
                <label className={`${FORM_LABEL_CLASS} mb-1`}>
                  License Plate *
                </label>
                <InputControl
                  type="text"
                  required
                  value={form.licensePlate}
                  onChange={(e) =>
                    updateVehicleField(
                      'licensePlate',
                      toUpperCase(e.target.value),
                    )
                  }
                  className="input"
                  placeholder="ABC 123 GP"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Auto-formatted to UPPERCASE
                </p>
              </div>

              <div>
                <label className={`${FORM_LABEL_CLASS} mb-1`}>
                  License Plate Color *
                </label>
                <SelectorMenu
                  menuRef={licensePlateColorMenu.menuRef}
                  isOpen={licensePlateColorMenu.isOpen}
                  selectedLabel={licensePlateColorLabel}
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
              </div>

              <div>
                <label className={`${FORM_LABEL_CLASS} mb-1`}>
                  Vehicle Type *
                </label>
                <SelectorMenu
                  menuRef={vehicleTypeMenu.menuRef}
                  isOpen={vehicleTypeMenu.isOpen}
                  selectedLabel={vehicleTypeLabel}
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
                {selectedMake && form.model ? (
                  <p className="mt-1 text-xs text-green-600">
                    Auto-selected based on model
                  </p>
                ) : null}
              </div>

              <div>
                <label className={`${FORM_LABEL_CLASS} mb-1`}>
                  Passenger Capacity *
                </label>
                <SelectorMenu
                  menuRef={capacityMenu.menuRef}
                  isOpen={capacityMenu.isOpen}
                  selectedLabel={capacityLabel}
                  options={PASSENGER_CAPACITY_OPTIONS}
                  onToggle={capacityMenu.toggleMenu}
                  onSelect={(value) => {
                    updateVehicleField('capacity', parseInt(value, 10));
                    capacityMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
                {selectedMake && form.model ? (
                  <p className="mt-1 text-xs text-green-600">
                    Auto-selected based on model
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="-mx-4 px-4 border-t border-border">
            <div className="my-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-medium text-foreground">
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

            {includeComplianceDocs ? (
              <div className="space-y-6">
                <div className="border-t border-border pt-4">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-medium text-foreground">
                    <EcorideSuccessIcon
                      aria-hidden="true"
                      className="text-muted-foreground"
                      sx={{ fontSize: 16 }}
                    />
                    Certificate of Fitness (COF)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div>
                      <label className={`${FORM_LABEL_CLASS} mb-1`}>
                        COF Number
                      </label>
                      <InputControl
                        type="text"
                        value={cofData.cofNumber || ''}
                        onChange={(e) =>
                          setCofData((current) => ({
                            ...current,
                            cofNumber: toUpperCase(e.target.value),
                          }))
                        }
                        className="input"
                        placeholder="COF-123456"
                      />
                    </div>
                    <DateInputField
                      label="COF Expiry Date"
                      value={cofData.cofExpiryDate || ''}
                      onChange={(value) =>
                        setCofData((current) => ({
                          ...current,
                          cofExpiryDate: value,
                        }))
                      }
                      inputClassName="input"
                      min={new Date().toISOString().split('T')[0]}
                    />
                    <div className="md:col-span-2">
                      <label className={`${FORM_LABEL_CLASS} mb-1`}>
                        COF File (Image or PDF)
                      </label>
                      <InputControl
                        ref={cofInputRef}
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={(e) =>
                          validateAndSetFile(
                            e.target.files?.[0],
                            setCofFile,
                            setCofUploadError,
                            cofInputRef,
                          )
                        }
                        className="input"
                      />
                      {cofUploadError ? (
                        <p className="mt-1 text-xs text-red-600">
                          {cofUploadError}
                        </p>
                      ) : null}
                      <p className="mt-1 text-xs text-muted-foreground">
                        This will be uploaded after the vehicle is created.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="border-t border-border pt-4">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-medium text-foreground">
                    <EcorideSuccessIcon
                      aria-hidden="true"
                      className="text-muted-foreground"
                      sx={{ fontSize: 16 }}
                    />
                    Insurance Badge
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div>
                      <label className={`${FORM_LABEL_CLASS} mb-1`}>
                        Insurance Number
                      </label>
                      <InputControl
                        type="text"
                        value={insuranceData.insuranceNumber || ''}
                        onChange={(e) =>
                          setInsuranceData((current) => ({
                            ...current,
                            insuranceNumber: toUpperCase(e.target.value),
                          }))
                        }
                        className="input"
                        placeholder="INS-123456"
                      />
                    </div>
                    <div>
                      <label className={`${FORM_LABEL_CLASS} mb-1`}>
                        Insurance Provider
                      </label>
                      <SelectorMenu
                        menuRef={insuranceProviderMenu.menuRef}
                        isOpen={insuranceProviderMenu.isOpen}
                        selectedLabel={insuranceProviderLabel}
                        options={insuranceProviderOptions}
                        onToggle={insuranceProviderMenu.toggleMenu}
                        onSelect={(value) => {
                          setInsuranceData((current) => ({
                            ...current,
                            insuranceProvider: value,
                          }));
                          insuranceProviderMenu.closeMenu();
                        }}
                        wrapperClassName="w-full"
                      />
                    </div>
                    <DateInputField
                      label="Insurance Expiry Date"
                      value={insuranceData.insuranceExpiryDate || ''}
                      onChange={(value) =>
                        setInsuranceData((current) => ({
                          ...current,
                          insuranceExpiryDate: value,
                        }))
                      }
                      inputClassName="input"
                      min={new Date().toISOString().split('T')[0]}
                    />
                    <div>
                      <label className={`${FORM_LABEL_CLASS} mb-1`}>
                        Insurance File (Image or PDF)
                      </label>
                      <InputControl
                        ref={insuranceInputRef}
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={(e) =>
                          validateAndSetFile(
                            e.target.files?.[0],
                            setInsuranceFile,
                            setInsuranceUploadError,
                            insuranceInputRef,
                          )
                        }
                        className="input"
                      />
                      {insuranceUploadError ? (
                        <p className="mt-1 text-xs text-red-600">
                          {insuranceUploadError}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>

                <InlineNotice tone="warning">
                  <strong>Note:</strong> Documents added here will require admin
                  approval before the driver can go online. Drivers must have
                  valid COF and Insurance documents to accept rides.
                </InlineNotice>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Compliance documents can be added later. Drivers cannot go
                online until documents are uploaded and approved.
              </p>
            )}
          </div>

          <div className={PANEL_BOTTOM_STYLE}>
            <button
              type="button"
              onClick={handleClose}
              disabled={mutation.isPending}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={mutation.isPending}
            >
              {mutation.isPending ? 'Adding...' : 'Add Vehicle'}
            </button>
          </div>
        </form>
      </div>
    </AdminSidePanel>
  );
}
