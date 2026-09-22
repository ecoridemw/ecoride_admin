import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeAdminDriverTrackingEvent, decodeGooglePolyline } from '../src/utils/admin-driver-tracking.ts';

const snapshot = () => ({
  generatedAtUtc: '2026-09-22T00:00:00Z',
  driver: { driverId: 'driver', displayName: 'Synthetic driver', status: 'busy', operationalState: 'engaged' },
  location: { latitude: -15.78, longitude: 35, heading: 0, speed: 5, timestamp: '2026-09-22T00:00:00Z', source: 'ride_snapshot' },
  activeRide: { rideId: 'ride', status: 'driver_en_route', routePhase: 'pickup', routePolyline: 'pickup-line', routeSource: 'live', etaSource: 'live', etaSeconds: 300, distanceMeters: 1200 },
});
const event = (overrides = {}) => ({
  driverId: 'driver', rideId: 'ride', driverStatus: 'busy', rideStatus: 'driver_en_route', operationalState: 'engaged',
  location: { latitude: -15.779, longitude: 35, heading: 0, speed: 5 },
  routePolyline: null, routePhase: 'pickup', etaSeconds: null, distanceMeters: null,
  timestamp: '2026-09-22T00:00:01Z', source: 'ride_signalr', ...overrides,
});

test('same-phase position events retain route and ETA', () => {
  const merged = mergeAdminDriverTrackingEvent(snapshot(), event());
  assert.equal(merged.activeRide.routePolyline, 'pickup-line');
  assert.equal(merged.activeRide.etaSeconds, 300);
});
test('phase change clears old route, ETA and source metadata', () => {
  const original = snapshot();
  const merged = mergeAdminDriverTrackingEvent(original, event({ routePhase: 'dropoff', rideStatus: 'in_progress' }));
  assert.equal(merged.activeRide.routePhase, 'dropoff');
  for (const key of ['routePolyline','etaSeconds','distanceMeters','routeSource','etaSource']) assert.equal(merged.activeRide[key], null);
  assert.equal(original.activeRide.routePolyline, 'pickup-line');
});
test('lifecycle infers phase for older events omitting phase', () => {
  assert.equal(mergeAdminDriverTrackingEvent(snapshot(), event({routePhase:null,rideStatus:'in_progress'})).activeRide.routePolyline, null);
});
test('new live data replaces booked source without relabelling absent ETA', () => {
  const original = snapshot(); original.activeRide.etaSource = 'booked';
  const merged = mergeAdminDriverTrackingEvent(original, event({routePolyline:'new-live-route'}));
  assert.equal(merged.activeRide.routeSource,'live');
  assert.equal(merged.activeRide.etaSource,'booked');
  assert.equal(mergeAdminDriverTrackingEvent(original,event({etaSeconds:120})).activeRide.etaSource,'live');
});
test('stale samples and other drivers cannot roll back state', () => {
  const original=snapshot();
  assert.equal(mergeAdminDriverTrackingEvent(original,event({timestamp:'2026-09-21T23:00:00Z'})),original);
  assert.equal(mergeAdminDriverTrackingEvent(original,event({driverId:'other'})),original);
});
test('assignment change immediately removes previous route', () => {
  assert.equal(mergeAdminDriverTrackingEvent(snapshot(),event({rideId:'new-ride'})).activeRide,null);
});
test('admin decoder preserves synthetic Malawi coordinates', () => {
  assert.deepEqual(decodeGooglePolyline('nej_B_vstEwQoKwQgEg^g^'),[[-15.786,35.004],[-15.783,35.006],[-15.78,35.007],[-15.775,35.012]]);
});
