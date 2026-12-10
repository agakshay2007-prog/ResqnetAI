import { ROAD_CONDITIONS } from '../config/constants.js';
import { extractCoords, haversineDistanceKm } from '../utils/geo.js';

// Simulated Bengaluru arterial road conditions (clearly marked simulated, adjustable by Admin for testing)
const simulatedRoadState = {
  'Hosur Road / Silk Board Corridor': 'MODERATE',
  'NICE Peripheral Ring Road': 'CLEAR',
  'Outer Ring Road (ORR)': 'MODERATE',
  'Sarjapur - Marathahalli Link': 'CLEAR',
  'Whitefield Main Corridor': 'CLEAR',
  'Bannerghatta - Electronic City Link': 'CLEAR'
};

export function getSimulatedRoadConditions() {
  return {
    isSimulated: true,
    disclaimer: 'Simulated road condition values for hackathon demonstration. Not live traffic or government data.',
    corridors: { ...simulatedRoadState }
  };
}

export function updateSimulatedRoadCondition(corridor, condition) {
  if (!ROAD_CONDITIONS.includes(condition)) {
    throw new Error(`Invalid road condition "${condition}". Expected: ${ROAD_CONDITIONS.join(', ')}`);
  }
  simulatedRoadState[corridor] = condition;
  return getSimulatedRoadConditions();
}

function worstCondition(conditions) {
  if (conditions.includes('BLOCKED')) return 'BLOCKED';
  if (conditions.includes('MODERATE')) return 'MODERATE';
  return 'CLEAR';
}

function buildCandidateRoutes(warehouse, destinationName, destinationCoords, emergencyCategory) {
  const directKm = Math.max(2.5, haversineDistanceKm(warehouse.coordinates, destinationCoords));
  const midLat = Number(((warehouse.coordinates.lat + destinationCoords.lat) / 2).toFixed(4));
  const midLng = Number(((warehouse.coordinates.lng + destinationCoords.lng) / 2).toFixed(4));

  const isSouthDest =
    destinationName.toLowerCase().includes('electronic') ||
    destinationName.toLowerCase().includes('bommanahalli') ||
    destinationName.toLowerCase().includes('sarjapur');

  const routeA = {
    routeName: `${warehouse.locationName} -> Primary Arterial -> ${destinationName}`,
    corridors: isSouthDest
      ? ['Hosur Road / Silk Board Corridor']
      : ['Outer Ring Road (ORR)', 'Whitefield Main Corridor'],
    distanceKm: Number((directKm * 1.15).toFixed(2)),
    baseSpeedKmph: 32,
    waypoints: [
      { ...warehouse.coordinates, label: warehouse.name },
      { lat: midLat, lng: midLng, label: 'Primary Arterial Midpoint (Simulated)' },
      { ...destinationCoords, label: destinationName }
    ]
  };

  const routeB = {
    routeName: `${warehouse.locationName} -> NICE / Bypass Corridor -> ${destinationName}`,
    corridors: isSouthDest
      ? ['NICE Peripheral Ring Road', 'Bannerghatta - Electronic City Link']
      : ['Sarjapur - Marathahalli Link', 'Whitefield Main Corridor'],
    distanceKm: Number((directKm * 1.32).toFixed(2)),
    baseSpeedKmph: 42,
    waypoints: [
      { ...warehouse.coordinates, label: warehouse.name },
      {
        lat: Number((midLat - 0.018).toFixed(4)),
        lng: Number((midLng - 0.015).toFixed(4)),
        label: 'Bypass Corridor Waypoint (Simulated)'
      },
      { ...destinationCoords, label: destinationName }
    ]
  };

  const routeC = {
    routeName: `${warehouse.locationName} -> Inner Ring / Connector -> ${destinationName}`,
    corridors: ['Outer Ring Road (ORR)', 'Sarjapur - Marathahalli Link'],
    distanceKm: Number((directKm * 1.24).toFixed(2)),
    baseSpeedKmph: 30,
    waypoints: [
      { ...warehouse.coordinates, label: warehouse.name },
      {
        lat: Number((midLat + 0.014).toFixed(4)),
        lng: Number((midLng + 0.016).toFixed(4)),
        label: 'Inner Connector Waypoint (Simulated)'
      },
      { ...destinationCoords, label: destinationName }
    ]
  };

  // Flood emergencies cause extra simulated delay on Silk Board / Hosur Road unless already BLOCKED
  const floodZoneWarning = emergencyCategory === 'Flood';
  return [routeA, routeB, routeC].map((route) => {
    const conds = route.corridors.map((c) => simulatedRoadState[c] || 'CLEAR');
    let roadCondition = worstCondition(conds);
    if (
      floodZoneWarning &&
      roadCondition === 'CLEAR' &&
      route.corridors.includes('Hosur Road / Silk Board Corridor')
    ) {
      roadCondition = 'MODERATE';
    }
    return { ...route, roadCondition };
  });
}

