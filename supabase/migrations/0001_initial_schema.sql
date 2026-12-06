-- =============================================================================
-- PREVASYN — Initial Normalized PostgreSQL Schema
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enumerations
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('administrator', 'inventory_manager', 'procurement_officer', 'viewer');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE facility_type AS ENUM ('hospital', 'clinic', 'regional_depot', 'pharmacy');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE criticality_level AS ENUM ('critical', 'high', 'moderate', 'low');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE storage_requirement AS ENUM ('ambient', 'refrigerated_2_8c', 'frozen_minus_20c', 'controlled_humidity');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE batch_status AS ENUM ('active', 'quarantined', 'depleted', 'expired');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE purchase_status AS ENUM ('recommended', 'pending_approval', 'approved', 'rejected', 'ordered', 'received', 'cancelled');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE redistribution_status AS ENUM ('recommended', 'pending_approval', 'approved', 'rejected', 'dispatched', 'received', 'cancelled');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE transaction_type AS ENUM ('receipt', 'consumption', 'transfer_out', 'transfer_in', 'adjustment', 'quarantine', 'expiry_writeoff');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- 1. Facilities
CREATE TABLE IF NOT EXISTS public.facilities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  facility_type facility_type NOT NULL DEFAULT 'hospital',
  region TEXT NOT NULL,
  address TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  storage_capacity_units INTEGER NOT NULL CHECK (storage_capacity_units > 0),
  cold_chain_capable BOOLEAN NOT NULL DEFAULT FALSE,
  default_lead_time_days INTEGER NOT NULL DEFAULT 5 CHECK (default_lead_time_days >= 1 AND default_lead_time_days <= 90),
  criticality criticality_level NOT NULL DEFAULT 'high',
  latitude NUMERIC(9,6),
  longitude NUMERIC(9,6),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Profiles (linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'viewer',
  facility_id UUID REFERENCES public.facilities(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Suppliers
CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  avg_lead_time_days INTEGER NOT NULL DEFAULT 5 CHECK (avg_lead_time_days >= 1 AND avg_lead_time_days <= 120),
  reliability_score NUMERIC(4,2) NOT NULL DEFAULT 95.00 CHECK (reliability_score >= 0 AND reliability_score <= 100),
  cold_chain_certified BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Medicines
CREATE TABLE IF NOT EXISTS public.medicines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  generic_name TEXT NOT NULL,
  category TEXT NOT NULL,
  dosage_form TEXT NOT NULL,
  strength TEXT NOT NULL,
  unit_of_measure TEXT NOT NULL DEFAULT 'units',
  unit_cost NUMERIC(12,2) NOT NULL CHECK (unit_cost >= 0),
  criticality criticality_level NOT NULL DEFAULT 'high',
  storage_requirement storage_requirement NOT NULL DEFAULT 'ambient',
  cold_chain_required BOOLEAN NOT NULL DEFAULT FALSE,
  default_min_stock INTEGER NOT NULL DEFAULT 20 CHECK (default_min_stock >= 0),
  default_safety_stock INTEGER NOT NULL DEFAULT 15 CHECK (default_safety_stock >= 0),
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Inventory Batches
CREATE TABLE IF NOT EXISTS public.inventory_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE RESTRICT,
  medicine_id UUID NOT NULL REFERENCES public.medicines(id) ON DELETE RESTRICT,
  batch_number TEXT NOT NULL,
  quantity_on_hand INTEGER NOT NULL CHECK (quantity_on_hand >= 0),
  quantity_reserved INTEGER NOT NULL DEFAULT 0 CHECK (quantity_reserved >= 0 AND quantity_reserved <= quantity_on_hand),
  unit_cost NUMERIC(12,2) NOT NULL CHECK (unit_cost >= 0),
  received_at DATE NOT NULL DEFAULT CURRENT_DATE,
  expiry_date DATE NOT NULL,
  status batch_status NOT NULL DEFAULT 'active',
  storage_zone TEXT NOT NULL DEFAULT 'Main Vault',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_facility_medicine_batch UNIQUE (facility_id, medicine_id, batch_number)
);

-- 6. Consumption Logs
CREATE TABLE IF NOT EXISTS public.consumption_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES public.medicines(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  quantity_consumed INTEGER NOT NULL CHECK (quantity_consumed >= 0),
  notes TEXT,
  recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_consumption_daily UNIQUE (facility_id, medicine_id, log_date)
);

-- 7. Purchase Requests
CREATE TABLE IF NOT EXISTS public.purchase_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number TEXT NOT NULL UNIQUE,
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE RESTRICT,
  medicine_id UUID NOT NULL REFERENCES public.medicines(id) ON DELETE RESTRICT,
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  requested_quantity INTEGER NOT NULL CHECK (requested_quantity > 0),
  estimated_cost NUMERIC(12,2) NOT NULL CHECK (estimated_cost >= 0),
  priority criticality_level NOT NULL DEFAULT 'high',
  status purchase_status NOT NULL DEFAULT 'pending_approval',
  recommended_order_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_delivery_date DATE NOT NULL,
  reasoning TEXT NOT NULL,
  idempotency_key TEXT UNIQUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Purchase Order Items
CREATE TABLE IF NOT EXISTS public.purchase_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_request_id UUID NOT NULL REFERENCES public.purchase_requests(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES public.medicines(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost NUMERIC(12,2) NOT NULL CHECK (unit_cost >= 0),
  line_total NUMERIC(12,2) NOT NULL CHECK (line_total >= 0),
  received_quantity INTEGER NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Redistribution Orders
CREATE TABLE IF NOT EXISTS public.redistribution_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  source_facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE RESTRICT,
  destination_facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE RESTRICT,
  status redistribution_status NOT NULL DEFAULT 'pending_approval',
  priority_score NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (priority_score >= 0 AND priority_score <= 100),
  estimated_transit_hours INTEGER NOT NULL DEFAULT 6 CHECK (estimated_transit_hours > 0),
  cold_chain_verified BOOLEAN NOT NULL DEFAULT TRUE,
  reasoning TEXT NOT NULL,
  idempotency_key TEXT UNIQUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  dispatched_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_distinct_facilities CHECK (source_facility_id <> destination_facility_id)
);

-- 10. Redistribution Items
CREATE TABLE IF NOT EXISTS public.redistribution_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  redistribution_order_id UUID NOT NULL REFERENCES public.redistribution_orders(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES public.medicines(id) ON DELETE RESTRICT,
  source_batch_id UUID NOT NULL REFERENCES public.inventory_batches(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost NUMERIC(12,2) NOT NULL CHECK (unit_cost >= 0),
  expiry_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Inventory Transactions (Append-only ledger)
CREATE TABLE IF NOT EXISTS public.inventory_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE RESTRICT,
  medicine_id UUID NOT NULL REFERENCES public.medicines(id) ON DELETE RESTRICT,
  batch_id UUID NOT NULL REFERENCES public.inventory_batches(id) ON DELETE RESTRICT,
  transaction_type transaction_type NOT NULL,
  quantity_delta INTEGER NOT NULL CHECK (quantity_delta <> 0),
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  reference_type TEXT,
  reference_id UUID,
  reason TEXT NOT NULL,
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Forecast Runs
CREATE TABLE IF NOT EXISTS public.forecast_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  dataset_label TEXT NOT NULL,
  records_analyzed INTEGER NOT NULL CHECK (records_analyzed >= 0),
  critical_count INTEGER NOT NULL DEFAULT 0,
  high_count INTEGER NOT NULL DEFAULT 0,
  moderate_count INTEGER NOT NULL DEFAULT 0,
  low_count INTEGER NOT NULL DEFAULT 0,
  expiry_exposure_value NUMERIC(14,2) NOT NULL DEFAULT 0,
  redistribution_opportunities INTEGER NOT NULL DEFAULT 0,
  procurement_recommendations INTEGER NOT NULL DEFAULT 0,
  findings_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
  triggered_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID REFERENCES public.facilities(id) ON DELETE CASCADE,
  target_role user_role,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'info', 'success')),
  category TEXT NOT NULL CHECK (category IN ('stockout', 'expiry', 'redistribution', 'procurement', 'inventory', 'system')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  action_url TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Immutable Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_email TEXT NOT NULL,
  user_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  facility_id UUID REFERENCES public.facilities(id) ON DELETE SET NULL,
  previous_state JSONB,
  new_state JSONB,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for query efficiency
CREATE INDEX IF NOT EXISTS idx_batches_facility_medicine ON public.inventory_batches (facility_id, medicine_id);
CREATE INDEX IF NOT EXISTS idx_batches_expiry_status ON public.inventory_batches (expiry_date, status);
CREATE INDEX IF NOT EXISTS idx_consumption_facility_medicine_date ON public.consumption_logs (facility_id, medicine_id, log_date DESC);
CREATE INDEX IF NOT EXISTS idx_purchase_requests_status_facility ON public.purchase_requests (status, facility_id);
CREATE INDEX IF NOT EXISTS idx_redistribution_status_facilities ON public.redistribution_orders (status, source_facility_id, destination_facility_id);
CREATE INDEX IF NOT EXISTS idx_transactions_facility_created ON public.inventory_transactions (facility_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_read_created ON public.notifications (is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity_created ON public.audit_logs (entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_facility_created ON public.audit_logs (facility_id, created_at DESC);

-- Prevent UPDATE or DELETE on audit_logs and inventory_transactions (immutability)
CREATE OR REPLACE FUNCTION public.prevent_immutable_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs and inventory transactions are immutable and cannot be modified or deleted.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();

DROP TRIGGER IF EXISTS trg_inventory_transactions_immutable ON public.inventory_transactions;
CREATE TRIGGER trg_inventory_transactions_immutable
  BEFORE UPDATE OR DELETE ON public.inventory_transactions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();
