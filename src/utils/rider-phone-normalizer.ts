import * as XLSX from 'xlsx';
import {
  defaultPhoneCountry,
  phoneDigits,
  splitPhoneNumber,
  joinPhoneNumber,
  phoneCountries,
} from './phone-countries';

/**
 * Normalizes an uploaded rider phone number to E.164.
 * If the number starts with a '0' prefix (e.g. 0999965600 as in Rider_Phone_Numbers.xlsx),
 * it assumes the Malawi country code (+265) and outputs +265999965600.
 * If an explicit international code is prepended (e.g. +234999965600 or 00234999965600),
 * it preserves that country code.
 */
export function normalizeUploadedRiderPhone(rawPhone: unknown, defaultDialCode = '+265'): string {
  if (rawPhone === null || rawPhone === undefined) return '';
  const str = String(rawPhone).trim();
  if (!str) return '';

  const international = str.startsWith('+') || str.startsWith('00');
  let digits = phoneDigits(str);
  if (str.startsWith('00')) digits = digits.slice(2);

  // If explicit international prefix was provided
  if (international) {
    const split = splitPhoneNumber(str);
    if (split.country.dialCode && split.country.dialCode !== '+') {
      return joinPhoneNumber(split.country, split.national);
    }
    return `+${digits}`;
  }

  // If number starts with 0 (e.g. 0992432160)
  if (str.startsWith('0')) {
    const national = digits.replace(/^0+/, '');
    const dial = defaultDialCode.startsWith('+') ? defaultDialCode : `+${defaultDialCode}`;
    return `${dial}${national}`;
  }

  // If number starts with 265 and length is 12 (265 + 9 digits)
  if (digits.startsWith('265') && digits.length >= 12) {
    return `+${digits}`;
  }

  // If 9 digits (typical Malawi national number where leading zero was truncated by Excel)
  if (digits.length === 9) {
    const dial = defaultDialCode.startsWith('+') ? defaultDialCode : `+${defaultDialCode}`;
    return `${dial}${digits}`;
  }

  // Check if starts with any known country code (longer than 10 digits)
  if (digits.length > 10) {
    const longestCodesFirst = [...phoneCountries].sort((a, b) => b.dialCode.length - a.dialCode.length);
    const country = longestCodesFirst.find((item) => digits.startsWith(item.dialCode.slice(1)));
    if (country) {
      return `+${digits}`;
    }
  }

  // Fallback to default dial code (Malawi)
  const dial = defaultPhoneCountry.dialCode || defaultDialCode;
  const national = digits.replace(/^0+/, '');
  return `${dial}${national}`;
}

export interface ParsedRiderRow {
  name: string;
  phone: string;
  normalizedPhone: string;
}

/**
 * Parses an uploaded CSV or XLSX file and extracts rider names and phone numbers.
 */
export async function parseRiderSpreadsheet(file: File): Promise<ParsedRiderRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return [];

  const worksheet = workbook.Sheets[sheetName];
  if (!worksheet) return [];

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: '' });
  if (!rows || rows.length === 0) return [];

  // Detect column names from the first row
  const firstRow = rows[0];
  const keys = Object.keys(firstRow);

  const nameKey =
    keys.find((k) => /^(rider|name|full\s*name|passenger|user|customer)$/i.test(k.trim())) ??
    keys.find((k) => !/^(no\.?|id|#|index|phone|mobile|cell|tel|contact)/i.test(k.trim()));

  const phoneKey =
    keys.find((k) => /^(phone\s*no\.?|phone\s*number|phone|mobile|cell|telephone|tel|contact)$/i.test(k.trim())) ??
    keys.find((k) => /phone|mobile|tel|contact/i.test(k.trim()));

  const results: ParsedRiderRow[] = [];

  for (const row of rows) {
    const rawName = nameKey ? String(row[nameKey] ?? '').trim() : '';
    let rawPhone = phoneKey ? String(row[phoneKey] ?? '').trim() : '';

    // If phoneKey wasn't found, search all cells in the row for digits/phone pattern
    if (!rawPhone) {
      for (const k of keys) {
        if (k === nameKey) continue;
        const val = String(row[k] ?? '').trim();
        const d = phoneDigits(val);
        if (d.length >= 8 && d.length <= 15) {
          rawPhone = val;
          break;
        }
      }
    }

    if (!rawPhone) continue;

    const normalized = normalizeUploadedRiderPhone(rawPhone);
    results.push({
      name: rawName,
      phone: rawPhone,
      normalizedPhone: normalized,
    });
  }

  return results;
}
