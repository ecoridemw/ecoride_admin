import { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { registerDriver, uploadDriverLicense, getInsuranceCompanies, uploadVehicleComplianceDocument } from '../api';
import { SelectorMenu } from '../components/selector-menu';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import type { RegisterDriverRequest, VehicleRequest, VehicleDocumentRequest, InsuranceCompany } from '../types';
import { getCarMakes, getModelsForMake, findModelSpec } from '../utils/car-makes-loader';
import { getLocalInsuranceCompanies } from '../utils/insurance-companies-loader';
import { LICENSE_PLATE_COLOR_OPTIONS, PASSENGER_CAPACITY_OPTIONS, VEHICLE_TYPE_OPTIONS } from '../utils/selector-options';
import { VEHICLE_COLORS } from '../utils/vehicle-colors';
import { getPasswordStrengthUI } from '../utils/password-strength';
import { toTitleCase, toUpperCase, toLowerCase, formatPhoneNumber } from '../utils/input-formatters';

export default function RegisterDriverPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isModal = searchParams.get('modal') === '1';
  const registrationType = (searchParams.get('type') ?? 'individual').toLowerCase();
  const [error, setError] = useState('');
  const [includeVehicle, setIncludeVehicle] = useState(true);
  const [selectedMake, setSelectedMake] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [licenseFile, setLicenseFile] = useState<File | null>(null);
  const [licenseUploadError, setLicenseUploadError] = useState('');
  const licenseInputRef = useRef<HTMLInputElement>(null);

  // Compliance documents state
  const [includeComplianceDocs, setIncludeComplianceDocs] = useState(false);
  const [cofData, setCofData] = useState<VehicleDocumentRequest>({
    documentType: 'cof',
    cofNumber: '',
    cofExpiryDate: '',
    cofPictureUrl: '',
  });
  const [insuranceData, setInsuranceData] = useState<VehicleDocumentRequest>({
    documentType: 'insurance',
    insuranceNumber: '',
    insuranceProvider: '',
    insuranceExpiryDate: '',
    insurancePictureUrl: '',
  });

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
  const carMakes = useMemo(() => getCarMakes(), []);
  
  // Get models for selected make
  const carModels = useMemo(() => {
    if (!selectedMake) return [];
    return getModelsForMake(selectedMake);
  }, [selectedMake]);

  const [formData, setFormData] = useState<RegisterDriverRequest>({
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
  });

  const makeOptions = carMakes.map((make) => ({ value: make.id, label: make.name }));
  const modelOptions = carModels.map((model) => ({ value: model.displayName, label: model.displayName }));
  const vehicleColorOptions = VEHICLE_COLORS.map((color) => ({ value: color, label: color }));
  const insuranceProviderOptions = insuranceCompanies.map((company) => ({ value: company.code, label: company.displayName }));
  const selectedMakeLabel = makeOptions.find((option) => option.value === selectedMake)?.label ?? 'Select Make';
  const selectedModelLabel = modelOptions.find((option) => option.value === (formData.vehicle?.model || ''))?.label ?? (selectedMake ? 'Select Model' : 'Select Make first');
  const selectedColorLabel = vehicleColorOptions.find((option) => option.value === (formData.vehicle?.color || ''))?.label ?? 'Select Color';
  const selectedLicensePlateColorLabel = LICENSE_PLATE_COLOR_OPTIONS.find((option) => option.value === (formData.vehicle?.licensePlateColor || 'blackyellow'))?.label ?? 'Black / Yellow';
  const selectedVehicleTypeLabel = VEHICLE_TYPE_OPTIONS.find((option) => option.value === (formData.vehicle?.vehicleType || 'sedan'))?.label ?? 'Sedan';
  const selectedCapacityLabel = PASSENGER_CAPACITY_OPTIONS.find((option) => option.value === String(formData.vehicle?.capacity || 4))?.label ?? '4 passengers';
  const selectedInsuranceProviderLabel = insuranceProviderOptions.find((option) => option.value === (insuranceData.insuranceProvider || ''))?.label ?? 'Select Provider';

  // Password strength UI
  const passwordStrength = useMemo(() => getPasswordStrengthUI(formData.password), [formData.password]);

  const mutation = useMutation({
    mutationFn: async (data: RegisterDriverRequest) => {
      const driver = await registerDriver(data);
      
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
          console.warn('Compliance upload skipped: no vehicle returned on driver registration response');
        } else {
          const uploadFailures: string[] = [];

          if (cofFile && cofData.cofNumber && cofData.cofExpiryDate) {
            try {
              await uploadVehicleComplianceDocument(vehicleId, {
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

          if (insuranceFile && insuranceData.insuranceNumber && insuranceData.insuranceProvider && insuranceData.insuranceExpiryDate) {
            try {
              await uploadVehicleComplianceDocument(vehicleId, {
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

          if (uploadFailures.length > 0) {
            // Non-blocking, but visible to the admin
            window.alert(
              `Driver registered, but some compliance uploads failed. You can retry from the driver details page.\n\n- ${uploadFailures.join(
                '\n- '
              )}`
            );
          }
        }
      }
      
      return driver;
    },
    onSuccess: (driver) => {
      navigate(`/drivers/${driver.id}`);
    },
    onError: (err: Error) => {
      setError(err.message || 'Failed to register driver');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (includeVehicle && formData.vehicle) {
      if (!formData.vehicle.make || !formData.vehicle.model || !formData.vehicle.color) {
        setError('Vehicle make, model and color are required when adding a vehicle.');
        return;
      }
    }

    // Validate compliance docs before registration (so we don't create a driver and then immediately fail validation)
    if (includeVehicle && includeComplianceDocs) {
      const wantsCof = Boolean(cofData.cofNumber || cofData.cofExpiryDate || cofFile);
      const wantsInsurance = Boolean(
        insuranceData.insuranceNumber || insuranceData.insuranceProvider || insuranceData.insuranceExpiryDate || insuranceFile
      );

      if (wantsCof) {
        if (!cofData.cofNumber || !cofData.cofExpiryDate) {
          setError('COF number and expiry date are required when uploading COF.');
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
        if (!insuranceData.insuranceNumber || !insuranceData.insuranceProvider || !insuranceData.insuranceExpiryDate) {
          setError('Insurance number, provider and expiry date are required when uploading Insurance.');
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
    };

    mutation.mutate(data);
  };

  const validateAndSetFile = (
    file: File | undefined,
    setFile: (f: File | null) => void,
    setFileError: (msg: string) => void,
    inputRef: React.RefObject<HTMLInputElement>
  ) => {
    setFileError('');

    if (!file) {
      setFile(null);
      return;
    }

    // 10MB limit (matches backend)
    if (file.size > 10 * 1024 * 1024) {
      setFileError('File size must be less than 10MB');
      setFile(null);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf'];
    if (!validTypes.includes(file.type)) {
      setFileError('Only images (JPEG, PNG, GIF, WebP) or PDF files are allowed');
      setFile(null);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setFile(file);
  };

  const updateField = (field: keyof RegisterDriverRequest, value: RegisterDriverRequest[keyof RegisterDriverRequest]) => {
    setFormData((prev) => ({ ...prev, [field]: value } as RegisterDriverRequest));
  };

  const updateVehicleField = (field: keyof VehicleRequest, value: string | number) => {
    setFormData((prev) => ({
      ...prev,
      vehicle: { ...(prev.vehicle ?? ({} as VehicleRequest)), [field]: value },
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
        const spec = findModelSpec(selectedMake, modelValue);
        if (spec) {
          const allowedVehicleTypes: Array<VehicleRequest['vehicleType']> = [
            'compact',
            'sedan',
            'suv',
            'van',
            'truck',
            'luxury',
            'other',
          ];
          const normalizedVehicleType = String(spec.vehicleType).toLowerCase();
          nextVehicle.vehicleType = (allowedVehicleTypes.includes(normalizedVehicleType as VehicleRequest['vehicleType'])
            ? (normalizedVehicleType as VehicleRequest['vehicleType'])
            : 'other');
          nextVehicle.capacity = spec.capacity;
        }
      }

      return {
        ...prev,
        vehicle: nextVehicle,
      };
    });
  };

  // Handle license file selection
  const handleLicenseFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setLicenseUploadError('');
    const file = e.target.files?.[0];
    
    if (!file) {
      setLicenseFile(null);
      return;
    }

    // Check file size (2MB limit)
    if (file.size > 2 * 1024 * 1024) {
      setLicenseUploadError('File size must be less than 2MB');
      setLicenseFile(null);
      if (licenseInputRef.current) {
        licenseInputRef.current.value = '';
      }
      return;
    }

    // Check file type
    const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf'];
    if (!validTypes.includes(file.type)) {
      setLicenseUploadError('Only images (JPEG, PNG, GIF, WebP) or PDF files are allowed');
      setLicenseFile(null);
      if (licenseInputRef.current) {
        licenseInputRef.current.value = '';
      }
      return;
    }

    setLicenseFile(file);
  };

  const handleClose = () => {
    navigate('/drivers');
  };

  const content = (
    <div className="max-w-2xl mx-auto p">
      <div className="flex items-start justify-between gap-4 mb-4">
        {/* Header */}
        <div>
          <h1 className="text-2xl sm:text-lg md:text-xl font-bold text-gray-900">
            Register New Driver</h1>
          <p className="text-xs text-gray-600">Type: <strong>{registrationType.toUpperCase()}</strong></p>
        </div>
        {isModal && (
          <button
            type="button"
            onClick={handleClose}
            className="btn-secondary"
          >
            Close
          </button>
        )}
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-xs text-red-600">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-2">
        {/* Personal Information */}
        <div className="card">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Personal Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                First Name *
              </label>
              <input
                type="text"
                required
                value={formData.firstName}
                onChange={(e) => updateField('firstName', toTitleCase(e.target.value))}
                className="input"
                placeholder="John"
              />
              <p className="mt-1 text-xs text-gray-400">Auto-formatted to Title Case</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Last Name *
              </label>
              <input
                type="text"
                required
                value={formData.lastName}
                onChange={(e) => updateField('lastName', toTitleCase(e.target.value))}
                className="input"
                placeholder="Doe"
              />
              <p className="mt-1 text-xs text-gray-400">Auto-formatted to Title Case</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => updateField('email', toLowerCase(e.target.value))}
                className="input"
                placeholder="driver@example.com"
              />
              <p className="mt-1 text-xs text-gray-400">Auto-formatted to lowercase</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                value={formData.phone || ''}
                onChange={(e) => updateField('phone', formatPhoneNumber(e.target.value))}
                className="input"
                placeholder="+265 999 123 456"
              />
              <p className="mt-1 text-xs text-gray-400">Numbers and + only</p>
            </div>

            <div className="md:col-span-2">
              <label className="flex items-center gap-3 p-3 rounded-lg border border-gray-200 bg-gray-50">
                <input
                  type="checkbox"
                  checked={Boolean(formData.isCorporateDriver)}
                  onChange={(e) => updateField('isCorporateDriver', e.target.checked)}
                  className="h-4 w-4"
                />
                <div>
                  <div className="text-xs font-medium text-gray-900">Corporate driver</div>
                  <div className="text-xs text-gray-500">Receives corporate ride requests (ecoride_corporate)</div>
                </div>
              </label>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                National ID / Passport Number *
              </label>
              <input
                type="text"
                required
                value={formData.nationalId}
                onChange={(e) => updateField('nationalId', toUpperCase(e.target.value))}
                className="input"
                placeholder="e.g., AB123456"
              />
              <p className="mt-1 text-xs text-gray-400">Auto-formatted to UPPERCASE</p>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Password *
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={formData.password}
                  onChange={(e) => updateField('password', e.target.value)}
                  className="input pr-10"
                  placeholder="Min 8 characters"
                  minLength={8}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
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
                          passwordStrength.score >= 1 ? 'bg-red-500' : 'bg-gray-200'
                        }`}
                      />
                      <div
                        className={`h-2 flex-1 rounded-full ${
                          passwordStrength.score >= 2 ? 'bg-amber-500' : 'bg-gray-200'
                        }`}
                      />
                      <div
                        className={`h-2 flex-1 rounded-full ${
                          passwordStrength.score >= 3 ? 'bg-green-500' : 'bg-gray-200'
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
                              : 'text-gray-400'
                      }`}
                    >
                      {passwordStrength.label}
                    </span>
                  </div>
                </div>
              )}
              <p className="mt-1 text-xs text-gray-500">
                The driver will use this password to log in. A welcome email with credentials will be sent automatically.
              </p>
            </div>
          </div>
        </div>

        {/* License Information */}
        <div className="card">
          <h2 className="text-base font-semibold text-gray-900 mb-4">License Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Driver License Number *
              </label>
              <input
                type="text"
                required
                value={formData.licenseNumber}
                onChange={(e) => updateField('licenseNumber', toUpperCase(e.target.value))}
                className="input"
                placeholder="DL1234567890"
              />
              <p className="mt-1 text-xs text-gray-400">Auto-formatted to UPPERCASE</p>
            </div>
            <div>
              <label htmlFor="licenseExpiry" className="block text-xs font-medium text-gray-700 mb-1">
                License Expiry Date *
              </label>
              <input
                id="licenseExpiry"
                type="date"
                required
                value={formData.licenseExpiry}
                onChange={(e) => updateField('licenseExpiry', e.target.value)}
                className="input"
                min={new Date().toISOString().split('T')[0]}
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-gray-700 mb-1">
                License Document Scan (Optional)
              </label>
              <div className="flex items-center gap-4">
                <input
                  ref={licenseInputRef}
                  type="file"
                  accept="image/*,.pdf"
                  onChange={handleLicenseFileChange}
                  className="hidden"
                  id="licenseFileInput"
                />
                <label
                  htmlFor="licenseFileInput"
                  className="btn-secondary cursor-pointer flex items-center gap-2"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                  Upload License
                </label>
                {licenseFile && (
                  <div className="flex items-center gap-2 text-xs text-green-600">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>{licenseFile.name}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setLicenseFile(null);
                        if (licenseInputRef.current) licenseInputRef.current.value = '';
                      }}
                      aria-label="Remove selected license file"
                      className="text-red-500 hover:text-red-700"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                )}
              </div>
              {licenseUploadError && (
                <p className="mt-1 text-xs text-red-600">{licenseUploadError}</p>
              )}
              <p className="mt-1 text-xs text-gray-500">
                Max file size: 2MB. Accepted formats: JPEG, PNG, GIF, WebP, PDF
              </p>
            </div>
          </div>
        </div>

        {/* Registration Fee */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-gray-900">Registration Fee</h2>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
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
              <span className="text-xs text-gray-600">Fee captured (MWK)</span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Amount (MWK)
              </label>
              <input
                type="number"
                value={formData.registrationFeeAmountMwk ?? ''}
                onChange={(e) => {
                  const raw = e.target.value;
                  updateField('registrationFeeAmountMwk', raw === '' ? undefined : Number(raw));
                }}
                className="input"
                min={0}
                step={0.01}
                disabled={!formData.registrationFeePaid}
                placeholder="e.g., 5000"
              />
              <p className="mt-1 text-xs text-gray-500">
                If not captured, the driver remains pending.
              </p>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Notes (optional)
              </label>
              <textarea
                value={formData.registrationFeeNotes ?? ''}
                onChange={(e) => updateField('registrationFeeNotes', e.target.value)}
                className="input w-full h-24 resize-none"
                placeholder="Receipt number, payment method, etc."
                disabled={!formData.registrationFeePaid}
              />
            </div>
          </div>
        </div>

        {/* Vehicle Information */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-gray-900">Vehicle Information</h2>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeVehicle}
                onChange={(e) => setIncludeVehicle(e.target.checked)}
                className="w-4 h-4 text-primary-600 rounded focus:ring-primary-500"
              />
              <span className="text-xs text-gray-600">Add vehicle now</span>
            </label>
          </div>

          {includeVehicle && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Make Dropdown */}
              <div>
                <label htmlFor="vehicleMake" className="block text-xs font-medium text-gray-700 mb-1">
                  Make *
                </label>
                <SelectorMenu
                  menuRef={makeMenu.menuRef}
                  isOpen={makeMenu.isOpen}
                  selectedLabel={selectedMakeLabel}
                  options={makeOptions}
                  onToggle={makeMenu.toggleMenu}
                  onSelect={(value) => {
                    handleMakeChange(value);
                    makeMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
              </div>

              {/* Model Dropdown */}
              <div>
                <label htmlFor="vehicleModel" className="block text-xs font-medium text-gray-700 mb-1">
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
                  disabled={!selectedMake}
                />
                {!selectedMake && (
                  <p className="mt-1 text-xs text-gray-400">Select a make first to see models</p>
                )}
              </div>

              {/* Year */}
              <div>
                <label htmlFor="vehicleYear" className="block text-xs font-medium text-gray-700 mb-1">
                  Year *
                </label>
                <input
                  id="vehicleYear"
                  type="number"
                  required={includeVehicle}
                  value={formData.vehicle?.year || ''}
                  onChange={(e) => updateVehicleField('year', parseInt(e.target.value))}
                  className="input"
                  min={2000}
                  max={new Date().getFullYear() + 1}
                />
              </div>

              {/* Color Dropdown */}
              <div>
                <label htmlFor="vehicleColor" className="block text-xs font-medium text-gray-700 mb-1">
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
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  License Plate *
                </label>
                <input
                  type="text"
                  required={includeVehicle}
                  value={formData.vehicle?.licensePlate || ''}
                  onChange={(e) => updateVehicleField('licensePlate', toUpperCase(e.target.value))}
                  className="input"
                  placeholder="ABC 123 GP"
                />
                <p className="mt-1 text-xs text-gray-400">Auto-formatted to UPPERCASE</p>
              </div>

              {/* License Plate Color */}
              <div>
                <label htmlFor="licensePlateColor" className="block text-xs font-medium text-gray-700 mb-1">
                  License Plate Color *
                </label>
                <SelectorMenu
                  menuRef={licensePlateColorMenu.menuRef}
                  isOpen={licensePlateColorMenu.isOpen}
                  selectedLabel={selectedLicensePlateColorLabel}
                  options={LICENSE_PLATE_COLOR_OPTIONS}
                  onToggle={licensePlateColorMenu.toggleMenu}
                  onSelect={(value) => {
                    updateVehicleField('licensePlateColor', value as VehicleRequest['licensePlateColor']);
                    licensePlateColorMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
              </div>

              {/* Vehicle Type */}
              <div>
                <label htmlFor="vehicleType" className="block text-xs font-medium text-gray-700 mb-1">
                  Vehicle Type *
                </label>
                <SelectorMenu
                  menuRef={vehicleTypeMenu.menuRef}
                  isOpen={vehicleTypeMenu.isOpen}
                  selectedLabel={selectedVehicleTypeLabel}
                  options={VEHICLE_TYPE_OPTIONS}
                  onToggle={vehicleTypeMenu.toggleMenu}
                  onSelect={(value) => {
                    updateVehicleField('vehicleType', value as VehicleRequest['vehicleType']);
                    vehicleTypeMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
                {selectedMake && formData.vehicle?.model && (
                  <p className="mt-1 text-xs text-green-600">
                    Auto-selected based on model
                  </p>
                )}
              </div>

              {/* Passenger Capacity */}
              <div>
                <label htmlFor="vehicleCapacity" className="block text-xs font-medium text-gray-700 mb-1">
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
              </div>
            </div>
          )}

          {!includeVehicle && (
            <p className="text-xs text-gray-500">
              You can add vehicles later from the driver's detail page.
            </p>
          )}
        </div>

        {/* Compliance Documents */}
        {includeVehicle && (
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Compliance Documents</h2>
                <p className="text-xs text-gray-500">Certificate of Fitness & Insurance Badge</p>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeComplianceDocs}
                  onChange={(e) => setIncludeComplianceDocs(e.target.checked)}
                  className="w-4 h-4 text-primary-600 rounded focus:ring-primary-500"
                />
                <span className="text-xs text-gray-600">Add documents now</span>
              </label>
            </div>

            {includeComplianceDocs && (
              <div className="space-y-6">
                {/* Certificate of Fitness (COF) */}
                <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                  <h3 className="text-md font-medium text-gray-900 mb-3 flex items-center gap-2">
                    <svg className="w-5 h-5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Certificate of Fitness (COF)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="cofNumber" className="block text-xs font-medium text-gray-700 mb-1">
                        COF Number
                      </label>
                      <input
                        id="cofNumber"
                        type="text"
                        value={cofData.cofNumber || ''}
                        onChange={(e) => setCofData((prev) => ({ ...prev, cofNumber: toUpperCase(e.target.value) }))}
                        className="input"
                        placeholder="COF-123456"
                      />
                    </div>
                    <div>
                      <label htmlFor="cofExpiryDate" className="block text-xs font-medium text-gray-700 mb-1">
                        COF Expiry Date
                      </label>
                      <input
                        id="cofExpiryDate"
                        type="date"
                        value={cofData.cofExpiryDate || ''}
                        onChange={(e) => setCofData((prev) => ({ ...prev, cofExpiryDate: e.target.value }))}
                        className="input"
                        min={new Date().toISOString().split('T')[0]}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor="cofFile" className="block text-xs font-medium text-gray-700 mb-1">
                        COF File (Image or PDF)
                      </label>
                      <input
                        ref={cofInputRef}
                        id="cofFile"
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={(e) =>
                          validateAndSetFile(
                            e.target.files?.[0],
                            setCofFile,
                            setCofUploadError,
                            cofInputRef
                          )
                        }
                        className="input"
                      />
                      {cofUploadError && <p className="mt-1 text-xs text-red-600">{cofUploadError}</p>}
                      <p className="mt-1 text-xs text-gray-500">
                        This will be uploaded to your backend (stored in R2) after the driver is created.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Insurance Badge */}
                <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                  <h3 className="text-md font-medium text-gray-900 mb-3 flex items-center gap-2">
                    <svg className="w-5 h-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                    </svg>
                    Insurance Badge
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="insuranceNumber" className="block text-xs font-medium text-gray-700 mb-1">
                        Insurance Number
                      </label>
                      <input
                        id="insuranceNumber"
                        type="text"
                        value={insuranceData.insuranceNumber || ''}
                        onChange={(e) => setInsuranceData((prev) => ({ ...prev, insuranceNumber: toUpperCase(e.target.value) }))}
                        className="input"
                        placeholder="INS-123456"
                      />
                    </div>
                    <div>
                      <label htmlFor="insuranceProvider" className="block text-xs font-medium text-gray-700 mb-1">
                        Insurance Provider
                      </label>
                      <SelectorMenu
                        menuRef={insuranceProviderMenu.menuRef}
                        isOpen={insuranceProviderMenu.isOpen}
                        selectedLabel={selectedInsuranceProviderLabel}
                        options={insuranceProviderOptions}
                        onToggle={insuranceProviderMenu.toggleMenu}
                        onSelect={(value) => {
                          setInsuranceData((prev) => ({ ...prev, insuranceProvider: value }));
                          insuranceProviderMenu.closeMenu();
                        }}
                        wrapperClassName="w-full"
                      />
                    </div>
                    <div>
                      <label htmlFor="insuranceExpiryDate" className="block text-xs font-medium text-gray-700 mb-1">
                        Insurance Expiry Date
                      </label>
                      <input
                        id="insuranceExpiryDate"
                        type="date"
                        value={insuranceData.insuranceExpiryDate || ''}
                        onChange={(e) => setInsuranceData((prev) => ({ ...prev, insuranceExpiryDate: e.target.value }))}
                        className="input"
                        min={new Date().toISOString().split('T')[0]}
                      />
                    </div>
                    <div>
                      <label htmlFor="insuranceFile" className="block text-xs font-medium text-gray-700 mb-1">
                        Insurance File (Image or PDF)
                      </label>
                      <input
                        ref={insuranceInputRef}
                        id="insuranceFile"
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={(e) =>
                          validateAndSetFile(
                            e.target.files?.[0],
                            setInsuranceFile,
                            setInsuranceUploadError,
                            insuranceInputRef
                          )
                        }
                        className="input"
                      />
                      {insuranceUploadError && <p className="mt-1 text-xs text-red-600">{insuranceUploadError}</p>}
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-amber-50 rounded-lg border border-amber-200">
                  <p className="text-xs text-amber-800">
                    <strong>Note:</strong> Documents added during registration will require admin approval before the driver can go online.
                    Drivers must have valid COF and Insurance documents to accept rides.
                  </p>
                </div>
              </div>
            )}

            {!includeComplianceDocs && (
              <p className="text-xs text-gray-500">
                Compliance documents can be added later. Drivers cannot go online until documents are uploaded and approved.
              </p>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-4">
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
                <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Registering...
              </>
            ) : (
              'Register Driver'
            )}
          </button>
        </div>
      </form>
    </div>
  );

  if (!isModal) {
    return content;
  }

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/30" onClick={handleClose} />
      <div className="absolute inset-0 overflow-y-auto">
        <div className="min-h-full flex items-start justify-center p-4">
          <div className="w-full max-w-4xl bg-white rounded-xl shadow-lg p-4">
            {content}
          </div>
        </div>
      </div>
    </div>
  );
}
