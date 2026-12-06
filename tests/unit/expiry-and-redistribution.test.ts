import { describe, expect, it } from 'vitest';
import { runSupplyChainAnalysis } from '@/lib/engine/analyze';
import { buildSyntheticDataset, DEMO_IDS } from '@/lib/demo-data';

describe('Expiry Intelligence & Smart Redistribution Optimizer', () => {
  const referenceDate = '2026-12-07';

  it('ranks FEFO batches and strictly blocks expired/quarantined batches from redistribution', () => {
    const dataset = buildSyntheticDataset(referenceDate);
    const analysis = runSupplyChainAnalysis(dataset, { referenceDate });

    const expiredOxytocin = analysis.expiry.batches.find((b) => b.batchNumber === 'OXY-A-EXP');
    expect(expiredOxytocin).toBeDefined();
    expect(expiredOxytocin!.bucket).toBe('expired');
    expect(expiredOxytocin!.eligibleForUse).toBe(false);
    expect(expiredOxytocin!.eligibleForRedistribution).toBe(false);

    const quarantinedInsulin = analysis.expiry.batches.find((b) => b.batchNumber === 'INS-C-01');
    expect(quarantinedInsulin).toBeDefined();
    expect(quarantinedInsulin!.eligibleForUse).toBe(false);
    expect(quarantinedInsulin!.eligibleForRedistribution).toBe(false);

    // Ensure no recommendation uses an ineligible batch
    const recommendedBatchIds = new Set(analysis.redistributions.map((r) => r.sourceBatchId));
    expect(recommendedBatchIds.has(expiredOxytocin!.batchId)).toBe(false);
    expect(recommendedBatchIds.has(quarantinedInsulin!.batchId)).toBe(false);
  });

  it('never recommends cold-chain medicine transfers to ambient-only Facility C', () => {
    const dataset = buildSyntheticDataset(referenceDate);
    const analysis = runSupplyChainAnalysis(dataset, { referenceDate });

    const invalidColdChainTransfer = analysis.redistributions.find(
      (r) => r.coldChainRequired && r.destinationFacilityId === DEMO_IDS.facilities.C
    );
    expect(invalidColdChainTransfer).toBeUndefined();
  });

  it('preserves source minimum reserve and avoids double-counting surplus across destinations', () => {
    const dataset = buildSyntheticDataset(referenceDate);
    const analysis = runSupplyChainAnalysis(
      { ...dataset, redistributionOrders: [] },
      { referenceDate }
    );

    const medXTransfers = analysis.redistributions.filter(
      (r) => r.medicineId === DEMO_IDS.medicines.medX && r.sourceFacilityId === DEMO_IDS.facilities.B
    );
    expect(medXTransfers.length).toBeGreaterThan(0);

    const totalOutFromB = medXTransfers.reduce((sum, r) => sum + r.recommendedTransferQty, 0);
    const sourceAvail = medXTransfers[0].sourceAvailableStock;
    const sourceReserve = medXTransfers[0].sourceMinimumReserve;
    expect(sourceAvail - totalOutFromB).toBeGreaterThanOrEqual(sourceReserve);
  });
});
