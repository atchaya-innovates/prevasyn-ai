import crypto from 'crypto';
import {
  computeExpiryAnalysis,
  computeForecastPredictions,
  diffDaysIso,
  formatIsoDate,
  runSupplyChainAnalysis,
  type SupplyChainAnalysisResult,
} from '@/lib/engine';
import { AppError } from '@/lib/errors';
import {
  assertAuthorized,
  canApproveProcurement,
  canApproveRedistribution,
  canCreateProcurement,
  canCreateRedistribution,
  canManageCatalog,
  canManageFacilities,
  canManageUsers,
  canModifyInventory,
  canRunAnalysis,
  canViewAuditLogs,
  hasFacilityAccess,
} from '@/lib/security/rbac';
import { getEnv } from '@/lib/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  batchAdjustmentSchema,
  batchCreateSchema,
  facilitySchema,
  medicineCreateSchema,
  medicineUpdateSchema,
  procurementActionSchema,
  procurementCreateSchema,
  redistributionActionSchema,
  redistributionCreateSchema,
  userRoleUpdateSchema,
} from '@/lib/validation/schemas';
import type {
  AppNotification,
  AuditLogEntry,
  Facility,
  ForecastRunSummary,
  InventoryBatch,
  InventoryTransaction,
  Medicine,
  PurchaseRequest,
  RedistributionOrder,
  UserProfile,
} from '@/types/domain';
import { getDemoStore } from './store';

function appendAuditLog(params: {
  user: UserProfile;
  action: string;
  entityType: string;
  entityId: string;
  facilityId?: string | null;
  previousState?: Record<string, unknown> | null;
  newState?: Record<string, unknown> | null;
  metadata?: Record<string, unknown>;
}): AuditLogEntry {
  const store = getDemoStore();
  const entry: AuditLogEntry = {
    id: crypto.randomUUID(),
    userId: params.user.id,
    userEmail: params.user.email,
    userRole: params.user.role,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    facilityId: params.facilityId ?? null,
    previousState: params.previousState ?? null,
    newState: params.newState ?? null,
    metadata: params.metadata ?? {},
    createdAt: new Date().toISOString(),
  };
  store.auditLogs.unshift(entry);
  return entry;
}

function appendNotification(params: {
  facilityId: string | null;
  targetRole?: UserProfile['role'] | null;
  severity: AppNotification['severity'];
  category: AppNotification['category'];
  title: string;
  message: string;
  actionUrl?: string;
}): AppNotification {
  const store = getDemoStore();
  const notification: AppNotification = {
    id: crypto.randomUUID(),
    facilityId: params.facilityId,
    targetRole: params.targetRole ?? null,
    severity: params.severity,
    category: params.category,
    title: params.title,
    message: params.message,
    actionUrl: params.actionUrl ?? null,
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  store.notifications.unshift(notification);
  return notification;
}

export async function getDatasetSnapshot(user: UserProfile) {
  const env = getEnv();
  if (env.appMode === 'supabase') {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const [facRes, supRes, medRes, batchRes, logRes, prRes, roRes, txRes] = await Promise.all([
        supabase.from('facilities').select('*').order('name'),
        supabase.from('suppliers').select('*').order('name'),
        supabase.from('medicines').select('*').order('name'),
        supabase.from('inventory_batches').select('*').order('expiry_date'),
        supabase.from('consumption_logs').select('*').order('log_date', { ascending: false }).limit(5000),
        supabase.from('purchase_requests').select('*').order('created_at', { ascending: false }),
        supabase.from('redistribution_orders').select('*').order('created_at', { ascending: false }),
        supabase.from('inventory_transactions').select('*').order('created_at', { ascending: false }).limit(200),
      ]);

      if (!facRes.error && !medRes.error && facRes.data && medRes.data) {
        return {
          referenceDate: formatIsoDate(new Date()),
          facilities: (facRes.data ?? []).map((f) => ({
            id: f.id,
            code: f.code,
            name: f.name,
            facilityType: f.facility_type,
            region: f.region,
            address: f.address,
            contactName: f.contact_name,
            contactEmail: f.contact_email,
            contactPhone: f.contact_phone,
            storageCapacityUnits: f.storage_capacity_units,
            coldChainCapable: f.cold_chain_capable,
            defaultLeadTimeDays: f.default_lead_time_days,
            criticality: f.criticality,
            latitude: f.latitude,
            longitude: f.longitude,
            isActive: f.is_active,
            createdAt: f.created_at,
          })) as Facility[],
          suppliers: (supRes.data ?? []).map((s) => ({
            id: s.id,
            code: s.code,
            name: s.name,
            contactEmail: s.contact_email,
            contactPhone: s.contact_phone,
            avgLeadTimeDays: s.avg_lead_time_days,
            reliabilityScore: Number(s.reliability_score),
            coldChainCertified: s.cold_chain_certified,
            isActive: s.is_active,
          })),
          medicines: (medRes.data ?? []).map((m) => ({
            id: m.id,
            sku: m.sku,
            name: m.name,
            genericName: m.generic_name,
            category: m.category,
            dosageForm: m.dosage_form,
            strength: m.strength,
            unitOfMeasure: m.unit_of_measure,
            unitCost: Number(m.unit_cost),
            criticality: m.criticality,
            storageRequirement: m.storage_requirement,
            coldChainRequired: m.cold_chain_required,
            defaultMinStock: m.default_min_stock,
            defaultSafetyStock: m.default_safety_stock,
            supplierId: m.supplier_id,
            isArchived: m.is_archived,
            createdAt: m.created_at,
          })) as Medicine[],
          batches: (batchRes.data ?? []).map((b) => ({
            id: b.id,
            facilityId: b.facility_id,
            medicineId: b.medicine_id,
            batchNumber: b.batch_number,
            quantityOnHand: b.quantity_on_hand,
            quantityReserved: b.quantity_reserved,
            unitCost: Number(b.unit_cost),
            receivedAt: b.received_at,
            expiryDate: b.expiry_date,
            status: b.status,
            storageZone: b.storage_zone,
            createdAt: b.created_at,
          })) as InventoryBatch[],
          consumptionLogs: (logRes.data ?? []).map((l) => ({
            id: l.id,
            facilityId: l.facility_id,
            medicineId: l.medicine_id,
            logDate: l.log_date,
            quantityConsumed: l.quantity_consumed,
            notes: l.notes ?? undefined,
          })),
          purchaseRequests: (prRes.data ?? []).map((pr) => ({
            id: pr.id,
            requestNumber: pr.request_number,
            facilityId: pr.facility_id,
            medicineId: pr.medicine_id,
            supplierId: pr.supplier_id,
            requestedQuantity: pr.requested_quantity,
            estimatedCost: Number(pr.estimated_cost),
            priority: pr.priority,
            status: pr.status,
            recommendedOrderDate: pr.recommended_order_date,
            expectedDeliveryDate: pr.expected_delivery_date,
            reasoning: pr.reasoning,
            idempotencyKey: pr.idempotency_key,
            createdBy: pr.created_by,
            approvedBy: pr.approved_by,
            approvedAt: pr.approved_at,
            receivedAt: pr.received_at,
            createdAt: pr.created_at,
          })) as PurchaseRequest[],
          redistributionOrders: [], // Joined with items in full deployment
          transactions: (txRes.data ?? []) as unknown as InventoryTransaction[],
          redistributionRaw: roRes.data ?? [],
        };
      }
    }
  }

  const store = getDemoStore();
  // Scope batches/orders to user's permitted facilities if facility-restricted
  const accessibleFacilities = store.facilities.filter((f) => hasFacilityAccess(user, f.id));
  const accessibleFacilityIds = new Set(accessibleFacilities.map((f) => f.id));

  return {
    referenceDate: store.referenceDate,
    facilities: store.facilities,
    suppliers: store.suppliers,
    medicines: store.medicines,
    batches: store.batches.filter((b) => accessibleFacilityIds.has(b.facilityId)),
    consumptionLogs: store.consumptionLogs.filter((l) => accessibleFacilityIds.has(l.facilityId)),
    purchaseRequests: store.purchaseRequests.filter((pr) => accessibleFacilityIds.has(pr.facilityId)),
    redistributionOrders: store.redistributionOrders.filter(
      (ro) =>
        accessibleFacilityIds.has(ro.sourceFacilityId) ||
        accessibleFacilityIds.has(ro.destinationFacilityId)
    ),
    transactions: store.transactions.filter((tx) => accessibleFacilityIds.has(tx.facilityId)),
  };
}

