import type { InsuranceCompany } from '../types';

// Import insurance company JSON files
import nicoData from '../insurance_companies/NICO.json';
import oldMutualData from '../insurance_companies/Old-Mututal.json';
import outsuranceData from '../insurance_companies/Outsurance.json';
import primeData from '../insurance_companies/Prime.json';
import reunionData from '../insurance_companies/Reunion.json';

interface InsuranceCompanyJsonEntry {
  contactName: string;
  contactNumber: string;
  contactEmail: string;
}

interface InsuranceCompanyJson {
  [key: string]: InsuranceCompanyJsonEntry;
}

/**
 * Parse a single insurance company JSON file into InsuranceCompany format
 */
function parseInsuranceCompanyJson(
  data: InsuranceCompanyJson,
): InsuranceCompany | null {
  const entries = Object.entries(data);
  if (entries.length === 0) return null;

  const [code, details] = entries[0];
  return {
    code,
    displayName: formatDisplayName(code),
    contactName: details.contactName,
    contactNumber: details.contactNumber,
    contactEmail: details.contactEmail,
  };
}

/**
 * Format the company code into a user-friendly display name
 */
function formatDisplayName(code: string): string {
  // Handle special cases
  const displayNames: Record<string, string> = {
    NICO: 'NICO Insurance',
    'Old-Mututal': 'Old Mutual',
    Outsurance: 'Outsurance',
    Reunion: 'Reunion Insurance',
  };
  return displayNames[code] || code.replace(/-/g, ' ');
}

/**
 * Get all insurance companies loaded from local JSON files
 * Note: This is a fallback/offline source. The API also provides this list.
 */
export function getLocalInsuranceCompanies(): InsuranceCompany[] {
  const companies: InsuranceCompany[] = [];

  const jsonFiles = [
    nicoData,
    oldMutualData,
    outsuranceData,
    primeData,
    reunionData,
  ] as InsuranceCompanyJson[];

  for (const data of jsonFiles) {
    const company = parseInsuranceCompanyJson(data);
    if (company) {
      companies.push(company);
    }
  }

  // Sort alphabetically by display name
  return companies.sort((a, b) =>
    a.displayName.localeCompare(b.displayName),
  );
}

/**
 * Get insurance company by code
 */
export function getInsuranceCompanyByCode(
  code: string,
): InsuranceCompany | undefined {
  const normalizedCode = code.trim().toLowerCase();
  return getLocalInsuranceCompanies().find(
    (company) =>
      company.code.toLowerCase() === normalizedCode,
  );
}

/**
 * Get display name for an insurance company code
 */
export function getInsuranceDisplayName(
  code: string | undefined,
): string {
  if (!code) return 'Unknown';
  const company = getInsuranceCompanyByCode(code);
  return company?.displayName || code;
}

export default getLocalInsuranceCompanies;
