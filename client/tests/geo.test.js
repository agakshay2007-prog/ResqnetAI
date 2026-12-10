import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidLatLng,
  haversineDistanceKm,
  mapGeolocationError,
  formatLocationSourceLabel
} from '../src/utils/geo.js';

test('Frontend Geo 1: Validates latitude (-90..90) and longitude (-180..180)', () => {
  assert.equal(isValidLatLng(12.8452, 77.6602), true);
  assert.equal(isValidLatLng(-90, 180), true);
  assert.equal(isValidLatLng(90.01, 77.66), false);
  assert.equal(isValidLatLng(-91, 77.66), false);
  assert.equal(isValidLatLng(12.84, 180.5), false);
  assert.equal(isValidLatLng(12.84, -181), false);
  assert.equal(isValidLatLng('', 77.66), false);
  assert.equal(isValidLatLng(null, null), false);
});

test('Frontend Geo 2: Handles GPS permission denial, unavailable GPS, and timeout errors', () => {
  const denied = mapGeolocationError({ code: 1 });
  assert.ok(denied.toLowerCase().includes('permission denied'));

  const unavailable = mapGeolocationError({ code: 2 });
  assert.ok(unavailable.toLowerCase().includes('unavailable'));

  const timeout = mapGeolocationError({ code: 3 });
  assert.ok(timeout.toLowerCase().includes('timed out'));
});

test('Frontend Geo 3: Haversine distance matches expected Bengaluru corridor distance', () => {
  const ec = { lat: 12.8452, lng: 77.6602 };
  const wf = { lat: 12.9698, lng: 77.75 };
  const dist = haversineDistanceKm(ec, wf);
  assert.ok(dist > 16 && dist < 18, `Expected ~16.9 km, got ${dist}`);
  assert.equal(haversineDistanceKm(ec, null), null);
});

test('Frontend Geo 4: Formats location sources clearly', () => {
  assert.equal(formatLocationSourceLabel('GPS'), 'Device GPS');
  assert.equal(formatLocationSourceLabel('MAP_SELECTION'), 'Map Selection');
  assert.equal(formatLocationSourceLabel('MANUAL'), 'Manual Entry');
  assert.equal(formatLocationSourceLabel('SEEDED'), 'Seeded Simulation');
});
