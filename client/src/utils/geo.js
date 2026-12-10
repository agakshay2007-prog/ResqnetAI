export function isValidLatLng(lat, lng) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  return (
    lat !== '' &&
    lng !== '' &&
    lat !== null &&
    lng !== null &&
    Number.isFinite(numLat) &&
    Number.isFinite(numLng) &&
    numLat >= -90 &&
    numLat <= 90 &&
    numLng >= -180 &&
    numLng <= 180
  );
}

export function haversineDistanceKm(coord1, coord2) {
  if (!coord1 || !coord2) return null;
  const lat1 = Number(coord1.lat ?? coord1.latitude);
  const lng1 = Number(coord1.lng ?? coord1.longitude);
  const lat2 = Number(coord2.lat ?? coord2.latitude);
  const lng2 = Number(coord2.lng ?? coord2.longitude);
  if (!isValidLatLng(lat1, lng1) || !isValidLatLng(lat2, lng2)) return null;

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export function mapGeolocationError(err) {
  if (!err) return 'Unable to detect location.';
  if (err.code === 1) {
    return 'Location permission denied. Click on the map or enter coordinates manually.';
  }
  if (err.code === 2) {
    return 'GPS position is unavailable on this device. Please select a location on the map or enter coordinates manually.';
  }
  if (err.code === 3) {
    return 'Location detection timed out. Please retry or click on the map to set your location.';
  }
  return err.message || 'Location detection failed. Please select on the map.';
}

export function formatLocationSourceLabel(source) {
  const labels = {
    GPS: 'Device GPS',
    MAP_SELECTION: 'Map Selection',
    MANUAL: 'Manual Entry',
    SEEDED: 'Seeded Simulation'
  };
  return labels[source] || 'Manual / Default';
}
