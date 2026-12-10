import { BENGALURU_LOCATIONS } from '../config/constants.js';

export function haversineDistanceKm(coord1, coord2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(coord2.lat - coord1.lat);
  const dLng = toRad(coord2.lng - coord1.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(coord1.lat)) *
      Math.cos(toRad(coord2.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export function resolveCoordinates(locationName, providedCoords) {
  if (
    providedCoords &&
    typeof providedCoords.lat === 'number' &&
    typeof providedCoords.lng === 'number' &&
    !Number.isNaN(providedCoords.lat) &&
    !Number.isNaN(providedCoords.lng)
  ) {
    return providedCoords;
  }
  const normalized = (locationName || '').trim().toLowerCase();
  for (const [key, coords] of Object.entries(BENGALURU_LOCATIONS)) {
    if (normalized.includes(key.toLowerCase())) {
      return coords;
    }
  }
  return BENGALURU_LOCATIONS.Bengaluru;
}
