import { useId } from 'react';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { useAdminDialog } from '../../context/admin-dialog-context';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import {
  getCorporateStats,
  getCompanies,
  createCompany,
  updateCompany,
  deleteCompany,
  getCompanyUsers,
  uploadCorporateXlsx,
  downloadCorporateXlsxTemplate,
  getCsvImportHistory,
  getSystemConfiguration,
  grantAdminAccess,
} from '../../api';
import {
  ContactCell,
  DataCard,
  DataCardHeader,
  DataSelector,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  SelectorMenu,
  CorporateHelpButton,
  CorporateHelpPortal,
  type CorporateHelpTopic,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
  TextAreaField,
  TextInputField,
  HiddenFileInput,
  EmailListField,
  parseEmailEntries,
} from '../../components';
import { TABLE_STYLE_ROW_ACTIONS } from '@/components/row-actions-menu';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import type {
  Company,
  CreateCompanyRequest,
  UpdateCompanyRequest,
} from '../../types';
import {
  formatDate as formatAdminDate,
  formatMoney,
} from '../../utils/formatters';
import { adminQueryKeys } from '../../utils/admin-query';
import {
  EcorideAddIcon,
  EcorideArrowUpIcon,
  EcorideCloseIcon,
  // EcorideDeleteIcon,
  // EcorideEditIcon,
  EcorideInfoIcon,
  // EcorideVisibilityIcon,
} from '@/icons-barrel';
import { useNavigate } from 'react-router-dom';

type ModalMode =
  'create' | 'edit' | 'view' | 'upload' | 'admins' | null;
type CompanySortBy =
  | 'companyName'
  | 'totalEmployees'
  | 'totalRides'
  | 'totalSpend';

type CorporateAdminDraft = {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  status: 'pending' | 'granting' | 'granted' | 'failed';
  error?: string;
  temporaryPassword?: string;
};

type CompanyContactDraft = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  isSaved: boolean;
  error?: string;
};

type CreateCompanyVariables = {
  request: CreateCompanyRequest;
  contacts: CompanyContactDraft[];
};

const MAX_COMPANY_CONTACTS = 20;
const companyContactCountOptions = Array.from(
  { length: MAX_COMPANY_CONTACTS },
  (_, index) => ({
    value: String(index + 1),
    label: `${index + 1} ${index === 0 ? 'person' : 'people'}`,
  }),
);

function createCompanyContactDraft(
  index: number,
): CompanyContactDraft {
  return {
    id: `company-contact-${index + 1}`,
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    isSaved: false,
  };
}

function resizeCompanyContacts(
  contacts: CompanyContactDraft[],
  count: number,
): CompanyContactDraft[] {
  const boundedCount = Math.min(
    MAX_COMPANY_CONTACTS,
    Math.max(1, Math.trunc(count)),
  );
  if (boundedCount <= contacts.length)
    return contacts.slice(0, boundedCount);
  return [
    ...contacts,
    ...Array.from(
      { length: boundedCount - contacts.length },
      (_, index) =>
        createCompanyContactDraft(contacts.length + index),
    ),
  ];
}

function validateCompanyContact(
  contact: CompanyContactDraft,
  contacts: CompanyContactDraft[],
): string | null {
  if (
    !contact.firstName.trim() ||
    !contact.lastName.trim()
  ) {
    return 'Enter the contact person’s first and last name.';
  }

  const parsedEmail = parseEmailEntries([contact.email]);
  if (
    parsedEmail.invalidEmails.length > 0 ||
    parsedEmail.emails.length !== 1
  ) {
    return 'Enter one valid email address for this contact person.';
  }

  const duplicateEmail = contacts.some(
    (candidate) =>
      candidate.id !== contact.id &&
      candidate.email.trim().toLowerCase() ===
        parsedEmail.emails[0],
  );
  if (duplicateEmail)
    return 'Each contact person must use a unique email address.';

  if (
    !/^\+?[0-9][0-9 ()-]{6,19}$/.test(contact.phone.trim())
  ) {
    return 'Enter a valid phone number, including the country code where applicable.';
  }

  return null;
}

function getRequestErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (!error || typeof error !== 'object') return fallback;
  const requestError = error as {
    message?: string;
    response?: { data?: { error?: string } };
  };
  return (
    requestError.response?.data?.error ??
    requestError.message ??
    fallback
  );
}

const CREATE_CORPORATE_COMPANY_DRAFT_KEY =
  'ecoride_draft_create_corporate_company';
const CREATE_CORPORATE_COMPANY_DRAFT_VERSION = 1;

export interface CreateCorporateCompanyDraft {
  version: number;
  formData: CreateCompanyRequest;
  contactEmailDraft: string;
  companyContacts: CompanyContactDraft[];
  savedAt: string;
}

function hasCorporateCompanyDraftContent(
  formData: CreateCompanyRequest,
  contactEmailDraft: string,
  companyContacts: CompanyContactDraft[],
): boolean {
  const hasContacts = companyContacts.some(
    (c) =>
      c.firstName.trim() ||
      c.lastName.trim() ||
      c.email.trim() ||
      c.phone.trim(),
  );
  return Boolean(
    formData.companyName.trim() ||
    formData.contactEmail?.trim() ||
    (formData.contactEmails &&
      formData.contactEmails.length > 0) ||
    formData.contactPhone?.trim() ||
    formData.billingAddress?.trim() ||
    formData.taxId?.trim() ||
    contactEmailDraft.trim() ||
    hasContacts,
  );
}

