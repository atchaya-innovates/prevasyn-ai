-- =============================================================================
-- PREVASYN — Row Level Security (RLS) & Least-Privilege Policies
-- =============================================================================

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS user_role AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = TRUE;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.current_user_facility_id()
RETURNS UUID AS $$
  SELECT facility_id FROM public.profiles WHERE id = auth.uid() AND is_active = TRUE;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.can_access_facility(target_facility_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = TRUE
      AND (
        p.role = 'administrator'
        OR p.facility_id IS NULL
        OR p.facility_id = target_facility_id
      )
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Enable RLS across all tables
ALTER TABLE public.facilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consumption_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.redistribution_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.redistribution_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forecast_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.current_user_role() = 'administrator');

CREATE POLICY "profiles_admin_manage" ON public.profiles
  FOR ALL USING (public.current_user_role() = 'administrator')
  WITH CHECK (public.current_user_role() = 'administrator');

-- Facilities (readable by all active authenticated users; writable by administrators)
CREATE POLICY "facilities_select_authenticated" ON public.facilities
  FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "facilities_admin_insert" ON public.facilities
  FOR INSERT WITH CHECK (public.current_user_role() = 'administrator');

CREATE POLICY "facilities_admin_update" ON public.facilities
  FOR UPDATE USING (public.current_user_role() = 'administrator')
  WITH CHECK (public.current_user_role() = 'administrator');

-- Suppliers & Medicines (catalog readable by authenticated; writable by admin or inventory/procurement managers)
CREATE POLICY "suppliers_select_authenticated" ON public.suppliers
  FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "suppliers_manage_privileged" ON public.suppliers
  FOR ALL USING (public.current_user_role() IN ('administrator', 'procurement_officer'))
  WITH CHECK (public.current_user_role() IN ('administrator', 'procurement_officer'));

CREATE POLICY "medicines_select_authenticated" ON public.medicines
  FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "medicines_manage_inventory_roles" ON public.medicines
  FOR ALL USING (public.current_user_role() IN ('administrator', 'inventory_manager'))
  WITH CHECK (public.current_user_role() IN ('administrator', 'inventory_manager'));

-- Inventory Batches (facility-scoped read/write; viewers read-only)
CREATE POLICY "batches_select_scoped" ON public.inventory_batches
  FOR SELECT USING (public.can_access_facility(facility_id));

CREATE POLICY "batches_insert_manager" ON public.inventory_batches
  FOR INSERT WITH CHECK (
    public.current_user_role() IN ('administrator', 'inventory_manager')
    AND public.can_access_facility(facility_id)
  );

CREATE POLICY "batches_update_manager" ON public.inventory_batches
  FOR UPDATE USING (
    public.current_user_role() IN ('administrator', 'inventory_manager')
    AND public.can_access_facility(facility_id)
  )
  WITH CHECK (
    public.current_user_role() IN ('administrator', 'inventory_manager')
    AND public.can_access_facility(facility_id)
  );

-- Consumption Logs
CREATE POLICY "consumption_select_scoped" ON public.consumption_logs
  FOR SELECT USING (public.can_access_facility(facility_id));

CREATE POLICY "consumption_insert_manager" ON public.consumption_logs
  FOR INSERT WITH CHECK (
    public.current_user_role() IN ('administrator', 'inventory_manager')
    AND public.can_access_facility(facility_id)
  );

-- Purchase Requests
CREATE POLICY "purchase_requests_select_scoped" ON public.purchase_requests
  FOR SELECT USING (public.can_access_facility(facility_id));

CREATE POLICY "purchase_requests_insert_authorized" ON public.purchase_requests
  FOR INSERT WITH CHECK (
    public.current_user_role() IN ('administrator', 'inventory_manager', 'procurement_officer')
    AND public.can_access_facility(facility_id)
  );

CREATE POLICY "purchase_requests_update_officer_or_admin" ON public.purchase_requests
  FOR UPDATE USING (
    public.current_user_role() IN ('administrator', 'procurement_officer')
    AND public.can_access_facility(facility_id)
  )
  WITH CHECK (
    public.current_user_role() IN ('administrator', 'procurement_officer')
    AND public.can_access_facility(facility_id)
  );

CREATE POLICY "purchase_order_items_select_scoped" ON public.purchase_order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.purchase_requests pr
      WHERE pr.id = purchase_request_id AND public.can_access_facility(pr.facility_id)
    )
  );

-- Redistribution Orders (readable if source or destination accessible; approval restricted to admin or inventory_manager)
CREATE POLICY "redistribution_select_scoped" ON public.redistribution_orders
  FOR SELECT USING (
    public.can_access_facility(source_facility_id)
    OR public.can_access_facility(destination_facility_id)
  );

CREATE POLICY "redistribution_insert_manager" ON public.redistribution_orders
  FOR INSERT WITH CHECK (
    public.current_user_role() IN ('administrator', 'inventory_manager')
    AND (public.can_access_facility(source_facility_id) OR public.can_access_facility(destination_facility_id))
  );

CREATE POLICY "redistribution_update_manager" ON public.redistribution_orders
  FOR UPDATE USING (
    public.current_user_role() IN ('administrator', 'inventory_manager')
    AND (public.can_access_facility(source_facility_id) OR public.can_access_facility(destination_facility_id))
  )
  WITH CHECK (
    public.current_user_role() IN ('administrator', 'inventory_manager')
    AND (public.can_access_facility(source_facility_id) OR public.can_access_facility(destination_facility_id))
  );

CREATE POLICY "redistribution_items_select_scoped" ON public.redistribution_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.redistribution_orders ro
      WHERE ro.id = redistribution_order_id
        AND (public.can_access_facility(ro.source_facility_id) OR public.can_access_facility(ro.destination_facility_id))
    )
  );

-- Inventory Transactions (append-only, facility-scoped)
CREATE POLICY "transactions_select_scoped" ON public.inventory_transactions
  FOR SELECT USING (public.can_access_facility(facility_id));

CREATE POLICY "transactions_insert_manager" ON public.inventory_transactions
  FOR INSERT WITH CHECK (
    public.current_user_role() IN ('administrator', 'inventory_manager', 'procurement_officer')
    AND public.can_access_facility(facility_id)
  );

-- Forecast Runs
CREATE POLICY "forecast_runs_select_authenticated" ON public.forecast_runs
  FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "forecast_runs_insert_non_viewer" ON public.forecast_runs
  FOR INSERT WITH CHECK (public.current_user_role() IN ('administrator', 'inventory_manager', 'procurement_officer'));

-- Notifications
CREATE POLICY "notifications_select_scoped" ON public.notifications
  FOR SELECT USING (
    (facility_id IS NULL OR public.can_access_facility(facility_id))
    AND (target_role IS NULL OR target_role = public.current_user_role())
  );

CREATE POLICY "notifications_update_read" ON public.notifications
  FOR UPDATE USING (
    (facility_id IS NULL OR public.can_access_facility(facility_id))
  );

-- Audit Logs (append-only; readable by administrator and scoped read for managers; no UPDATE/DELETE policies)
CREATE POLICY "audit_logs_select_privileged" ON public.audit_logs
  FOR SELECT USING (
    public.current_user_role() = 'administrator'
    OR (
      public.current_user_role() IN ('inventory_manager', 'procurement_officer')
      AND (facility_id IS NULL OR public.can_access_facility(facility_id))
    )
  );

CREATE POLICY "audit_logs_insert_authenticated" ON public.audit_logs
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
