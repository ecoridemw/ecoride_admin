import type { WorkBook } from 'xlsx';
import {
  defaultPhoneCountry,
  phoneDigits,
  splitPhoneNumber,
  joinPhoneNumber,
  phoneCountries,
} from './phone-countries';

type XlsxModule = typeof import('xlsx');

// The spreadsheet parser is ~360 KB. It loads the first time a file is read so
// pages that only import these helpers never download it.
let xlsxModule: XlsxModule | null = null;

async function loadXlsx(): Promise<XlsxModule> {
  if (!xlsxModule) xlsxModule = await import('xlsx');
  return xlsxModule;
}

function xlsx(): XlsxModule {
  if (!xlsxModule)
    throw new Error(
      'Read the workbook with readRiderWorkbook before inspecting its sheets.',
    );
  return xlsxModule;
}

/**
 * Normalizes an uploaded rider phone number to E.164.
 * If the number starts with a '0' prefix (e.g. 0999965600 as in Rider_Phone_Numbers.xlsx),
 * it assumes the Malawi country code (+265) and outputs +265999965600.
 * If an explicit international code is prepended (e.g. +234999965600 or 00234999965600),
 * it preserves that country code.
 */
export function normalizeUploadedRiderPhone(
  rawPhone: unknown,
  defaultDialCode = '+265',
): string {
  if (rawPhone === null || rawPhone === undefined)
    return '';
  const str = String(rawPhone).trim();
  if (!str) return '';

  const international =
    str.startsWith('+') || str.startsWith('00');
  let digits = phoneDigits(str);
  if (str.startsWith('00')) digits = digits.slice(2);

  // If explicit international prefix was provided
  if (international) {
    const split = splitPhoneNumber(str);
    if (
      split.country.dialCode &&
      split.country.dialCode !== '+'
    ) {
      return joinPhoneNumber(split.country, split.national);
    }
    return `+${digits}`;
  }

  // If number starts with 0 (e.g. 0992432160)
  if (str.startsWith('0')) {
    const national = digits.replace(/^0+/, '');
    const dial = defaultDialCode.startsWith('+')
      ? defaultDialCode
      : `+${defaultDialCode}`;
    return `${dial}${national}`;
  }

  // If number starts with 265 and length is 12 (265 + 9 digits)
  if (digits.startsWith('265') && digits.length >= 12) {
    return `+${digits}`;
  }

  // If 9 digits (typical Malawi national number where leading zero was truncated by Excel)
  if (digits.length === 9) {
    const dial = defaultDialCode.startsWith('+')
      ? defaultDialCode
      : `+${defaultDialCode}`;
    return `${dial}${digits}`;
  }

  // Check if starts with any known country code (longer than 10 digits)
  if (digits.length > 10) {
    const longestCodesFirst = [...phoneCountries].sort(
      (a, b) => b.dialCode.length - a.dialCode.length,
    );
    const country = longestCodesFirst.find((item) =>
      digits.startsWith(item.dialCode.slice(1)),
    );
    if (country) {
      return `+${digits}`;
    }
  }

  // Fallback to default dial code (Malawi)
  const dial =
    defaultPhoneCountry.dialCode || defaultDialCode;
  const national = digits.replace(/^0+/, '');
  return `${dial}${national}`;
}

export interface ParsedRiderRow {
  rowNumber: number;
  sheet: string;
  name: string;
  phone: string;
  email: string;
  normalizedPhone: string;
  parseError?: string;
}

export type RiderColumnMapping = {
  name: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
};
export const emptyRiderMapping: RiderColumnMapping = {
  name: '',
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
};
const MAX_ROWS = 10_000;

export async function readRiderWorkbook(
  file: File,
): Promise<WorkBook> {
  if (
    !/\.(csv|xlsx|xls)$/i.test(file.name) ||
    file.size > 10 * 1024 * 1024
  )
    throw new Error(
      'Choose a CSV or Excel file no larger than 10 MB.',
    );
  const parser = await loadXlsx();
  return parser.read(await file.arrayBuffer(), {
    type: 'array',
    sheetRows: MAX_ROWS + 2,
    cellFormula: true,
  });
}