function readCreateCorporateCompanyDraft(): CreateCorporateCompanyDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(
      CREATE_CORPORATE_COMPANY_DRAFT_KEY,
    );
    if (!raw) return null;
    const parsed = JSON.parse(
      raw,
    ) as Partial<CreateCorporateCompanyDraft>;
    if (!parsed.formData) return null;
    return {
      version: CREATE_CORPORATE_COMPANY_DRAFT_VERSION,
      formData: {
        companyName: parsed.formData.companyName ?? '',
        contactEmail: parsed.formData.contactEmail ?? '',
        contactEmails: parsed.formData.contactEmails ?? [],
        contactPhone: parsed.formData.contactPhone ?? '',
        billingAddress:
          parsed.formData.billingAddress ?? '',
        taxId: parsed.formData.taxId ?? '',
      },
      contactEmailDraft: parsed.contactEmailDraft ?? '',
      companyContacts:
        Array.isArray(parsed.companyContacts) &&
        parsed.companyContacts.length > 0
          ? parsed.companyContacts
          : [createCompanyContactDraft(0)],
      savedAt:
        typeof parsed.savedAt === 'string'
          ? parsed.savedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writeCreateCorporateCompanyDraft(draft: {
  formData: CreateCompanyRequest;
  contactEmailDraft: string;
  companyContacts: CompanyContactDraft[];
}): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(
      CREATE_CORPORATE_COMPANY_DRAFT_KEY,
      JSON.stringify({
        ...draft,
        version: CREATE_CORPORATE_COMPANY_DRAFT_VERSION,
        savedAt: new Date().toISOString(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

function removeCreateCorporateCompanyDraft(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(
      CREATE_CORPORATE_COMPANY_DRAFT_KEY,
    );
  } catch {
    // Ignore storage deletion errors
  }
}

const companySortOptions: Array<{
  value: CompanySortBy;
  label: string;
}> = [
  { value: 'totalSpend', label: 'Earnings' },
  { value: 'totalRides', label: 'Rides' },
  { value: 'totalEmployees', label: 'Employees' },
  { value: 'companyName', label: 'Name' },
];

export default function CorporatePage() {
  const panelTitleId = useId();
  const dialog = useAdminDialog();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [modalMode, setModalMode] =
    useState<ModalMode>(null);
  const [selectedCompany, setSelectedCompany] =
    useState<Company | null>(null);
  const [formData, setFormData] =
    useState<CreateCompanyRequest>({
      companyName: '',
      contactEmail: '',
      contactEmails: [],
      contactPhone: '',
      billingAddress: '',
      taxId: '',
    });
  const [contactEmailDraft, setContactEmailDraft] =
    useState('');
  const [companyContacts, setCompanyContacts] = useState<
    CompanyContactDraft[]
  >(() => [createCompanyContactDraft(0)]);
  const [draftStatus, setDraftStatus] = useState('');
  const [formError, setFormError] = useState('');
  const [adminDrafts, setAdminDrafts] = useState<
    CorporateAdminDraft[]
  >([]);
  const [isGrantingAdmins, setIsGrantingAdmins] =
    useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] =
    useState<CompanySortBy>('totalSpend');
  const [sortOrder, setSortOrder] = useState<
    'asc' | 'desc'
  >('desc');
  const [helpTopic, setHelpTopic] =
    useState<CorporateHelpTopic | null>(null);
  const sortMenu = useDropdownMenu();

  useEffect(() => {
    if (modalMode !== 'create') return;

    const timer = window.setTimeout(() => {
      if (
        hasCorporateCompanyDraftContent(
          formData,
          contactEmailDraft,
          companyContacts,
        )
      ) {
        writeCreateCorporateCompanyDraft({
          formData,
          contactEmailDraft,
          companyContacts,
        });
      } else {
        removeCreateCorporateCompanyDraft();
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [
    formData,
    contactEmailDraft,
    companyContacts,
    modalMode,
  ]);

  const persistDraftNow = () => {
    if (
      !hasCorporateCompanyDraftContent(
        formData,
        contactEmailDraft,
        companyContacts,
      )
    ) {
      removeCreateCorporateCompanyDraft();
      setDraftStatus('Nothing to save');
      return;
    }
    const saved = writeCreateCorporateCompanyDraft({
      formData,
      contactEmailDraft,
      companyContacts,
    });
    setDraftStatus(
      saved ? 'Draft saved' : 'Draft could not be saved',
    );
  };

  const clearDraft = () => {
    removeCreateCorporateCompanyDraft();
    setFormData({
      companyName: '',
      contactEmail: '',
      contactEmails: [],
      contactPhone: '',
      billingAddress: '',
      taxId: '',
    });
    setContactEmailDraft('');
    setCompanyContacts([createCompanyContactDraft(0)]);
    setFormError('');
    setDraftStatus('Draft cleared');
  };

  // Fetch corporate commission rate from system config
  const { data: commissionConfig } = useQuery({
    queryKey: adminQueryKeys.configs.singleSystem(
      'Platform:CorporateRidePlatformCommissionRate',
    ),
    queryFn: () =>
      getSystemConfiguration(
        'Platform:CorporateRidePlatformCommissionRate',
      ),
    staleTime: 60_000,
  });

  const corporateCommissionRate = commissionConfig?.isActive
    ? parseFloat(commissionConfig.value) || 0.1
    : 0.1;
  const corporateCommissionPct = Math.round(
    corporateCommissionRate * 100,
  );
  const driverFleetPct = 100 - corporateCommissionPct;

  // Fetch corporate stats
  const { data: stats } = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.stats,
    queryFn: getCorporateStats,
  });

  // Fetch companies
  const { data: companies, isLoading } = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.companies,
    queryFn: getCompanies,
  });

  // Create mutation
  const createMutation = useMutation({
    mutationFn: ({ request }: CreateCompanyVariables) =>
      createCompany(request),
    onSuccess: (company, variables) => {
      removeCreateCorporateCompanyDraft();
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporateAdmin.companies,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporateAdmin.stats,
      });
      setSelectedCompany(company);
      setAdminDrafts(
        variables.contacts.map((contact) => ({
          email: contact.email,
          firstName: contact.firstName,
          lastName: contact.lastName,
          phone: contact.phone,
          status: 'pending',
        })),
      );
      setFormError('');
      setContactEmailDraft('');
      setDraftStatus('');
      setModalMode('admins');
    },
    onError: (error) =>
      setFormError(
        getRequestErrorMessage(
          error,
          'Failed to create company',
        ),
      ),
  });

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: UpdateCompanyRequest;
    }) => updateCompany(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporateAdmin.companies,
      });
      closeModal();
    },
    onError: (error) =>
      setFormError(
        getRequestErrorMessage(
          error,
          'Failed to update company',
        ),
      ),
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteCompany(id),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporateAdmin.companies,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporateAdmin.stats,
      });
    },
  });

  const openCreateModal = () => {
    const draft = readCreateCorporateCompanyDraft();
    if (draft) {
      setFormData(draft.formData);
      setContactEmailDraft(draft.contactEmailDraft);
      setCompanyContacts(draft.companyContacts);
      setDraftStatus('Draft restored');
    } else {
      setFormData({
        companyName: '',
        contactEmail: '',
        contactEmails: [],
        contactPhone: '',
        billingAddress: '',
        taxId: '',
      });
      setContactEmailDraft('');
      setCompanyContacts([createCompanyContactDraft(0)]);
      setDraftStatus('');
    }
    setSelectedCompany(null);
    setFormError('');
    setModalMode('create');
  };

  const openEditModal = (company: Company) => {
    setFormData({
      companyName: company.companyName,
      contactEmail: company.contactEmail || '',
      contactEmails: company.contactEmails?.length
        ? company.contactEmails
        : company.contactEmail
          ? [company.contactEmail]
          : [],
      contactPhone: company.contactPhone || '',
      billingAddress: company.billingAddress || '',
      taxId: company.taxId || '',
    });
    setSelectedCompany(company);
    setContactEmailDraft('');
    setCompanyContacts([createCompanyContactDraft(0)]);
    setDraftStatus('');
    setFormError('');
    setModalMode('edit');
  };

  const openViewModal = (company: Company) => {
    setSelectedCompany(company);
    setModalMode('view');
  };

  const openUploadModal = (company: Company) => {
    setSelectedCompany(company);
    setModalMode('upload');
  };

  const closeModal = () => {
    setModalMode(null);
    setSelectedCompany(null);
    setFormData({
      companyName: '',
      contactEmail: '',
      contactEmails: [],
      contactPhone: '',
      billingAddress: '',
      taxId: '',
    });
    setContactEmailDraft('');
    setCompanyContacts([createCompanyContactDraft(0)]);
    setFormError('');
    setDraftStatus('');
    setAdminDrafts([]);
    setIsGrantingAdmins(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (modalMode === 'create') {
      const incompleteContact = companyContacts.find(
        (contact) => !contact.isSaved,
      );
      if (incompleteContact) {
        const contactNumber =
          companyContacts.findIndex(
            (contact) =>
              contact.id === incompleteContact.id,
          ) + 1;
        setFormError(
          `Add contact person ${contactNumber} before creating the company.`,
        );
        return;
      }

      const normalizedContacts = companyContacts.map(
        (contact) => ({
          ...contact,
          firstName: contact.firstName.trim(),
          lastName: contact.lastName.trim(),
          email: contact.email.trim().toLowerCase(),
          phone: contact.phone.trim(),
          error: undefined,
        }),
      );
      const request: CreateCompanyRequest = {
        ...formData,
        contactEmail: normalizedContacts[0]?.email,
        contactEmails: normalizedContacts.map(
          (contact) => contact.email,
        ),
        contactPhone: normalizedContacts[0]?.phone,
      };
      createMutation.mutate({
        request,
        contacts: normalizedContacts,
      });
      return;
    }

    const parsedEmails = parseEmailEntries([
      ...(formData.contactEmails ?? []),
      contactEmailDraft,
    ]);
    if (parsedEmails.invalidEmails.length > 0) {
      setFormError(
        `Invalid email${parsedEmails.invalidEmails.length === 1 ? '' : 's'}: ${parsedEmails.invalidEmails.join(', ')}`,
      );
      return;
    }
    if (parsedEmails.emails.length > 20) {
      setFormError(
        'A company can have at most 20 contact emails.',
      );
      return;
    }
    const request = {
      ...formData,
      contactEmail: parsedEmails.emails[0],
      contactEmails: parsedEmails.emails,
    };
    setContactEmailDraft('');
    if (modalMode === 'edit' && selectedCompany) {
      updateMutation.mutate({
        id: selectedCompany.id,
        data: request,
      });
    }
  };

  const updateCompanyContact = (
    id: string,
    changes: Partial<CompanyContactDraft>,
  ) => {
    setCompanyContacts((current) =>
      current.map((contact) =>
        contact.id === id
          ? { ...contact, ...changes, error: undefined }
          : contact,
      ),
    );
  };

  const saveCompanyContact = (id: string) => {
    setCompanyContacts((current) =>
      current.map((contact) => {
        if (contact.id !== id) return contact;
        const validationError = validateCompanyContact(
          contact,
          current,
        );
        if (validationError)
          return {
            ...contact,
            isSaved: false,
            error: validationError,
          };

        return {
          ...contact,
          firstName: contact.firstName.trim(),
          lastName: contact.lastName.trim(),
          email: contact.email.trim().toLowerCase(),
          phone: contact.phone.trim(),
          isSaved: true,
          error: undefined,
        };
      }),
    );
    setFormError('');
  };

  const updateAdminDraft = (
    email: string,
    changes: Partial<CorporateAdminDraft>,
  ) => {
    setAdminDrafts((current) =>
      current.map((draft) =>
        draft.email === email
          ? { ...draft, ...changes }
          : draft,
      ),
    );
  };

  const handleGrantCompanyAdmins = async (
    event: React.FormEvent,
  ) => {
    event.preventDefault();
    if (!selectedCompany) return;

    setFormError('');
    const incomplete = adminDrafts.find(
      (draft) =>
        draft.status !== 'granted' &&
        (!draft.firstName.trim() ||
          !draft.lastName.trim() ||
          !draft.phone.trim()),
    );
    if (incomplete) {
      setFormError(
        `First name, last name, and phone number are required for ${incomplete.email}.`,
      );
      return;
    }

    setIsGrantingAdmins(true);
    for (const draft of adminDrafts.filter(
      (value) => value.status !== 'granted',
    )) {
      updateAdminDraft(draft.email, {
        status: 'granting',
        error: undefined,
      });
      try {
        const result = await grantAdminAccess({
          email: draft.email,
          adminRole: 'corporate_admin',
          companyId: selectedCompany.id,
          firstName: draft.firstName.trim(),
          lastName: draft.lastName.trim(),
          phone: draft.phone.trim() || undefined,
        });
        updateAdminDraft(draft.email, {
          status: 'granted',
          temporaryPassword: result.temporaryPassword,
          error: undefined,
        });
      } catch (error) {
        updateAdminDraft(draft.email, {
          status: 'failed',
          error: getRequestErrorMessage(
            error,
            'Failed to grant corporate admin access',
          ),
        });
      }
    }
    setIsGrantingAdmins(false);
  };

  const handleDelete = async (company: Company) => {
    if (
      await dialog.confirm(
        `Are you sure you want to delete "${company.companyName}"? This will remove all corporate users associated with this company.`,
      )
    ) {
      deleteMutation.mutate(company.id);
    }
  };

  const formatCurrency = (amount: number) => {
    return formatMoney(amount);
  };

  const totalCorporateSpend =
    stats?.totalCorporateSpend ?? 0;
  const platformShareTotal =
    totalCorporateSpend * corporateCommissionRate;
  // const driverOrFleetShareTotal = totalCorporateSpend * (1 - corporateCommissionRate);

  const filteredCompanies = useMemo(() => {
    const source = companies ?? [];
    const normalizedSearch = searchTerm
      .trim()
      .toLowerCase();

    const searched = source.filter((company) => {
      if (!normalizedSearch) return true;

      const searchableText = [
        company.companyName,
        company.companyCode,
        ...(company.contactEmails ?? []),
        company.contactEmail,
        company.contactPhone,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchableText.includes(normalizedSearch);
    });

    return [...searched].sort((a, b) => {
      if (sortBy === 'companyName') {
        return sortOrder === 'asc'
          ? a.companyName.localeCompare(b.companyName)
          : b.companyName.localeCompare(a.companyName);
      }

      const numericA =
        sortBy === 'totalEmployees'
          ? a.totalEmployees
          : sortBy === 'totalRides'
            ? a.totalRides
            : a.totalSpend;
      const numericB =
        sortBy === 'totalEmployees'
          ? b.totalEmployees
          : sortBy === 'totalRides'
            ? b.totalRides
            : b.totalSpend;

      return sortOrder === 'asc'
        ? numericA - numericB
        : numericB - numericA;
    });
  }, [companies, searchTerm, sortBy, sortOrder]);

  const sortFilterLabel =
    companySortOptions.find(
      (option) => option.value === sortBy,
    )?.label ?? 'Earnings';
  const savedCompanyContactCount = companyContacts.filter(
    (contact) => contact.isSaved,
  ).length;

  return (
    <div className="space-y-4">
      {/* Header */}
      {/* <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"> */}
      <PageHeader
        title="Corporate Program"
        subtitle="Manage corporate clients and employee riders."
        right={
          <CorporateHelpButton
            onClick={() => setHelpTopic('travel_policy')}
            label="Program Guidance"
          />
        }
      />
      {/* </div> */}

      {/* Stats Cards */}
      {stats && (
        <MetricsGrid>
          <MetricCard
            label="Companies"
            value={stats.totalCompanies}
            note="total onboarded organisations"
          />
          <MetricCard
            label="Corporate Users"
            value={stats.totalCorporateUsers}
            note="all registered staff riders"
          />
          <MetricCard
            label="Total Spend"
            value={formatCurrency(
              stats.totalCorporateSpend,
            )}
            note="gross corporate fare value"
          />
          <MetricCard
            label={`Our Earnings (${corporateCommissionPct}%)`}
            value={formatCurrency(platformShareTotal)}
            note="platform commission share"
          />
        </MetricsGrid>
      )}

      <div className="pb-0" />

      {/* Loading */}
      {isLoading && (
        <div className="flex justify-center py-12">
          <div className="animate-spin h-8 w-8 border-b-2 border-accent-600"></div>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && companies?.length === 0 && (
        <div className="text-center py-12 admin-panel">
          <EcorideInfoIcon
            sx={{ fontSize: 48 }}
            className="mx-auto text-muted-foreground"
          />
          <h3 className="mt-2 text-xs font-medium text-foreground">
            No companies yet
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Get started by adding a corporate client.
          </p>
          <button
            onClick={openCreateModal}
            className="mt-4 inline-flex items-center gap-2 btn-blue"
          >
            <EcorideAddIcon sx={{ fontSize: 20 }} />
            Add Company
          </button>
        </div>
      )}

      {/* Companies list */}
      {companies &&
        companies.length > 0 &&
        filteredCompanies.length === 0 && (
          <div className="admin-panel py-10 text-center">
            <p className="text-xs text-foreground">
              No companies match your current search/filter.
            </p>
          </div>
        )}

      {companies && filteredCompanies.length > 0 && (
        <DataCard>
          <div className="mb-2 flex w-full flex-col gap-2 md:flex-row md:items-end">
            {/* Add Company Button */}
            <button
              onClick={openCreateModal}
              className="inline-flex py-4 items-center gap-2 btn-blue"
            >
              <EcorideAddIcon sx={{ fontSize: 20 }} />
              Add Company
            </button>

            <TextInputField
              containerClassName="w-full md:flex-1"
              label="Search companies"
              placeholder="Company, code, email, or phone"
              value={searchTerm}
              onChange={setSearchTerm}
              inputClassName="rounded-full"
            />

            <div className="w-full md:w-56">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-foreground">
                  Sort by
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setSortOrder((current) =>
                      current === 'asc' ? 'desc' : 'asc',
                    )
                  }
                  className="mb-1 text-xs underline text-green-600 font-semibold"
                >
                  {sortOrder === 'asc'
                    ? 'Ascending'
                    : 'Descending'}
                </button>
              </div>
              <SelectorMenu
                menuRef={sortMenu.menuRef}
                isOpen={sortMenu.isOpen}
                selectedLabel={sortFilterLabel}
                options={companySortOptions}
                onToggle={sortMenu.toggleMenu}
                onSelect={(value) => {
                  setSortBy(value as CompanySortBy);
                  sortMenu.closeMenu();
                }}
                wrapperClassName="w-full"
              />
            </div>
          </div>

          <DataCardHeader>
            <div className="sr-only">
              Corporate companies table
            </div>
          </DataCardHeader>
          <ResponsiveDataSurface
            mobile={filteredCompanies.map((company) => (
              <div
                key={company.id}
                className="admin-mobile-data-card"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {company.companyName}
                    </p>
                    <p className="truncate font-mono text-xs text-muted-foreground">
                      {company.companyCode}
                    </p>
                    {company.contactEmail ? (
                      <p className="truncate text-xs text-muted-foreground">
                        {company.contactEmail}
                        {company.contactEmails.length > 1
                          ? ` +${company.contactEmails.length - 1}`
                          : ''}
                      </p>
                    ) : null}
                  </div>
                  <StatusPill
                    status={
                      company.isActive
                        ? 'active'
                        : 'inactive'
                    }
                  />
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <p className="admin-mobile-stat-label">
                      Employees
                    </p>
                    <p className="admin-mobile-stat-value font-medium">
                      {company.totalEmployees}{' '}
                      <span className="text-xs text-muted-foreground">
                        ({company.activeEmployees} active)
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="admin-mobile-stat-label">
                      Rides
                    </p>
                    <p className="admin-mobile-stat-value font-medium">
                      {company.totalRides}
                    </p>
                  </div>
                  <div>
                    <p className="admin-mobile-stat-label">
                      Total Spend
                    </p>
                    <p className="admin-mobile-stat-value font-medium">
                      {formatCurrency(company.totalSpend)}
                    </p>
                  </div>
                  <div>
                    <p className="admin-mobile-stat-label">
                      Platform
                    </p>
                    <p className="admin-mobile-stat-value font-medium">
                      {formatCurrency(
                        company.totalSpend *
                          corporateCommissionRate,
                      )}
                    </p>
                  </div>
                </div>

                <div className="mt-2">
                  <p className="admin-mobile-stat-label">
                    Driver/Fleet
                  </p>
                  <p className="admin-mobile-stat-value font-medium">
                    {formatCurrency(
                      company.totalSpend *
                        (1 - corporateCommissionRate),
                    )}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-end border-t border-gray-100 pt-3">
                  <RowActionsMenu
                    items={[
                      {
                        label: 'Billing & operations',
                        onSelect: () =>
                          navigate(
                            `/corporate/${company.id}`,
                          ),
                      },
                      {
                        label: 'Company profile',
                        onSelect: () =>
                          openViewModal(company),
                      },
                      {
                        label: 'Upload CSV',
                        onSelect: () =>
                          openUploadModal(company),
                      },
                      {
                        label: 'Edit',
                        onSelect: () =>
                          openEditModal(company),
                      },
                      {
                        label: 'Delete',
                        tone: 'danger',
                        onSelect: () =>
                          handleDelete(company),
                      },
                    ]}
                  />
                </div>
              </div>
            ))}
            desktop={
              <TableSurface id="table-corporate-companies">
                <StandardTable>
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell className="w-[270px]">
                        Company
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[100px]">
                        Code
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[140px]">
                        Employees
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[80px]">
                        Rides
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[120px]">
                        Total Spend
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[140px]">
                        Platform ({corporateCommissionPct}%)
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[160px]">
                        Driver/Fleet ({driverFleetPct}%)
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[110px]">
                        Status
                      </StandardHeadCell>
                      <StandardHeadCell
                        className={TABLE_STYLE_ROW_ACTIONS}
                      >
                        Actions
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border bg-card">
                    {filteredCompanies.map((company) => (
                      <tr
                        key={company.id}
                        className="hover:bg-gray-50"
                      >
                        <td className="px-4 py-2 whitespace-nowrap">
                          <div>
                            <p className="font-medium text-foreground">
                              {company.companyName}
                            </p>
                            {company.contactEmail && (
                              <p className="text-xs text-muted-foreground">
                                {company.contactEmail}
                                {company.contactEmails
                                  .length > 1
                                  ? ` +${company.contactEmails.length - 1}`
                                  : ''}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap">
                          <span className="font-mono text-xs text-foreground">
                            {company.companyCode}
                          </span>
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap">
                          <span className="text-foreground">
                            {company.totalEmployees}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            {' '}
                            ({company.activeEmployees}{' '}
                            active)
                          </span>
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-foreground">
                          {company.totalRides}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-foreground">
                          {formatCurrency(
                            company.totalSpend,
                          )}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-foreground">
                          {formatCurrency(
                            company.totalSpend *
                              corporateCommissionRate,
                          )}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-foreground">
                          {formatCurrency(
                            company.totalSpend *
                              (1 - corporateCommissionRate),
                          )}
                        </td>
                        {/* Status pill */}
                        <td className="px-4 py-2 whitespace-nowrap">
                          <StatusPill
                            status={
                              company.isActive
                                ? 'active'
                                : 'inactive'
                            }
                          />
                        </td>
                        <td className="sticky-actions-cell px-4 py-2 whitespace-nowrap text-right">
                          <RowActionsMenu
                            items={[
                              {
                                label:
                                  'Billing & operations',
                                onSelect: () =>
                                  navigate(
                                    `/corporate/${company.id}`,
                                  ),
                              },
                              {
                                label: 'Company profile',
                                onSelect: () =>
                                  openViewModal(company),
                              },
                              {
                                label: 'Upload CSV',
                                onSelect: () =>
                                  openUploadModal(company),
                              },
                              {
                                label: 'Edit',
                                onSelect: () =>
                                  openEditModal(company),
                              },
                              {
                                label: 'Delete',
                                tone: 'danger',
                                onSelect: () =>
                                  handleDelete(company),
                              },
                            ]}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        </DataCard>
      )}

      <CorporateHelpPortal
        topic={helpTopic}
        isOpen={Boolean(helpTopic)}
        onClose={() => setHelpTopic(null)}
      />

      {/* Create/Edit Modal */}
      {(modalMode === 'create' || modalMode === 'edit') && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-1'}
          onClose={closeModal}
          size="md"
        >
          <div
            className="w-full overflow-y-auto border border-border bg-card p-6 text-card-foreground space-y-4 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <h3
                  id={panelTitleId + '-1'}
                  className="text-base font-semibold text-foreground"
                >
                  {modalMode === 'create'
                    ? 'Add New Company'
                    : 'Edit Company'}
                </h3>
                {modalMode === 'create' && draftStatus && (
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-muted text-muted-foreground">
                    {draftStatus}
                  </span>
                )}
              </div>
            </div>

            <form
              onSubmit={handleSubmit}
              className="space-y-4"
            >
              {formError ? (
                <p
                  className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
                  role="alert"
                >
                  {formError}
                </p>
              ) : null}

              <TextInputField
                label="Company Name *"
                value={formData.companyName}
                onChange={(value) =>
                  setFormData({
                    ...formData,
                    companyName: value,
                  })
                }
                required
                placeholder="Enter company name"
              />

              {modalMode === 'create' ? (
                <section className="space-y-4 rounded-xl border border-border bg-muted/20 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h4
                        id="company-contacts-heading"
                        className="text-sm font-semibold text-foreground"
                      >
                        Company contact people
                      </h4>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Add the people who should receive
                        Corporate Admin access after the
                        company is created.
                      </p>
                    </div>
                    <span
                      className={`badge shrink-0 ${savedCompanyContactCount === companyContacts.length ? 'badge-green' : 'badge-yellow'}`}
                      aria-live="polite"
                    >
                      {savedCompanyContactCount ===
                      companyContacts.length
                        ? `${savedCompanyContactCount} ${savedCompanyContactCount === 1 ? 'person' : 'people'} added`
                        : `${savedCompanyContactCount} of ${companyContacts.length} ${companyContacts.length === 1 ? 'person' : 'people'} added`}
                    </span>
                  </div>

                  <DataSelector
                    label="How many contact people are you adding?"
                    value={String(companyContacts.length)}
                    onChange={(value) => {
                      const count = Number(value);
                      if (!Number.isInteger(count)) return;
                      setCompanyContacts((current) =>
                        resizeCompanyContacts(
                          current,
                          count,
                        ),
                      );
                      setFormError('');
                    }}
                    options={companyContactCountOptions}
                    className="max-w-xs"
                    disabled={createMutation.isPending}
                  />

                  <div className="space-y-3">
                    {companyContacts.map(
                      (contact, index) =>
                        contact.isSaved ? (
                          <article
                            key={contact.id}
                            className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="badge badge-green">
                                  Person {index + 1}
                                </span>
                                <p className="truncate text-xs font-semibold text-foreground">
                                  {contact.firstName}{' '}
                                  {contact.lastName}
                                </p>
                              </div>
                              <p className="mt-1 truncate text-xs text-muted-foreground">
                                {contact.email}
                              </p>
                              <p className="truncate font-mono text-xs text-muted-foreground">
                                {contact.phone}
                              </p>
                            </div>
                            <button
                              type="button"
                              className="btn-secondary shrink-0"
                              disabled={
                                createMutation.isPending
                              }
                              onClick={() =>
                                updateCompanyContact(
                                  contact.id,
                                  {
                                    isSaved: false,
                                  },
                                )
                              }
                            >
                              Edit person
                            </button>
                          </article>
                        ) : (
                          <fieldset
                            key={contact.id}
                            className="rounded-lg border border-border bg-card p-4"
                            disabled={
                              createMutation.isPending
                            }
                          >
                            <legend className="px-1 text-xs font-semibold text-foreground">
                              Contact person {index + 1}
                            </legend>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <TextInputField
                                label="First Name *"
                                value={contact.firstName}
                                onChange={(firstName) =>
                                  updateCompanyContact(
                                    contact.id,
                                    { firstName },
                                  )
                                }
                                placeholder="First name"
                                required
                              />
                              <TextInputField
                                label="Last Name *"
                                value={contact.lastName}
                                onChange={(lastName) =>
                                  updateCompanyContact(
                                    contact.id,
                                    { lastName },
                                  )
                                }
                                placeholder="Last name"
                                required
                              />
                              <TextInputField
                                label="Email Address *"
                                type="email"
                                value={contact.email}
                                onChange={(email) =>
                                  updateCompanyContact(
                                    contact.id,
                                    { email },
                                  )
                                }
                                placeholder="person@company.com"
                                required
                              />
                              <TextInputField
                                label="Phone Number *"
                                type="tel"
                                value={contact.phone}
                                onChange={(phone) =>
                                  updateCompanyContact(
                                    contact.id,
                                    { phone },
                                  )
                                }
                                placeholder="+265912345678"
                                required
                              />
                            </div>
                            {contact.error ? (
                              <p
                                className="mt-2 text-xs text-red-700"
                                role="alert"
                              >
                                {contact.error}
                              </p>
                            ) : null}
                            <div className="mt-3 flex justify-end">
                              <button
                                type="button"
                                className="btn-primary"
                                onClick={() =>
                                  saveCompanyContact(
                                    contact.id,
                                  )
                                }
                              >
                                Add person
                              </button>
                            </div>
                          </fieldset>
                        ),
                    )}
                  </div>

                  <p className="text-xs text-muted-foreground">
                    The first saved person becomes the
                    company’s primary contact. Every saved
                    person is carried into the Corporate
                    Admin account step with their own phone
                    number.
                  </p>
                </section>
              ) : (
                <>
                  <EmailListField
                    label="Contact Emails"
                    emails={formData.contactEmails ?? []}
                    draft={contactEmailDraft}
                    disabled={updateMutation.isPending}
                    onDraftChange={setContactEmailDraft}
                    onEmailsChange={(emails) =>
                      setFormData({
                        ...formData,
                        contactEmail: emails[0],
                        contactEmails: emails,
                      })
                    }
                    onValidationError={setFormError}
                  />

                  <TextInputField
                    label="Primary Contact Phone"
                    type="tel"
                    value={formData.contactPhone ?? ''}
                    onChange={(value) =>
                      setFormData({
                        ...formData,
                        contactPhone: value,
                      })
                    }
                    placeholder="+265912345678"
                  />
                </>
              )}

              <TextAreaField
                label="Billing Address"
                value={formData.billingAddress ?? ''}
                onChange={(value) =>
                  setFormData({
                    ...formData,
                    billingAddress: value,
                  })
                }
                rows={2}
                inputClassName="h-20 resize-none py-2"
                placeholder="Company billing address"
              />

              <TextInputField
                label="Tax ID"
                value={formData.taxId ?? ''}
                onChange={(value) =>
                  setFormData({ ...formData, taxId: value })
                }
                placeholder="Company tax ID"
              />

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-5 border-t border-border">
                <div>
                  {modalMode === 'create' && (
                    <div className="flex items-center gap-2">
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
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="btn-secondary inline-flex items-center gap-2 justify-center"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      createMutation.isPending ||
                      updateMutation.isPending ||
                      (modalMode === 'create' &&
                        savedCompanyContactCount !==
                          companyContacts.length)
                    }
                    className="btn-blue inline-flex items-center gap-2 justify-center disabled:opacity-50"
                  >
                    {createMutation.isPending ||
                    updateMutation.isPending
                      ? 'Saving...'
                      : modalMode === 'create'
                        ? 'Add Company'
                        : 'Save Changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </AdminSidePanel>
      )}

      {/* Post-company corporate administrator onboarding */}
      {modalMode === 'admins' && selectedCompany && (
        <AdminSidePanel
          labelledBy="company-admin-onboarding-title"
          onClose={closeModal}
          size="xl"
          closeDisabled={isGrantingAdmins}
        >
          <section className="w-full overflow-y-auto border border-border bg-card p-6 text-card-foreground space-y-4 min-h-full">
            <div>
              <h2
                id="company-admin-onboarding-title"
                className="text-base font-semibold text-foreground"
              >
                Add administrators for{' '}
                {selectedCompany.companyName}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                The company has been created. Review the
                saved contact people, then create or grant
                each Corporate Admin account.
              </p>
            </div>

            {formError ? (
              <p
                className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
                role="alert"
              >
                {formError}
              </p>
            ) : null}

            <form
              onSubmit={handleGrantCompanyAdmins}
              className="space-y-4"
            >
              <div className="space-y-3">
                {adminDrafts.map((draft, index) => {
                  const locked =
                    draft.status === 'granted' ||
                    draft.status === 'granting';
                  return (
                    <fieldset
                      key={draft.email}
                      className="rounded-lg border border-border p-4"
                      disabled={locked || isGrantingAdmins}
                    >
                      <legend className="px-1 text-xs font-semibold text-foreground">
                        Administrator {index + 1}
                      </legend>
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                          {draft.email}
                        </span>
                        <StatusPill
                          tone={
                            draft.status === 'granted'
                              ? 'success'
                              : draft.status === 'failed'
                                ? 'danger'
                                : draft.status ===
                                    'granting'
                                  ? 'info'
                                  : 'warning'
                          }
                        >
                          {draft.status === 'granting'
                            ? 'Creating account…'
                            : draft.status}
                        </StatusPill>
                      </div>
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <TextInputField
                          label="First Name *"
                          value={draft.firstName}
                          disabled={
                            locked || isGrantingAdmins
                          }
                          onChange={(firstName) =>
                            updateAdminDraft(draft.email, {
                              firstName,
                              status:
                                draft.status === 'failed'
                                  ? 'pending'
                                  : draft.status,
                            })
                          }
                          placeholder="Administrator first name"
                        />
                        <TextInputField
                          label="Last Name *"
                          value={draft.lastName}
                          disabled={
                            locked || isGrantingAdmins
                          }
                          onChange={(lastName) =>
                            updateAdminDraft(draft.email, {
                              lastName,
                              status:
                                draft.status === 'failed'
                                  ? 'pending'
                                  : draft.status,
                            })
                          }
                          placeholder="Administrator last name"
                        />
                        <TextInputField
                          label="Phone *"
                          type="tel"
                          value={draft.phone}
                          disabled={
                            locked || isGrantingAdmins
                          }
                          onChange={(phone) =>
                            updateAdminDraft(draft.email, {
                              phone,
                              status:
                                draft.status === 'failed'
                                  ? 'pending'
                                  : draft.status,
                            })
                          }
                          placeholder="+265912345678"
                          required
                          containerClassName="md:col-span-2"
                        />
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">
                        The temporary password uses the
                        final four phone digits.
                      </p>
                      {draft.error ? (
                        <p className="mt-2 text-xs text-red-700">
                          {draft.error}
                        </p>
                      ) : null}
                      {draft.status === 'granted' ? (
                        <p className="mt-2 text-xs text-emerald-700">
                          Corporate Admin access granted and
                          the corporate portal email was
                          sent.
                        </p>
                      ) : null}
                    </fieldset>
                  );
                })}
              </div>

              <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-5">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={isGrantingAdmins}
                  onClick={closeModal}
                >
                  {adminDrafts.every(
                    (draft) => draft.status === 'granted',
                  )
                    ? 'Done'
                    : 'Finish Later'}
                </button>
                {adminDrafts.some(
                  (draft) => draft.status !== 'granted',
                ) ? (
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={isGrantingAdmins}
                  >
                    {isGrantingAdmins
                      ? 'Granting Corporate Admin access…'
                      : adminDrafts.some(
                            (draft) =>
                              draft.status === 'failed',
                          )
                        ? 'Retry Remaining Admins'
                        : `Grant ${adminDrafts.length} Corporate Admin${adminDrafts.length === 1 ? '' : 's'}`}
                  </button>
                ) : null}
              </div>
            </form>
          </section>
        </AdminSidePanel>
      )}

      {/* View Modal */}
      {modalMode === 'view' && selectedCompany && (
        <CompanyDetailModal
          company={selectedCompany}
          onClose={closeModal}
        />
      )}

      {/* Upload Modal */}
      {modalMode === 'upload' && selectedCompany && (
        <CsvUploadModal
          company={selectedCompany}
          onClose={closeModal}
        />
      )}
    </div>
  );
}

// Company Detail Modal
function CompanyDetailModal({
  company,
  onClose,
}: {
  company: Company;
  onClose: () => void;
}) {
  const panelTitleId = useId();
  // Fetch company users
  const { data: users, isLoading } = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.companyUsers(
      company.id,
    ),
    queryFn: () => getCompanyUsers(company.id),
  });

  const formatCurrency = (amount: number) => {
    return formatMoney(amount);
  };

  return (
    <AdminSidePanel
      labelledBy={panelTitleId + '-3'}
      onClose={onClose}
      size="md"
    >
      <div
        className="w-full overflow-y-auto border border-border bg-card p-6 text-card-foreground space-y-4 min-h-full"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-border">
          <div className="flex items-start justify-between">
            <div>
              <h3
                id={panelTitleId + '-3'}
                className="text-xl font-semibold text-foreground"
              >
                {company.companyName}
              </h3>
              <p className="text-xs text-muted-foreground">
                Company Code: {company.companyCode}
              </p>
              {company.contactEmails.length > 0 ? (
                <div
                  className="mt-2 flex flex-wrap gap-1.5"
                  aria-label="Company contact emails"
                >
                  {company.contactEmails.map((email) => (
                    <span
                      key={email}
                      className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"
                    >
                      {email}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-lg"
            >
              <EcorideCloseIcon
                sx={{ fontSize: 18 }}
                className="text-muted-foreground"
              />
            </button>
          </div>

          {/* Company stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
            <div>
              <p className="text-base font-semibold text-accent-600">
                {company.totalEmployees}
              </p>
              <p className="text-xs text-muted-foreground">
                Total Employees
              </p>
            </div>
            <div>
              <p className="text-base font-semibold text-green-600">
                {company.activeEmployees}
              </p>
              <p className="text-xs text-muted-foreground">
                Active Employees
              </p>
            </div>
            <div>
              <p className="text-base font-semibold text-accent-600">
                {company.totalRides}
              </p>
              <p className="text-xs text-muted-foreground">
                Total Rides
              </p>
            </div>
            <div>
              <p className="text-base font-semibold text-accent-600">
                {formatCurrency(company.totalSpend)}
              </p>
              <p className="text-xs text-muted-foreground">
                Total Spend
              </p>
            </div>
          </div>
        </div>

        {/* Users list */}
        <div className="flex-1 overflow-y-auto p-4">
          <h4 className="font-medium text-foreground mb-4">
            Corporate Users
          </h4>

          {isLoading && (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent-600"></div>
            </div>
          )}

          {!isLoading && users?.length === 0 && (
            <p className="text-center text-muted-foreground py-8">
              No users yet. Upload a CSV to add employees.
            </p>
          )}

          {users && users.length > 0 && (
            <ResponsiveDataSurface
              className="shadow-none"
              mobile={users.map((user) => (
                <div
                  key={user.id}
                  className="admin-mobile-data-card"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">
                        {user.firstName} {user.lastName}
                      </p>
                      <ContactCell
                        email={user.email}
                        phone={user.phone}
                        primaryClassName="text-xs text-muted-foreground"
                        secondaryClassName="text-xs text-muted-foreground"
                        fallbackText="-"
                      />
                      {user.employeeId ? (
                        <p className="text-xs text-muted-foreground">
                          ID: {user.employeeId}
                        </p>
                      ) : null}
                    </div>
                    <StatusPill
                      status={
                        user.isLinked
                          ? 'linked'
                          : 'unlinked'
                      }
                    >
                      {user.isLinked
                        ? 'Linked'
                        : 'Not Linked'}
                    </StatusPill>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <p className="admin-mobile-stat-label">
                        Department
                      </p>
                      <p className="admin-mobile-stat-value">
                        {user.department || '-'}
                      </p>
                    </div>
                    <div>
                      <p className="admin-mobile-stat-label">
                        Rides
                      </p>
                      <p className="admin-mobile-stat-value">
                        {user.totalRides}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <p className="admin-mobile-stat-label">
                        Spend
                      </p>
                      <p className="admin-mobile-stat-value font-medium">
                        {formatCurrency(user.totalSpend)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
              desktop={
                <TableSurface>
                  <StandardTable>
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell className="w-[240px]">
                          Name
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[240px]">
                          Contact
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[160px]">
                          Department
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[120px]">
                          Linked
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[120px]">
                          Rides
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[120px]">
                          Spend
                        </StandardHeadCell>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border bg-card">
                      {users.map((user) => (
                        <tr key={user.id}>
                          <td className="px-4 py-2">
                            <div>
                              <p className="font-medium text-foreground">
                                {user.firstName}{' '}
                                {user.lastName}
                              </p>
                              {user.employeeId && (
                                <p className="text-xs text-muted-foreground">
                                  ID: {user.employeeId}
                                </p>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-2">
                            <ContactCell
                              email={user.email}
                              phone={user.phone}
                              primaryClassName="text-xs text-foreground"
                              secondaryClassName="text-xs text-muted-foreground"
                              fallbackText="-"
                            />
                          </td>
                          <td className="px-4 py-2 text-xs text-foreground">
                            {user.department || '-'}
                          </td>
                          <td className="px-4 py-2">
                            <StatusPill
                              status={
                                user.isLinked
                                  ? 'linked'
                                  : 'unlinked'
                              }
                            >
                              {user.isLinked ? 'Yes' : 'No'}
                            </StatusPill>
                          </td>
                          <td className="px-4 py-2 text-xs text-foreground">
                            {user.totalRides}
                          </td>
                          <td className="px-4 py-2 text-xs text-foreground">
                            {formatCurrency(
                              user.totalSpend,
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border">
          <button
            onClick={onClose}
            className="w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </AdminSidePanel>
  );
}

// XLSX Upload Modal
function CsvUploadModal({
  company,
  onClose,
}: {
  company: Company;
  onClose: () => void;
}) {
  const panelTitleId = useId();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] =
    useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);

  // Fetch import history
  const { data: imports } = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.csvImports(
      company.id,
    ),
    queryFn: () => getCsvImportHistory(company.id),
  });

  // Upload mutation
  const uploadMutation = useMutation({
    mutationFn: (file: File) =>
      uploadCorporateXlsx(company.id, file),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporateAdmin.csvImports(
          company.id,
        ),
      });
      queryClient.invalidateQueries({
        queryKey:
          adminQueryKeys.corporateAdmin.companyUsers(
            company.id,
          ),
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporateAdmin.companies,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporateAdmin.stats,
      });
      setSelectedFile(null);
    },
  });

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.name.toLowerCase().endsWith('.xlsx')) {
      setSelectedFile(file);
    }
  };

  const handleUpload = () => {
    if (selectedFile) {
      uploadMutation.mutate(selectedFile);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      await downloadCorporateXlsxTemplate();
    } catch (error) {
      console.error('Failed to download template:', error);
    }
  };

  const formatDate = (dateStr: string) => {
    return formatAdminDate(dateStr);
  };

  return (
    <AdminSidePanel
      labelledBy={panelTitleId + '-4'}
      onClose={onClose}
      size="md"
    >
      <div
        className="w-full overflow-y-auto border border-border bg-card p-6 text-card-foreground space-y-4 min-h-full"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-border">
          <div className="flex items-start justify-between">
            <div>
              <h3
                id={panelTitleId + '-4'}
                className="text-xl font-semibold text-foreground"
              >
                Upload Employee XLSX
              </h3>
              <p className="text-xs text-muted-foreground">
                {company.companyName}
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-lg"
            >
              <EcorideCloseIcon
                sx={{ fontSize: 18 }}
                className="text-muted-foreground"
              />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Download template */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <EcorideInfoIcon
                sx={{ fontSize: 18 }}
                className="mt-0.5 text-blue-600"
              />
              <div className="flex-1">
                <p className="text-xs text-blue-800">
                  Download the XLSX template to see the
                  required format. Include columns: phone,
                  first_name, last_name, email, employee_id,
                  department, job_title.
                </p>
                <button
                  onClick={handleDownloadTemplate}
                  className="mt-2 text-xs font-medium text-blue-600 hover:text-blue-800"
                >
                  Download Template →
                </button>
              </div>
            </div>
          </div>

          {/* Upload area */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
              dragOver
                ? 'border-accent-500 bg-accent-50'
                : 'border-gray-300 hover:border-accent-400 hover:bg-gray-50'
            }`}
          >
            <HiddenFileInput
              ref={fileInputRef}
              accept=".xlsx"
              allowSameFile={false}
              onFile={(file) => setSelectedFile(file)}
            />
            <EcorideArrowUpIcon
              sx={{ fontSize: 48 }}
              className="mx-auto text-muted-foreground"
            />
            <p className="mt-2 text-xs text-foreground">
              {selectedFile
                ? selectedFile.name
                : 'Click to select or drag and drop an XLSX file'}
            </p>
          </div>

          {/* Selected file */}
          {selectedFile && (
            <div className="flex items-center justify-between bg-gray-50 rounded-lg p-4">
              <div className="flex items-center gap-3">
                <EcorideInfoIcon
                  sx={{ fontSize: 28 }}
                  className="text-accent-600"
                />
                <div>
                  <p className="font-medium text-foreground">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {(selectedFile.size / 1024).toFixed(1)}{' '}
                    KB
                  </p>
                </div>
              </div>
              <button
                onClick={handleUpload}
                disabled={uploadMutation.isPending}
                className="px-4 py-2 bg-accent-600 text-white rounded-lg hover:bg-accent-700 disabled:opacity-50 font-medium text-xs"
              >
                {uploadMutation.isPending
                  ? 'Uploading...'
                  : 'Upload'}
              </button>
            </div>
          )}

          {/* Upload result */}
          {uploadMutation.isSuccess &&
            uploadMutation.data && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <p className="text-xs text-green-800">
                  ✓ Successfully processed{' '}
                  {uploadMutation.data.successfulRows} of{' '}
                  {uploadMutation.data.totalRows} rows
                  {uploadMutation.data.failedRows > 0 &&
                    ` (${uploadMutation.data.failedRows} failed)`}
                </p>
              </div>
            )}

          {uploadMutation.isError && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-xs text-red-800">
                Failed to upload CSV. Please check the
                format and try again.
              </p>
            </div>
          )}

          {/* Import history */}
          {imports && imports.length > 0 && (
            <div>
              <h4 className="font-medium text-foreground mb-3">
                Import History
              </h4>
              <div className="space-y-2">
                {imports.slice(0, 5).map((imp) => (
                  <div
                    key={imp.id}
                    className="flex items-center justify-between bg-gray-50 rounded-lg p-3 text-xs"
                  >
                    <div>
                      <p className="font-medium text-foreground">
                        {imp.filename}
                      </p>
                      <p className="text-xs font-mono text-muted-foreground">
                        {formatDate(imp.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <StatusPill status={imp.status} />
                      <p className="text-xs text-muted-foreground mt-1">
                        {imp.successfulRows}/{imp.totalRows}{' '}
                        rows
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border">
          <button
            onClick={onClose}
            className="w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </AdminSidePanel>
  );
}
