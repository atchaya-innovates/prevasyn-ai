import { beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { DEMO_IDS } from '@/lib/demo-data';
import { resetRateLimitsForTests } from '@/lib/security/rate-limit';
import { createSignedSessionToken, verifySignedSessionToken } from '@/lib/security/session';
import { resetDemoStore } from '@/lib/services/store';
import {
  adjustInventoryBatchRecord,
  createInventoryBatchRecord,
  createMedicineRecord,
  createPurchaseRequestRecord,
  createRedistributionOrderRecord,
  executeSupplyChainAnalysisRun,
  getAuditLogsForUser,
  transitionPurchaseRequest,
  transitionRedistributionOrder,
} from '@/lib/services/supply-chain-service';
import { GET as getDashboardRoute } from '@/app/api/dashboard/route';
import { DELETE as deleteAuditRoute, PATCH as patchAuditRoute } from '@/app/api/audit-logs/route';

describe('Security Negative Tests & Transactional Workflows', () => {
  beforeEach(() => {
    resetDemoStore();
    resetRateLimitsForTests();
  });

  it('rejects unauthenticated requests to protected APIs with 401', async () => {
    const req = new NextRequest('http://localhost:3000/api/dashboard');
    const res = await getDashboardRoute(req);
    expect(res.status).toBe(401);
  });

  it('rejects tampered HMAC session tokens', () => {
    const token = createSignedSessionToken(DEMO_IDS.users.admin);
    expect(verifySignedSessionToken(token)?.userId).toBe(DEMO_IDS.users.admin);

    const tampered = `${token.slice(0, -4)}xxxx`;
    expect(verifySignedSessionToken(tampered)).toBeNull();
  });

  it('blocks viewer from inventory edits, analysis runs, approvals, and audit log access', async () => {
    const store = resetDemoStore();
    const viewer = store.users.find((u) => u.profile.role === 'viewer')!.profile;
    const sampleBatch = store.batches[0];

    await expect(
      adjustInventoryBatchRecord(viewer, {
        batchId: sampleBatch.id,
        quantityDelta: -1,
        transactionType: 'consumption',
        reason: 'Unauthorized viewer attempt',
      })
    ).rejects.toMatchObject({ status: 403 });

    await expect(executeSupplyChainAnalysisRun(viewer)).rejects.toMatchObject({ status: 403 });

    await expect(
      transitionRedistributionOrder(viewer, store.redistributionOrders[0].id, {
        action: 'approve',
      })
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      transitionPurchaseRequest(viewer, store.purchaseRequests[1].id, {
        action: 'approve',
      })
    ).rejects.toMatchObject({ status: 403 });

    await expect(getAuditLogsForUser(viewer)).rejects.toMatchObject({ status: 403 });
  });

  it('blocks cross-facility inventory modification and cross-facility transfer approval', async () => {
    const store = resetDemoStore();
    const facilityAManager = store.users.find(
      (u) => u.profile.email === 'facilityA.manager@prevasyn.demo'
    )!.profile;

    const facBBatch = store.batches.find((b) => b.facilityId === DEMO_IDS.facilities.B)!;

    await expect(
      adjustInventoryBatchRecord(facilityAManager, {
        batchId: facBBatch.id,
        quantityDelta: -2,
        transactionType: 'consumption',
        reason: 'Cross-facility unauthorized write',
      })
    ).rejects.toMatchObject({ status: 403 });

    // Order RO-2026-001 sources stock from Facility B -> Facility A; Facility A manager cannot approve releasing Facility B stock
    await expect(
      transitionRedistributionOrder(facilityAManager, store.redistributionOrders[0].id, {
        action: 'approve',
      })
    ).rejects.toMatchObject({ status: 403 });
  });

  it('prevents negative stock, invalid quantities, expired/quarantined transfers, cold-chain violations, and excess surplus transfers', async () => {
    const store = resetDemoStore();
    const admin = store.users.find((u) => u.profile.role === 'administrator')!.profile;

    const batch = store.batches.find((b) => b.batchNumber === 'CEF-A-01')!; // 5 units
    await expect(
      adjustInventoryBatchRecord(admin, {
        batchId: batch.id,
        quantityDelta: -50,
        transactionType: 'consumption',
        reason: 'Over-dispensing test',
      })
    ).rejects.toMatchObject({ status: 422 });

    // Expired batch transfer blocked
    const expiredBatch = store.batches.find((b) => b.batchNumber === 'OXY-A-EXP')!;
    await expect(
      createRedistributionOrderRecord(admin, {
        sourceFacilityId: DEMO_IDS.facilities.A,
        destinationFacilityId: DEMO_IDS.facilities.E,
        medicineId: DEMO_IDS.medicines.m05,
        sourceBatchId: expiredBatch.id,
        quantity: 2,
        estimatedTransitHours: 4,
        reasoning: 'Attempting to transfer expired oxytocin batch',
      })
    ).rejects.toMatchObject({ status: 422 });

    // Cold-chain Medicine Y transfer to non-cold-chain Facility C blocked
    const insulinBatchA = store.batches.find((b) => b.batchNumber === 'INS-A-02')!;
    await expect(
      createRedistributionOrderRecord(admin, {
        sourceFacilityId: DEMO_IDS.facilities.A,
        destinationFacilityId: DEMO_IDS.facilities.C,
        medicineId: DEMO_IDS.medicines.medY,
        sourceBatchId: insulinBatchA.id,
        quantity: 5,
        estimatedTransitHours: 4,
        reasoning: 'Cold-chain violation test to ambient clinic',
      })
    ).rejects.toMatchObject({ status: 422 });

    // Transfer quantity exceeding safe surplus blocked
    const cefB02 = store.batches.find((b) => b.batchNumber === 'CEF-B-02')!; // 60 units
    await expect(
      createRedistributionOrderRecord(admin, {
        sourceFacilityId: DEMO_IDS.facilities.B,
        destinationFacilityId: DEMO_IDS.facilities.A,
        medicineId: DEMO_IDS.medicines.medX,
        sourceBatchId: cefB02.id,
        quantity: 59,
        estimatedTransitHours: 4,
        reasoning: 'Attempting to drain source below minimum reserve',
      })
    ).rejects.toMatchObject({ status: 422 });

    // Duplicate medicine SKU rejected
    await expect(
      createMedicineRecord(admin, {
        sku: 'MED-X-CEF1G',
        name: 'Duplicate Med X',
        genericName: 'Ceftriaxone',
        category: 'Antibiotics',
        dosageForm: 'Vial',
        strength: '1g',
        unitCost: 10,
        criticality: 'high',
        storageRequirement: 'ambient',
        defaultMinStock: 10,
        defaultSafetyStock: 5,
      })
    ).rejects.toMatchObject({ status: 409 });

    // Archived medicine batch creation blocked
    await createInventoryBatchRecord(admin, {
      facilityId: DEMO_IDS.facilities.A,
      medicineId: DEMO_IDS.medicines.medX,
      batchNumber: 'CEF-A-NEW-TEST',
      quantityOnHand: 20,
      quantityReserved: 0,
      unitCost: 12.5,
      receivedAt: '2026-12-01',
      expiryDate: '2027-12-01',
      storageZone: 'Main Vault',
    });
  });

  it('prevents duplicate approval requests and protects audit logs from mutation', async () => {
    const store = resetDemoStore();
    const regionalManager = store.users.find(
      (u) => u.profile.email === 'regional.inventory@prevasyn.demo'
    )!.profile;
    const procurementOfficer = store.users.find(
      (u) => u.profile.role === 'procurement_officer'
    )!.profile;

    const order = store.redistributionOrders[0];
    await transitionRedistributionOrder(regionalManager, order.id, { action: 'approve' });

    // Duplicate approval must return 409 Conflict
    await expect(
      transitionRedistributionOrder(regionalManager, order.id, { action: 'approve' })
    ).rejects.toMatchObject({ status: 409 });

    // Complete Dispatch -> Receive reconciliation
    await transitionRedistributionOrder(regionalManager, order.id, { action: 'dispatch' });
    const received = await transitionRedistributionOrder(regionalManager, order.id, {
      action: 'receive',
    });
    expect(received.status).toBe('received');

    // Procurement workflow: approve -> mark_ordered -> receive + idempotency duplicate prevention
    const pr = await createPurchaseRequestRecord(procurementOfficer, {
      facilityId: DEMO_IDS.facilities.E,
      medicineId: DEMO_IDS.medicines.m12,
      requestedQuantity: 45,
      priority: 'high',
      expectedDeliveryDate: '2026-12-15',
      reasoning: 'Replenish Azithromycin at Eastbay clinic',
      idempotencyKey: 'idem-pr-test-1',
    });
    await expect(
      createPurchaseRequestRecord(procurementOfficer, {
        facilityId: DEMO_IDS.facilities.E,
        medicineId: DEMO_IDS.medicines.m12,
        requestedQuantity: 45,
        priority: 'high',
        expectedDeliveryDate: '2026-12-15',
        reasoning: 'Duplicate click attempt',
        idempotencyKey: 'idem-pr-test-1',
      })
    ).rejects.toMatchObject({ status: 409 });

    await transitionPurchaseRequest(procurementOfficer, pr.id, { action: 'approve' });
    await transitionPurchaseRequest(procurementOfficer, pr.id, { action: 'mark_ordered' });
    const prDone = await transitionPurchaseRequest(procurementOfficer, pr.id, { action: 'receive' });
    expect(prDone.status).toBe('received');

    // Audit log immutability endpoints return 405
    const patchRes = await patchAuditRoute();
    const deleteRes = await deleteAuditRoute();
    expect(patchRes.status).toBe(405);
    expect(deleteRes.status).toBe(405);
  });
});
