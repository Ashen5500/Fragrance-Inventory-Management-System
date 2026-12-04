-- Fragrance Asia IMS - Atomic Database Reset RPC
-- Scope 'transactions_and_inventory': clears all sales, returns, purchases, POs, decant runs,
--   movements, adjustments, payments, expenses, and resets stock/customer/supplier balances to 0.
-- Scope 'full_factory_reset': also clears products, variants, packaging catalog, suppliers,
--   customers, brands, categories, and prior audit logs (preserves users, roles, and settings).

CREATE OR REPLACE FUNCTION public.fn_reset_database(
  p_scope TEXT,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_role TEXT;
BEGIN
  IF p_scope NOT IN ('transactions_and_inventory', 'full_factory_reset') THEN
    RAISE EXCEPTION 'Invalid reset scope: %', p_scope;
  END IF;

  SELECT r.code INTO v_role
  FROM public.users u
  JOIN public.user_roles r ON r.id = u.role_id
  WHERE u.id = p_user_id AND u.is_active = TRUE;

  IF v_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Only active Admin users may reset the database';
  END IF;

  -- 1. Clear all transactional & operational tables in FK-safe order
  DELETE FROM public.return_items;
  DELETE FROM public.returns;
  DELETE FROM public.customer_payments;
  DELETE FROM public.sale_payments;
  DELETE FROM public.sale_items;
  DELETE FROM public.sales;

  DELETE FROM public.decant_production_items;
  DELETE FROM public.decant_production;
  DELETE FROM public.decant_products;

  DELETE FROM public.packaging_movements;
  DELETE FROM public.inventory_movements;
  DELETE FROM public.bottle_inventory;
  DELETE FROM public.inventory_batches;
  DELETE FROM public.stock_adjustments;

  DELETE FROM public.supplier_payments;
  DELETE FROM public.purchase_items;
  DELETE FROM public.purchases;
  DELETE FROM public.purchase_order_items;
  DELETE FROM public.purchase_orders;

  DELETE FROM public.expenses;

  IF p_scope = 'full_factory_reset' THEN
    -- Wipe catalog, packaging items, suppliers, customers, and historical audit logs
    DELETE FROM public.decant_packaging_rules;
    DELETE FROM public.packaging_inventory;
    DELETE FROM public.packaging_products;
    DELETE FROM public.inventory_balances;
    DELETE FROM public.product_variants;
    DELETE FROM public.products;
    DELETE FROM public.customers;
    DELETE FROM public.suppliers;
    DELETE FROM public.brands;
    DELETE FROM public.categories;
    DELETE FROM public.audit_logs;
  ELSE
    -- Reset inventory quantities, packaging quantities, and balances to 0 while keeping catalog
    UPDATE public.inventory_balances
    SET
      sealed_bottles = 0,
      open_bottles = 0,
      open_bottle_ml = 0,
      avg_cost_per_ml = 0,
      unit_qty = 0,
      avg_unit_cost = 0,
      updated_at = NOW();

    UPDATE public.packaging_inventory
    SET qty_on_hand = 0, updated_at = NOW();

    UPDATE public.suppliers
    SET opening_balance = 0, current_balance = 0, updated_at = NOW();

    UPDATE public.customers
    SET outstanding_balance = 0, store_credit = 0, loyalty_points = 0, updated_at = NOW();
  END IF;

  INSERT INTO public.audit_logs (user_id, action, module, record_id, new_value)
  VALUES (
    p_user_id,
    'database_reset',
    'settings',
    p_scope,
    jsonb_build_object('scope', p_scope, 'reset_at', NOW())
  );

  RETURN jsonb_build_object('status', 'ok', 'scope', p_scope);
END;
$$;

GRANT ALL ON FUNCTION public.fn_reset_database(TEXT, UUID) TO authenticated, service_role;
