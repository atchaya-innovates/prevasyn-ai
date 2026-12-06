import type {
  ExpiryBatchAnalysis,
  Facility,
  ForecastPrediction,
  Medicine,
  RedistributionOrder,
  RedistributionRecommendation,
} from '@/types/domain';

export interface RedistributionInput {
  facilities: Facility[];
  medicines: Medicine[];
  predictions: ForecastPrediction[];
  expiryBatches: ExpiryBatchAnalysis[];
  existingOrders?: RedistributionOrder[];
}

function estimateTransitHours(source: Facility, dest: Facility): number {
  if (source.region === dest.region) return 4;
  return 10;
}

/**
 * Deterministic Smart Redistribution Optimizer.
 *
 * Hard Constraints Enforced:
 * 1. Source batch must be active, non-expired, non-quarantined, and have > 14 days shelf life
 *    (at least 7 usable days post-transit).
 * 2. Source facility must retain >= max(safetyStock, ceil(weightedDailyDemand * leadTimeDays)) reserve.
 * 3. Cold-chain medicines can ONLY be transferred to coldChainCapable destination facilities.
 * 4. Source and destination must be distinct active facilities.
 * 5. Cumulative allocations per batch and source facility are tracked to prevent double-counting.
 * 6. Never auto-approves transfers; outputs recommendations for human approval.
 */
