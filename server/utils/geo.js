import { BENGALURU_LOCATIONS, LOCATION_SOURCES } from '../config/constants.js';

export function isValidCoordinates(coords) {
  if (!coords || typeof coords !== 'object') return false;
  const lat = Number(coords.lat ?? coords.latitude);
  const lng = Number(coords.lng ?? coords.longitude);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function extractCoords(docOrCoords) {
  if (!docOrCoords) return null;
  if (isValidCoordinates(docOrCoords)) {
    return {
      lat: Number(docOrCoords.lat ?? docOrCoords.latitude),
      lng: Number(docOrCoords.lng ?? docOrCoords.longitude)
    };
  }
  if (docOrCoords.coordinates && isValidCoordinates(docOrCoords.coordinates)) {
    return {
      lat: Number(docOrCoords.coordinates.lat),
      lng: Number(docOrCoords.coordinates.lng)
    };
  }
  return null;
}

export function haversineDistanceKm(coord1, coord2) {
  const c1 = extractCoords(coord1);
  const c2 = extractCoords(coord2);
  if (!c1 || !c2) return null;

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(c2.lat - c1.lat);
  const dLng = toRad(c2.lng - c1.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(c1.lat)) *
      Math.cos(toRad(c2.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export function resolveCoordinates(locationName, providedCoords) {
  if (providedCoords && (providedCoords.lat !== undefined || providedCoords.lng !== undefined)) {
    const lat = Number(providedCoords.lat);
    const lng = Number(providedCoords.lng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      const err = new Error('Invalid latitude. Latitude must be between -90 and 90.');
      err.statusCode = 400;
      throw err;
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      const err = new Error('Invalid longitude. Longitude must be between -180 and 180.');
      err.statusCode = 400;
      throw err;
    }
    return { lat, lng };
  }

  const normalized = (locationName || '').trim().toLowerCase();
  for (const [key, coords] of Object.entries(BENGALURU_LOCATIONS)) {
    if (normalized.includes(key.toLowerCase())) {
      return coords;
    }
  }
  return BENGALURU_LOCATIONS.Bengaluru;
}

export function resolveEmergencyLocation({
  locationName,
  coordinates,
  latitude,
  longitude,
  locationSource,
  locationAccuracy
}) {
  const hasExplicitLat = latitude !== undefined && latitude !== null && latitude !== '';
  const hasExplicitLng = longitude !== undefined && longitude !== null && longitude !== '';
  const hasNestedCoords =
    coordinates &&
    (coordinates.lat !== undefined || coordinates.lng !== undefined);

  let rawCoords = null;
  if (hasExplicitLat || hasExplicitLng) {
    rawCoords = { lat: latitude, lng: longitude };
  } else if (hasNestedCoords) {
    rawCoords = coordinates;
  }

  const resolvedCoords = resolveCoordinates(locationName, rawCoords);
  const normalizedSource = LOCATION_SOURCES.includes(locationSource)
    ? locationSource
    : rawCoords
    ? 'MANUAL'
    : 'MANUAL';

  let parsedAccuracy = null;
  if (locationAccuracy !== undefined && locationAccuracy !== null && locationAccuracy !== '') {
    const acc = Number(locationAccuracy);
    if (!Number.isFinite(acc) || acc < 0) {
      const err = new Error('Invalid locationAccuracy. Must be a non-negative number.');
      err.statusCode = 400;
      throw err;
    }
    parsedAccuracy = Math.round(acc);
  }

  return {
    coordinates: resolvedCoords,
    latitude: resolvedCoords.lat,
    longitude: resolvedCoords.lng,
    locationSource: normalizedSource,
    locationAccuracy: parsedAccuracy,
    locationUpdatedAt: new Date()
  };
}