export async function getSupplyChainAnalysisForUser(
  user: UserProfile,
  filters?: { facilityId?: string | null; medicineId?: string | null }
): Promise<SupplyChainAnalysisResult & {
  facilities: Facility[];
  medicines: Medicine[];
  batches: InventoryBatch[];
  purchaseRequests: PurchaseRequest[];
  redistributionOrders: RedistributionOrder[];
  transactions: InventoryTransaction[];
  latestRun: ForecastRunSummary | null;
}> {
  const store = getDemoStore();
  // Run optimization across global network so cross-facility surpluses are visible to authorized views,
  // then scope facility-restricted users in returned lists
  const analysis = runSupplyChainAnalysis(
    {
      facilities: store.facilities,
      suppliers: store.suppliers,
      medicines: store.medicines,
      batches: store.batches,
      consumptionLogs: store.consumptionLogs,
      purchaseRequests: store.purchaseRequests,
      redistributionOrders: store.redistributionOrders,
    },
    {
      referenceDate: store.referenceDate,
      datasetLabel: 'PREVASYN Synthetic Regional Healthcare Dataset (90-Day History)',
      facilityId: filters?.facilityId ?? user.facilityId ?? null,
      medicineId: filters?.medicineId ?? null,
    }
  );

  return {
    ...analysis,
    facilities: store.facilities,
    medicines: store.medicines,
    batches: store.batches.filter((b) => hasFacilityAccess(user, b.facilityId)),
    purchaseRequests: store.purchaseRequests.filter((pr) => hasFacilityAccess(user, pr.facilityId)),
    redistributionOrders: store.redistributionOrders.filter(
      (ro) =>
        hasFacilityAccess(user, ro.sourceFacilityId) ||
        hasFacilityAccess(user, ro.destinationFacilityId)
    ),
    transactions: store.transactions.filter((tx) => hasFacilityAccess(user, tx.facilityId)),
    latestRun: store.forecastRuns[0] ?? null,
  };
}

