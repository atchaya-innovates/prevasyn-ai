import type {
  CriticalityLevel,
  ForecastPrediction,
  Medicine,
  ProcurementRecommendation,
  PurchaseRequest,
  RedistributionRecommendation,
  Supplier,
} from '@/types/domain';
import { addDaysIso, formatIsoDate } from './forecasting';

export interface ProcurementInput {
  medicines: Medicine[];
  suppliers: Supplier[];
  predictions: ForecastPrediction[];
  redistributionRecommendations: RedistributionRecommendation[];
  existingRequests: PurchaseRequest[];
  referenceDate?: string;
}

/**
 * Deterministic Procurement Planner.
 *
 * Accounts for inbound redistribution recommendations and active purchase requests
 * to avoid duplicate orders while ensuring reorder points and safety stock are protected.
 */
export function computeProcurementRecommendations(
  input: ProcurementInput
): ProcurementRecommendation[] {
  const referenceDate = input.referenceDate ?? formatIsoDate(new Date());
  const medicineMap = new Map(input.medicines.map((m) => [m.id, m]));
  const supplierMap = new Map(input.suppliers.map((s) => [s.id, s]));

  // Offset shortage by inbound recommended transfers
  const inboundTransferMap = new Map<string, number>();
  for (const rec of input.redistributionRecommendations) {
    const key = `${rec.destinationFacilityId}:${rec.medicineId}`;
    inboundTransferMap.set(key, (inboundTransferMap.get(key) ?? 0) + rec.recommendedTransferQty);
  }

  // Prevent duplicate recommendations if an open purchase request already exists
  const activeRequestKeys = new Set(
    input.existingRequests
      .filter((pr) => pr.status === 'pending_approval' || pr.status === 'approved' || pr.status === 'ordered')
      .map((pr) => `${pr.facilityId}:${pr.medicineId}`)
  );

  const recommendations: ProcurementRecommendation[] = [];

  for (const prediction of input.predictions) {
    const key = `${prediction.facilityId}:${prediction.medicineId}`;
    if (activeRequestKeys.has(key)) continue;

    if (prediction.riskLevel === 'low' && prediction.recommendedProcurementQty <= 0) {
      continue;
    }

    const medicine = medicineMap.get(prediction.medicineId);
    if (!medicine) continue;

    const inboundTransfer = inboundTransferMap.get(key) ?? 0;
    const netOrderQty = Math.max(0, prediction.recommendedProcurementQty - inboundTransfer);

    if (netOrderQty <= 0) continue;

    const supplier = medicine.supplierId ? supplierMap.get(medicine.supplierId) ?? null : null;
    const effectiveLeadTime = supplier
      ? Math.max(prediction.leadTimeDays, supplier.avgLeadTimeDays)
      : prediction.leadTimeDays;

    const orderOffsetDays =
      prediction.riskLevel === 'critical'
        ? 0
        : prediction.riskLevel === 'high'
          ? 1
          : Math.max(2, Math.floor(Math.max(0, prediction.daysOfCover - effectiveLeadTime)));

    const recommendedOrderDate = addDaysIso(referenceDate, orderOffsetDays);
    const expectedDeliveryDate = addDaysIso(recommendedOrderDate, effectiveLeadTime);
    const estimatedCost = Number((netOrderQty * medicine.unitCost).toFixed(2));

    let priority: CriticalityLevel = prediction.riskLevel;
    if (prediction.riskLevel === 'critical' || (medicine.criticality === 'critical' && prediction.riskLevel === 'high')) {
      priority = 'critical';
    }

    const transferNote =
      inboundTransfer > 0
        ? ` Reduced by ${inboundTransfer} units covered by eligible inter-facility redistribution.`
        : '';

    const reasoning =
      `${prediction.facilityName} has ${prediction.currentUsableStock} usable units (${prediction.daysOfCover}d cover) and ${prediction.incomingStock} incoming. ` +
      `Projected demand is ${prediction.weightedDailyDemand} units/day with reorder point ${prediction.reorderPoint} units.${transferNote} ` +
      `Ordering ${netOrderQty} units restores 30-day cycle + ${effectiveLeadTime}d lead-time safety buffer.`;

    recommendations.push({
      recommendationKey: key,
      facilityId: prediction.facilityId,
      facilityName: prediction.facilityName,
      medicineId: medicine.id,
      medicineName: medicine.name,
      medicineSku: medicine.sku,
      supplierId: supplier?.id ?? null,
      supplierName: supplier?.name ?? 'Preferred Regional Distributor',
      currentUsableStock: prediction.currentUsableStock,
      incomingStock: prediction.incomingStock,
      forecastDailyDemand: prediction.weightedDailyDemand,
      daysOfCover: prediction.daysOfCover,
      leadTimeDays: effectiveLeadTime,
      safetyStock: prediction.safetyStock,
      reorderPoint: prediction.reorderPoint,
      recommendedOrderQty: netOrderQty,
      estimatedCost,
      priority,
      recommendedOrderDate,
      expectedDeliveryDate,
      reasoning,
    });
  }

  const priorityRank: Record<CriticalityLevel, number> = {
    critical: 0,
    high: 1,
    moderate: 2,
    low: 3,
  };

  return recommendations.sort((a, b) => {
    const rankDiff = priorityRank[a.priority] - priorityRank[b.priority];
    if (rankDiff !== 0) return rankDiff;
    return a.daysOfCover - b.daysOfCover;
  });
}
