export type UserRole = 'administrator' | 'inventory_manager' | 'procurement_officer' | 'viewer';

export type FacilityType = 'hospital' | 'clinic' | 'regional_depot' | 'pharmacy';

export type CriticalityLevel = 'critical' | 'high' | 'moderate' | 'low';

export type StorageRequirement =
  | 'ambient'
  | 'refrigerated_2_8c'
  | 'frozen_minus_20c'
  | 'controlled_humidity';

export type BatchStatus = 'active' | 'quarantined' | 'depleted' | 'expired';

export type PurchaseStatus =
  | 'recommended'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'ordered'
  | 'received'
  | 'cancelled';

export type RedistributionStatus =
  | 'recommended'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'dispatched'
  | 'received'
  | 'cancelled';

export type TransactionType =
  | 'receipt'
  | 'consumption'
  | 'transfer_out'
  | 'transfer_in'
  | 'adjustment'
  | 'quarantine'
  | 'expiry_writeoff';

export type RiskLevel = 'critical' | 'high' | 'moderate' | 'low';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  facilityId: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface Facility {
  id: string;
  code: string;
  name: string;
  facilityType: FacilityType;
  region: string;
  address: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  storageCapacityUnits: number;
  coldChainCapable: boolean;
  defaultLeadTimeDays: number;
  criticality: CriticalityLevel;
  latitude: number | null;
  longitude: number | null;
  isActive: boolean;
  createdAt: string;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  contactEmail: string;
  contactPhone: string;
  avgLeadTimeDays: number;
  reliabilityScore: number;
  coldChainCertified: boolean;
  isActive: boolean;
}

export interface Medicine {
  id: string;
  sku: string;
  name: string;
  genericName: string;
  category: string;
  dosageForm: string;
  strength: string;
  unitOfMeasure: string;
  unitCost: number;
  criticality: CriticalityLevel;
  storageRequirement: StorageRequirement;
  coldChainRequired: boolean;
  defaultMinStock: number;
  defaultSafetyStock: number;
  supplierId: string | null;
  isArchived: boolean;
  createdAt: string;
}

export interface InventoryBatch {
  id: string;
  facilityId: string;
  medicineId: string;
  batchNumber: string;
  quantityOnHand: number;
  quantityReserved: number;
  unitCost: number;
  receivedAt: string;
  expiryDate: string;
  status: BatchStatus;
  storageZone: string;
  createdAt: string;
}

export interface ConsumptionLog {
  id: string;
  facilityId: string;
  medicineId: string;
  logDate: string;
  quantityConsumed: number;
  notes?: string;
}

export interface PurchaseRequest {
  id: string;
  requestNumber: string;
  facilityId: string;
  medicineId: string;
  supplierId: string | null;
  requestedQuantity: number;
  estimatedCost: number;
  priority: CriticalityLevel;
  status: PurchaseStatus;
  recommendedOrderDate: string;
  expectedDeliveryDate: string;
  reasoning: string;
  idempotencyKey?: string | null;
  createdBy: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  receivedAt?: string | null;
  createdAt: string;
}

export interface RedistributionOrder {
  id: string;
  orderNumber: string;
  sourceFacilityId: string;
  destinationFacilityId: string;
  medicineId: string;
  sourceBatchId: string;
  quantity: number;
  unitCost: number;
  expiryDate: string;
  status: RedistributionStatus;
  priorityScore: number;
  estimatedTransitHours: number;
  coldChainVerified: boolean;
  reasoning: string;
  idempotencyKey?: string | null;
  createdBy: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  dispatchedAt?: string | null;
  receivedAt?: string | null;
  createdAt: string;
}

export interface InventoryTransaction {
  id: string;
  facilityId: string;
  medicineId: string;
  batchId: string;
  transactionType: TransactionType;
  quantityDelta: number;
  balanceAfter: number;
  referenceType?: string | null;
  referenceId?: string | null;
  reason: string;
  performedBy: string;
  createdAt: string;
}

