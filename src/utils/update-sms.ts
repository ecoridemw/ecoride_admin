import type { SendDriverUpdateSmsResponse } from '../types';
import { mayHaveWorked } from './answer-limit';

/** One request to our server: the drivers it was for, and its answer or its error. */
export interface UpdateSmsBatch {
  driverIds: string[];
  response?: SendDriverUpdateSmsResponse;
  error?: unknown;
}

const drivers = (count: number) => `${count} driver${count === 1 ? '' : 's'}`;

/** What happened to an update SMS, driver by driver. Our server can have sent it before it reports an error. */
export function summarizeUpdateSms(
  batches: UpdateSmsBatch[],
  withoutPlatformIds: string[] = [],
) {
  const unknownIds = batches.flatMap(({ driverIds, error }) =>
    error !== undefined && mayHaveWorked(error) ? driverIds : [],
  );
  const failedIds = batches.flatMap(({ driverIds, response, error }) =>
    error === undefined
      ? (response?.failedDriverIds ?? [])
      : mayHaveWorked(error)
        ? []
        : driverIds,
  );
  const sentIds = batches.flatMap(({ driverIds, response }) =>
    response
      ? driverIds.filter(
          (id) =>
            !response.failedDriverIds.includes(id) &&
            !response.skippedDriverIds.includes(id),
        )
      : [],
  );
  const count = (field: 'sentCount' | 'skippedCount' | 'failedCount') =>
    batches.reduce(
      (total, { response }) => total + (response?.[field] ?? 0),
      0,
    );
  const sent = count('sentCount');
  const skipped = count('skippedCount') + withoutPlatformIds.length;
  const failed =
    count('failedCount') +
    batches.reduce(
      (total, { driverIds, error }) =>
        error !== undefined && !mayHaveWorked(error)
          ? total + driverIds.length
          : total,
      0,
    );
  const isComplete = sent > 0 && !skipped && !failed && !unknownIds.length;

  return {
    isComplete,
    sentIds,
    failedIds,
    unknownIds,
    text: isComplete
      ? `Update SMS sent successfully to ${drivers(sent)}.`
      : [
          sent > 0
            ? `The update SMS went to ${drivers(sent)}.`
            : unknownIds.length
              ? ''
              : 'No update SMS was sent.',
          failed > 0 ? `It failed for ${drivers(failed)}.` : '',
          skipped > 0
            ? `We skipped ${drivers(skipped)} without a phone number or a known app.`
            : '',
          unknownIds.length
            ? `We don't know whether it reached ${drivers(unknownIds.length)}. Another one can arrive as a second SMS.`
            : '',
        ]
          .filter(Boolean)
          .join(' '),
  };
}

export interface SmsDoubt {
  /** An SMS is on its way to them. Until its answer is there, no other one starts. */
  underWay: string[];
  /** We don't know whether their last SMS arrived. */
  unclear: string[];
}

/** An SMS that did not go out this time says nothing about an earlier one, so that doubt stays. */
export const afterSms = (
  { underWay, unclear }: SmsDoubt,
  triedIds: string[],
  { sentIds, unknownIds }: { sentIds: string[]; unknownIds: string[] },
): SmsDoubt => ({
  underWay: underWay.filter((id) => !triedIds.includes(id)),
  unclear: [
    ...new Set([
      ...unclear.filter((id) => !sentIds.includes(id)),
      ...unknownIds,
    ]),
  ],
});