export function riderSheetColumns(
  workbook: WorkBook,
  sheet: string,
): Array<{ value: string; label: string }> {
  const worksheet = workbook.Sheets[sheet];
  if (!worksheet?.['!ref']) return [];
  const range = xlsx().utils.decode_range(
    worksheet['!ref'],
  );
  if (range.e.c - range.s.c > 100)
    throw new Error(
      'Choose a sheet with at most 101 columns.',
    );
  const headers = [];
  for (
    let column = range.s.c;
    column <= range.e.c;
    column++
  ) {
    const value = xlsx().utils.format_cell(
      worksheet[
        xlsx().utils.encode_cell({
          r: range.s.r,
          c: column,
        })
      ] ?? {},
    );
    headers.push({
      value: String(column),
      label: value.trim() || `Column ${column + 1}`,
    });
  }
  return headers;
}

export function detectRiderColumns(
  columns: Array<{ value: string; label: string }>,
): RiderColumnMapping {
  const find = (pattern: RegExp) =>
    columns.find((column) =>
      pattern.test(column.label.trim()),
    )?.value ?? '';
  return {
    name: find(
      /^(rider( name)?|name|full[ _-]*name|passenger|user|customer)$/i,
    ),
    firstName: find(/^first[ _-]*name$/i),
    lastName: find(/^(last[ _-]*name|surname)$/i),
    phone: find(
      /^(phone[ _-]*(no\.?|number)?|mobile|cell|telephone|tel|contact)$/i,
    ),
    email: find(/^(e[ _-]*mail([ _-]*address)?)$/i),
  };
}

export function parseRiderWorksheet(
  workbook: WorkBook,
  sheet: string,
  mapping: RiderColumnMapping,
): ParsedRiderRow[] {
  const worksheet = workbook.Sheets[sheet];
  if (!worksheet?.['!ref']) return [];
  if (!mapping.phone && !mapping.email)
    throw new Error('Select a phone or email column.');
  const range = xlsx().utils.decode_range(
    worksheet['!ref'],
  );
  const fullRange = xlsx().utils.decode_range(
    worksheet['!fullref'] ?? worksheet['!ref'],
  );
  if (fullRange.e.r - range.s.r > MAX_ROWS)
    throw new Error(
      `Import at most ${MAX_ROWS.toLocaleString()} rows.`,
    );
  const rows: ParsedRiderRow[] = [];
  for (let r = range.s.r + 1; r <= range.e.r; r++) {
    const errors: string[] = [];
    const read = (
      column: string,
      identity = false,
    ): string => {
      if (column === '') return '';
      const cell =
        worksheet[
          xlsx().utils.encode_cell({ r, c: Number(column) })
        ];
      if (!cell) return '';
      if (cell.f)
        errors.push(
          'Replace formulas with explicit values.',
        );
      if (
        identity &&
        cell.t === 'n' &&
        (!Number.isSafeInteger(cell.v) ||
          String(cell.v).length > 15)
      )
        errors.push(
          'Identity digits lost precision; enter the contact as text.',
        );
      return xlsx().utils.format_cell(cell).trim();
    };
    const name = mapping.name
      ? read(mapping.name)
      : [read(mapping.firstName), read(mapping.lastName)]
          .filter(Boolean)
          .join(' ');
    const phone = read(mapping.phone, true);
    const email = read(mapping.email, true);
    if (!name && !phone && !email && !errors.length)
      continue;
    if (
      name.length > 201 ||
      phone.length > 64 ||
      email.length > 254
    )
      errors.push('A name or contact value is too long.');
    rows.push({
      rowNumber: r + 1,
      sheet,
      name: name.slice(0, 201),
      phone: phone.slice(0, 64),
      email: email.slice(0, 254),
      normalizedPhone: phone
        ? normalizeUploadedRiderPhone(phone)
        : '',
      parseError:
        [...new Set(errors)].join(' ') || undefined,
    });
  }
  return rows;
}

/** Compatibility wrapper; interactive imports expose sheet and column choices. */
export async function parseRiderSpreadsheet(
  file: File,
): Promise<ParsedRiderRow[]> {
  const workbook = await readRiderWorkbook(file);
  const sheet = workbook.SheetNames[0];
  return sheet
    ? parseRiderWorksheet(
        workbook,
        sheet,
        detectRiderColumns(
          riderSheetColumns(workbook, sheet),
        ),
      )
    : [];
}