export interface ForecastPrediction {
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  medicineSku: string;
  criticality: CriticalityLevel;
  coldChainRequired: boolean;
  currentUsableStock: number;
  reservedStock: number;
  expiredStock: number;
  quarantinedStock: number;
  incomingStock: number;
  averageDailyConsumption: number;
  weightedDailyDemand: number;
  demandStdDev: number;
  forecast30DayDemand: number;
  daysOfCover: number;
  predictedStockoutDate: string | null;
  leadTimeDays: number;
  safetyStock: number;
  minimumStockLevel: number;
  reorderPoint: number;
  recommendedProcurementQty: number;
  leadTimeRisk: boolean;
  riskLevel: RiskLevel;
  dataPointsCount: number;
  insufficientHistory: boolean;
  explanation: string;
  recommendedAction: string;
}

export interface ExpiryBatchAnalysis {
  batchId: string;
  batchNumber: string;
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  medicineSku: string;
  coldChainRequired: boolean;
  quantityOnHand: number;
  quantityAvailable: number;
  unitCost: number;
  atRiskValue: number;
  expiryDate: string;
  daysUntilExpiry: number;
  bucket: 'expired' | 'within_30' | 'within_60' | 'within_90' | 'safe';
  status: BatchStatus;
  fefoRank: number;
  eligibleForUse: boolean;
  eligibleForRedistribution: boolean;
  ineligibilityReason: string | null;
  estimatedConsumedBeforeExpiry: number;
  projectedUnconsumedWasteUnits: number;
  recommendation: string;
}

export interface RedistributionRecommendation {
  recommendationKey: string;
  sourceFacilityId: string;
  sourceFacilityName: string;
  destinationFacilityId: string;
  destinationFacilityName: string;
  medicineId: string;
  medicineName: string;
  medicineSku: string;
  sourceBatchId: string;
  sourceBatchNumber: string;
  batchExpiryDate: string;
  daysUntilExpiry: number;
  sourceAvailableStock: number;
  sourceMinimumReserve: number;
  safeTransferableSurplus: number;
  destinationCurrentStock: number;
  destinationShortageUnits: number;
  destinationDailyDemand: number;
  recommendedTransferQty: number;
  estimatedTransitHours: number;
  coldChainRequired: boolean;
  coldChainCompatible: boolean;
  estimatedSavingsValue: number;
  priorityScore: number;
  explanation: string;
  hardConstraintsPassed: boolean;
}

export interface ProcurementRecommendation {
  recommendationKey: string;
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  medicineSku: string;
  supplierId: string | null;
  supplierName: string;
  currentUsableStock: number;
  incomingStock: number;
  forecastDailyDemand: number;
  daysOfCover: number;
  leadTimeDays: number;
  safetyStock: number;
  reorderPoint: number;
  recommendedOrderQty: number;
  estimatedCost: number;
  priority: CriticalityLevel;
  recommendedOrderDate: string;
  expectedDeliveryDate: string;
  reasoning: string;
}

export interface ForecastRunSummary {
  id: string;
  runTimestamp: string;
  datasetLabel: string;
  recordsAnalyzed: number;
  criticalCount: number;
  highCount: number;
  moderateCount: number;
  lowCount: number;
  expiryExposureValue: number;
  redistributionOpportunities: number;
  procurementRecommendations: number;
  findingsSummary: Array<{
    severity: RiskLevel;
    title: string;
    detail: string;
  }>;
  triggeredBy: string | null;
}

export interface AppNotification {
  id: string;
  facilityId: string | null;
  targetRole: UserRole | null;
  severity: 'critical' | 'high' | 'info' | 'success';
  category: 'stockout' | 'expiry' | 'redistribution' | 'procurement' | 'inventory' | 'system';
  title: string;
  message: string;
  actionUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  userId: string | null;
  userEmail: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId: string;
  facilityId: string | null;
  previousState: Record<string, unknown> | null;
  newState: Record<string, unknown> | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}
