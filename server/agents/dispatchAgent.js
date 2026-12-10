import Vehicle from '../models/Vehicle.js';
import { haversineDistanceKm } from '../utils/geo.js';

export async function runDispatchAgent({ emergencyId, warehouse, allocatedSupplies, priority }) {
  const startedAt = Date.now();
  const totalPayloadUnits = allocatedSupplies.reduce((sum, item) => sum + item.quantity, 0);

  const availableVehicles = await Vehicle.find({
    isAvailable: true,
    assignmentStatus: 'AVAILABLE'
  }).lean();

  if (!availableVehicles.length) {
    return {
      success: false,
      status: 'FAILED',
      executionTimeMs: Math.max(1, Date.now() - startedAt),
      inputSummary: `Required capacity: ${totalPayloadUnits} units at ${warehouse.name}`,
      decision: 'Dispatch failed: no vehicles currently available',
      errorMessage: 'No available vehicles in the fleet. All vehicles are either assigned or in maintenance.',
      output: { totalPayloadUnits, availableVehicleCount: 0 }
    };
  }

  const capableVehicles = availableVehicles.filter((v) => v.capacityUnits >= totalPayloadUnits);

  if (!capableVehicles.length) {
    const maxCap = Math.max(...availableVehicles.map((v) => v.capacityUnits));
    return {
      success: false,
      status: 'FAILED',
      executionTimeMs: Math.max(1, Date.now() - startedAt),
      inputSummary: `Required capacity: ${totalPayloadUnits} units (${availableVehicles.length} available vehicles)`,
      decision: `Dispatch failed: no available vehicle meets ${totalPayloadUnits} unit capacity`,
      errorMessage: `Insufficient vehicle capacity. Required ${totalPayloadUnits} units, largest available vehicle capacity is ${maxCap} units.`,
      output: { totalPayloadUnits, maxAvailableCapacity: maxCap, availableVehicleCount: availableVehicles.length }
    };
  }

  const scored = capableVehicles
    .map((v) => {
      const stationedAtWarehouse = String(v.homeWarehouse) === String(warehouse._id);
      const distanceToWarehouseKm = haversineDistanceKm(v.coordinates, warehouse.coordinates);
      const capacitySlack = v.capacityUnits - totalPayloadUnits;
      const emergencyTypeBonus =
        priority === 'CRITICAL' && v.type === 'Emergency Vehicle' ? 20 : 0;
      const stationBonus = stationedAtWarehouse ? 30 : 0;
      const score = Number(
        (100 + stationBonus + emergencyTypeBonus - distanceToWarehouseKm * 2 - capacitySlack * 0.02).toFixed(2)
      );
      return { vehicle: v, stationedAtWarehouse, distanceToWarehouseKm, score };
    })
    .sort((a, b) => b.score - a.score);

  // Atomically claim the top-scoring vehicle to prevent duplicate concurrent assignment
  let claimedVehicle = null;
  for (const candidate of scored) {
    const updated = await Vehicle.findOneAndUpdate(
      {
        _id: candidate.vehicle._id,
        isAvailable: true,
        assignmentStatus: 'AVAILABLE'
      },
      {
        $set: {
          isAvailable: false,
          assignmentStatus: 'ASSIGNED',
          assignedEmergency: emergencyId
        }
      },
      { new: true }
    );
    if (updated) {
      claimedVehicle = { ...candidate, vehicle: updated };
      break;
    }
  }

  if (!claimedVehicle) {
    return {
      success: false,
      status: 'FAILED',
      executionTimeMs: Math.max(1, Date.now() - startedAt),
      inputSummary: `Required capacity: ${totalPayloadUnits} units`,
      decision: 'Dispatch failed due to concurrent vehicle claim conflict',
      errorMessage: 'Candidate vehicles were claimed concurrently. Please retry dispatch.',
      output: { totalPayloadUnits }
    };
  }

  return {
    success: true,
    status: 'SUCCESS',
    executionTimeMs: Math.max(1, Date.now() - startedAt),
    inputSummary: `Evaluated ${availableVehicles.length} available vehicle(s) for ${totalPayloadUnits} supply units`,
    decision: `Assigned ${claimedVehicle.vehicle.vehicleId} (${claimedVehicle.vehicle.type}, cap ${claimedVehicle.vehicle.capacityUnits})`,
    output: {
      assignedVehicle: {
        _id: claimedVehicle.vehicle._id,
        vehicleId: claimedVehicle.vehicle.vehicleId,
        name: claimedVehicle.vehicle.name,
        type: claimedVehicle.vehicle.type,
        capacityUnits: claimedVehicle.vehicle.capacityUnits,
        currentLocationName: claimedVehicle.vehicle.currentLocationName
      },
      totalPayloadUnits,
      distanceToWarehouseKm: claimedVehicle.distanceToWarehouseKm
    }
  };
}
