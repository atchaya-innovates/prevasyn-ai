import type { SupplyChainAnalysisResult } from '@/lib/engine';
import type { AiAssistantResponse } from './types';

export function buildDeterministicInsight(
  question: string,
  analysis: SupplyChainAnalysisResult
): AiAssistantResponse {
  const q = question.toLowerCase();
  const criticalPredictions = analysis.predictions.filter((p) => p.riskLevel === 'critical');
  const highPredictions = analysis.predictions.filter((p) => p.riskLevel === 'high');
  const expiringSoon = analysis.expiry.batches.filter(
    (b) => b.bucket === 'within_30' || b.bucket === 'within_60' || b.bucket === 'expired'
  );

  // Match intent deterministically from authorized engine results
  if (q.includes('expir') || q.includes('wastage') || q.includes('waste') || q.includes('fefo')) {
    const topBatches = expiringSoon.slice(0, 4);
    const supportingData =
      topBatches.length > 0
        ? topBatches.map(
            (b) =>
              `${b.medicineName} (${b.batchNumber}) at ${b.facilityName}: ${b.quantityOnHand} units, ${b.daysUntilExpiry <= 0 ? 'EXPIRED' : `expires in ${b.daysUntilExpiry}d`} ($${b.atRiskValue.toFixed(2)} at risk).`
          )
        : ['No batches currently flagged within 60 days of expiry in your authorized scope.'];

    return {
      recommendation:
        topBatches.length > 0
          ? `Prioritize FEFO dispensing on ${topBatches.length} high-risk batch(es) and initiate human-reviewed surplus transfers for eligible near-expiry stock (${analysis.redistributions.length} transfer pairs available).`
          : 'Continue standard FEFO queue monitoring; no urgent expiry interventions required.',
      supportingData,
      explanation: `Deterministic FEFO analysis evaluated ${analysis.expiry.batches.length} batches. Total estimated expiry exposure across expired and 90-day buckets is $${analysis.expiry.totalAtRiskValue.toLocaleString()}. Expired or quarantined lots are strictly blocked from clinical use and transfers.`,
      uncertainty:
        'Projected unconsumed waste assumes historical weighted daily demand remains steady over the remaining shelf life.',
      requiredHumanReview:
        'Pharmacy Manager must verify physical lot condition, quarantine expired lots, and approve any inter-facility transfer orders.',
      provider: 'deterministic_fallback',
      model: 'prevasyn-deterministic-engine-v1',
      groundedFactsCount: topBatches.length,
    };
  }

  if (q.includes('surplus') || q.includes('redistribut') || q.includes('transfer')) {
    const topTransfers = analysis.redistributions.slice(0, 4);
    const supportingData =
      topTransfers.length > 0
        ? topTransfers.map(
            (r) =>
              `Transfer ${r.recommendedTransferQty} units of ${r.medicineName} (${r.sourceBatchNumber}, exp ${r.daysUntilExpiry}d) from ${r.sourceFacilityName} (surplus ${r.safeTransferableSurplus}) to ${r.destinationFacilityName} (shortage ${r.destinationShortageUnits}, cold-chain ${r.coldChainCompatible ? 'verified' : 'blocked'}).`
          )
        : ['No eligible surplus-to-deficit redistribution pairs currently satisfy all safety constraints.'];

    return {
      recommendation:
        topTransfers.length > 0
          ? `Review and approve ${topTransfers.length} constraint-verified redistribution recommendation(s) led by ${topTransfers[0].medicineName} (${topTransfers[0].recommendedTransferQty} units to ${topTransfers[0].destinationFacilityName}).`
          : 'No eligible redistribution transfers available; rely on procurement replenishment.',
      supportingData,
      explanation:
        'Every redistribution recommendation strictly preserves source minimum reserves, verifies remaining shelf life exceeds transit + 7 days, blocks expired/quarantined lots, and enforces cold-chain compatibility.',
      uncertainty:
        'Transit durations are deterministic regional estimates (4h intra-region, 10h inter-region) and should be confirmed with logistics dispatch.',
      requiredHumanReview:
        'Authorized Source Inventory Manager or Administrator must review and approve each redistribution order before dispatch.',
      provider: 'deterministic_fallback',
      model: 'prevasyn-deterministic-engine-v1',
      groundedFactsCount: topTransfers.length,
    };
  }

  if (q.includes('procure') || q.includes('order') || q.includes('purchase') || q.includes('supplier')) {
    const topProc = analysis.procurements.slice(0, 4);
    const supportingData =
      topProc.length > 0
        ? topProc.map(
            (p) =>
              `${p.medicineName} at ${p.facilityName}: usable ${p.currentUsableStock} units (${p.daysOfCover}d cover), recommend ordering ${p.recommendedOrderQty} units via ${p.supplierName} (est. $${p.estimatedCost.toFixed(2)}, delivery ${p.expectedDeliveryDate}).`
          )
        : ['No unfulfilled procurement recommendations exist outside active open purchase requests.'];

    return {
      recommendation:
        topProc.length > 0
          ? `Prioritize ${topProc[0].priority.toUpperCase()} purchase request for ${topProc[0].recommendedOrderQty} units of ${topProc[0].medicineName} at ${topProc[0].facilityName}.`
          : 'All immediate shortages are covered by active orders or eligible transfers.',
      supportingData,
      explanation:
        'Procurement recommendations deduct eligible inbound redistributions and exclude facility-medicine pairs that already have open pending/approved/ordered purchase requests.',
      uncertainty:
        'Expected delivery dates rely on configured facility and supplier lead times; supplier disruptions could extend lead times.',
      requiredHumanReview:
        'Procurement Officer or Administrator must review pricing, vendor terms, and formally approve purchase requests before supplier issuance.',
      provider: 'deterministic_fallback',
      model: 'prevasyn-deterministic-engine-v1',
      groundedFactsCount: topProc.length,
    };
  }

  // Default: Stockout & facility risk intelligence
  const topRisks = [...criticalPredictions, ...highPredictions].slice(0, 5);
  const supportingData =
    topRisks.length > 0
      ? topRisks.map(
          (p) =>
            `${p.medicineName} at ${p.facilityName} [${p.riskLevel.toUpperCase()}]: ${p.currentUsableStock} usable units, ${p.weightedDailyDemand}/day demand, ${p.daysOfCover}d cover (lead time ${p.leadTimeDays}d, ROP ${p.reorderPoint}).`
        )
      : ['No critical or high stockout risks detected in the current scope.'];

  return {
    recommendation:
      criticalPredictions.length > 0
        ? `Immediate intervention required for ${criticalPredictions.length} critical stockout alert(s), starting with ${criticalPredictions[0].medicineName} at ${criticalPredictions[0].facilityName} (${criticalPredictions[0].daysOfCover} days of cover).`
        : 'Maintain routine replenishment schedule; zero critical stockout alerts.',
    supportingData,
    explanation: `Analysis of ${analysis.predictions.length} facility-medicine pairs identified ${criticalPredictions.length} critical and ${highPredictions.length} high-risk items, ${analysis.redistributions.length} eligible redistribution opportunities, and ${analysis.procurements.length} procurement actions.`,
    uncertainty:
      'Forecasts use 90-day weighted moving averages on synthetic demonstration data; sudden epidemiological surges require clinical judgment.',
    requiredHumanReview:
      'Hospital Pharmacist and Inventory Manager must validate clinical urgency before approving emergency transfers or supplier orders.',
    provider: 'deterministic_fallback',
    model: 'prevasyn-deterministic-engine-v1',
    groundedFactsCount: topRisks.length,
  };
}