export async function executeSupplyChainAnalysisRun(user: UserProfile): Promise<ForecastRunSummary> {
  assertAuthorized(canRunAnalysis(user), 'Viewers cannot trigger persisted supply-chain analysis runs.');

  const store = getDemoStore();
  const analysis = runSupplyChainAnalysis(
    {
      facilities: store.facilities,
      suppliers: store.suppliers,
      medicines: store.medicines,
      batches: store.batches,
      consumptionLogs: store.consumptionLogs,
      purchaseRequests: store.purchaseRequests,
      redistributionOrders: store.redistributionOrders,
    },
    {
      referenceDate: store.referenceDate,
      datasetLabel: 'PREVASYN Synthetic Regional Healthcare Dataset (90-Day History)',
    }
  );

  const runRecord: ForecastRunSummary = {
    id: crypto.randomUUID(),
    ...analysis.runSummary,
    triggeredBy: user.id,
  };

  store.forecastRuns.unshift(runRecord);
  appendAuditLog({
    user,
    action: 'RUN_SUPPLY_CHAIN_ANALYSIS',
    entityType: 'forecast_run',
    entityId: runRecord.id,
    newState: {
      recordsAnalyzed: runRecord.recordsAnalyzed,
      criticalCount: runRecord.criticalCount,
      redistributionOpportunities: runRecord.redistributionOpportunities,
      procurementRecommendations: runRecord.procurementRecommendations,
    },
  });

  return runRecord;
}

export async function createMedicineRecord(user: UserProfile, rawInput: unknown): Promise<Medicine> {
  assertAuthorized(canManageCatalog(user), 'Only administrators or inventory managers can add medicines.');
  const input = medicineCreateSchema.parse(rawInput);
  const store = getDemoStore();

  const duplicate = store.medicines.find(
    (m) => m.sku.toLowerCase() === input.sku.toLowerCase()
  );
  if (duplicate) {
    throw new AppError(`Medicine SKU "${input.sku}" already exists.`, 409, 'DUPLICATE_SKU');
  }

  const created: Medicine = {
    id: crypto.randomUUID(),
    sku: input.sku,
    name: input.name,
    genericName: input.genericName,
    category: input.category,
    dosageForm: input.dosageForm,
    strength: input.strength,
    unitOfMeasure: input.unitOfMeasure,
    unitCost: input.unitCost,
    criticality: input.criticality,
    storageRequirement: input.storageRequirement,
    coldChainRequired:
      input.coldChainRequired ||
      input.storageRequirement === 'refrigerated_2_8c' ||
      input.storageRequirement === 'frozen_minus_20c',
    defaultMinStock: input.defaultMinStock,
    defaultSafetyStock: input.defaultSafetyStock,
    supplierId: input.supplierId ?? null,
    isArchived: false,
    createdAt: new Date().toISOString(),
  };

  store.medicines.unshift(created);
  appendAuditLog({
    user,
    action: 'CREATE_MEDICINE',
    entityType: 'medicine',
    entityId: created.id,
    newState: { sku: created.sku, name: created.name },
  });

  return created;
}

export async function updateMedicineRecord(
  user: UserProfile,
  medicineId: string,
  rawInput: unknown
): Promise<Medicine> {
  assertAuthorized(canManageCatalog(user), 'Only administrators or inventory managers can modify medicines.');
  const input = medicineUpdateSchema.parse(rawInput);
  const store = getDemoStore();

  const existing = store.medicines.find((m) => m.id === medicineId);
  if (!existing) {
    throw new AppError('Medicine not found.', 404, 'NOT_FOUND');
  }

  if (input.sku && input.sku.toLowerCase() !== existing.sku.toLowerCase()) {
    const dup = store.medicines.find((m) => m.sku.toLowerCase() === input.sku!.toLowerCase());
    if (dup) throw new AppError(`Medicine SKU "${input.sku}" already exists.`, 409, 'DUPLICATE_SKU');
  }

  const previousState = { ...existing };
  Object.assign(existing, {
    ...input,
    coldChainRequired:
      input.coldChainRequired ??
      (input.storageRequirement
        ? input.storageRequirement === 'refrigerated_2_8c' ||
          input.storageRequirement === 'frozen_minus_20c'
        : existing.coldChainRequired),
  });

  appendAuditLog({
    user,
    action: input.isArchived ? 'ARCHIVE_MEDICINE' : 'UPDATE_MEDICINE',
    entityType: 'medicine',
    entityId: existing.id,
    previousState,
    newState: { ...existing },
  });

  return existing;
}

