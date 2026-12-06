import type {
  ExpiryBatchAnalysis,
  Facility,
  ForecastPrediction,
  InventoryBatch,
  Medicine,
} from '@/types/domain';
import { diffDaysIso, formatIsoDate } from './forecasting';

export interface ExpiryAnalysisInput {
  facilities: Facility[];
  medicines: Medicine[];
  batches: InventoryBatch[];
  predictions: ForecastPrediction[];
  referenceDate?: string;
}

export interface ExpirySummary {
  batches: ExpiryBatchAnalysis[];
  expiredCount: number;
  within30Count: number;
  within60Count: number;
  within90Count: number;
  expiredValue: number;
  within30Value: number;
  within60Value: number;
  within90Value: number;
  totalAtRiskValue: number;
}

/**
 * Deterministic Batch-Level Expiry & FEFO Intelligence Engine.
 *
 * Rules:
 * - Never recommends expired or quarantined batches for dispensing or redistribution.
 * - Ranks active non-expired batches per (facility, medicine) in First-Expiry, First-Out (FEFO) order.
 * - Projects whether available batch units can be consumed before expiry at current facility demand.
 */
export function computeExpiryAnalysis(input: ExpiryAnalysisInput): ExpirySummary {
  const referenceDate = input.referenceDate ?? formatIsoDate(new Date());
  const facilityMap = new Map(input.facilities.map((f) => [f.id, f]));
  const medicineMap = new Map(input.medicines.map((m) => [m.id, m]));
  const predictionMap = new Map(
    input.predictions.map((p) => [`${p.facilityId}:${p.medicineId}`, p])
  );

  // Group active non-expired batches to assign FEFO ranks per facility + medicine
  const fefoRankMap = new Map<string, number>();
  const groups = new Map<string, InventoryBatch[]>();

  for (const batch of input.batches) {
    if (batch.quantityOnHand <= 0) continue;
    const days = diffDaysIso(batch.expiryDate, referenceDate);
    if (batch.status === 'active' && days > 0) {
      const key = `${batch.facilityId}:${batch.medicineId}`;
      const list = groups.get(key) ?? [];
      list.push(batch);
      groups.set(key, list);
    }
  }

  for (const [, list] of groups) {
    list.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
    list.forEach((b, idx) => fefoRankMap.set(b.id, idx + 1));
  }

  const results: ExpiryBatchAnalysis[] = [];
  let expiredCount = 0;
  let within30Count = 0;
  let within60Count = 0;
  let within90Count = 0;
  let expiredValue = 0;
  let within30Value = 0;
  let within60Value = 0;
  let within90Value = 0;

  for (const batch of input.batches) {
    if (batch.quantityOnHand <= 0 && batch.status === 'depleted') {
      continue;
    }

    const facility = facilityMap.get(batch.facilityId);
    const medicine = medicineMap.get(batch.medicineId);
    if (!facility || !medicine) continue;

    const daysUntilExpiry = diffDaysIso(batch.expiryDate, referenceDate);
    const quantityAvailable = Math.max(0, batch.quantityOnHand - batch.quantityReserved);
    const atRiskValue = Number((batch.quantityOnHand * batch.unitCost).toFixed(2));

    let bucket: ExpiryBatchAnalysis['bucket'] = 'safe';
    if (batch.status === 'expired' || daysUntilExpiry <= 0) {
      bucket = 'expired';
      expiredCount += 1;
      expiredValue += atRiskValue;
    } else if (daysUntilExpiry <= 30) {
      bucket = 'within_30';
      within30Count += 1;
      within30Value += atRiskValue;
    } else if (daysUntilExpiry <= 60) {
      bucket = 'within_60';
      within60Count += 1;
      within60Value += atRiskValue;
    } else if (daysUntilExpiry <= 90) {
      bucket = 'within_90';
      within90Count += 1;
      within90Value += atRiskValue;
    }

    const isQuarantined = batch.status === 'quarantined';
    const isExpired = bucket === 'expired';
    const eligibleForUse = batch.status === 'active' && !isExpired && quantityAvailable > 0;
    const eligibleForRedistribution = eligibleForUse && daysUntilExpiry > 14;

    let ineligibilityReason: string | null = null;
    if (isQuarantined) {
      ineligibilityReason = 'Batch is quarantined and blocked from clinical use or transfer.';
    } else if (isExpired) {
      ineligibilityReason = 'Batch is expired and strictly prohibited from use or redistribution.';
    } else if (quantityAvailable === 0) {
      ineligibilityReason = 'All units in this batch are reserved or depleted.';
    } else if (!eligibleForRedistribution) {
      ineligibilityReason = 'Remaining shelf life (<=14 days) is insufficient for safe inter-facility transfer.';
    }

    const prediction = predictionMap.get(`${facility.id}:${medicine.id}`);
    const dailyDemand = prediction?.weightedDailyDemand ?? 0;
    const estimatedConsumedBeforeExpiry = eligibleForUse
      ? Math.min(quantityAvailable, Math.floor(dailyDemand * Math.max(0, daysUntilExpiry)))
      : 0;
    const projectedUnconsumedWasteUnits = eligibleForUse
      ? Math.max(0, quantityAvailable - estimatedConsumedBeforeExpiry)
      : isExpired
        ? batch.quantityOnHand
        : 0;

    let recommendation = 'Retain in standard FEFO queue.';
    if (isExpired) {
      recommendation = 'Execute immediate quarantine & compliant pharmaceutical disposal write-off.';
    } else if (isQuarantined) {
      recommendation = 'Hold under QA review; do not dispense or transfer.';
    } else if (projectedUnconsumedWasteUnits > 0 && eligibleForRedistribution && daysUntilExpiry <= 90) {
      recommendation = `Prioritize FEFO dispensing (Rank #${fefoRankMap.get(batch.id) ?? 1}) and evaluate redistributing up to ${projectedUnconsumedWasteUnits} excess units to deficit facilities.`;
    } else if (bucket === 'within_30') {
      recommendation = `Dispense first under FEFO (Rank #${fefoRankMap.get(batch.id) ?? 1}); pause duplicate inbound orders.`;
    }

    results.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      facilityId: facility.id,
      facilityName: facility.name,
      medicineId: medicine.id,
      medicineName: medicine.name,
      medicineSku: medicine.sku,
      coldChainRequired: medicine.coldChainRequired,
      quantityOnHand: batch.quantityOnHand,
      quantityAvailable,
      unitCost: batch.unitCost,
      atRiskValue,
      expiryDate: batch.expiryDate,
      daysUntilExpiry,
      bucket,
      status: isExpired && batch.status === 'active' ? 'expired' : batch.status,
      fefoRank: fefoRankMap.get(batch.id) ?? 999,
      eligibleForUse,
      eligibleForRedistribution,
      ineligibilityReason,
      estimatedConsumedBeforeExpiry,
      projectedUnconsumedWasteUnits,
      recommendation,
    });
  }

  results.sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);

  return {
    batches: results,
    expiredCount,
    within30Count,
    within60Count,
    within90Count,
    expiredValue: Number(expiredValue.toFixed(2)),
    within30Value: Number(within30Value.toFixed(2)),
    within60Value: Number(within60Value.toFixed(2)),
    within90Value: Number(within90Value.toFixed(2)),
    totalAtRiskValue: Number((expiredValue + within30Value + within60Value + within90Value).toFixed(2)),
  };
}
