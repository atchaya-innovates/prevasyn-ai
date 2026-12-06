import { describe, expect, it } from 'vitest';
import { computeForecastPredictions } from '@/lib/engine/forecasting';
import { buildSyntheticDataset, DEMO_IDS } from '@/lib/demo-data';
import type { Facility, Medicine } from '@/types/domain';

describe('Stockout Forecasting Engine', () => {
  const referenceDate = '2026-12-07';

  it('classifies Medicine X at Facility A as critical and Facility B as low risk', () => {
    const dataset = buildSyntheticDataset(referenceDate);
    const predictions = computeForecastPredictions({
      ...dataset,
      referenceDate,
    });

    const facAMedX = predictions.find(
      (p) => p.facilityId === DEMO_IDS.facilities.A && p.medicineId === DEMO_IDS.medicines.medX
    );
    const facBMedX = predictions.find(
      (p) => p.facilityId === DEMO_IDS.facilities.B && p.medicineId === DEMO_IDS.medicines.medX
    );

    expect(facAMedX).toBeDefined();
    expect(facAMedX!.currentUsableStock).toBe(5);
    expect(facAMedX!.riskLevel).toBe('critical');
    expect(facAMedX!.leadTimeRisk).toBe(true);
    expect(facAMedX!.daysOfCover).toBeLessThan(3);

    expect(facBMedX).toBeDefined();
    expect(facBMedX!.currentUsableStock).toBe(65);
    expect(facBMedX!.reservedStock).toBe(35);
    expect(facBMedX!.riskLevel).toBe('low');
  });

  it('excludes expired, quarantined, and reserved units from usable stock', () => {
    const fac: Facility = {
      id: '11111111-1111-4111-8111-111111111111',
      code: 'F1',
      name: 'Test Hospital',
      facilityType: 'hospital',
      region: 'Test',
      address: '1 Main',
      contactName: 'Tester',
      contactEmail: 't@test.org',
      contactPhone: '123',
      storageCapacityUnits: 1000,
      coldChainCapable: true,
      defaultLeadTimeDays: 5,
      criticality: 'high',
      latitude: null,
      longitude: null,
      isActive: true,
      createdAt: referenceDate,
    };
    const med: Medicine = {
      id: '22222222-2222-4222-8222-222222222222',
      sku: 'SKU-1',
      name: 'Test Med',
      genericName: 'Generic',
      category: 'Test',
      dosageForm: 'Vial',
      strength: '1g',
      unitOfMeasure: 'vials',
      unitCost: 10,
      criticality: 'critical',
      storageRequirement: 'ambient',
      coldChainRequired: false,
      defaultMinStock: 20,
      defaultSafetyStock: 10,
      supplierId: null,
      isArchived: false,
      createdAt: referenceDate,
    };

    const predictions = computeForecastPredictions({
      facilities: [fac],
      medicines: [med],
      batches: [
        {
          id: 'b1',
          facilityId: fac.id,
          medicineId: med.id,
          batchNumber: 'ACTIVE-RES',
          quantityOnHand: 30,
          quantityReserved: 12,
          unitCost: 10,
          receivedAt: '2026-10-01',
          expiryDate: '2027-06-01',
          status: 'active',
          storageZone: 'Vault',
          createdAt: referenceDate,
        },
        {
          id: 'b2',
          facilityId: fac.id,
          medicineId: med.id,
          batchNumber: 'EXP-1',
          quantityOnHand: 50,
          quantityReserved: 0,
          unitCost: 10,
          receivedAt: '2026-01-01',
          expiryDate: '2026-12-01', // expired before referenceDate
          status: 'active',
          storageZone: 'Vault',
          createdAt: referenceDate,
        },
        {
          id: 'b3',
          facilityId: fac.id,
          medicineId: med.id,
          batchNumber: 'QUAR-1',
          quantityOnHand: 40,
          quantityReserved: 0,
          unitCost: 10,
          receivedAt: '2026-10-01',
          expiryDate: '2027-06-01',
          status: 'quarantined',
          storageZone: 'Hold',
          createdAt: referenceDate,
        },
      ],
      consumptionLogs: [
        { id: 'c1', facilityId: fac.id, medicineId: med.id, logDate: '2026-12-05', quantityConsumed: 3 },
        { id: 'c2', facilityId: fac.id, medicineId: med.id, logDate: '2026-12-06', quantityConsumed: 3 },
      ],
      purchaseRequests: [],
      referenceDate,
    });

    expect(predictions).toHaveLength(1);
    expect(predictions[0].currentUsableStock).toBe(18);
    expect(predictions[0].reservedStock).toBe(12);
    expect(predictions[0].expiredStock).toBe(50);
    expect(predictions[0].quarantinedStock).toBe(40);
    expect(predictions[0].insufficientHistory).toBe(true);
  });

  it('handles zero stock and zero demand cleanly without NaN', () => {
    const dataset = buildSyntheticDataset(referenceDate);
    const fac = dataset.facilities[0];
    const med = dataset.medicines[0];

    const predictions = computeForecastPredictions({
      facilities: [fac],
      medicines: [med],
      batches: [
        {
          id: 'b-zero',
          facilityId: fac.id,
          medicineId: med.id,
          batchNumber: 'ZERO-1',
          quantityOnHand: 0,
          quantityReserved: 0,
          unitCost: 12.5,
          receivedAt: '2026-10-01',
          expiryDate: '2027-05-01',
          status: 'active',
          storageZone: 'Vault',
          createdAt: referenceDate,
        },
      ],
      consumptionLogs: [],
      purchaseRequests: [],
      referenceDate,
    });

    expect(predictions[0].currentUsableStock).toBe(0);
    expect(predictions[0].weightedDailyDemand).toBe(0);
    expect(predictions[0].daysOfCover).toBe(0);
    expect(predictions[0].riskLevel).toBe('critical');
    expect(Number.isNaN(predictions[0].daysOfCover)).toBe(false);
  });
});