export async function runRouteIntelligenceAgent({
  warehouse,
  destinationName,
  destinationCoordinates,
  priority,
  emergencyCategory
}) {
  const startedAt = Date.now();
  const originCoords = extractCoords(warehouse?.coordinates);
  const destCoords = extractCoords(destinationCoordinates);

  if (!originCoords || !destCoords) {
    return {
      success: false,
      status: 'FAILED',
      executionTimeMs: Math.max(1, Date.now() - startedAt),
      inputSummary: `Route check from ${warehouse?.name || 'warehouse'} to ${destinationName}`,
      decision: 'Route evaluation halted: missing or invalid origin/destination coordinates',
      errorMessage: 'Cannot calculate route distance: valid coordinates are required for both warehouse and emergency destination.',
      output: {
        safetyDisclaimer:
          'Straight-line distance and simulated corridor estimation require valid lat/lng coordinates.'
      }
    };
  }

  const straightLineDistanceKm = haversineDistanceKm(originCoords, destCoords);
  const candidates = buildCandidateRoutes(
    { ...warehouse, coordinates: originCoords },
    destinationName,
    destCoords,
    emergencyCategory
  );

  const conditionConfig = {
    CLEAR: { penalty: 0, speedFactor: 1.0 },
    MODERATE: { penalty: 18, speedFactor: 0.72 },
    BLOCKED: { penalty: 999, speedFactor: 0 }
  };

  const urgencyBonus = priority === 'CRITICAL' ? 8 : priority === 'HIGH' ? 4 : 0;

  const evaluatedRoutes = candidates.map((route) => {
    const cfg = conditionConfig[route.roadCondition];
    if (route.roadCondition === 'BLOCKED') {
      return {
        ...route,
        disqualified: true,
        estimatedMinutes: null,
        routeScore: 0,
        reason: 'Disqualified: simulated road condition BLOCKED'
      };
    }

    const effectiveSpeed = route.baseSpeedKmph * cfg.speedFactor;
    const estimatedMinutes = Math.max(8, Math.round((route.distanceKm / effectiveSpeed) * 60));
    const routeScore = Number(
      Math.max(5, 100 - route.distanceKm * 1.3 - cfg.penalty - estimatedMinutes * 0.25 + urgencyBonus).toFixed(2)
    );

    return {
      ...route,
      disqualified: false,
      estimatedMinutes,
      routeScore,
      reason: `Condition ${route.roadCondition}, ${route.distanceKm} km, ~${estimatedMinutes} min`
    };
  });

  const viable = evaluatedRoutes.filter((r) => !r.disqualified).sort((a, b) => b.routeScore - a.routeScore);

  if (!viable.length) {
    return {
      success: false,
      status: 'FAILED',
      executionTimeMs: Math.max(1, Date.now() - startedAt),
      inputSummary: `Evaluated ${evaluatedRoutes.length} routes from ${warehouse.locationName} to ${destinationName}`,
      decision: 'No passable route found: all simulated corridors BLOCKED',
      errorMessage: `All candidate routes from ${warehouse.name} to ${destinationName} are currently marked BLOCKED in simulated road state.`,
      output: {
        evaluatedRoutes,
        safetyDisclaimer: 'Simulated road condition assessment. Does not guarantee live road safety.'
      }
    };
  }

  const selectedRoute = viable[0];

  return {
    success: true,
    status: selectedRoute.roadCondition === 'MODERATE' ? 'WARNING' : 'SUCCESS',
    executionTimeMs: Math.max(1, Date.now() - startedAt),
    inputSummary: `Evaluated ${evaluatedRoutes.length} simulated routes (${warehouse.locationName} -> ${destinationName}, priority ${priority})`,
    decision: `Selected "${selectedRoute.routeName}" (${selectedRoute.roadCondition}, ${selectedRoute.distanceKm} km, ETA ${selectedRoute.estimatedMinutes} min, score ${selectedRoute.routeScore})`,
    output: {
      selectedRoute: {
        routeName: selectedRoute.routeName,
        corridors: selectedRoute.corridors,
        waypoints: selectedRoute.waypoints,
        roadCondition: selectedRoute.roadCondition,
        straightLineDistanceKm,
        distanceKm: selectedRoute.distanceKm,
        estimatedMinutes: selectedRoute.estimatedMinutes,
        routeScore: selectedRoute.routeScore,
        safetyDisclaimer:
          'Straight-line Haversine distance is not actual road distance. Simulated road conditions and ETAs do not represent live traffic or GPS routing.'
      },
      straightLineDistanceKm,
      evaluatedRoutes
    }
  };
}
