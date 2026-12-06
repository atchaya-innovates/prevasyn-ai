import { getEnv } from '@/lib/env';
import type { SupplyChainAnalysisResult } from '@/lib/engine';
import { buildDeterministicInsight } from './deterministic-fallback';
import { GeminiProviderAdapter } from './gemini-provider';
import { aiAssistantResponseSchema, type AiAssistantResponse, type AiProviderAdapter } from './types';

export async function querySupplyChainAssistant(params: {
  question: string;
  analysis: SupplyChainAnalysisResult;
  adapter?: AiProviderAdapter;
}): Promise<AiAssistantResponse> {
  const env = getEnv();
  const { question, analysis } = params;

  const groundedContext = {
    referenceDate: analysis.referenceDate,
    kpis: analysis.kpis,
    topCriticalAndHighRisks: analysis.predictions
      .filter((p) => p.riskLevel === 'critical' || p.riskLevel === 'high')
      .slice(0, 12)
      .map((p) => ({
        facility: p.facilityName,
        medicine: p.medicineName,
        usableStock: p.currentUsableStock,
        incomingStock: p.incomingStock,
        weightedDailyDemand: p.weightedDailyDemand,
        daysOfCover: p.daysOfCover,
        leadTimeDays: p.leadTimeDays,
        safetyStock: p.safetyStock,
        reorderPoint: p.reorderPoint,
        riskLevel: p.riskLevel,
      })),
    topExpiryExposure: analysis.expiry.batches
      .filter((b) => b.bucket !== 'safe')
      .slice(0, 10)
      .map((b) => ({
        facility: b.facilityName,
        medicine: b.medicineName,
        batchNumber: b.batchNumber,
        quantityOnHand: b.quantityOnHand,
        daysUntilExpiry: b.daysUntilExpiry,
        atRiskValue: b.atRiskValue,
        eligibleForRedistribution: b.eligibleForRedistribution,
      })),
    topRedistributions: analysis.redistributions.slice(0, 8).map((r) => ({
      medicine: r.medicineName,
      from: r.sourceFacilityName,
      to: r.destinationFacilityName,
      qty: r.recommendedTransferQty,
      sourceAvailable: r.sourceAvailableStock,
      sourceReserve: r.sourceMinimumReserve,
      destShortage: r.destinationShortageUnits,
      coldChainVerified: r.coldChainCompatible,
      batchExpiryDays: r.daysUntilExpiry,
    })),
    topProcurements: analysis.procurements.slice(0, 8).map((pr) => ({
      facility: pr.facilityName,
      medicine: pr.medicineName,
      supplier: pr.supplierName,
      recommendedOrderQty: pr.recommendedOrderQty,
      estimatedCost: pr.estimatedCost,
      priority: pr.priority,
      expectedDeliveryDate: pr.expectedDeliveryDate,
    })),
  };

  const groundedFactsCount =
    groundedContext.topCriticalAndHighRisks.length +
    groundedContext.topExpiryExposure.length +
    groundedContext.topRedistributions.length +
    groundedContext.topProcurements.length;

  const adapter = params.adapter ?? new GeminiProviderAdapter();

  if (env.geminiConfigured || params.adapter) {
    const aiResult = await adapter.generateStructuredInsight({
      question,
      groundedContextJson: JSON.stringify(groundedContext),
    });

    if (aiResult) {
      const candidate = {
        ...aiResult,
        provider: 'gemini' as const,
        model: env.geminiModel,
        groundedFactsCount,
      };
      const verified = aiAssistantResponseSchema.safeParse(candidate);
      if (verified.success) {
        return verified.data;
      }
    }
  }

  return buildDeterministicInsight(question, analysis);
}