export async function createInventoryBatchRecord(
  user: UserProfile,
  rawInput: unknown
): Promise<InventoryBatch> {
  const input = batchCreateSchema.parse(rawInput);
  assertAuthorized(
    canModifyInventory(user, input.facilityId),
    'Forbidden: you do not have inventory write access for this facility.'
  );

  const store = getDemoStore();
  const facility = store.facilities.find((f) => f.id === input.facilityId && f.isActive);
  if (!facility) {
    throw new AppError('Facility not found or inactive.', 404, 'FACILITY_NOT_FOUND');
  }

  const medicine = store.medicines.find((m) => m.id === input.medicineId);
  if (!medicine) {
    throw new AppError('Medicine not found.', 404, 'MEDICINE_NOT_FOUND');
  }
  if (medicine.isArchived) {
    throw new AppError('Cannot add inventory batch to an archived medicine.', 400, 'ARCHIVED_MEDICINE');
  }
  if (medicine.coldChainRequired && !facility.coldChainCapable) {
    throw new AppError(
      `Healthcare Safety Violation: ${facility.name} lacks certified cold-chain storage for ${medicine.name}.`,
      422,
      'COLD_CHAIN_INCOMPATIBLE'
    );
  }
  if (diffDaysIso(input.expiryDate, input.receivedAt) <= 0) {
    throw new AppError('Expiry date must be later than receipt date.', 400, 'INVALID_EXPIRY_DATE');
  }

  const duplicateBatch = store.batches.find(
    (b) =>
      b.facilityId === input.facilityId &&
      b.medicineId === input.medicineId &&
      b.batchNumber.toLowerCase() === input.batchNumber.toLowerCase()
  );
  if (duplicateBatch) {
    throw new AppError(
      `Batch number "${input.batchNumber}" already exists for this medicine at ${facility.name}.`,
      409,
      'DUPLICATE_BATCH'
    );
  }

  const isAlreadyExpired = diffDaysIso(input.expiryDate, store.referenceDate) <= 0;
  const created: InventoryBatch = {
    id: crypto.randomUUID(),
    facilityId: input.facilityId,
    medicineId: input.medicineId,
    batchNumber: input.batchNumber,
    quantityOnHand: input.quantityOnHand,
    quantityReserved: input.quantityReserved,
    unitCost: input.unitCost,
    receivedAt: input.receivedAt,
    expiryDate: input.expiryDate,
    status: isAlreadyExpired ? 'expired' : 'active',
    storageZone: input.storageZone,
    createdAt: new Date().toISOString(),
  };

  store.batches.unshift(created);
  store.transactions.unshift({
    id: crypto.randomUUID(),
    facilityId: created.facilityId,
    medicineId: created.medicineId,
    batchId: created.id,
    transactionType: 'receipt',
    quantityDelta: created.quantityOnHand,
    balanceAfter: created.quantityOnHand,
    referenceType: 'manual_batch_receipt',
    reason: `Batch ${created.batchNumber} received into ${created.storageZone}`,
    performedBy: user.id,
    createdAt: new Date().toISOString(),
  });

  appendAuditLog({
    user,
    action: 'CREATE_INVENTORY_BATCH',
    entityType: 'inventory_batch',
    entityId: created.id,
    facilityId: created.facilityId,
    newState: {
      batchNumber: created.batchNumber,
      quantityOnHand: created.quantityOnHand,
      expiryDate: created.expiryDate,
    },
  });

  return created;
}

export async function adjustInventoryBatchRecord(
  user: UserProfile,
  rawInput: unknown
): Promise<InventoryBatch> {
  const input = batchAdjustmentSchema.parse(rawInput);
  const store = getDemoStore();

  const batch = store.batches.find((b) => b.id === input.batchId);
  if (!batch) {
    throw new AppError('Inventory batch not found.', 404, 'BATCH_NOT_FOUND');
  }

  assertAuthorized(
    canModifyInventory(user, batch.facilityId),
    'Forbidden: cross-facility or unauthorized inventory adjustment blocked.'
  );

  const medicine = store.medicines.find((m) => m.id === batch.medicineId);
  if (medicine?.isArchived && input.quantityDelta > 0) {
    throw new AppError('Cannot increase stock for an archived medicine.', 400, 'ARCHIVED_MEDICINE');
  }

  const previousState = {
    quantityOnHand: batch.quantityOnHand,
    status: batch.status,
  };

  if (input.transactionType === 'quarantine') {
    batch.status = 'quarantined';
    store.transactions.unshift({
      id: crypto.randomUUID(),
      facilityId: batch.facilityId,
      medicineId: batch.medicineId,
      batchId: batch.id,
      transactionType: 'quarantine',
      quantityDelta: -Math.abs(input.quantityDelta),
      balanceAfter: batch.quantityOnHand,
      referenceType: 'manual_quarantine',
      reason: input.reason,
      performedBy: user.id,
      createdAt: new Date().toISOString(),
    });
  } else {
    const newQuantity = batch.quantityOnHand + input.quantityDelta;
    if (newQuantity < 0) {
      throw new AppError('Negative stock is prohibited.', 422, 'NEGATIVE_STOCK_PROHIBITED');
    }
    if (newQuantity < batch.quantityReserved) {
      throw new AppError(
        `Cannot reduce batch below reserved stock (${batch.quantityReserved} units).`,
        422,
        'RESERVED_STOCK_CONFLICT'
      );
    }

    batch.quantityOnHand = newQuantity;
    if (newQuantity === 0) {
      batch.status = 'depleted';
    } else if (input.transactionType === 'expiry_writeoff') {
      batch.status = 'expired';
    }

    store.transactions.unshift({
      id: crypto.randomUUID(),
      facilityId: batch.facilityId,
      medicineId: batch.medicineId,
      batchId: batch.id,
      transactionType: input.transactionType,
      quantityDelta: input.quantityDelta,
      balanceAfter: newQuantity,
      referenceType: 'manual_adjustment',
      reason: input.reason,
      performedBy: user.id,
      createdAt: new Date().toISOString(),
    });
  }

  appendAuditLog({
    user,
    action: 'ADJUST_INVENTORY_BATCH',
    entityType: 'inventory_batch',
    entityId: batch.id,
    facilityId: batch.facilityId,
    previousState,
    newState: { quantityOnHand: batch.quantityOnHand, status: batch.status },
    metadata: { transactionType: input.transactionType, reason: input.reason },
  });

  return batch;
}

