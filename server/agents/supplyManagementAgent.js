import Warehouse from '../models/Warehouse.js';
import Inventory from '../models/Inventory.js';
import { haversineDistanceKm } from '../utils/geo.js';

export async function runSupplyManagementAgent({ requiredSupplies, destinationCoordinates, destinationName }) {
  const startedAt = Date.now();

  const warehouses = await Warehouse.find({ status: { $ne: 'CLOSED' } }).lean();
  if (!warehouses.length) {
    return {
      success: false,
      status: 'FAILED',
      executionTimeMs: Math.max(1, Date.now() - startedAt),
      inputSummary: `${requiredSupplies.length} supply item(s) requested for ${destinationName}`,
      decision: 'No operational warehouses available',
      errorMessage: 'No operational warehouses found in the system.',
      output: { shortfalls: requiredSupplies }
    };
  }

  const inventories = await Inventory.find({
    warehouse: { $in: warehouses.map((w) => w._id) }
  }).lean();

  const inventoryByWarehouse = new Map();
  for (const inv of inventories) {
    const wid = String(inv.warehouse);
    if (!inventoryByWarehouse.has(wid)) inventoryByWarehouse.set(wid, new Map());
    inventoryByWarehouse.get(wid).set(inv.itemName, inv);
  }

  const candidates = [];
  const warehouseDiagnostics = [];

  for (const wh of warehouses) {
    const whMap = inventoryByWarehouse.get(String(wh._id)) || new Map();
    const distanceKm = haversineDistanceKm(wh.coordinates, destinationCoordinates);
    const missingOrShort = [];
    let marginScore = 0;

    for (const reqItem of requiredSupplies) {
      const invRecord = whMap.get(reqItem.item);
      const availableQty = invRecord ? invRecord.quantity : 0;
      if (availableQty < reqItem.quantity) {
        missingOrShort.push({
          item: reqItem.item,
          requested: reqItem.quantity,
          available: availableQty,
          shortfall: reqItem.quantity - availableQty
        });
      } else {
        const remainingAfter = availableQty - reqItem.quantity;
        const threshold = invRecord.minThreshold || 50;
        marginScore += remainingAfter >= threshold ? 15 : 5;
      }
    }

    const canFulfill = missingOrShort.length === 0;
    const suitabilityScore = canFulfill
      ? Number((100 - distanceKm * 1.8 + marginScore + (wh.status === 'OPERATIONAL' ? 10 : 0)).toFixed(2))
      : -1;

    const diag = {
      warehouseId: wh._id,
      warehouseName: wh.name,
      locationName: wh.locationName,
      distanceKm,
      canFulfill,
      suitabilityScore,
      missingOrShort
    };
    warehouseDiagnostics.push(diag);
    if (canFulfill) {
      candidates.push({ warehouse: wh, distanceKm, suitabilityScore, whMap });
    }
  }

  if (candidates.length === 0) {
    // Compute network-wide totals for transparent error reporting
    const networkAvailability = requiredSupplies.map((reqItem) => {
      let totalAcrossNetwork = 0;
      let maxSingleWarehouse = 0;
      for (const wh of warehouses) {
        const qty = inventoryByWarehouse.get(String(wh._id))?.get(reqItem.item)?.quantity || 0;
        totalAcrossNetwork += qty;
        if (qty > maxSingleWarehouse) maxSingleWarehouse = qty;
      }
      return {
        item: reqItem.item,
        requested: reqItem.quantity,
        maxSingleWarehouse,
        totalAcrossNetwork,
        fulfilledBySingleWarehouse: maxSingleWarehouse >= reqItem.quantity
      };
    });

    const blockingItems = networkAvailability.filter((n) => !n.fulfilledBySingleWarehouse);
    const reason =
      blockingItems.length > 0
        ? `Insufficient warehouse inventory for: ${blockingItems
            .map((b) => `${b.item} (requested ${b.requested}, max in one warehouse ${b.maxSingleWarehouse})`)
            .join('; ')}`
        : 'No single warehouse holds all requested items simultaneously.';

    return {
      success: false,
      status: 'FAILED',
      executionTimeMs: Math.max(1, Date.now() - startedAt),
      inputSummary: `Required: ${requiredSupplies.map((s) => `${s.quantity} ${s.unit || ''} ${s.item}`).join(', ')}`,
      decision: 'Rejected allocation: insufficient warehouse stock',
      errorMessage: reason,
      output: {
        networkAvailability,
        warehouseDiagnostics
      }
    };
  }

  candidates.sort((a, b) => b.suitabilityScore - a.suitabilityScore);
  const selected = candidates[0];
  const reservations = requiredSupplies.map((reqItem) => {
    const invRecord = selected.whMap.get(reqItem.item);
    return {
      inventoryId: invRecord._id,
      item: reqItem.item,
      quantity: reqItem.quantity,
      unit: invRecord.unit || reqItem.unit || 'units',
      stockBefore: invRecord.quantity,
      stockAfter: invRecord.quantity - reqItem.quantity
    };
  });

  return {
    success: true,
    status: 'SUCCESS',
    executionTimeMs: Math.max(1, Date.now() - startedAt),
    inputSummary: `Checked ${warehouses.length} warehouses for ${requiredSupplies
      .map((s) => `${s.quantity} ${s.item}`)
      .join(', ')}`,
    decision: `Selected ${selected.warehouse.name} (${selected.distanceKm} km away, score ${selected.suitabilityScore})`,
    output: {
      selectedWarehouse: {
        _id: selected.warehouse._id,
        name: selected.warehouse.name,
        code: selected.warehouse.code,
        locationName: selected.warehouse.locationName,
        coordinates: selected.warehouse.coordinates,
        distanceKm: selected.distanceKm
      },
      reservations,
      warehouseDiagnostics
    }
  };
}
