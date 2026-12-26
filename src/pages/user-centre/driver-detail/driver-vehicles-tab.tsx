import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { reviewVehicleRequest } from '../../../api';
import { InlineNotice, PageHeader } from '../../../components';
import { DataState } from '../../../components/data-state';
import type { Driver, DriverVehicleRequest } from '../../../types';
import { adminQueryKeys } from '../../../utils/admin-query';
import {
  driverVehicleCards,
  vehicleActionError,
} from '../../../utils/admin-vehicle';
import { AddVehiclePanel, readAddVehicleDraft } from './add-vehicle-panel';
import type { DriverRights } from './driver-detail-model';
import { DriverVehicleSection } from './driver-vehicle-section';
import { PendingVehicleRequestPanel } from './pending-vehicle-request-panel';
import { useLateRefusal } from '../../../hooks/use-late-refusal';

export function DriverVehiclesTab({
  driver,
  rights,
  vehicleRequest,
  onRetryRequests,
  onDone,
}: {
  driver: Driver;
  rights: DriverRights;
  vehicleRequest?: DriverVehicleRequest;
  /** Set when the vehicle requests did not load. */
  onRetryRequests?: () => void;
  onDone: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const reportRefusal = useLateRefusal(driver.fullName);
  const [hasDraft, setHasDraft] = useState(() =>
    Boolean(readAddVehicleDraft(driver.id)),
  );
  const [showRequest, setShowRequest] = useState(false);
  const vehicles = driverVehicleCards(driver);

  const approveRequest = useMutation({
    mutationFn: (requestId: string) =>
      reviewVehicleRequest(requestId, { approved: true }),
    onSuccess: () => {
      for (const queryKey of [
        ['driver', driver.id],
        adminQueryKeys.vehicles.requests,
        adminQueryKeys.shell.all,
      ])
        void queryClient.invalidateQueries({ queryKey });
      setShowRequest(false);
      onDone(
        'Pending vehicle request approved. Vehicle details and uploaded documents were applied.',
      );
    },
  });

  return (
    <>
      <PageHeader
        title="Vehicles"
        subtitle="Which vehicles the driver may use, and whether their documents are valid."
        right={
          vehicleRequest || rights.manage ? (
            <div className="flex flex-wrap items-center gap-2">
              {vehicleRequest ? (
                <button
                  type="button"
                  className="btn-green"
                  disabled={approveRequest.isPending}
                  onClick={() => {
                    approveRequest.reset();
                    setShowRequest(true);
                  }}
                >
                  {approveRequest.isPending
                    ? 'Approving…'
                    : 'Review vehicle request'}
                </button>
              ) : null}
              {rights.manage ? (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowAddVehicle(true)}
                >
                  {hasDraft ? 'Continue Vehicle Draft' : '+ Add Vehicle'}
                </button>
              ) : null}
            </div>
          ) : undefined
        }
      />
      {onRetryRequests ? (
        <InlineNotice
          tone="error"
          action={{ label: 'Retry', onClick: onRetryRequests }}
        >
          We could not check for vehicle requests of this driver.
        </InlineNotice>
      ) : null}
      {vehicles.length ? (
        <div>
          {vehicles.map(({ vehicle, primaryDriverId }) => (
            <DriverVehicleSection
              key={vehicle.id}
              vehicle={vehicle}
              primaryDriverId={primaryDriverId}
              profileDriverId={driver.id}
              driverName={driver.fullName}
              rights={rights}
              onDone={onDone}
            />
          ))}
        </div>
      ) : (
        <DataState
          kind="empty"
          title="No vehicles registered"
        />
      )}
      {showRequest && vehicleRequest ? (
        <PendingVehicleRequestPanel
          key={vehicleRequest.id}
          request={vehicleRequest}
          driverName={driver.fullName}
          busy={approveRequest.isPending}
          error={
            approveRequest.isError
              ? vehicleActionError(
                  approveRequest.error,
                  'The vehicle request could not be approved. Please try again.',
                )
              : ''
          }
          onClose={() => setShowRequest(false)}
          onApprove={() => approveRequest.mutate(vehicleRequest.id)}
        />
      ) : null}
      {showAddVehicle ? (
        <AddVehiclePanel
          driverId={driver.id}
          onClose={() => {
            setShowAddVehicle(false);
            setHasDraft(Boolean(readAddVehicleDraft(driver.id)));
          }}
          onSuccess={() => {
            setShowAddVehicle(false);
            setHasDraft(false);
            void queryClient.invalidateQueries({
              queryKey: ['driver', driver.id],
            });
          }}
          onRefused={(reason) => reportRefusal('New vehicle for', reason)}
        />
      ) : null}
    </>
  );
}
