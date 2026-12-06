import type {
  ConsumptionLog,
  ExpiryBatchAnalysis,
  Facility,
  ForecastPrediction,
  ForecastRunSummary,
  InventoryBatch,
  Medicine,
  ProcurementRecommendation,
  PurchaseRequest,
  RedistributionOrder,
  RedistributionRecommendation,
  Supplier,
} from '@/types/domain';
import { computeExpiryAnalysis, type ExpirySummary } from './expiry';
import { computeForecastPredictions, formatIsoDate } from './forecasting';
import { computeProcurementRecommendations } from './procurement';
import { computeRedistributionRecommendations } from './redistribution';

export interface SupplyChainDataset {
  facilities: Facility[];
  suppliers: Supplier[];
  medicines: Medicine[];
  batches: InventoryBatch[];
  consumptionLogs: ConsumptionLog[];
  purchaseRequests: PurchaseRequest[];
  redistributionOrders: RedistributionOrder[];
}

export interface SupplyChainAnalysisResult {
  referenceDate: string;
  predictions: ForecastPrediction[];
  expiry: ExpirySummary;
  redistributions: RedistributionRecommendation[];
  procurements: ProcurementRecommendation[];
  kpis: {
    totalMedicinesTracked: number;
    totalFacilities: number;
    medicinesAtRisk: number;
    criticalShortageAlerts: number;
    medicinesExpiringSoon: number;
    estimatedExpiryExposure: number;
    redistributionOpportunities: number;
    pendingTransferApprovals: number;
    procurementRecommendationsCount: number;
  };
  runSummary: Omit<ForecastRunSummary, 'id' | 'triggeredBy'>;
}

