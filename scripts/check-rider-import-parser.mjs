import assert from 'node:assert/strict';
import { File } from 'node:buffer';
import * as XLSX from 'xlsx';
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true } });
try {
  const { readRiderWorkbook, riderSheetColumns, detectRiderColumns, parseRiderWorksheet } = await server.ssrLoadModule('/src/utils/rider-phone-normalizer.ts');
  const csv = new File(['\ufeffname,phone,email\r\n"Banda, Jane",0992432160,\r\nEmail Rider,,email@example.test\r\nMissing contact,,\r\nBad phone,broken,email@example.test\r\n,,\r\n'], 'riders.csv');
  const book = await readRiderWorkbook(csv); const sheet = book.SheetNames[0];
  const rows = parseRiderWorksheet(book, sheet, detectRiderColumns(riderSheetColumns(book, sheet)));
  assert.equal(rows.length, 4); assert.equal(rows[0].name, 'Banda, Jane'); assert.equal(rows[0].normalizedPhone, '+265992432160');
  assert.equal(rows[1].email, 'email@example.test'); assert.equal(rows[1].phone, ''); assert.equal(rows[2].rowNumber, 4); assert.equal(rows[3].phone, 'broken');
  const multi = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(multi, XLSX.utils.aoa_to_sheet([['Name','Phone'],['Formula','0992432160']]), 'Phones');
  multi.Sheets.Phones.B2.f = '1+2';
  XLSX.utils.book_append_sheet(multi, XLSX.utils.aoa_to_sheet([['first_name','last_name','email'],['Email','Rider','email@example.test']]), 'Emails');
  const data = XLSX.write(multi, { bookType: 'xlsx', type: 'buffer' });
  const loaded = await readRiderWorkbook(new File([data], 'multi.xlsx'));
  assert.deepEqual(loaded.SheetNames, ['Phones','Emails']);
  assert.match(parseRiderWorksheet(loaded, 'Phones', detectRiderColumns(riderSheetColumns(loaded,'Phones')))[0].parseError, /formulas/);
  assert.equal(parseRiderWorksheet(loaded, 'Emails', detectRiderColumns(riderSheetColumns(loaded,'Emails')))[0].name, 'Email Rider');
  multi.Sheets.Phones.B2 = { t: 'n', v: Number.MAX_SAFE_INTEGER + 2 };
  assert.match(parseRiderWorksheet(multi, 'Phones', { name:'0', firstName:'', lastName:'', phone:'1', email:'' })[0].parseError, /precision/);
  assert.throws(() => parseRiderWorksheet(multi, 'Phones', { name:'0', firstName:'', lastName:'', phone:'', email:'' }), /Select a phone or email/);
  await assert.rejects(readRiderWorkbook(new File(['bad'], 'riders.pdf')), /CSV or Excel/);
  multi.Sheets.Phones['!fullref'] = 'A1:B10002';
  assert.throws(() => parseRiderWorksheet(multi, 'Phones', { name:'0', firstName:'', lastName:'', phone:'1', email:'' }), /at most/);
  console.log('PASS: CSV/BOM/quoted fields, XLSX sheets, explicit mapping, email-only/missing/invalid rows, formula and precision rejection, row/file limits.');
} finally { await server.close(); }