export function computeRedistributionRecommendations(
  input: RedistributionInput
): RedistributionRecommendation[] {
  const facilityMap = new Map(input.facilities.filter((f) => f.isActive).map((f) => [f.id, f]));
  const medicineMap = new Map(input.medicines.filter((m) => !m.isArchived).map((m) => [m.id, m]));

  // Track pending/approved reserved transfer quantities so we don't duplicate existing orders
  const reservedOrderBatchQty = new Map<string, number>();
  const activeDestPending = new Set<string>();
  for (const order of input.existingOrders ?? []) {
    if (order.status === 'pending_approval' || order.status === 'approved' || order.status === 'dispatched') {
      reservedOrderBatchQty.set(
        order.sourceBatchId,
        (reservedOrderBatchQty.get(order.sourceBatchId) ?? 0) + order.quantity
      );
      activeDestPending.add(`${order.destinationFacilityId}:${order.medicineId}`);
    }
  }

  const recommendations: RedistributionRecommendation[] = [];

  for (const medicine of medicineMap.values()) {
    const medPredictions = input.predictions.filter((p) => p.medicineId === medicine.id);

    // Deficit facilities: critical or high risk, or below reorder point
    const deficits = medPredictions
      .filter(
        (p) =>
          (p.riskLevel === 'critical' || p.riskLevel === 'high') &&
          !activeDestPending.has(`${p.facilityId}:${medicine.id}`)
      )
      .map((p) => {
        const targetCoverDays = Math.max(14, p.leadTimeDays + 10);
        const targetUnits = Math.max(p.reorderPoint, Math.ceil(p.weightedDailyDemand * targetCoverDays));
        const shortageUnits = Math.max(0, targetUnits - p.currentUsableStock - p.incomingStock);
        return { prediction: p, shortageUnits };
      })
      .filter((d) => d.shortageUnits > 0)
      .sort((a, b) => {
        if (a.prediction.daysOfCover !== b.prediction.daysOfCover) {
          return a.prediction.daysOfCover - b.prediction.daysOfCover;
        }
        return b.shortageUnits - a.shortageUnits;
      });

    if (deficits.length === 0) continue;

    // Surplus facilities: stock strictly exceeds safe reserve
    const surplusPool = medPredictions
      .map((p) => {
        const sourceReserve = Math.max(
          p.safetyStock,
          p.minimumStockLevel,
          Math.ceil(p.weightedDailyDemand * Math.max(p.leadTimeDays, 7))
        );
        const transferableSurplus = Math.max(0, p.currentUsableStock - sourceReserve);
        return {
          prediction: p,
          sourceReserve,
          remainingSurplus: transferableSurplus,
        };
      })
      .filter((s) => s.remainingSurplus > 0);

    if (surplusPool.length === 0) continue;

    // Eligible batches sorted by FEFO (earliest eligible expiry first to save at-risk stock)
    const eligibleBatches = input.expiryBatches
      .filter((b) => b.medicineId === medicine.id && b.eligibleForRedistribution)
      .map((b) => ({
        batch: b,
        remainingQty: Math.max(0, b.quantityAvailable - (reservedOrderBatchQty.get(b.batchId) ?? 0)),
      }))
      .filter((item) => item.remainingQty > 0)
      .sort((a, b) => a.batch.daysUntilExpiry - b.batch.daysUntilExpiry);

    for (const deficit of deficits) {
      const destFacility = facilityMap.get(deficit.prediction.facilityId);
      if (!destFacility) continue;

      // Hard constraint: Cold-chain compatibility
      if (medicine.coldChainRequired && !destFacility.coldChainCapable) {
        continue;
      }

      let needed = deficit.shortageUnits;

      for (const surplus of surplusPool) {
        if (needed <= 0) break;
        if (surplus.remainingSurplus <= 0) continue;
        if (surplus.prediction.facilityId === destFacility.id) continue;

        const sourceFacility = facilityMap.get(surplus.prediction.facilityId);
        if (!sourceFacility) continue;

        const transitHours = estimateTransitHours(sourceFacility, destFacility);
        const minShelfLifeDays = Math.ceil(transitHours / 24) + 7;

        const matchingBatches = eligibleBatches.filter(
          (eb) =>
            eb.batch.facilityId === sourceFacility.id &&
            eb.remainingQty > 0 &&
            eb.batch.daysUntilExpiry > minShelfLifeDays
        );

        for (const eb of matchingBatches) {
          if (needed <= 0 || surplus.remainingSurplus <= 0) break;

          const transferQty = Math.min(needed, surplus.remainingSurplus, eb.remainingQty);
          if (transferQty <= 0) continue;

          // Verify post-transfer destination consumption won't waste transferred units before expiry
          const usableWindowDays = Math.max(1, eb.batch.daysUntilExpiry - Math.ceil(transitHours / 24));
          const maxConsumableAtDest =
            deficit.prediction.weightedDailyDemand > 0
              ? Math.ceil(deficit.prediction.weightedDailyDemand * usableWindowDays)
              : transferQty;
          const safeTransferQty = Math.min(transferQty, Math.max(1, maxConsumableAtDest));

          if (safeTransferQty <= 0) continue;

          // Reserve from both batch and facility surplus to prevent double-counting
          eb.remainingQty -= safeTransferQty;
          surplus.remainingSurplus -= safeTransferQty;
          needed -= safeTransferQty;

          const urgencyScore = deficit.prediction.riskLevel === 'critical' ? 45 : 30;
          const expiryRescueScore =
            eb.batch.daysUntilExpiry <= 60 ? 25 : eb.batch.daysUntilExpiry <= 120 ? 15 : 5;
          const criticalityScore =
            medicine.criticality === 'critical'
              ? 20
              : medicine.criticality === 'high'
                ? 14
                : 8;
          const transitScore = transitHours <= 6 ? 10 : 5;
          const priorityScore = Math.min(
            100,
            urgencyScore + expiryRescueScore + criticalityScore + transitScore
          );

          const estimatedSavingsValue = Number((safeTransferQty * eb.batch.unitCost).toFixed(2));

          const coldChainNote = medicine.coldChainRequired
            ? `Cold-chain verified (${destFacility.name} has certified refrigerated storage).`
            : 'Ambient transport compatible.';

          const explanation =
            `${sourceFacility.name} holds ${surplus.prediction.currentUsableStock} usable units (minimum reserve ${surplus.sourceReserve}), leaving ${surplus.remainingSurplus + safeTransferQty} transferable units from FEFO batch ${eb.batch.batchNumber} (expires in ${eb.batch.daysUntilExpiry}d). ` +
            `${destFacility.name} holds ${deficit.prediction.currentUsableStock} units (${deficit.prediction.daysOfCover}d cover, shortage ${deficit.shortageUnits} units). ` +
            `Transferring ${safeTransferQty} units preserves source reserve and ${coldChainNote}`;

          recommendations.push({
            recommendationKey: `${sourceFacility.id}:${destFacility.id}:${medicine.id}:${eb.batch.batchId}`,
            sourceFacilityId: sourceFacility.id,
            sourceFacilityName: sourceFacility.name,
            destinationFacilityId: destFacility.id,
            destinationFacilityName: destFacility.name,
            medicineId: medicine.id,
            medicineName: medicine.name,
            medicineSku: medicine.sku,
            sourceBatchId: eb.batch.batchId,
            sourceBatchNumber: eb.batch.batchNumber,
            batchExpiryDate: eb.batch.expiryDate,
            daysUntilExpiry: eb.batch.daysUntilExpiry,
            sourceAvailableStock: surplus.prediction.currentUsableStock,
            sourceMinimumReserve: surplus.sourceReserve,
            safeTransferableSurplus: surplus.remainingSurplus + safeTransferQty,
            destinationCurrentStock: deficit.prediction.currentUsableStock,
            destinationShortageUnits: deficit.shortageUnits,
            destinationDailyDemand: deficit.prediction.weightedDailyDemand,
            recommendedTransferQty: safeTransferQty,
            estimatedTransitHours: transitHours,
            coldChainRequired: medicine.coldChainRequired,
            coldChainCompatible: true,
            estimatedSavingsValue,
            priorityScore,
            explanation,
            hardConstraintsPassed: true,
          });
        }
      }
    }
  }

  return recommendations.sort((a, b) => b.priorityScore - a.priorityScore);
}