export async function createRedistributionOrderRecord(
  user: UserProfile,
  rawInput: unknown
): Promise<RedistributionOrder> {
  const input = redistributionCreateSchema.parse(rawInput);
  assertAuthorized(
    canCreateRedistribution(user, input.sourceFacilityId, input.destinationFacilityId),
    'Forbidden: insufficient authority to propose redistribution for these facilities.'
  );

  const store = getDemoStore();

  if (input.idempotencyKey && store.processedIdempotencyKeys.has(input.idempotencyKey)) {
    const existing = store.redistributionOrders.find(
      (o) => o.idempotencyKey === input.idempotencyKey
    );
    if (existing) {
      throw new AppError(
        `Duplicate redistribution request prevented (order ${existing.orderNumber} already exists).`,
        409,
        'DUPLICATE_OPERATION'
      );
    }
  }

  const sourceFacility = store.facilities.find((f) => f.id === input.sourceFacilityId && f.isActive);
  const destFacility = store.facilities.find((f) => f.id === input.destinationFacilityId && f.isActive);
  if (!sourceFacility || !destFacility) {
    throw new AppError('Source or destination facility not found.', 404, 'FACILITY_NOT_FOUND');
  }

  const medicine = store.medicines.find((m) => m.id === input.medicineId && !m.isArchived);
  if (!medicine) {
    throw new AppError('Medicine not found or archived.', 404, 'MEDICINE_NOT_FOUND');
  }

  if (medicine.coldChainRequired && !destFacility.coldChainCapable) {
    throw new AppError(
      `Healthcare Safety Violation: ${destFacility.name} is not cold-chain capable for ${medicine.name}.`,
      422,
      'COLD_CHAIN_VIOLATION'
    );
  }

  const batch = store.batches.find(
    (b) =>
      b.id === input.sourceBatchId &&
      b.facilityId === input.sourceFacilityId &&
      b.medicineId === input.medicineId
  );
  if (!batch) {
    throw new AppError('Source batch not found at source facility.', 404, 'BATCH_NOT_FOUND');
  }
  if (batch.status !== 'active') {
    throw new AppError(
      `Healthcare Safety Violation: Batch ${batch.batchNumber} has status "${batch.status}" and cannot be transferred.`,
      422,
      'INELIGIBLE_BATCH_STATUS'
    );
  }

  const daysUntilExpiry = diffDaysIso(batch.expiryDate, store.referenceDate);
  if (daysUntilExpiry <= 0) {
    throw new AppError(
      `Healthcare Safety Violation: Batch ${batch.batchNumber} is expired and prohibited from redistribution.`,
      422,
      'EXPIRED_BATCH_PROHIBITED'
    );
  }
  if (daysUntilExpiry <= Math.ceil(input.estimatedTransitHours / 24) + 7) {
    throw new AppError(
      `Healthcare Safety Violation: Batch ${batch.batchNumber} expires in ${daysUntilExpiry} days, which is unsafe for transit and clinical use.`,
      422,
      'INSUFFICIENT_SHELF_LIFE'
    );
  }

  // Compute safe transferable surplus at source facility
  const predictions = computeForecastPredictions({
    facilities: [sourceFacility],
    medicines: [medicine],
    batches: store.batches.filter((b) => b.facilityId === sourceFacility.id && b.medicineId === medicine.id),
    consumptionLogs: store.consumptionLogs,
    purchaseRequests: store.purchaseRequests,
    referenceDate: store.referenceDate,
  });

  const sourcePred = predictions[0];
  const sourceReserve = Math.max(
    medicine.defaultSafetyStock,
    medicine.defaultMinStock,
    sourcePred ? Math.ceil(sourcePred.weightedDailyDemand * Math.max(sourceFacility.defaultLeadTimeDays, 7)) : 0
  );
  const sourceAvailableTotal = sourcePred?.currentUsableStock ?? 0;
  const safeSurplus = Math.max(0, sourceAvailableTotal - sourceReserve);
  const batchAvailable = Math.max(0, batch.quantityOnHand - batch.quantityReserved);
  const maxAllowed = Math.min(safeSurplus, batchAvailable);

  if (input.quantity > maxAllowed) {
    throw new AppError(
      `Transfer quantity (${input.quantity}) exceeds safe transferable surplus (${maxAllowed} units; source minimum reserve is ${sourceReserve} units).`,
      422,
      'EXCEEDS_SAFE_SURPLUS'
    );
  }

  // Reserve stock atomically while awaiting human approval
  batch.quantityReserved += input.quantity;
  if (input.idempotencyKey) {
    store.processedIdempotencyKeys.add(input.idempotencyKey);
  }

  const order: RedistributionOrder = {
    id: crypto.randomUUID(),
    orderNumber: `RO-2026-${String(store.redistributionOrders.length + 1).padStart(3, '0')}`,
    sourceFacilityId: input.sourceFacilityId,
    destinationFacilityId: input.destinationFacilityId,
    medicineId: input.medicineId,
    sourceBatchId: input.sourceBatchId,
    quantity: input.quantity,
    unitCost: batch.unitCost,
    expiryDate: batch.expiryDate,
    status: 'pending_approval',
    priorityScore: 88,
    estimatedTransitHours: input.estimatedTransitHours,
    coldChainVerified: !medicine.coldChainRequired || destFacility.coldChainCapable,
    reasoning: input.reasoning,
    idempotencyKey: input.idempotencyKey ?? null,
    createdBy: user.id,
    createdAt: new Date().toISOString(),
  };

  store.redistributionOrders.unshift(order);

  appendAuditLog({
    user,
    action: 'CREATE_REDISTRIBUTION_ORDER',
    entityType: 'redistribution_order',
    entityId: order.id,
    facilityId: order.sourceFacilityId,
    newState: {
      orderNumber: order.orderNumber,
      status: order.status,
      quantity: order.quantity,
      sourceBatchId: order.sourceBatchId,
    },
  });

  appendNotification({
    facilityId: order.sourceFacilityId,
    targetRole: 'inventory_manager',
    severity: 'high',
    category: 'redistribution',
    title: `Transfer ${order.orderNumber} Awaiting Approval`,
    message: `${order.quantity} units of ${medicine.name} proposed from ${sourceFacility.name} to ${destFacility.name}.`,
    actionUrl: '/redistribution',
  });

  return order;
}

