import { useEffect, useRef, useState } from 'react';
import type { WorkBook } from 'xlsx';
import {
  prepareRiderImport,
  previewRiderImport,
  type RiderImportReview,
  type RiderImportSelection,
} from '../rider-imports-api';
import {
  detectRiderColumns,
  emptyRiderMapping,
  parseRiderWorksheet,
  readRiderWorkbook,
  riderSheetColumns,
  type RiderColumnMapping,
} from '../utils/rider-phone-normalizer';
import { createRequestId } from '../utils/request-id';
import {
  CheckboxField,
  InputControl,
} from './form-controls';
import { DataSelector } from './data-selector';

function importError(error: unknown): string {
  const response = (
    error as {
      response?: {
        status?: number;
        data?: { error?: string };
      };
    }
  )?.response;
  return response &&
    [400, 403, 404, 409, 413].includes(response.status ?? 0)
    ? (response.data?.error ??
        'Check the file and try again.')
    : 'The import could not be completed. Retry the same review to check its status.';
}

export function RiderImportPreview({
  onChange,
  onBusyChange,
  disabled = false,
}: {
  onChange: (
    selection: RiderImportSelection | undefined,
  ) => void;
  onBusyChange: (busy: boolean) => void;
  disabled?: boolean;
}) {
  const [workbook, setWorkbook] = useState<WorkBook>();
  const [fileName, setFileName] = useState('');
  const [sheet, setSheet] = useState('');
  const [mapping, setMapping] =
    useState<RiderColumnMapping>(emptyRiderMapping);
  const [review, setReview] = useState<RiderImportReview>();
  const [selected, setSelected] = useState<string[]>([]);
  const [prepare, setPrepare] = useState(false);
  const [acknowledgeSkipped, setAcknowledgeSkipped] =
    useState(false);
  const [preparationConfirmed, setPreparationConfirmed] =
    useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const controller = useRef<AbortController>();
  const requestId = useRef(createRequestId());
  const prepareRequestId = useRef(createRequestId());
  useEffect(
    () => () => {
      generation.current++;
      controller.current?.abort();
    },
    [],
  );
  const working = (value: boolean) => {
    setBusy(value);
    onBusyChange(value);
  };
  const reset = () => {
    generation.current++;
    controller.current?.abort();
    setReview(undefined);
    setSelected([]);
    setPrepare(false);
    setAcknowledgeSkipped(false);
    setPreparationConfirmed(false);
    setError('');
    requestId.current = createRequestId();
    prepareRequestId.current = createRequestId();
    onChange(undefined);
  };
  const selection = (
    next: RiderImportReview,
    ids: string[],
    preparation: boolean,
    confirmed: boolean,
    skipped: boolean,
  ) => {
    const rows = next.rows.filter((row) =>
      ids.includes(row.id),
    );
    const ready =
      rows.length > 0 &&
      (rows.length === next.rows.length || skipped) &&
      rows.every(
        (row) =>
          row.status === 'matched' ||
          (row.status === 'prepared' &&
            preparation &&
            confirmed),
      );
    onChange(
      ready
        ? {
            importReviewId: next.id,
            importSnapshotHash: next.snapshotHash,
            importRowIds: ids,
            recipientCount: rows.length,
            preparedCount: rows.filter(
              (row) => row.status === 'prepared',
            ).length,
            defaultClaimDays: next.defaultClaimDays,
          }
        : undefined,
    );
  };
  const load = async (file: File) => {
    reset();
    const current = generation.current;
    working(true);
    setWorkbook(undefined);
    setFileName(file.name);
    try {
      const book = await readRiderWorkbook(file);
      if (current !== generation.current) return;
      const first = book.SheetNames[0] ?? '';
      const columns = riderSheetColumns(book, first);
      setWorkbook(book);
      setSheet(first);
      setMapping(detectRiderColumns(columns));
    } catch (failure) {
      if (current === generation.current)
        setError(
          failure instanceof Error
            ? failure.message
            : 'The file could not be read.',
        );
    } finally {
      if (current === generation.current) working(false);
    }
  };
  const match = async () => {
    if (!workbook) return;
    const current = ++generation.current;
    controller.current?.abort();
    controller.current = new AbortController();
    setReview(undefined);
    setSelected([]);
    setError('');
    onChange(undefined);
    working(true);
    try {
      const rows = parseRiderWorksheet(
        workbook,
        sheet,
        mapping,
      );
      const next = await previewRiderImport(
        requestId.current,
        rows,
        controller.current.signal,
      );
      if (current !== generation.current) return;
      const ids = next.rows
        .filter((row) => row.status === 'matched')
        .map((row) => row.id);
      setReview(next);
      setSelected(ids);
      setPrepare(false);
      setPreparationConfirmed(false);
      setAcknowledgeSkipped(false);
      selection(next, ids, false, false, false);
    } catch (failure) {
      if (current === generation.current)
        setError(
          failure instanceof Error &&
            !('response' in failure)
            ? failure.message
            : importError(failure),
        );
    } finally {
      if (current === generation.current) working(false);
    }
  };
  const prepareProfiles = async () => {
    if (!review) return;
    const current = ++generation.current;
    working(true);
    setError('');
    try {
      const ids = review.rows
        .filter(
          (row) =>
            selected.includes(row.id) &&
            ['unmatched', 'prepared'].includes(row.status),
        )
        .map((row) => row.id);
      const next = await prepareRiderImport(
        review.id,
        prepareRequestId.current,
        review.snapshotHash,
        ids,
      );
      if (current !== generation.current) return;
      setReview(next);
      setPreparationConfirmed(true);
      selection(
        next,
        selected,
        true,
        true,
        acknowledgeSkipped,
      );
    } catch (failure) {
      if (current === generation.current)
        setError(importError(failure));
    } finally {
      if (current === generation.current) working(false);
    }
  };
  const chooseSheet = (value: string) => {
    reset();
    try {
      const next = workbook
        ? riderSheetColumns(workbook, value)
        : [];
      setSheet(value);
      setMapping(detectRiderColumns(next));
    } catch (failure) {
      setSheet('');
      setMapping(emptyRiderMapping);
      setError(
        failure instanceof Error
          ? failure.message
          : 'Choose a valid worksheet.',
      );
    }
  };
  const columns =
    workbook && sheet
      ? riderSheetColumns(workbook, sheet)
      : [];
  return (
    <fieldset
      disabled={disabled || busy}
      className="space-y-3 rounded-lg border border-border p-4 bg-muted/20"
    >
      <h3 className="text-sm font-semibold">
        Upload rider list (CSV / XLSX)
      </h3>
      <p className="text-xs text-muted-foreground">
        Phone is matched first. When phone is blank, email
        is used. Preparing an account does not verify it or
        issue credit.
      </p>
      <InputControl
        type="file"
        accept=".xlsx,.xls,.csv"
        aria-label="Rider spreadsheet"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void load(file);
          event.target.value = '';
        }}
      />
      {fileName && (
        <p className="text-xs text-muted-foreground">
          {fileName}
        </p>
      )}
      {workbook && (
        <>
          <DataSelector
            label="Worksheet"
            value={sheet}
            options={workbook.SheetNames.map((value) => ({
              value,
              label: value,
            }))}
            onChange={chooseSheet}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              Object.keys(mapping) as Array<
                keyof RiderColumnMapping
              >
            ).map((key) => (
              <DataSelector
                key={key}
                label={
                  {
                    name: 'Full name column',
                    firstName: 'First name column',
                    lastName: 'Last name column',
                    phone: 'Phone column',
                    email: 'Email column',
                  }[key]
                }
                value={mapping[key]}
                options={[
                  { value: '', label: 'Not provided' },
                  ...columns,
                ]}
                onChange={(value) => {
                  reset();
                  setMapping((current) => ({
                    ...current,
                    [key]: value,
                  }));
                }}
              />
            ))}
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void match()}
          >
            Preview and match riders
          </button>
        </>
      )}
      {busy && (
        <p
          role="status"
          className="text-xs"
        >
          Reviewing rider identities…
        </p>
      )}
      {review && (
        <>
          <p className="text-xs text-muted-foreground">
            {
              review.rows.filter(
                (r) => r.status === 'matched',
              ).length
            }{' '}
            matched ·{' '}
            {
              review.rows.filter(
                (r) => r.status === 'prepared',
              ).length
            }{' '}
            prepared ·{' '}
            {
              review.rows.filter(
                (r) => r.status === 'unmatched',
              ).length
            }{' '}
            unmatched ·{' '}
            {
              review.rows.filter((r) =>
                [
                  'conflict',
                  'invalid',
                  'ineligible',
                ].includes(r.status),
              ).length
            }{' '}
            require correction ·{' '}
            {
              review.rows.filter(
                (r) => r.status === 'duplicate',
              ).length
            }{' '}
            duplicates
          </p>
          <CheckboxField
            label="Prepare unverified rider profiles for selected unmatched entries"
            checked={prepare}
            disabled={
              !review.canPrepareAccounts ||
              preparationConfirmed
            }
            onChange={(value) => {
              setPrepare(value);
              const ids = review.rows
                .filter(
                  (r) =>
                    r.status === 'matched' ||
                    (value &&
                      ['unmatched', 'prepared'].includes(
                        r.status,
                      )),
                )
                .map((r) => r.id);
              setSelected(ids);
              selection(
                review,
                ids,
                value,
                false,
                acknowledgeSkipped,
              );
            }}
          />
          {!review.canPrepareAccounts && (
            <p className="text-xs text-muted-foreground">
              Account preparation is not enabled for this
              environment.
            </p>
          )}
          <div
            className="max-h-64 overflow-auto divide-y divide-border rounded-md border border-border"
            role="region"
            aria-label="Imported rider review"
          >
            {review.rows.map((row) => (
              <label
                key={row.id}
                className="flex items-start gap-3 p-3 text-xs"
              >
                <InputControl
                  type="checkbox"
                  checked={selected.includes(row.id)}
                  disabled={
                    preparationConfirmed ||
                    !(
                      row.status === 'matched' ||
                      (prepare &&
                        ['unmatched', 'prepared'].includes(
                          row.status,
                        ))
                    )
                  }
                  onChange={(event) => {
                    const ids = event.target.checked
                      ? [...selected, row.id]
                      : selected.filter(
                          (id) => id !== row.id,
                        );
                    setSelected(ids);
                    selection(
                      review,
                      ids,
                      prepare,
                      preparationConfirmed,
                      acknowledgeSkipped,
                    );
                  }}
                />
                <span className="min-w-0">
                  <span className="font-medium">
                    Row {row.rowNumber}:{' '}
                    {row.name || 'Name required at setup'}
                  </span>
                  <span className="block text-muted-foreground">
                    {row.normalizedPhone ||
                      row.phone ||
                      row.normalizedEmail ||
                      row.email}{' '}
                    · {row.status}
                  </span>
                  <span className="block text-muted-foreground">
                    {row.reason}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <CheckboxField
            label="Continue with selected rows and skip all other rows"
            checked={acknowledgeSkipped}
            onChange={(value) => {
              setAcknowledgeSkipped(value);
              selection(
                review,
                selected,
                prepare,
                preparationConfirmed,
                value,
              );
            }}
          />
          {prepare && !preparationConfirmed && (
            <button
              type="button"
              className="btn-secondary"
              disabled={
                !review.rows.some(
                  (r) =>
                    selected.includes(r.id) &&
                    ['prepared', 'unmatched'].includes(
                      r.status,
                    ),
                )
              }
              onClick={() => void prepareProfiles()}
            >
              Confirm preparation of selected profiles
            </button>
          )}
          {preparationConfirmed && (
            <p className="text-xs text-muted-foreground">
              Profiles prepared. Their awards will await
              verified claim after admin authorization.
            </p>
          )}
        </>
      )}
      {error && (
        <p
          role="alert"
          className="text-xs text-destructive"
        >
          {error}
        </p>
      )}
    </fieldset>
  );
}
