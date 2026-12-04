-- Fragrance Asia IMS - Historical Date Support for Stock Purchases & POS Sales
-- Keeps current timestamp (NOW()) when the chosen date is today (Asia/Colombo),
-- and applies midday Asia/Colombo timestamp when a historical date is selected.

CREATE OR REPLACE FUNCTION public.fn_receive_purchase(
  p_payload JSONB,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_purchase_id UUID;
  v_purchase_number TEXT;
  v_supplier_id UUID := (p_payload->>'supplier_id')::UUID;
  v_po_id UUID := NULLIF(p_payload->>'purchase_order_id', '')::UUID;
  v_invoice_no TEXT := p_payload->>'invoice_number';
  v_colombo_today DATE := (NOW() AT TIME ZONE 'Asia/Colombo')::DATE;
  v_purchase_date DATE := COALESCE(NULLIF(p_payload->>'purchase_date', '')::DATE, v_colombo_today);
  v_event_ts TIMESTAMPTZ := CASE
    WHEN COALESCE(NULLIF(p_payload->>'purchase_date', '')::DATE, v_colombo_today) = v_colombo_today THEN NOW()
    ELSE ((COALESCE(NULLIF(p_payload->>'purchase_date', '')::DATE, v_colombo_today)::TEXT || ' 12:00:00 Asia/Colombo')::TIMESTAMPTZ)
  END;
  v_discount NUMERIC := COALESCE((p_payload->>'discount_amount')::NUMERIC, 0);
  v_shipping NUMERIC := COALESCE((p_payload->>'shipping_cost')::NUMERIC, 0);
  v_customs NUMERIC := COALESCE((p_payload->>'customs_cost')::NUMERIC, 0);
  v_duty NUMERIC := COALESCE((p_payload->>'import_duty_cost')::NUMERIC, 0);
  v_transport NUMERIC := COALESCE((p_payload->>'transport_cost')::NUMERIC, 0);
  v_other NUMERIC := COALESCE((p_payload->>'other_charges')::NUMERIC, 0);
  v_alloc_method TEXT := COALESCE(p_payload->>'cost_allocation_method', 'by_value');
  v_paid_amount NUMERIC := COALESCE((p_payload->>'paid_amount')::NUMERIC, 0);
  v_payment_method_id UUID := NULLIF(p_payload->>'payment_method_id', '')::UUID;
  v_notes TEXT := p_payload->>'notes';
  v_items JSONB := p_payload->'items';
  v_item JSONB;
  v_subtotal NUMERIC := 0;
  v_total_ml_sum NUMERIC := 0;
  v_extra_pool NUMERIC := 0;
  v_total_amount NUMERIC := 0;
  v_outstanding NUMERIC := 0;
  v_prod RECORD;
  v_bal RECORD;
  v_entry_mode TEXT;
  v_bottle_size NUMERIC;
  v_qty NUMERIC;
  v_ml NUMERIC;
  v_line_base NUMERIC;
  v_alloc_extra NUMERIC;
  v_line_total NUMERIC;
  v_eff_cost_ml NUMERIC;
  v_eff_unit_cost NUMERIC;
  v_prev_total_ml NUMERIC;
  v_prev_bottles INTEGER;
  v_new_avg_ml NUMERIC;
  v_new_avg_unit NUMERIC;
  v_p_item_id UUID;
  v_batch_id UUID;
  v_batch_code TEXT;
  v_pay_number TEXT;
BEGIN
  IF v_items IS NULL OR jsonb_array_length(v_items) = 0 THEN
    RAISE EXCEPTION 'Purchase must include at least one item';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_items)
  LOOP
    v_entry_mode := COALESCE(v_item->>'entry_mode', 'full_bottle');
    v_qty := COALESCE((v_item->>'received_qty')::NUMERIC, 0);
    v_bottle_size := COALESCE((v_item->>'bottle_size_ml')::NUMERIC, 100);
    v_ml := CASE
      WHEN v_entry_mode = 'full_bottle' THEN v_qty * v_bottle_size
      WHEN v_entry_mode = 'liquid_ml' THEN COALESCE((v_item->>'received_ml')::NUMERIC, 0)
      ELSE 0
    END;
    v_line_base := COALESCE((v_item->>'line_cost')::NUMERIC, v_qty * COALESCE((v_item->>'unit_cost')::NUMERIC, 0));
    v_subtotal := v_subtotal + v_line_base;
    v_total_ml_sum := v_total_ml_sum + v_ml;
  END LOOP;

  v_extra_pool := (v_shipping + v_customs + v_duty + v_transport + v_other) - v_discount;
  v_total_amount := GREATEST(0, v_subtotal + v_extra_pool);
  v_outstanding := GREATEST(0, v_total_amount - v_paid_amount);
  v_purchase_number := 'PO-RCV-' || TO_CHAR(v_purchase_date, 'YYYYMMDD') || '-' || SUBSTRING(gen_random_uuid()::TEXT, 1, 6);

  INSERT INTO public.purchases (
    purchase_number, purchase_order_id, supplier_id, invoice_number, purchase_date, status,
    subtotal, discount_amount, shipping_cost, customs_cost, import_duty_cost, transport_cost, other_charges,
    cost_allocation_method, total_amount, paid_amount, outstanding_amount, notes, created_by
  ) VALUES (
    v_purchase_number, v_po_id, v_supplier_id, v_invoice_no, v_purchase_date, 'received',
    v_subtotal, v_discount, v_shipping, v_customs, v_duty, v_transport, v_other,
    v_alloc_method, v_total_amount, v_paid_amount, v_outstanding, v_notes, p_user_id
  ) RETURNING id INTO v_purchase_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_items)
  LOOP
    SELECT * INTO v_prod FROM public.products WHERE id = (v_item->>'product_id')::UUID;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found';
    END IF;

    v_entry_mode := COALESCE(v_item->>'entry_mode', 'full_bottle');
    v_bottle_size := COALESCE((v_item->>'bottle_size_ml')::NUMERIC, v_prod.bottle_size_ml);
    v_qty := COALESCE((v_item->>'received_qty')::NUMERIC, 0);
    v_ml := CASE
      WHEN v_entry_mode = 'full_bottle' THEN v_qty * v_bottle_size
      WHEN v_entry_mode = 'liquid_ml' THEN COALESCE((v_item->>'received_ml')::NUMERIC, 0)
      ELSE 0
    END;
    v_line_base := COALESCE((v_item->>'line_cost')::NUMERIC, v_qty * COALESCE((v_item->>'unit_cost')::NUMERIC, 0));

    IF v_alloc_method = 'by_volume' AND v_total_ml_sum > 0 THEN
      v_alloc_extra := ROUND((v_extra_pool * (v_ml / v_total_ml_sum))::NUMERIC, 2);
    ELSIF v_subtotal > 0 THEN
      v_alloc_extra := ROUND((v_extra_pool * (v_line_base / v_subtotal))::NUMERIC, 2);
    ELSE
      v_alloc_extra := 0;
    END IF;

    v_line_total := GREATEST(0, v_line_base + v_alloc_extra);
    v_eff_cost_ml := CASE WHEN v_ml > 0 THEN v_line_total / v_ml ELSE 0 END;
    v_eff_unit_cost := CASE WHEN v_qty > 0 THEN v_line_total / v_qty ELSE v_line_total END;

    INSERT INTO public.purchase_items (
      purchase_id, product_id, entry_mode, bottle_size_ml,
      ordered_qty, ordered_ml, received_qty, received_ml,
      unit_cost, allocated_extra_cost, total_cost, effective_cost_per_ml
    ) VALUES (
      v_purchase_id, v_prod.id, v_entry_mode, v_bottle_size,
      v_qty, v_ml, v_qty, v_ml,
      COALESCE((v_item->>'unit_cost')::NUMERIC, 0), v_alloc_extra, v_line_total, v_eff_cost_ml
    ) RETURNING id INTO v_p_item_id;

    v_batch_code := 'B-' || TO_CHAR(v_purchase_date, 'YYMMDD') || '-' || SUBSTRING(gen_random_uuid()::TEXT, 1, 5);
    INSERT INTO public.inventory_batches (
      product_id, purchase_item_id, batch_code, initial_ml, remaining_ml,
      initial_units, remaining_units, cost_per_ml, unit_cost, received_at
    ) VALUES (
      v_prod.id, v_p_item_id, v_batch_code, v_ml, v_ml,
      v_qty, v_qty, v_eff_cost_ml, v_eff_unit_cost, v_event_ts
    ) RETURNING id INTO v_batch_id;

    INSERT INTO public.inventory_balances (product_id) VALUES (v_prod.id) ON CONFLICT (product_id) DO NOTHING;
    SELECT * INTO v_bal FROM public.inventory_balances WHERE product_id = v_prod.id FOR UPDATE;

    v_prev_bottles := v_bal.sealed_bottles;
    v_prev_total_ml := (v_bal.sealed_bottles * v_prod.bottle_size_ml) + v_bal.open_bottle_ml;

    IF v_entry_mode IN ('full_bottle', 'liquid_ml') THEN
      v_new_avg_ml := CASE
        WHEN (v_prev_total_ml + v_ml) > 0 THEN
          ((v_prev_total_ml * v_bal.avg_cost_per_ml) + v_line_total) / (v_prev_total_ml + v_ml)
        ELSE v_eff_cost_ml
      END;

      IF v_entry_mode = 'full_bottle' THEN
        UPDATE public.inventory_balances
        SET sealed_bottles = sealed_bottles + v_qty::INTEGER, avg_cost_per_ml = v_new_avg_ml, updated_at = NOW()
        WHERE product_id = v_prod.id;
      ELSE
        UPDATE public.inventory_balances
        SET open_bottles = GREATEST(open_bottles, 1), open_bottle_ml = open_bottle_ml + v_ml, avg_cost_per_ml = v_new_avg_ml, updated_at = NOW()
        WHERE product_id = v_prod.id;
      END IF;

      SELECT * INTO v_bal FROM public.inventory_balances WHERE product_id = v_prod.id;
      INSERT INTO public.inventory_movements (
        product_id, batch_id, movement_type, qty_delta, ml_delta,
        previous_bottles, new_bottles, previous_ml, new_ml,
        unit_cost, total_cost, reference_type, reference_id, notes, created_by, created_at
      ) VALUES (
        v_prod.id, v_batch_id, 'purchase',
        CASE WHEN v_entry_mode = 'full_bottle' THEN v_qty ELSE 0 END,
        v_ml,
        v_prev_bottles, v_bal.sealed_bottles,
        v_prev_total_ml, (v_bal.sealed_bottles * v_prod.bottle_size_ml) + v_bal.open_bottle_ml,
        v_eff_cost_ml, v_line_total, 'purchase', v_purchase_id,
        'Purchase ' || v_purchase_number, p_user_id, v_event_ts
      );
    ELSE
      v_new_avg_unit := CASE
        WHEN (v_bal.unit_qty + v_qty) > 0 THEN
          ((v_bal.unit_qty * v_bal.avg_unit_cost) + v_line_total) / (v_bal.unit_qty + v_qty)
        ELSE v_eff_unit_cost
      END;
      UPDATE public.inventory_balances
      SET unit_qty = unit_qty + v_qty, avg_unit_cost = v_new_avg_unit, updated_at = NOW()
      WHERE product_id = v_prod.id;

      INSERT INTO public.inventory_movements (
        product_id, batch_id, movement_type, qty_delta, ml_delta,
        previous_bottles, new_bottles, previous_ml, new_ml,
        unit_cost, total_cost, reference_type, reference_id, notes, created_by, created_at
      ) VALUES (
        v_prod.id, v_batch_id, 'purchase', v_qty, 0,
        v_bal.unit_qty::INTEGER, (v_bal.unit_qty + v_qty)::INTEGER, 0, 0,
        v_eff_unit_cost, v_line_total, 'purchase', v_purchase_id,
        'Unit purchase ' || v_purchase_number, p_user_id, v_event_ts
      );
    END IF;
  END LOOP;

  UPDATE public.suppliers
  SET current_balance = current_balance + v_outstanding
  WHERE id = v_supplier_id;

  IF v_paid_amount > 0 THEN
    v_pay_number := 'SPAY-' || TO_CHAR(v_purchase_date, 'YYYYMMDD') || '-' || SUBSTRING(gen_random_uuid()::TEXT, 1, 6);
    INSERT INTO public.supplier_payments (
      payment_number, supplier_id, purchase_id, payment_date, amount, payment_method_id, notes, created_by
    ) VALUES (
      v_pay_number, v_supplier_id, v_purchase_id, v_purchase_date, v_paid_amount, v_payment_method_id,
      'Initial payment on ' || v_purchase_number, p_user_id
    );
  END IF;

  INSERT INTO public.audit_logs (user_id, action, module, record_id, new_value)
  VALUES (p_user_id, 'purchase_received', 'purchases', v_purchase_id::TEXT, jsonb_build_object('purchase_number', v_purchase_number, 'purchase_date', v_purchase_date, 'total_amount', v_total_amount));

  RETURN jsonb_build_object('purchase_id', v_purchase_id, 'purchase_number', v_purchase_number, 'total_amount', v_total_amount);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_process_pos_sale(
  p_payload JSONB,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_settings RECORD;
  v_sale_id UUID;
  v_invoice_no TEXT;
  v_customer_id UUID := NULLIF(p_payload->>'customer_id', '')::UUID;
  v_status TEXT := COALESCE(p_payload->>'status', 'completed');
  v_colombo_today DATE := (NOW() AT TIME ZONE 'Asia/Colombo')::DATE;
  v_sale_date DATE := COALESCE(NULLIF(p_payload->>'sale_date', '')::DATE, v_colombo_today);
  v_sale_ts TIMESTAMPTZ := CASE
    WHEN COALESCE(NULLIF(p_payload->>'sale_date', '')::DATE, v_colombo_today) = v_colombo_today THEN NOW()
    ELSE ((COALESCE(NULLIF(p_payload->>'sale_date', '')::DATE, v_colombo_today)::TEXT || ' 12:00:00 Asia/Colombo')::TIMESTAMPTZ)
  END;
  v_discount_total NUMERIC := COALESCE((p_payload->>'discount_amount')::NUMERIC, 0);
  v_tax_amount NUMERIC := 0;
  v_notes TEXT := p_payload->>'notes';
  v_items JSONB := p_payload->'items';
  v_payments JSONB := COALESCE(p_payload->'payments', '[]'::jsonb);
  v_item JSONB;
  v_pay JSONB;
  v_subtotal NUMERIC := 0;
  v_total_amount NUMERIC := 0;
  v_total_liq_cost NUMERIC := 0;
  v_total_pkg_cost NUMERIC := 0;
  v_total_cost NUMERIC := 0;
  v_paid_sum NUMERIC := 0;
  v_credit_sum NUMERIC := 0;
  v_prod RECORD;
  v_bal RECORD;
  v_decant RECORD;
  v_item_kind TEXT;
  v_qty NUMERIC;
  v_size_ml NUMERIC;
  v_ml_total NUMERIC;
  v_unit_price NUMERIC;
  v_item_disc NUMERIC;
  v_line_total NUMERIC;
  v_liq_cost NUMERIC;
  v_pkg_cost NUMERIC;
  v_consumed RECORD;
  v_rule RECORD;
  v_pkg_inv RECORD;
  v_pkg_needed INTEGER;
  v_pm RECORD;
  v_cust RECORD;
BEGIN
  SELECT * INTO v_settings FROM public.business_settings LIMIT 1;

  IF v_items IS NULL OR jsonb_array_length(v_items) = 0 THEN
    RAISE EXCEPTION 'Sale must contain at least one item';
  END IF;

  v_invoice_no := COALESCE(v_settings.invoice_prefix, 'FA-INV-') || TO_CHAR(v_sale_date, 'YYYYMMDD') || '-' || UPPER(SUBSTRING(gen_random_uuid()::TEXT, 1, 6));

  INSERT INTO public.sales (
    invoice_number, customer_id, salesperson_id, sale_date, status, notes
  ) VALUES (
    v_invoice_no, v_customer_id, p_user_id, v_sale_ts, v_status, v_notes
  ) RETURNING id INTO v_sale_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_items)
  LOOP
    SELECT * INTO v_prod FROM public.products WHERE id = (v_item->>'product_id')::UUID;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found';
    END IF;

    v_item_kind := v_item->>'item_kind';
    v_qty := (v_item->>'quantity')::NUMERIC;
    v_size_ml := COALESCE((v_item->>'decant_size_ml')::NUMERIC, 0);
    v_unit_price := (v_item->>'unit_price')::NUMERIC;
    v_item_disc := COALESCE((v_item->>'discount_amount')::NUMERIC, 0);
    v_line_total := GREATEST(0, ROUND((v_qty * v_unit_price - v_item_disc)::NUMERIC, 2));
    v_liq_cost := 0;
    v_pkg_cost := 0;
    v_ml_total := 0;

    IF v_status = 'completed' THEN
      IF v_item_kind = 'full_bottle' THEN
        v_ml_total := v_qty * v_prod.bottle_size_ml;
        SELECT * INTO v_bal FROM public.inventory_balances WHERE product_id = v_prod.id FOR UPDATE;
        IF NOT FOUND THEN
          RAISE EXCEPTION 'No inventory balance for %', v_prod.name;
        END IF;

        IF v_bal.sealed_bottles >= v_qty::INTEGER THEN
          UPDATE public.inventory_balances
          SET sealed_bottles = sealed_bottles - v_qty::INTEGER, updated_at = NOW()
          WHERE product_id = v_prod.id;
          v_liq_cost := ROUND((v_ml_total * v_bal.avg_cost_per_ml)::NUMERIC, 2);

          INSERT INTO public.inventory_movements (
            product_id, movement_type, qty_delta, ml_delta,
            previous_bottles, new_bottles, previous_ml, new_ml,
            unit_cost, total_cost, reference_type, reference_id, notes, created_by, created_at
          ) VALUES (
            v_prod.id, 'full_bottle_sale', -v_qty, -v_ml_total,
            v_bal.sealed_bottles, v_bal.sealed_bottles - v_qty::INTEGER,
            (v_bal.sealed_bottles * v_prod.bottle_size_ml) + v_bal.open_bottle_ml,
            ((v_bal.sealed_bottles - v_qty::INTEGER) * v_prod.bottle_size_ml) + v_bal.open_bottle_ml,
            v_bal.avg_cost_per_ml, v_liq_cost, 'sale', v_sale_id, 'POS full bottle sale ' || v_invoice_no, p_user_id, v_sale_ts
          );
        ELSIF COALESCE(v_settings.allow_assemble_bottle_from_liquid, FALSE) OR COALESCE(v_settings.allow_negative_stock, FALSE) THEN
          SELECT * INTO v_consumed FROM public._consume_liquid_ml(
            v_prod.id, v_ml_total, COALESCE(v_settings.costing_method, 'weighted_average'),
            COALESCE(v_settings.allow_negative_stock, FALSE), 'full_bottle_sale', 'sale', v_sale_id,
            'POS full bottle from liquid ' || v_invoice_no, p_user_id
          );
          v_liq_cost := v_consumed.liquid_cost;
        ELSE
          RAISE EXCEPTION 'Insufficient sealed bottles for % (available: %, requested: %)', v_prod.name, v_bal.sealed_bottles, v_qty;
        END IF;

      ELSIF v_item_kind = 'pre_prepared_decant' THEN
        v_ml_total := v_qty * v_size_ml;
        SELECT * INTO v_decant FROM public.decant_products
        WHERE product_id = v_prod.id AND decant_size_ml = v_size_ml FOR UPDATE;

        IF NOT FOUND OR (NOT COALESCE(v_settings.allow_negative_stock, FALSE) AND v_decant.available_qty < v_qty::INTEGER) THEN
          RAISE EXCEPTION 'Insufficient prepared %ml decants for %', v_size_ml, v_prod.name;
        END IF;

        UPDATE public.decant_products
        SET available_qty = available_qty - v_qty::INTEGER, updated_at = NOW()
        WHERE id = v_decant.id;

        v_liq_cost := ROUND((v_ml_total * v_decant.avg_liquid_cost_per_ml)::NUMERIC, 2);
        v_pkg_cost := ROUND((v_qty * v_decant.avg_packaging_cost_per_unit)::NUMERIC, 2);

        INSERT INTO public.inventory_movements (
          product_id, movement_type, qty_delta, ml_delta,
          unit_cost, total_cost, reference_type, reference_id, notes, created_by, created_at
        ) VALUES (
          v_prod.id, 'decant_sale', -v_qty, -v_ml_total,
          v_decant.avg_liquid_cost_per_ml, v_liq_cost, 'sale', v_sale_id,
          'Prepared decant sale (' || v_size_ml || 'ml x ' || v_qty || ') ' || v_invoice_no, p_user_id, v_sale_ts
        );

      ELSIF v_item_kind IN ('on_demand_decant', 'custom_ml') THEN
        IF v_item_kind = 'custom_ml' AND NOT COALESCE(v_settings.custom_ml_sales_enabled, TRUE) THEN
          RAISE EXCEPTION 'Custom ML sales are disabled in settings';
        END IF;
        IF v_size_ml < COALESCE(v_settings.min_decant_size_ml, 2) THEN
          RAISE EXCEPTION 'Minimum decant/custom ML size is % ml', v_settings.min_decant_size_ml;
        END IF;
        v_ml_total := v_qty * v_size_ml;

        SELECT * INTO v_consumed FROM public._consume_liquid_ml(
          v_prod.id, v_ml_total, COALESCE(v_settings.costing_method, 'weighted_average'),
          COALESCE(v_settings.allow_negative_stock, FALSE), 'decant_sale', 'sale', v_sale_id,
          'POS ' || v_item_kind || ' sale ' || v_invoice_no, p_user_id
        );
        v_liq_cost := v_consumed.liquid_cost;

        FOR v_rule IN
          SELECT r.*, pp.name AS pkg_name, pp.unit_cost AS default_unit_cost
          FROM public.decant_packaging_rules r
          JOIN public.packaging_products pp ON pp.id = r.packaging_product_id
          WHERE r.decant_size_ml = (
            SELECT MIN(decant_size_ml) FROM public.decant_packaging_rules WHERE decant_size_ml >= v_size_ml
          )
        LOOP
          v_pkg_needed := v_rule.qty_per_decant * CEIL(v_qty)::INTEGER;
          SELECT * INTO v_pkg_inv FROM public.packaging_inventory WHERE packaging_product_id = v_rule.packaging_product_id FOR UPDATE;
          IF FOUND THEN
            IF NOT COALESCE(v_settings.allow_negative_stock, FALSE) AND v_pkg_inv.qty_on_hand < v_pkg_needed THEN
              RAISE EXCEPTION 'Insufficient packaging stock for %', v_rule.pkg_name;
            END IF;
            UPDATE public.packaging_inventory SET qty_on_hand = qty_on_hand - v_pkg_needed, updated_at = NOW()
            WHERE packaging_product_id = v_rule.packaging_product_id;
            v_pkg_cost := v_pkg_cost + ROUND((v_pkg_needed * GREATEST(v_pkg_inv.avg_unit_cost, v_rule.default_unit_cost))::NUMERIC, 2);
            INSERT INTO public.packaging_movements (
              packaging_product_id, movement_type, qty_delta, previous_qty, new_qty,
              unit_cost, total_cost, reference_type, reference_id, notes, created_by, created_at
            ) VALUES (
              v_rule.packaging_product_id, 'decant_sale', -v_pkg_needed, v_pkg_inv.qty_on_hand, v_pkg_inv.qty_on_hand - v_pkg_needed,
              GREATEST(v_pkg_inv.avg_unit_cost, v_rule.default_unit_cost),
              ROUND((v_pkg_needed * GREATEST(v_pkg_inv.avg_unit_cost, v_rule.default_unit_cost))::NUMERIC, 2),
              'sale', v_sale_id, 'On-demand decant packaging ' || v_invoice_no, p_user_id, v_sale_ts
            );
          END IF;
        END LOOP;

      ELSE
        SELECT * INTO v_bal FROM public.inventory_balances WHERE product_id = v_prod.id FOR UPDATE;
        IF NOT FOUND OR (NOT COALESCE(v_settings.allow_negative_stock, FALSE) AND v_bal.unit_qty < v_qty) THEN
          RAISE EXCEPTION 'Insufficient stock for %', v_prod.name;
        END IF;
        UPDATE public.inventory_balances SET unit_qty = unit_qty - v_qty, updated_at = NOW() WHERE product_id = v_prod.id;
        v_liq_cost := ROUND((v_qty * v_bal.avg_unit_cost)::NUMERIC, 2);
        INSERT INTO public.inventory_movements (
          product_id, movement_type, qty_delta, ml_delta, unit_cost, total_cost, reference_type, reference_id, notes, created_by, created_at
        ) VALUES (
          v_prod.id, 'sale', -v_qty, 0, v_bal.avg_unit_cost, v_liq_cost, 'sale', v_sale_id, 'POS unit sale ' || v_invoice_no, p_user_id, v_sale_ts
        );
      END IF;
    END IF;

    INSERT INTO public.sale_items (
      sale_id, product_id, item_kind, decant_size_ml, quantity, ml_per_unit, total_ml,
      unit_price, discount_amount, line_total, liquid_cost, packaging_cost, total_cost, gross_profit, is_custom_price
    ) VALUES (
      v_sale_id, v_prod.id, v_item_kind, NULLIF(v_size_ml, 0), v_qty,
      CASE WHEN v_item_kind = 'full_bottle' THEN v_prod.bottle_size_ml ELSE v_size_ml END,
      v_ml_total, v_unit_price, v_item_disc, v_line_total,
      v_liq_cost, v_pkg_cost, v_liq_cost + v_pkg_cost,
      ROUND((v_line_total - (v_liq_cost + v_pkg_cost))::NUMERIC, 2),
      COALESCE((v_item->>'is_custom_price')::BOOLEAN, FALSE)
    );

    v_subtotal := v_subtotal + v_line_total;
    v_total_liq_cost := v_total_liq_cost + v_liq_cost;
    v_total_pkg_cost := v_total_pkg_cost + v_pkg_cost;
  END LOOP;

  IF COALESCE(v_settings.tax_enabled, FALSE) AND COALESCE(v_settings.tax_rate, 0) > 0 THEN
    v_tax_amount := ROUND((GREATEST(0, v_subtotal - v_discount_total) * (v_settings.tax_rate / 100))::NUMERIC, 2);
  END IF;

  v_total_amount := GREATEST(0, ROUND((v_subtotal - v_discount_total + v_tax_amount)::NUMERIC, 2));
  v_total_cost := ROUND((v_total_liq_cost + v_total_pkg_cost)::NUMERIC, 2);

  IF v_status = 'completed' THEN
    FOR v_pay IN SELECT * FROM jsonb_array_elements(v_payments)
    LOOP
      SELECT * INTO v_pm FROM public.payment_methods WHERE id = (v_pay->>'payment_method_id')::UUID;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid payment method';
      END IF;
      IF v_pm.code = 'customer_credit' THEN
        v_credit_sum := v_credit_sum + (v_pay->>'amount')::NUMERIC;
      ELSE
        v_paid_sum := v_paid_sum + (v_pay->>'amount')::NUMERIC;
      END IF;

      INSERT INTO public.sale_payments (
        sale_id, payment_method_id, gateway_provider, gateway_transaction_id, payment_status, amount, fee_amount, reference_number, paid_at
      ) VALUES (
        v_sale_id, v_pm.id, v_pm.gateway_provider, v_pay->>'gateway_transaction_id',
        CASE WHEN v_pm.code = 'customer_credit' THEN 'pending' ELSE 'captured' END,
        (v_pay->>'amount')::NUMERIC, COALESCE((v_pay->>'fee_amount')::NUMERIC, 0), v_pay->>'reference_number', v_sale_ts
      );
    END LOOP;

    IF ABS((v_paid_sum + v_credit_sum) - v_total_amount) > 0.05 THEN
      RAISE EXCEPTION 'Split payment total (% LKR) must equal sale total (% LKR)', (v_paid_sum + v_credit_sum), v_total_amount;
    END IF;

    IF v_credit_sum > 0 THEN
      IF v_customer_id IS NULL THEN
        RAISE EXCEPTION 'Customer must be selected for Customer Credit payment';
      END IF;
      SELECT * INTO v_cust FROM public.customers WHERE id = v_customer_id FOR UPDATE;
      IF v_cust.credit_limit > 0 AND (v_cust.outstanding_balance + v_credit_sum) > v_cust.credit_limit THEN
        RAISE EXCEPTION 'Customer credit limit exceeded';
      END IF;
      UPDATE public.customers
      SET outstanding_balance = outstanding_balance + v_credit_sum
      WHERE id = v_customer_id;
    END IF;

    IF v_customer_id IS NOT NULL THEN
      UPDATE public.customers
      SET loyalty_points = loyalty_points + FLOOR(v_total_amount / 100)::INTEGER
      WHERE id = v_customer_id;
    END IF;
  END IF;

  UPDATE public.sales
  SET
    subtotal = v_subtotal,
    discount_amount = v_discount_total,
    tax_amount = v_tax_amount,
    total_amount = v_total_amount,
    total_liquid_cost = v_total_liq_cost,
    total_packaging_cost = v_total_pkg_cost,
    total_cost = v_total_cost,
    gross_profit = ROUND((v_total_amount - v_tax_amount - v_total_cost)::NUMERIC, 2),
    paid_amount = v_paid_sum,
    balance_due = GREATEST(0, v_total_amount - v_paid_sum),
    payment_status = CASE
      WHEN v_status = 'held' THEN 'unpaid'
      WHEN v_paid_sum >= v_total_amount THEN 'paid'
      WHEN v_paid_sum > 0 THEN 'partial'
      ELSE 'unpaid'
    END
  WHERE id = v_sale_id;

  INSERT INTO public.audit_logs (user_id, action, module, record_id, new_value)
  VALUES (p_user_id, 'sale_' || v_status, 'sales', v_sale_id::TEXT, jsonb_build_object('invoice_number', v_invoice_no, 'sale_date', v_sale_date, 'total_amount', v_total_amount));

  RETURN jsonb_build_object('sale_id', v_sale_id, 'invoice_number', v_invoice_no, 'total_amount', v_total_amount);
END;
$$;
