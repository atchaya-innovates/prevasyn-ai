import type {
  ConsumptionLog,
  Facility,
  ForecastPrediction,
  InventoryBatch,
  Medicine,
  PurchaseRequest,
  RiskLevel,
} from '@/types/domain';

export interface ForecastingInput {
  facilities: Facility[];
  medicines: Medicine[];
  batches: InventoryBatch[];
  consumptionLogs: ConsumptionLog[];
  purchaseRequests: PurchaseRequest[];
  referenceDate?: string; // YYYY-MM-DD
}

const MS_PER_DAY = 86_400_000;

export function parseIsoDate(dateStr: string): Date {
  return new Date(`${dateStr.slice(0, 10)}T00:00:00.000Z`);
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDaysIso(dateStr: string, days: number): string {
  const d = parseIsoDate(dateStr);
  d.setUTCDate(d.getUTCDate() + days);
  return formatIsoDate(d);
}

export function diffDaysIso(laterDate: string, earlierDate: string): number {
  return Math.round((parseIsoDate(laterDate).getTime() - parseIsoDate(earlierDate).getTime()) / MS_PER_DAY);
}

/**
 * Deterministic Weighted Moving Average + Safety Stock Forecasting Engine.
 *
 * Formulas:
 * - Usable Stock = sum(batch.quantityOnHand - batch.quantityReserved) for active batches with expiryDate > referenceDate
 * - Average Daily Consumption (ADC) = sum(quantityConsumed) / max(1, observationDays)
 * - Weighted Daily Demand (WDD):
 *     recent (<=14d): 0.50 weight, mid (15..30d): 0.30 weight, baseline (>30d): 0.20 weight,
 *     normalized by total weight of populated buckets.
 * - Safety Stock = max(medicine.defaultSafetyStock, ceil(1.65 * demandStdDev * sqrt(leadTimeDays)))
 * - Reorder Point (ROP) = ceil(WDD * leadTimeDays + safetyStock)
 * - Days of Cover = WDD > 0 ? round1(usableStock / WDD) : (usableStock > 0 ? 999 : 0)
 * - Recommended Procurement Qty = max(0, ceil(WDD * (30 + leadTimeDays) + safetyStock - usableStock - incomingStock))
 */
export function computeForecastPredictions(input: ForecastingInput): ForecastPrediction[] {
  const referenceDate = input.referenceDate ?? formatIsoDate(new Date());
  const activeFacilities = input.facilities.filter((f) => f.isActive);
  const activeMedicines = input.medicines.filter((m) => !m.isArchived);

  const predictions: ForecastPrediction[] = [];

  for (const facility of activeFacilities) {
    for (const medicine of activeMedicines) {
      const pairBatches = input.batches.filter(
        (b) => b.facilityId === facility.id && b.medicineId === medicine.id
      );

      let currentUsableStock = 0;
      let reservedStock = 0;
      let expiredStock = 0;
      let quarantinedStock = 0;

      for (const batch of pairBatches) {
        const isExpiredByDate = diffDaysIso(batch.expiryDate, referenceDate) <= 0;
        if (batch.status === 'quarantined') {
          quarantinedStock += batch.quantityOnHand;
        } else if (batch.status === 'expired' || isExpiredByDate) {
          expiredStock += batch.quantityOnHand;
        } else if (batch.status === 'active') {
          const available = Math.max(0, batch.quantityOnHand - batch.quantityReserved);
          currentUsableStock += available;
          reservedStock += batch.quantityReserved;
        }
      }

      const incomingStock = input.purchaseRequests
        .filter(
          (pr) =>
            pr.facilityId === facility.id &&
            pr.medicineId === medicine.id &&
            (pr.status === 'approved' || pr.status === 'ordered')
        )
        .reduce((sum, pr) => sum + pr.requestedQuantity, 0);

      const pairLogs = input.consumptionLogs
        .filter((l) => l.facilityId === facility.id && l.medicineId === medicine.id)
        .sort((a, b) => a.logDate.localeCompare(b.logDate));

      // Skip facility-medicine pairs that have neither stock nor consumption nor incoming orders
      if (
        pairBatches.length === 0 &&
        pairLogs.length === 0 &&
        incomingStock === 0
      ) {
        continue;
      }

      const dataPointsCount = pairLogs.length;
      const insufficientHistory = dataPointsCount < 7;

      const totalConsumed = pairLogs.reduce((sum, l) => sum + l.quantityConsumed, 0);
      const averageDailyConsumption =
        dataPointsCount > 0 ? Number((totalConsumed / dataPointsCount).toFixed(2)) : 0;

      // Weighted moving average over recency buckets relative to referenceDate
      const recentLogs = pairLogs.filter((l) => diffDaysIso(referenceDate, l.logDate) <= 14);
      const midLogs = pairLogs.filter((l) => {
        const age = diffDaysIso(referenceDate, l.logDate);
        return age > 14 && age <= 30;
      });
      const olderLogs = pairLogs.filter((l) => diffDaysIso(referenceDate, l.logDate) > 30);

      let weightedSum = 0;
      let totalWeight = 0;

      if (recentLogs.length > 0) {
        const avg = recentLogs.reduce((s, l) => s + l.quantityConsumed, 0) / recentLogs.length;
        weightedSum += avg * 0.5;
        totalWeight += 0.5;
      }
      if (midLogs.length > 0) {
        const avg = midLogs.reduce((s, l) => s + l.quantityConsumed, 0) / midLogs.length;
        weightedSum += avg * 0.3;
        totalWeight += 0.3;
      }
      if (olderLogs.length > 0) {
        const avg = olderLogs.reduce((s, l) => s + l.quantityConsumed, 0) / olderLogs.length;
        weightedSum += avg * 0.2;
        totalWeight += 0.2;
      }

      const weightedDailyDemand =
        totalWeight > 0 ? Number((weightedSum / totalWeight).toFixed(2)) : 0;

      let demandStdDev = 0;
      if (dataPointsCount > 1) {
        const variance =
          pairLogs.reduce((sum, l) => sum + Math.pow(l.quantityConsumed - averageDailyConsumption, 2), 0) /
          (dataPointsCount - 1);
        demandStdDev = Number(Math.sqrt(variance).toFixed(2));
      }

      const leadTimeDays = facility.defaultLeadTimeDays;
      const statisticalSafety =
        dataPointsCount >= 7 ? Math.ceil(1.65 * demandStdDev * Math.sqrt(leadTimeDays)) : 0;
      const safetyStock = Math.max(medicine.defaultSafetyStock, statisticalSafety);
      const minimumStockLevel = medicine.defaultMinStock;
      const reorderPoint = Math.ceil(weightedDailyDemand * leadTimeDays + safetyStock);
      const forecast30DayDemand = Math.ceil(weightedDailyDemand * 30);

      const daysOfCover =
        weightedDailyDemand > 0
          ? Number((currentUsableStock / weightedDailyDemand).toFixed(1))
          : currentUsableStock > 0
            ? 999
            : 0;

      const predictedStockoutDate =
        weightedDailyDemand > 0
          ? addDaysIso(referenceDate, Math.max(0, Math.floor(currentUsableStock / weightedDailyDemand)))
          : null;

      const leadTimeRisk =
        weightedDailyDemand > 0
          ? currentUsableStock + incomingStock < weightedDailyDemand * leadTimeDays + safetyStock ||
            daysOfCover <= leadTimeDays
          : currentUsableStock < minimumStockLevel;

      let riskLevel: RiskLevel = 'low';
      if (
        currentUsableStock <= 0 ||
        (weightedDailyDemand > 0 && daysOfCover <= leadTimeDays) ||
        currentUsableStock < safetyStock
      ) {
        riskLevel = 'critical';
      } else if (
        (weightedDailyDemand > 0 && daysOfCover <= leadTimeDays * 1.75) ||
        currentUsableStock < reorderPoint
      ) {
        riskLevel = 'high';
      } else if (
        (weightedDailyDemand > 0 && daysOfCover <= leadTimeDays * 3) ||
        currentUsableStock < minimumStockLevel * 1.5
      ) {
        riskLevel = 'moderate';
      }

      const targetHorizonStock = Math.ceil(weightedDailyDemand * (30 + leadTimeDays) + safetyStock);
      const recommendedProcurementQty = Math.max(
        0,
        targetHorizonStock - currentUsableStock - incomingStock
      );

      const explanation = buildForecastExplanation({
        facilityName: facility.name,
        medicineName: medicine.name,
        currentUsableStock,
        weightedDailyDemand,
        daysOfCover,
        leadTimeDays,
        safetyStock,
        reorderPoint,
        incomingStock,
        riskLevel,
        insufficientHistory,
      });

      const recommendedAction = buildRecommendedAction({
        riskLevel,
        recommendedProcurementQty,
        leadTimeRisk,
        incomingStock,
        currentUsableStock,
        weightedDailyDemand,
      });

      predictions.push({
        facilityId: facility.id,
        facilityName: facility.name,
        medicineId: medicine.id,
        medicineName: medicine.name,
        medicineSku: medicine.sku,
        criticality: medicine.criticality,
        coldChainRequired: medicine.coldChainRequired,
        currentUsableStock,
        reservedStock,
        expiredStock,
        quarantinedStock,
        incomingStock,
        averageDailyConsumption,
        weightedDailyDemand,
        demandStdDev,
        forecast30DayDemand,
        daysOfCover,
        predictedStockoutDate,
        leadTimeDays,
        safetyStock,
        minimumStockLevel,
        reorderPoint,
        recommendedProcurementQty,
        leadTimeRisk,
        riskLevel,
        dataPointsCount,
        insufficientHistory,
        explanation,
        recommendedAction,
      });
    }
  }

  const riskRank: Record<RiskLevel, number> = {
    critical: 0,
    high: 1,
    moderate: 2,
    low: 3,
  };

  return predictions.sort((a, b) => {
    const rankDiff = riskRank[a.riskLevel] - riskRank[b.riskLevel];
    if (rankDiff !== 0) return rankDiff;
    return a.daysOfCover - b.daysOfCover;
  });
}

function buildForecastExplanation(params: {
  facilityName: string;
  medicineName: string;
  currentUsableStock: number;
  weightedDailyDemand: number;
  daysOfCover: number;
  leadTimeDays: number;
  safetyStock: number;
  reorderPoint: number;
  incomingStock: number;
  riskLevel: RiskLevel;
  insufficientHistory: boolean;
}): string {
  const {
    facilityName,
    medicineName,
    currentUsableStock,
    weightedDailyDemand,
    daysOfCover,
    leadTimeDays,
    safetyStock,
    reorderPoint,
    incomingStock,
    riskLevel,
    insufficientHistory,
  } = params;

  const demandText =
    weightedDailyDemand > 0
      ? `${weightedDailyDemand} units/day weighted demand (${daysOfCover} days of cover)`
      : '0 recorded daily demand';
  const historyNote = insufficientHistory
    ? ' Limited historical consumption (<7 days); conservative baseline safety stock applied.'
    : '';

  return `${facilityName} holds ${currentUsableStock} usable units of ${medicineName} (${incomingStock} incoming) against ${demandText}. Reorder point is ${reorderPoint} units (lead time ${leadTimeDays}d + safety stock ${safetyStock} units), classifying risk as ${riskLevel.toUpperCase()}.${historyNote}`;
}

function buildRecommendedAction(params: {
  riskLevel: RiskLevel;
  recommendedProcurementQty: number;
  leadTimeRisk: boolean;
  incomingStock: number;
  currentUsableStock: number;
  weightedDailyDemand: number;
}): string {
  const {
    riskLevel,
    recommendedProcurementQty,
    leadTimeRisk,
    incomingStock,
    currentUsableStock,
    weightedDailyDemand,
  } = params;

  if (riskLevel === 'critical') {
    if (leadTimeRisk) {
      return `Immediate inter-facility redistribution review required (stockout occurs before ${incomingStock > 0 ? 'incoming order' : 'new supplier'} arrival), plus emergency procurement of ${recommendedProcurementQty} units.`;
    }
    return `Initiate urgent replenishment of ${recommendedProcurementQty} units and evaluate surplus transfers from regional facilities.`;
  }

  if (riskLevel === 'high') {
    return `Trigger replenishment of ${recommendedProcurementQty} units before usable stock (${currentUsableStock}) breaches lead-time buffer.`;
  }

  if (riskLevel === 'moderate') {
    return recommendedProcurementQty > 0
      ? `Schedule planned procurement of ${recommendedProcurementQty} units within next ordering cycle.`
      : 'Monitor consumption velocity; stock covers projected 30-day cycle.';
  }

  return weightedDailyDemand === 0 && currentUsableStock > 0
    ? 'Zero recent consumption detected; monitor batch expiry dates for potential surplus redistribution.'
    : 'Inventory healthy; maintain routine FEFO dispensing.';
}
