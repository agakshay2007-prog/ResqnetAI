export const ROLES = {
  CITIZEN: 'CITIZEN',
  ADMIN: 'ADMIN',
  WAREHOUSE_MANAGER: 'WAREHOUSE_MANAGER'
};

export const EMERGENCY_CATEGORIES = [
  'Flood',
  'Fire',
  'Road Accident',
  'Medical Emergency',
  'Food Shortage',
  'Water Shortage',
  'Infrastructure Emergency',
  'Other Disaster'
];

export const SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

export const SUPPLY_ITEMS = [
  'Drinking Water',
  'Food Packets',
  'Medical Kits',
  'Blankets',
  'First Aid Kits'
];

export const SUPPLY_UNITS = {
  'Drinking Water': 'liters',
  'Food Packets': 'packets',
  'Medical Kits': 'kits',
  Blankets: 'units',
  'First Aid Kits': 'kits'
};

export const VEHICLE_TYPES = ['Mini Truck', 'Delivery Van', 'Emergency Vehicle'];

export const EMERGENCY_STATUSES = [
  'PENDING',
  'ANALYZING',
  'APPROVED',
  'ALLOCATED',
  'DISPATCHED',
  'IN_TRANSIT',
  'DELIVERED',
  'REJECTED',
  'FAILED'
];

export const DELIVERY_STATUSES = [
  'PENDING',
  'APPROVED',
  'ALLOCATED',
  'DISPATCHED',
  'IN_TRANSIT',
  'DELIVERED',
  'FAILED'
];

export const ROAD_CONDITIONS = ['CLEAR', 'MODERATE', 'BLOCKED'];

export const LOCATION_SOURCES = ['GPS', 'MAP_SELECTION', 'MANUAL', 'SEEDED'];

export const BENGALURU_LOCATIONS = {
  'Electronic City': { lat: 12.8452, lng: 77.6602 },
  Whitefield: { lat: 12.9698, lng: 77.7500 },
  Marathahalli: { lat: 12.9591, lng: 77.6974 },
  Sarjapur: { lat: 12.8628, lng: 77.7866 },
  Koramangala: { lat: 12.9352, lng: 77.6245 },
  Bommanahalli: { lat: 12.9081, lng: 77.6240 },
  'HSR Layout': { lat: 12.9121, lng: 77.6446 },
  'Silk Board': { lat: 12.9177, lng: 77.6238 },
  Indiranagar: { lat: 12.9784, lng: 77.6408 },
  Bengaluru: { lat: 12.9716, lng: 77.5946 }
};
