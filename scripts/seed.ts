/**
 * PREVASYN — Supabase Reproducible Synthetic Data Seeder
 * Usage: npm.cmd run db:seed (requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)
 */
import { createClient } from '@supabase/supabase-js';
import { buildSyntheticDataset } from '../src/lib/demo-data';

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    console.error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Demo Mode works without Supabase; set these env vars to seed live PostgreSQL.'
    );
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const dataset = buildSyntheticDataset();

  await supabase.from('facilities').upsert(
    dataset.facilities.map((f) => ({
      id: f.id,
      code: f.code,
      name: f.name,
      facility_type: f.facilityType,
      region: f.region,
      address: f.address,
      contact_name: f.contactName,
      contact_email: f.contactEmail,
      contact_phone: f.contactPhone,
      storage_capacity_units: f.storageCapacityUnits,
      cold_chain_capable: f.coldChainCapable,
      default_lead_time_days: f.defaultLeadTimeDays,
      criticality: f.criticality,
      is_active: f.isActive,
    }))
  );

  await supabase.from('suppliers').upsert(
    dataset.suppliers.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      contact_email: s.contactEmail,
      contact_phone: s.contactPhone,
      avg_lead_time_days: s.avgLeadTimeDays,
      reliability_score: s.reliabilityScore,
      cold_chain_certified: s.coldChainCertified,
      is_active: s.isActive,
    }))
  );

  await supabase.from('medicines').upsert(
    dataset.medicines.map((m) => ({
      id: m.id,
      sku: m.sku,
      name: m.name,
      generic_name: m.genericName,
      category: m.category,
      dosage_form: m.dosageForm,
      strength: m.strength,
      unit_of_measure: m.unitOfMeasure,
      unit_cost: m.unitCost,
      criticality: m.criticality,
      storage_requirement: m.storageRequirement,
      cold_chain_required: m.coldChainRequired,
      default_min_stock: m.defaultMinStock,
      default_safety_stock: m.defaultSafetyStock,
      supplier_id: m.supplierId,
      is_archived: m.isArchived,
    }))
  );

  await supabase.from('inventory_batches').upsert(
    dataset.batches.map((b) => ({
      id: b.id,
      facility_id: b.facilityId,
      medicine_id: b.medicineId,
      batch_number: b.batchNumber,
      quantity_on_hand: b.quantityOnHand,
      quantity_reserved: b.quantityReserved,
      unit_cost: b.unitCost,
      received_at: b.receivedAt,
      expiry_date: b.expiryDate,
      status: b.status,
      storage_zone: b.storageZone,
    }))
  );

  await supabase.from('consumption_logs').upsert(
    dataset.consumptionLogs.map((l) => ({
      id: l.id,
      facility_id: l.facilityId,
      medicine_id: l.medicineId,
      log_date: l.logDate,
      quantity_consumed: l.quantityConsumed,
    }))
  );

  console.log(
    `Seeded ${dataset.facilities.length} facilities, ${dataset.medicines.length} medicines, ${dataset.batches.length} batches, and ${dataset.consumptionLogs.length} consumption logs.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