export async function transitionRedistributionOrder(
  user: UserProfile,
  orderId: string,
  rawInput: unknown
): Promise<RedistributionOrder> {
  const input = redistributionActionSchema.parse(rawInput);
  const store = getDemoStore();
  const order = store.redistributionOrders.find((o) => o.id === orderId);
  if (!order) {
    throw new AppError('Redistribution order not found.', 404, 'ORDER_NOT_FOUND');
  }

  if (input.action === 'approve' || input.action === 'reject' || input.action === 'dispatch') {
    assertAuthorized(
      canApproveRedistribution(user, order.sourceFacilityId),
      'Forbidden: only authorized administrators or source-facility inventory managers may approve, reject, or dispatch transfers.'
    );
  } else if (input.action === 'receive') {
    assertAuthorized(
      canModifyInventory(user, order.destinationFacilityId),
      'Forbidden: only authorized administrators or destination-facility inventory managers may confirm receipt.'
    );
  }

  const sourceBatch = store.batches.find((b) => b.id === order.sourceBatchId);
  if (!sourceBatch) {
    throw new AppError('Source batch missing.', 404, 'BATCH_NOT_FOUND');
  }

  const prevState = { status: order.status };

  if (input.action === 'approve') {
    if (order.status !== 'pending_approval' && order.status !== 'recommended') {
      throw new AppError(
        `Duplicate or invalid transition: order ${order.orderNumber} is already "${order.status}".`,
        409,
        'DUPLICATE_OR_INVALID_TRANSITION'
      );
    }
    order.status = 'approved';
    order.approvedBy = user.id;
    order.approvedAt = new Date().toISOString();
  } else if (input.action === 'reject') {
    if (order.status !== 'pending_approval' && order.status !== 'recommended') {
      throw new AppError(
        `Order ${order.orderNumber} cannot be rejected from status "${order.status}".`,
        409,
        'INVALID_TRANSITION'
      );
    }
    sourceBatch.quantityReserved = Math.max(0, sourceBatch.quantityReserved - order.quantity);
    order.status = 'rejected';
  } else if (input.action === 'dispatch') {
    if (order.status !== 'approved') {
      throw new AppError(
        `Order ${order.orderNumber} must be approved before dispatch (current status: "${order.status}").`,
        409,
        'INVALID_TRANSITION'
      );
    }
    if (sourceBatch.quantityOnHand < order.quantity) {
      throw new AppError('Insufficient source batch stock to dispatch.', 422, 'INSUFFICIENT_STOCK');
    }

    // Atomic deduction at source
    sourceBatch.quantityOnHand -= order.quantity;
    sourceBatch.quantityReserved = Math.max(0, sourceBatch.quantityReserved - order.quantity);
    if (sourceBatch.quantityOnHand === 0) {
      sourceBatch.status = 'depleted';
    }
    order.status = 'dispatched';
    order.dispatchedAt = new Date().toISOString();

    store.transactions.unshift({
      id: crypto.randomUUID(),
      facilityId: order.sourceFacilityId,
      medicineId: order.medicineId,
      batchId: sourceBatch.id,
      transactionType: 'transfer_out',
      quantityDelta: -order.quantity,
      balanceAfter: sourceBatch.quantityOnHand,
      referenceType: 'redistribution_order',
      referenceId: order.id,
      reason: `Dispatched ${order.orderNumber} to destination facility`,
      performedBy: user.id,
      createdAt: new Date().toISOString(),
    });
  } else if (input.action === 'receive') {
    if (order.status !== 'dispatched') {
      throw new AppError(
        `Order ${order.orderNumber} must be dispatched before receipt (current status: "${order.status}").`,
        409,
        'INVALID_TRANSITION'
      );
    }

    const destBatchNumber = `${sourceBatch.batchNumber}-TR-${order.orderNumber.slice(-3)}`;
    const destBatch: InventoryBatch = {
      id: crypto.randomUUID(),
      facilityId: order.destinationFacilityId,
      medicineId: order.medicineId,
      batchNumber: destBatchNumber,
      quantityOnHand: order.quantity,
      quantityReserved: 0,
      unitCost: order.unitCost,
      receivedAt: store.referenceDate,
      expiryDate: order.expiryDate,
      status: 'active',
      storageZone: sourceBatch.storageZone,
      createdAt: new Date().toISOString(),
    };
    store.batches.unshift(destBatch);
    order.status = 'received';
    order.receivedAt = new Date().toISOString();

    store.transactions.unshift({
      id: crypto.randomUUID(),
      facilityId: order.destinationFacilityId,
      medicineId: order.medicineId,
      batchId: destBatch.id,
      transactionType: 'transfer_in',
      quantityDelta: order.quantity,
      balanceAfter: destBatch.quantityOnHand,
      referenceType: 'redistribution_order',
      referenceId: order.id,
      reason: `Received ${order.orderNumber} from source facility`,
      performedBy: user.id,
      createdAt: new Date().toISOString(),
    });
  }

  appendAuditLog({
    user,
    action: `REDISTRIBUTION_${input.action.toUpperCase()}`,
    entityType: 'redistribution_order',
    entityId: order.id,
    facilityId: order.sourceFacilityId,
    previousState: prevState,
    newState: { status: order.status },
    metadata: input.note ? { note: input.note } : {},
  });

  return order;
}

