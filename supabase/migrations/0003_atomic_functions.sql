-- =============================================================================
-- PREVASYN — Atomic Transactional Functions & Profile Trigger
-- =============================================================================

-- Automatically create profile on Supabase Auth signup (defaults to least-privilege 'viewer')
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    'viewer'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Atomic stock adjustment with row-level locking
CREATE OR REPLACE FUNCTION public.atomic_adjust_batch(
  p_batch_id UUID,
  p_delta INTEGER,
  p_tx_type transaction_type,
  p_reason TEXT,
  p_performed_by UUID,
  p_reference_type TEXT DEFAULT NULL,
  p_reference_id UUID DEFAULT NULL
)
RETURNS INTEGER AS $$
DECLARE
  v_batch RECORD;
  v_new_qty INTEGER;
BEGIN
  SELECT * INTO v_batch
  FROM public.inventory_batches
  WHERE id = p_batch_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Batch % not found', p_batch_id;
  END IF;

  v_new_qty := v_batch.quantity_on_hand + p_delta;
  IF v_new_qty < v_batch.quantity_reserved THEN
    RAISE EXCEPTION 'Insufficient unreserved stock in batch %', p_batch_id;
  END IF;

  UPDATE public.inventory_batches
  SET quantity_on_hand = v_new_qty,
      status = CASE WHEN v_new_qty = 0 THEN 'depleted'::batch_status ELSE status END,
      updated_at = NOW()
  WHERE id = p_batch_id;

  INSERT INTO public.inventory_transactions (
    facility_id, medicine_id, batch_id, transaction_type,
    quantity_delta, balance_after, reference_type, reference_id, reason, performed_by
  ) VALUES (
    v_batch.facility_id, v_batch.medicine_id, p_batch_id, p_tx_type,
    p_delta, v_new_qty, p_reference_type, p_reference_id, p_reason, p_performed_by
  );

  RETURN v_new_qty;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