export function runSupplyChainAnalysis(
  dataset: SupplyChainDataset,
  options?: {
    referenceDate?: string;
    datasetLabel?: string;
    facilityId?: string | null;
    medicineId?: string | null;
  }
): SupplyChainAnalysisResult {
  const referenceDate = options?.referenceDate ?? formatIsoDate(new Date());
  const datasetLabel = options?.datasetLabel ?? 'PREVASYN Synthetic Regional Healthcare Dataset';

  const predictionsAll = computeForecastPredictions({
    facilities: dataset.facilities,
    medicines: dataset.medicines,
    batches: dataset.batches,
    consumptionLogs: dataset.consumptionLogs,
    purchaseRequests: dataset.purchaseRequests,
    referenceDate,
  });

  const expiryAll = computeExpiryAnalysis({
    facilities: dataset.facilities,
    medicines: dataset.medicines,
    batches: dataset.batches,
    predictions: predictionsAll,
    referenceDate,
  });

  const redistributionsAll = computeRedistributionRecommendations({
    facilities: dataset.facilities,
    medicines: dataset.medicines,
    predictions: predictionsAll,
    expiryBatches: expiryAll.batches,
    existingOrders: dataset.redistributionOrders,
  });

  const procurementsAll = computeProcurementRecommendations({
    medicines: dataset.medicines,
    suppliers: dataset.suppliers,
    predictions: predictionsAll,
    redistributionRecommendations: redistributionsAll,
    existingRequests: dataset.purchaseRequests,
    referenceDate,
  });

  // Optional view filtering (keep full optimization integrity, then filter display views)
  const facilityId = options?.facilityId ?? null;
  const medicineId = options?.medicineId ?? null;

  const predictions = predictionsAll.filter(
    (p) =>
      (!facilityId || p.facilityId === facilityId) &&
      (!medicineId || p.medicineId === medicineId)
  );

  const filteredExpiryBatches: ExpiryBatchAnalysis[] = expiryAll.batches.filter(
    (b) =>
      (!facilityId || b.facilityId === facilityId) &&
      (!medicineId || b.medicineId === medicineId)
  );

  const expiry: ExpirySummary =
    !facilityId && !medicineId
      ? expiryAll
      : {
          batches: filteredExpiryBatches,
          expiredCount: filteredExpiryBatches.filter((b) => b.bucket === 'expired').length,
          within30Count: filteredExpiryBatches.filter((b) => b.bucket === 'within_30').length,
          within60Count: filteredExpiryBatches.filter((b) => b.bucket === 'within_60').length,
          within90Count: filteredExpiryBatches.filter((b) => b.bucket === 'within_90').length,
          expiredValue: Number(
            filteredExpiryBatches
              .filter((b) => b.bucket === 'expired')
              .reduce((s, b) => s + b.atRiskValue, 0)
              .toFixed(2)
          ),
          within30Value: Number(
            filteredExpiryBatches
              .filter((b) => b.bucket === 'within_30')
              .reduce((s, b) => s + b.atRiskValue, 0)
              .toFixed(2)
          ),
          within60Value: Number(
            filteredExpiryBatches
              .filter((b) => b.bucket === 'within_60')
              .reduce((s, b) => s + b.atRiskValue, 0)
              .toFixed(2)
          ),
          within90Value: Number(
            filteredExpiryBatches
              .filter((b) => b.bucket === 'within_90')
              .reduce((s, b) => s + b.atRiskValue, 0)
              .toFixed(2)
          ),
          totalAtRiskValue: Number(
            filteredExpiryBatches
              .filter((b) => b.bucket !== 'safe')
              .reduce((s, b) => s + b.atRiskValue, 0)
              .toFixed(2)
          ),
        };

  const redistributions = redistributionsAll.filter(
    (r) =>
      (!facilityId || r.sourceFacilityId === facilityId || r.destinationFacilityId === facilityId) &&
      (!medicineId || r.medicineId === medicineId)
  );

  const procurements = procurementsAll.filter(
    (p) =>
      (!facilityId || p.facilityId === facilityId) &&
      (!medicineId || p.medicineId === medicineId)
  );

  const activeMedicinesCount = dataset.medicines.filter((m) => !m.isArchived).length;
  const activeFacilitiesCount = dataset.facilities.filter((f) => f.isActive).length;
  const criticalCount = predictions.filter((p) => p.riskLevel === 'critical').length;
  const highCount = predictions.filter((p) => p.riskLevel === 'high').length;
  const moderateCount = predictions.filter((p) => p.riskLevel === 'moderate').length;
  const lowCount = predictions.filter((p) => p.riskLevel === 'low').length;

  const expiringSoonBatches = expiry.batches.filter(
    (b) => b.bucket === 'within_30' || b.bucket === 'within_60' || b.bucket === 'within_90'
  );
  const medicinesExpiringSoon = new Set(expiringSoonBatches.map((b) => b.medicineId)).size;

  const pendingTransferApprovals = dataset.redistributionOrders.filter(
    (o) =>
      (o.status === 'pending_approval' || o.status === 'recommended') &&
      (!facilityId || o.sourceFacilityId === facilityId || o.destinationFacilityId === facilityId) &&
      (!medicineId || o.medicineId === medicineId)
  ).length;

  const findingsSummary: ForecastRunSummary['findingsSummary'] = [];
  for (const crit of predictions.filter((p) => p.riskLevel === 'critical').slice(0, 4)) {
    findingsSummary.push({
      severity: 'critical',
      title: `Critical Shortage: ${crit.medicineName} at ${crit.facilityName}`,
      detail: crit.explanation,
    });
  }
  if (redistributions.length > 0) {
    const topTransfer = redistributions[0];
    findingsSummary.push({
      severity: 'high',
      title: `Top Redistribution Opportunity: ${topTransfer.recommendedTransferQty} units ${topTransfer.medicineName}`,
      detail: topTransfer.explanation,
    });
  }
  if (expiry.within30Count > 0) {
    findingsSummary.push({
      severity: 'high',
      title: `${expiry.within30Count} Batch(es) Expiring Within 30 Days ($${expiry.within30Value.toLocaleString()})`,
      detail: 'Prioritize FEFO dispensing and eligible surplus transfers to prevent wastage.',
    });
  }

  return {
    referenceDate,
    predictions,
    expiry,
    redistributions,
    procurements,
    kpis: {
      totalMedicinesTracked: activeMedicinesCount,
      totalFacilities: activeFacilitiesCount,
      medicinesAtRisk: criticalCount + highCount,
      criticalShortageAlerts: criticalCount,
      medicinesExpiringSoon,
      estimatedExpiryExposure: expiry.totalAtRiskValue,
      redistributionOpportunities: redistributions.length,
      pendingTransferApprovals,
      procurementRecommendationsCount: procurements.length,
    },
    runSummary: {
      runTimestamp: new Date().toISOString(),
      datasetLabel,
      recordsAnalyzed:
        predictions.length + expiry.batches.length + dataset.consumptionLogs.length,
      criticalCount,
      highCount,
      moderateCount,
      lowCount,
      expiryExposureValue: expiry.totalAtRiskValue,
      redistributionOpportunities: redistributions.length,
      procurementRecommendations: procurements.length,
      findingsSummary,
    },
  };
}