export async function createPurchaseRequestRecord(
  user: UserProfile,
  rawInput: unknown
): Promise<PurchaseRequest> {
  const input = procurementCreateSchema.parse(rawInput);
  assertAuthorized(
    canCreateProcurement(user, input.facilityId),
    'Forbidden: insufficient permissions to create procurement requests for this facility.'
  );

  const store = getDemoStore();

  if (input.idempotencyKey && store.processedIdempotencyKeys.has(input.idempotencyKey)) {
    const existing = store.purchaseRequests.find((p) => p.idempotencyKey === input.idempotencyKey);
    if (existing) {
      throw new AppError(
        `Duplicate purchase request prevented (${existing.requestNumber} already exists).`,
        409,
        'DUPLICATE_OPERATION'
      );
    }
  }

  const facility = store.facilities.find((f) => f.id === input.facilityId && f.isActive);
  const medicine = store.medicines.find((m) => m.id === input.medicineId && !m.isArchived);
  if (!facility || !medicine) {
    throw new AppError('Valid active facility and non-archived medicine are required.', 404, 'NOT_FOUND');
  }

  const existingOpen = store.purchaseRequests.find(
    (pr) =>
      pr.facilityId === input.facilityId &&
      pr.medicineId === input.medicineId &&
      (pr.status === 'pending_approval' || pr.status === 'approved' || pr.status === 'ordered')
  );
  if (existingOpen) {
    throw new AppError(
      `An open purchase request (${existingOpen.requestNumber}) already exists for ${medicine.name} at ${facility.name}.`,
      409,
      'DUPLICATE_OPEN_REQUEST'
    );
  }

  if (input.idempotencyKey) {
    store.processedIdempotencyKeys.add(input.idempotencyKey);
  }

  const created: PurchaseRequest = {
    id: crypto.randomUUID(),
    requestNumber: `PR-2026-${String(store.purchaseRequests.length + 1).padStart(3, '0')}`,
    facilityId: input.facilityId,
    medicineId: input.medicineId,
    supplierId: input.supplierId ?? medicine.supplierId,
    requestedQuantity: input.requestedQuantity,
    estimatedCost: Number((input.requestedQuantity * medicine.unitCost).toFixed(2)),
    priority: input.priority,
    status: 'pending_approval',
    recommendedOrderDate: input.recommendedOrderDate ?? store.referenceDate,
    expectedDeliveryDate: input.expectedDeliveryDate,
    reasoning: input.reasoning,
    idempotencyKey: input.idempotencyKey ?? null,
    createdBy: user.id,
    createdAt: new Date().toISOString(),
  };

  store.purchaseRequests.unshift(created);
  appendAuditLog({
    user,
    action: 'CREATE_PURCHASE_REQUEST',
    entityType: 'purchase_request',
    entityId: created.id,
    facilityId: created.facilityId,
    newState: {
      requestNumber: created.requestNumber,
      requestedQuantity: created.requestedQuantity,
      estimatedCost: created.estimatedCost,
      status: created.status,
    },
  });

  return created;
}

export async function transitionPurchaseRequest(
  user: UserProfile,
  requestId: string,
  rawInput: unknown
): Promise<PurchaseRequest> {
  const input = procurementActionSchema.parse(rawInput);
  const store = getDemoStore();
  const pr = store.purchaseRequests.find((p) => p.id === requestId);
  if (!pr) {
    throw new AppError('Purchase request not found.', 404, 'NOT_FOUND');
  }

  if (input.action === 'approve' || input.action === 'reject' || input.action === 'mark_ordered') {
    assertAuthorized(
      canApproveProcurement(user, pr.facilityId),
      'Forbidden: only administrators or procurement officers may approve, reject, or issue purchase orders.'
    );
  } else if (input.action === 'receive') {
    assertAuthorized(
      canModifyInventory(user, pr.facilityId) || canApproveProcurement(user, pr.facilityId),
      'Forbidden: unauthorized to receive incoming procurement stock.'
    );
  }

  const prevState = { status: pr.status };

  if (input.action === 'approve') {
    if (pr.status !== 'pending_approval' && pr.status !== 'recommended') {
      throw new AppError(`Purchase request ${pr.requestNumber} is already "${pr.status}".`, 409, 'INVALID_TRANSITION');
    }
    pr.status = 'approved';
    pr.approvedBy = user.id;
    pr.approvedAt = new Date().toISOString();
  } else if (input.action === 'reject') {
    if (pr.status !== 'pending_approval' && pr.status !== 'recommended') {
      throw new AppError(`Cannot reject purchase request in status "${pr.status}".`, 409, 'INVALID_TRANSITION');
    }
    pr.status = 'rejected';
  } else if (input.action === 'mark_ordered') {
    if (pr.status !== 'approved') {
      throw new AppError('Purchase request must be approved before placing supplier order.', 409, 'INVALID_TRANSITION');
    }
    pr.status = 'ordered';
  } else if (input.action === 'receive') {
    if (pr.status !== 'approved' && pr.status !== 'ordered') {
      throw new AppError('Only approved or ordered purchase requests can be received.', 409, 'INVALID_TRANSITION');
    }

    const medicine = store.medicines.find((m) => m.id === pr.medicineId);
    const expiryDate = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
    const batch: InventoryBatch = {
      id: crypto.randomUUID(),
      facilityId: pr.facilityId,
      medicineId: pr.medicineId,
      batchNumber: `PO-${pr.requestNumber}`,
      quantityOnHand: pr.requestedQuantity,
      quantityReserved: 0,
      unitCost: medicine?.unitCost ?? 10,
      receivedAt: store.referenceDate,
      expiryDate,
      status: 'active',
      storageZone: medicine?.coldChainRequired ? 'Cold Room 2-8C' : 'Main Pharmacy Vault',
      createdAt: new Date().toISOString(),
    };
    store.batches.unshift(batch);
    pr.status = 'received';
    pr.receivedAt = new Date().toISOString();

    store.transactions.unshift({
      id: crypto.randomUUID(),
      facilityId: pr.facilityId,
      medicineId: pr.medicineId,
      batchId: batch.id,
      transactionType: 'receipt',
      quantityDelta: pr.requestedQuantity,
      balanceAfter: batch.quantityOnHand,
      referenceType: 'purchase_request',
      referenceId: pr.id,
      reason: `Received ${pr.requestNumber} into inventory`,
      performedBy: user.id,
      createdAt: new Date().toISOString(),
    });
  }

  appendAuditLog({
    user,
    action: `PROCUREMENT_${input.action.toUpperCase()}`,
    entityType: 'purchase_request',
    entityId: pr.id,
    facilityId: pr.facilityId,
    previousState: prevState,
    newState: { status: pr.status },
    metadata: input.note ? { note: input.note } : {},
  });

  return pr;
}

