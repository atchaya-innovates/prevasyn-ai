import { z } from 'zod';

export const userRoleSchema = z.enum([
  'administrator',
  'inventory_manager',
  'procurement_officer',
  'viewer',
]);

export const criticalitySchema = z.enum(['critical', 'high', 'moderate', 'low']);

export const storageRequirementSchema = z.enum([
  'ambient',
  'refrigerated_2_8c',
  'frozen_minus_20c',
  'controlled_humidity',
]);

export const medicineCreateSchema = z.object({
  sku: z.string().trim().min(3).max(40),
  name: z.string().trim().min(2).max(160),
  genericName: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2).max(80),
  dosageForm: z.string().trim().min(2).max(60),
  strength: z.string().trim().min(1).max(60),
  unitOfMeasure: z.string().trim().min(1).max(40).default('units'),
  unitCost: z.coerce.number().min(0).max(1000000),
  criticality: criticalitySchema,
  storageRequirement: storageRequirementSchema,
  coldChainRequired: z.boolean().default(false),
  defaultMinStock: z.coerce.number().int().min(0).max(1000000),
  defaultSafetyStock: z.coerce.number().int().min(0).max(1000000),
  supplierId: z.string().uuid().nullable().optional(),
});

export const medicineUpdateSchema = medicineCreateSchema.partial().extend({
  isArchived: z.boolean().optional(),
});

export const batchCreateSchema = z.object({
  facilityId: z.string().uuid(),
  medicineId: z.string().uuid(),
  batchNumber: z.string().trim().min(2).max(64),
  quantityOnHand: z.coerce.number().int().min(1).max(10000000),
  quantityReserved: z.coerce.number().int().min(0).max(10000000).default(0),
  unitCost: z.coerce.number().min(0).max(1000000),
  receivedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  storageZone: z.string().trim().min(2).max(80).default('Main Vault'),
}).refine((data) => data.quantityReserved <= data.quantityOnHand, {
  message: 'Reserved quantity cannot exceed quantity on hand.',
  path: ['quantityReserved'],
});

export const batchAdjustmentSchema = z.object({
  batchId: z.string().uuid(),
  quantityDelta: z.coerce.number().int().refine((n) => n !== 0, {
    message: 'Quantity delta cannot be zero.',
  }),
  transactionType: z.enum([
    'receipt',
    'consumption',
    'adjustment',
    'quarantine',
    'expiry_writeoff',
  ]),
  reason: z.string().trim().min(3).max(400),
});

export const redistributionCreateSchema = z.object({
  sourceFacilityId: z.string().uuid(),
  destinationFacilityId: z.string().uuid(),
  medicineId: z.string().uuid(),
  sourceBatchId: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(1000000),
  estimatedTransitHours: z.coerce.number().int().min(1).max(240).default(6),
  reasoning: z.string().trim().min(10).max(1000),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
}).refine((data) => data.sourceFacilityId !== data.destinationFacilityId, {
  message: 'Source and destination facilities must be different.',
  path: ['destinationFacilityId'],
});

export const redistributionActionSchema = z.object({
  action: z.enum(['approve', 'reject', 'dispatch', 'receive']),
  note: z.string().trim().max(500).optional(),
});

export const procurementCreateSchema = z.object({
  facilityId: z.string().uuid(),
  medicineId: z.string().uuid(),
  supplierId: z.string().uuid().nullable().optional(),
  requestedQuantity: z.coerce.number().int().min(1).max(10000000),
  priority: criticalitySchema,
  recommendedOrderDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  expectedDeliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reasoning: z.string().trim().min(10).max(1000),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
});

export const procurementActionSchema = z.object({
  action: z.enum(['approve', 'reject', 'mark_ordered', 'receive']),
  note: z.string().trim().max(500).optional(),
});

export const facilitySchema = z.object({
  code: z.string().trim().min(2).max(24),
  name: z.string().trim().min(3).max(160),
  facilityType: z.enum(['hospital', 'clinic', 'regional_depot', 'pharmacy']),
  region: z.string().trim().min(2).max(100),
  address: z.string().trim().min(5).max(240),
  contactName: z.string().trim().min(2).max(120),
  contactEmail: z.string().email(),
  contactPhone: z.string().trim().min(5).max(40),
  storageCapacityUnits: z.coerce.number().int().min(100).max(50000000),
  coldChainCapable: z.boolean(),
  defaultLeadTimeDays: z.coerce.number().int().min(1).max(90),
  criticality: criticalitySchema,
});

export const aiQuerySchema = z.object({
  question: z.string().trim().min(3).max(1000),
  facilityId: z.string().uuid().nullable().optional(),
});

export const userRoleUpdateSchema = z.object({
  userId: z.string().uuid(),
  role: userRoleSchema,
  facilityId: z.string().uuid().nullable(),
  isActive: z.boolean(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6).max(128),
});

export const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  fullName: z.string().trim().min(2).max(120),
});
