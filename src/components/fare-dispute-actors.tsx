import type { CriticalityCaseActor } from '../types';

const ROLE_LABELS: Record<CriticalityCaseActor['role'], string> = {
  rider: 'Rider',
  driver: 'Driver',
  opened_by: 'Opened by',
  owner: 'Owner',
  contributor: 'Contributors',
};

const ROLE_ORDER: CriticalityCaseActor['role'][] = [
  'rider',
  'driver',
  'opened_by',
  'owner',
  'contributor',
];

/** Everyone involved in a fare dispute, labelled by role. */
export function FareDisputeActors({
  actors,
  compact = false,
}: {
  actors: CriticalityCaseActor[] | undefined;
  compact?: boolean;
}) {
  const groups = ROLE_ORDER.map((role) => ({
    role,
    names: (actors ?? [])
      .filter((actor) => actor.role === role)
      .map((actor) => actor.name),
  }));
  return (
    <dl
      className={
        compact
          ? 'flex flex-wrap gap-x-4 gap-y-1 text-xs'
          : 'grid grid-cols-2 gap-2 text-xs sm:grid-cols-3 xl:grid-cols-5'
      }
    >
      {groups.map(({ role, names }) => (
        <div
          key={role}
          className={compact ? 'flex gap-1' : undefined}
        >
          <dt className="text-muted-foreground">
            {ROLE_LABELS[role]}
            {compact ? ':' : ''}
          </dt>
          <dd className="font-medium text-foreground">
            {names.length > 0 ? names.join(', ') : '—'}
          </dd>
        </div>
      ))}
    </dl>
  );
}