export async function createOrUpdateFacility(
  user: UserProfile,
  rawInput: unknown,
  facilityId?: string
): Promise<Facility> {
  assertAuthorized(canManageFacilities(user), 'Only administrators may create or update facilities.');
  const input = facilitySchema.parse(rawInput);
  const store = getDemoStore();

  if (facilityId) {
    const existing = store.facilities.find((f) => f.id === facilityId);
    if (!existing) throw new AppError('Facility not found.', 404, 'NOT_FOUND');
    const prev = { ...existing };
    Object.assign(existing, input);
    appendAuditLog({
      user,
      action: 'UPDATE_FACILITY',
      entityType: 'facility',
      entityId: existing.id,
      facilityId: existing.id,
      previousState: prev,
      newState: { ...existing },
    });
    return existing;
  }

  const dup = store.facilities.find((f) => f.code.toLowerCase() === input.code.toLowerCase());
  if (dup) throw new AppError(`Facility code "${input.code}" already exists.`, 409, 'DUPLICATE_CODE');

  const created: Facility = {
    id: crypto.randomUUID(),
    ...input,
    latitude: null,
    longitude: null,
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  store.facilities.push(created);
  appendAuditLog({
    user,
    action: 'CREATE_FACILITY',
    entityType: 'facility',
    entityId: created.id,
    facilityId: created.id,
    newState: { code: created.code, name: created.name },
  });
  return created;
}

export async function getNotificationsForUser(user: UserProfile): Promise<AppNotification[]> {
  const store = getDemoStore();
  return store.notifications.filter(
    (n) =>
      (!n.facilityId || hasFacilityAccess(user, n.facilityId)) &&
      (!n.targetRole || n.targetRole === user.role || user.role === 'administrator')
  );
}

export async function markNotificationRead(user: UserProfile, id: string): Promise<AppNotification> {
  const store = getDemoStore();
  const notif = store.notifications.find((n) => n.id === id);
  if (!notif) throw new AppError('Notification not found.', 404, 'NOT_FOUND');
  if (notif.facilityId) {
    assertAuthorized(hasFacilityAccess(user, notif.facilityId));
  }
  notif.isRead = true;
  return notif;
}

export async function getAuditLogsForUser(user: UserProfile): Promise<AuditLogEntry[]> {
  assertAuthorized(canViewAuditLogs(user), 'Viewers cannot access audit logs.');
  const store = getDemoStore();
  return store.auditLogs.filter(
    (log) => !log.facilityId || hasFacilityAccess(user, log.facilityId)
  );
}

export async function listUsersForAdmin(user: UserProfile): Promise<UserProfile[]> {
  assertAuthorized(canManageUsers(user), 'Only administrators can manage user accounts.');
  const store = getDemoStore();
  return store.users.map((u) => u.profile);
}

export async function updateUserRoleForAdmin(user: UserProfile, rawInput: unknown): Promise<UserProfile> {
  assertAuthorized(canManageUsers(user), 'Only administrators can update user roles.');
  const input = userRoleUpdateSchema.parse(rawInput);
  const store = getDemoStore();

  const target = store.users.find((u) => u.profile.id === input.userId);
  if (!target) throw new AppError('User not found.', 404, 'NOT_FOUND');

  const prev = { ...target.profile };
  target.profile = {
    ...target.profile,
    role: input.role,
    facilityId: input.facilityId,
    isActive: input.isActive,
  };

  appendAuditLog({
    user,
    action: 'UPDATE_USER_ROLE',
    entityType: 'profile',
    entityId: target.profile.id,
    previousState: prev,
    newState: { ...target.profile },
  });

  return target.profile;
}

export async function getExpirySummaryForUser(user: UserProfile) {
  const store = getDemoStore();
  const predictions = computeForecastPredictions({
    facilities: store.facilities,
    medicines: store.medicines,
    batches: store.batches.filter((b) => hasFacilityAccess(user, b.facilityId)),
    consumptionLogs: store.consumptionLogs,
    purchaseRequests: store.purchaseRequests,
    referenceDate: store.referenceDate,
  });
  return computeExpiryAnalysis({
    facilities: store.facilities,
    medicines: store.medicines,
    batches: store.batches.filter((b) => hasFacilityAccess(user, b.facilityId)),
    predictions,
    referenceDate: store.referenceDate,
  });
}
