-- Fragrance Asia IMS - Seed & Demo Data
-- Production baseline (roles, permissions, settings, payment methods, categories, decant sizes)
-- plus clearly separated development demo dataset.

-- ============================================================================
-- 1. PRODUCTION BASELINE: ROLES & PERMISSIONS
-- ============================================================================
INSERT INTO public.user_roles (code, name, description) VALUES
  ('admin', 'Administrator', 'Full unrestricted system access'),
  ('manager', 'Store Manager', 'Operations, inventory, sales, purchasing, and reports'),
  ('cashier', 'POS Cashier', 'Retail POS, sales lookup, and customer management'),
  ('inventory_staff', 'Inventory Specialist', 'Stock, decanting, movements, and purchase receiving'),
  ('accountant', 'Accountant', 'Financial reports, payments, expenses, and audit review')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.permissions (code, module, description) VALUES
  ('pos.sell', 'pos', 'Process POS sales'),
  ('pos.discount', 'pos', 'Apply POS discounts'),
  ('pos.custom_price', 'pos', 'Override selling prices at POS'),
  ('products.manage', 'products', 'Create and edit products and prices'),
  ('purchase.create', 'purchases', 'Create and receive purchases'),
  ('purchase.edit_cost', 'purchases', 'View and edit purchase costs'),
  ('inventory.decant', 'decants', 'Perform decant production transfers'),
  ('inventory.adjust', 'inventory', 'Request stock adjustments'),
  ('inventory.approve_adjustment', 'inventory', 'Approve or reject stock adjustments'),
  ('sales.refund', 'sales', 'Process customer returns and refunds'),
  ('sales.cancel', 'sales', 'Cancel or reverse sales'),
  ('reports.profit', 'reports', 'View gross profit, COGS, and financial reports'),
  ('payments.manage', 'payments', 'Record supplier and customer payments'),
  ('expenses.manage', 'expenses', 'Record and manage business expenses'),
  ('settings.manage', 'settings', 'Configure business, POS, tax, and payment settings'),
  ('users.manage', 'users', 'Manage staff users and role permissions')
ON CONFLICT (code) DO NOTHING;

-- Assign default role permissions
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.user_roles r CROSS JOIN public.permissions p
WHERE r.code = 'admin'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.user_roles r JOIN public.permissions p ON p.code IN (
  'pos.sell', 'pos.discount', 'pos.custom_price', 'products.manage', 'purchase.create', 'purchase.edit_cost',
  'inventory.decant', 'inventory.adjust', 'inventory.approve_adjustment', 'sales.refund', 'sales.cancel',
  'reports.profit', 'payments.manage', 'expenses.manage'
) WHERE r.code = 'manager'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.user_roles r JOIN public.permissions p ON p.code IN (
  'pos.sell', 'pos.discount'
) WHERE r.code = 'cashier'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.user_roles r JOIN public.permissions p ON p.code IN (
  'products.manage', 'purchase.create', 'inventory.decant', 'inventory.adjust'
) WHERE r.code = 'inventory_staff'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.user_roles r JOIN public.permissions p ON p.code IN (
  'purchase.edit_cost', 'reports.profit', 'payments.manage', 'expenses.manage'
) WHERE r.code = 'accountant'
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 2. PRODUCTION BASELINE: SETTINGS, PAYMENT METHODS, CATEGORIES, DECANT SIZES
-- ============================================================================
INSERT INTO public.business_settings (
  business_name, address, phone, email, currency, timezone, invoice_prefix,
  costing_method, default_decant_sale_method, min_decant_size_ml
)
SELECT
  'Fragrance Asia', 'No. 42 Galle Road, Colombo 03, Sri Lanka', '+94 11 234 5678',
  'hello@fragranceasia.lk', 'LKR', 'Asia/Colombo', 'FA-INV-',
  'weighted_average', 'pre_prepared', 2
WHERE NOT EXISTS (SELECT 1 FROM public.business_settings);

INSERT INTO public.payment_methods (code, name, category, gateway_provider, is_gateway, sort_order) VALUES
  ('cash', 'Cash', 'cash', NULL, FALSE, 1),
  ('visa', 'Visa Card', 'card', NULL, FALSE, 2),
  ('mastercard', 'Mastercard', 'card', NULL, FALSE, 3),
  ('amex', 'AMEX', 'card', NULL, FALSE, 4),
  ('debit_card', 'Debit Card', 'card', NULL, FALSE, 5),
  ('lankaqr', 'LankaQR', 'qr', NULL, FALSE, 6),
  ('bank_transfer', 'Bank Transfer', 'bank', NULL, FALSE, 7),
  ('koko', 'KOKO Installments', 'bnpl', 'koko', FALSE, 8),
  ('mintpay', 'Mintpay', 'bnpl', 'mintpay', FALSE, 9),
  ('customer_credit', 'Customer Credit', 'credit', NULL, FALSE, 10),
  ('gift_voucher', 'Gift Voucher', 'voucher', NULL, FALSE, 11),
  ('payhere', 'PayHere Gateway', 'gateway', 'payhere', TRUE, 12),
  ('webxpay', 'WebxPay Gateway', 'gateway', 'webxpay', TRUE, 13),
  ('stripe', 'Stripe', 'gateway', 'stripe', TRUE, 14)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.categories (name, slug, description) VALUES
  ('Perfumes', 'perfumes', 'Designer and niche fragrances'),
  ('Original Bottles', 'original-bottles', 'Full sealed retail perfume bottles'),
  ('Decants', 'decants', 'Measured ML decant vials and atomizers'),
  ('Attars', 'attars', 'Concentrated oil attars'),
  ('Body Sprays', 'body-sprays', 'Deodorants and perfumed body mists'),
  ('Accessories', 'accessories', 'Travel atomizers, funnels, and cases'),
  ('Gift Sets', 'gift-sets', 'Curated fragrance gift boxes'),
  ('Other Products', 'other-products', 'Miscellaneous retail items')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.brands (name, country) VALUES
  ('Rasasi', 'UAE'),
  ('Rayhaan', 'UAE'),
  ('Lattafa', 'UAE'),
  ('Armaf', 'UAE'),
  ('Afnan', 'UAE'),
  ('Dior', 'France'),
  ('Chanel', 'France'),
  ('Versace', 'Italy'),
  ('Other', 'International')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.expense_categories (name, description) VALUES
  ('Rent', 'Showroom and warehouse rent'),
  ('Electricity', 'CEB utility bills'),
  ('Water', 'Water supply utility'),
  ('Internet', 'Fiber broadband & mobile data'),
  ('Salaries', 'Staff payroll and commissions'),
  ('Marketing', 'Influencer & campaign marketing'),
  ('Advertising', 'Meta / Google / TikTok ads'),
  ('Transport', 'Local courier and fuel'),
  ('Packaging', 'Boxes, bags, and gift wrap'),
  ('Delivery', 'Islandwide cash-on-delivery courier fees'),
  ('Bank Charges', 'POS MDR and bank transfer fees'),
  ('Maintenance', 'Store maintenance and fixtures'),
  ('Other', 'General operating expenses')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.decant_size_configs (size_ml, label, is_standard, default_markup_percent) VALUES
  (2, '2ml Sample', TRUE, 65),
  (3, '3ml Vial', TRUE, 60),
  (5, '5ml Travel', TRUE, 55),
  (8, '8ml Pocket', TRUE, 52),
  (10, '10ml Classic', TRUE, 50),
  (15, '15ml Atomizer', TRUE, 45),
  (20, '20ml Deluxe', TRUE, 42),
  (30, '30ml Signature', TRUE, 40),
  (50, '50ml Half-Bottle', TRUE, 35)
ON CONFLICT (size_ml) DO NOTHING;

-- ============================================================================
-- 3. PACKAGING INVENTORY (Baseline + Demo Stock)
-- ============================================================================
INSERT INTO public.packaging_products (sku, name, packaging_type, size_ml, unit_cost, reorder_level) VALUES
  ('PKG-BTL-5ML', '5ml Thick Glass Spray Vial', 'bottle', 5, 95.00, 50),
  ('PKG-BTL-10ML', '10ml Luxury Champagne Atomizer Bottle', 'bottle', 10, 140.00, 50),
  ('PKG-BTL-15ML', '15ml Slim Glass Decant Bottle', 'bottle', 15, 175.00, 30),
  ('PKG-BTL-20ML', '20ml Square Glass Decant Bottle', 'bottle', 20, 210.00, 30),
  ('PKG-BTL-30ML', '30ml Heavy Glass Decant Bottle', 'bottle', 30, 260.00, 20),
  ('PKG-LBL-GOLD', 'Foil-Stamped Waterproof Decant Label', 'label', NULL, 25.00, 100),
  ('PKG-SEAL-01', 'Neck Crimping Collar & Parafilm Seal', 'sealing', NULL, 15.00, 100),
  ('PKG-BOX-DEC', 'Matte Black Velvet Decant Pouch/Box', 'box', NULL, 80.00, 40)
ON CONFLICT (sku) DO NOTHING;

INSERT INTO public.packaging_inventory (packaging_product_id, qty_on_hand, avg_unit_cost)
SELECT id, 250, unit_cost FROM public.packaging_products
ON CONFLICT (packaging_product_id) DO NOTHING;

-- Default packaging BOM rules (e.g., 10ml decant uses 10ml bottle + label + seal = Rs. 180)
INSERT INTO public.decant_packaging_rules (decant_size_ml, packaging_product_id, qty_per_decant)
SELECT 5, id, 1 FROM public.packaging_products WHERE sku IN ('PKG-BTL-5ML', 'PKG-LBL-GOLD', 'PKG-SEAL-01')
ON CONFLICT DO NOTHING;

INSERT INTO public.decant_packaging_rules (decant_size_ml, packaging_product_id, qty_per_decant)
SELECT 10, id, 1 FROM public.packaging_products WHERE sku IN ('PKG-BTL-10ML', 'PKG-LBL-GOLD', 'PKG-SEAL-01')
ON CONFLICT DO NOTHING;

INSERT INTO public.decant_packaging_rules (decant_size_ml, packaging_product_id, qty_per_decant)
SELECT 15, id, 1 FROM public.packaging_products WHERE sku IN ('PKG-BTL-15ML', 'PKG-LBL-GOLD', 'PKG-SEAL-01')
ON CONFLICT DO NOTHING;

INSERT INTO public.decant_packaging_rules (decant_size_ml, packaging_product_id, qty_per_decant)
SELECT 20, id, 1 FROM public.packaging_products WHERE sku IN ('PKG-BTL-20ML', 'PKG-LBL-GOLD', 'PKG-SEAL-01')
ON CONFLICT DO NOTHING;

INSERT INTO public.decant_packaging_rules (decant_size_ml, packaging_product_id, qty_per_decant)
SELECT 30, id, 1 FROM public.packaging_products WHERE sku IN ('PKG-BTL-30ML', 'PKG-LBL-GOLD', 'PKG-SEAL-01')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 4. DEVELOPMENT DEMO DATA (Clearly Identifiable Demo Records)
-- ============================================================================
INSERT INTO public.suppliers (code, name, company, contact_person, phone, email, address, country, payment_terms, credit_limit, opening_balance, current_balance, notes) VALUES
  ('SUP-UAE-01', 'Al Haramain Gulf Trading', 'Al Haramain Gulf LLC', 'Tariq Al Mansoor', '+971 50 482 1190', 'orders@gulfscents.ae', 'Deira Perfume Souq, Dubai', 'UAE', 'Net 30', 2500000, 0, 185000, '[DEMO] Primary Middle Eastern distributor'),
  ('SUP-LK-01', 'Ceylon Luxury Imports', 'Ceylon Luxury Imports (Pvt) Ltd', 'Nadeesha Perera', '+94 77 312 8890', 'supply@ceylonluxury.lk', '45 Dharmapala Mw, Colombo 07', 'Sri Lanka', 'Net 15', 1000000, 0, 62000, '[DEMO] Local authorized distributor'),
  ('SUP-FR-01', 'Parisian Niche Exports', 'Parisian Niche SAS', 'Claire Laurent', '+33 1 42 68 55 00', 'export@parisianniche.fr', 'Rue Saint-Honore, Paris', 'France', 'Prepaid / Net 15', 3000000, 0, 0, '[DEMO] Designer & niche European stock')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.customers (code, name, phone, whatsapp_number, email, address, customer_type, loyalty_points, credit_limit, outstanding_balance, notes) VALUES
  ('CUST-001', 'Kasun Jayawardena', '+94 77 451 2234', '+94 77 451 2234', 'kasun.j@gmail.com', 'Dehiwala, Colombo', 'vip', 420, 50000, 0, '[DEMO] Collector of Middle Eastern freshies'),
  ('CUST-002', 'Amaya De Silva', '+94 71 890 4412', '+94 71 890 4412', 'amaya.ds@outlook.com', 'Kandy', 'retail', 145, 0, 0, '[DEMO] Prefers 10ml decant discovery sets'),
  ('CUST-003', 'Colombo Gifting Co.', '+94 11 269 7788', '+94 77 269 7788', 'procurement@colombogifting.lk', 'Colombo 02', 'corporate', 1200, 250000, 35000, '[DEMO] Corporate gifting partner'),
  ('CUST-004', 'Rizwan Mohamed', '+94 76 552 9901', '+94 76 552 9901', 'rizwan.m@gmail.com', 'Galle', 'wholesale', 680, 150000, 18000, '[DEMO] Wholesale decant reseller')
ON CONFLICT (code) DO NOTHING;

-- Demo Products (Rasasi Hawas variants + Rayhaan + Lattafa + Armaf + Dior + Accessory)
DO $$
DECLARE
  v_cat_perfumes UUID;
  v_cat_acc UUID;
  v_b_rasasi UUID;
  v_b_rayhaan UUID;
  v_b_lattafa UUID;
  v_b_armaf UUID;
  v_b_dior UUID;
  v_sup_uae UUID;
  v_sup_lk UUID;
  v_p_id UUID;
BEGIN
  SELECT id INTO v_cat_perfumes FROM public.categories WHERE slug = 'perfumes';
  SELECT id INTO v_cat_acc FROM public.categories WHERE slug = 'accessories';
  SELECT id INTO v_b_rasasi FROM public.brands WHERE name = 'Rasasi';
  SELECT id INTO v_b_rayhaan FROM public.brands WHERE name = 'Rayhaan';
  SELECT id INTO v_b_lattafa FROM public.brands WHERE name = 'Lattafa';
  SELECT id INTO v_b_armaf FROM public.brands WHERE name = 'Armaf';
  SELECT id INTO v_b_dior FROM public.brands WHERE name = 'Dior';
  SELECT id INTO v_sup_uae FROM public.suppliers WHERE code = 'SUP-UAE-01';
  SELECT id INTO v_sup_lk FROM public.suppliers WHERE code = 'SUP-LK-01';

  -- 1. Hawas Ice 100ml
  INSERT INTO public.products (sku, barcode, name, brand_id, fragrance_name, fragrance_variant, category_id, product_type, is_decantable, default_supplier_id, bottle_size_ml, unit_of_measure, purchase_cost, selling_price, price_per_ml, min_stock_level, reorder_level, description)
  VALUES ('RAS-HWS-ICE-100', '6290171001011', 'Hawas Ice 100ml EDP', v_b_rasasi, 'Hawas', 'Hawas Ice', v_cat_perfumes, 'decantable', TRUE, v_sup_uae, 100, 'ml', 9500, 14500, 190, 3, 4, '[DEMO] Crisp icy aromatic aquatic flanker')
  ON CONFLICT (sku) DO NOTHING RETURNING id INTO v_p_id;
  IF v_p_id IS NOT NULL THEN
    INSERT INTO public.inventory_balances (product_id, sealed_bottles, open_bottles, open_bottle_ml, avg_cost_per_ml) VALUES (v_p_id, 8, 2, 160, 95);
    INSERT INTO public.inventory_batches (product_id, batch_code, initial_ml, remaining_ml, initial_units, remaining_units, cost_per_ml, unit_cost) VALUES (v_p_id, 'DEMO-HICE-01', 1000, 960, 10, 9.6, 95, 9500);
    INSERT INTO public.decant_products (product_id, decant_size_ml, available_qty, avg_liquid_cost_per_ml, avg_packaging_cost_per_unit, selling_price) VALUES
      (v_p_id, 5, 12, 95, 135, 1050),
      (v_p_id, 10, 18, 95, 180, 1850),
      (v_p_id, 15, 6, 95, 215, 2650);
  END IF;

  -- 2. Hawas Original 100ml
  INSERT INTO public.products (sku, barcode, name, brand_id, fragrance_name, fragrance_variant, category_id, product_type, is_decantable, default_supplier_id, bottle_size_ml, unit_of_measure, purchase_cost, selling_price, price_per_ml, min_stock_level, reorder_level, description)
  VALUES ('RAS-HWS-ORG-100', '6290171001028', 'Hawas Original 100ml EDP', v_b_rasasi, 'Hawas', 'Hawas Original', v_cat_perfumes, 'decantable', TRUE, v_sup_uae, 100, 'ml', 8800, 13200, 175, 2, 3, '[DEMO] Signature plum & ambergris freshie')
  ON CONFLICT (sku) DO NOTHING RETURNING id INTO v_p_id;
  IF v_p_id IS NOT NULL THEN
    INSERT INTO public.inventory_balances (product_id, sealed_bottles, open_bottles, open_bottle_ml, avg_cost_per_ml) VALUES (v_p_id, 5, 1, 70, 88);
    INSERT INTO public.inventory_batches (product_id, batch_code, initial_ml, remaining_ml, initial_units, remaining_units, cost_per_ml, unit_cost) VALUES (v_p_id, 'DEMO-HORG-01', 600, 570, 6, 5.7, 88, 8800);
    INSERT INTO public.decant_products (product_id, decant_size_ml, available_qty, avg_liquid_cost_per_ml, avg_packaging_cost_per_unit, selling_price) VALUES
      (v_p_id, 10, 8, 88, 180, 1700);
  END IF;

  -- 3. Hawas Tropical 100ml
  INSERT INTO public.products (sku, barcode, name, brand_id, fragrance_name, fragrance_variant, category_id, product_type, is_decantable, default_supplier_id, bottle_size_ml, unit_of_measure, purchase_cost, selling_price, price_per_ml, min_stock_level, reorder_level, description)
  VALUES ('RAS-HWS-TRP-100', '6290171001035', 'Hawas Tropical 100ml EDP', v_b_rasasi, 'Hawas', 'Hawas Tropical', v_cat_perfumes, 'decantable', TRUE, v_sup_uae, 100, 'ml', 10200, 15800, 210, 2, 3, '[DEMO] Coconut & tropical citrus flanker')
  ON CONFLICT (sku) DO NOTHING RETURNING id INTO v_p_id;
  IF v_p_id IS NOT NULL THEN
    INSERT INTO public.inventory_balances (product_id, sealed_bottles, open_bottles, open_bottle_ml, avg_cost_per_ml) VALUES (v_p_id, 4, 1, 85, 102);
    INSERT INTO public.inventory_batches (product_id, batch_code, initial_ml, remaining_ml, initial_units, remaining_units, cost_per_ml, unit_cost) VALUES (v_p_id, 'DEMO-HTRP-01', 500, 485, 5, 4.85, 102, 10200);
  END IF;

  -- 4. Hawas Malibu 100ml
  INSERT INTO public.products (sku, barcode, name, brand_id, fragrance_name, fragrance_variant, category_id, product_type, is_decantable, default_supplier_id, bottle_size_ml, unit_of_measure, purchase_cost, selling_price, price_per_ml, min_stock_level, reorder_level, description)
  VALUES ('RAS-HWS-MLB-100', '6290171001042', 'Hawas Malibu 100ml EDP', v_b_rasasi, 'Hawas', 'Hawas Malibu', v_cat_perfumes, 'decantable', TRUE, v_sup_uae, 100, 'ml', 10500, 16200, 215, 2, 3, '[DEMO] Coastal woody citrus edition')
  ON CONFLICT (sku) DO NOTHING RETURNING id INTO v_p_id;
  IF v_p_id IS NOT NULL THEN
    INSERT INTO public.inventory_balances (product_id, sealed_bottles, open_bottles, open_bottle_ml, avg_cost_per_ml) VALUES (v_p_id, 2, 1, 45, 105);
  END IF;

  -- 5. Hawas Eclat 100ml
  INSERT INTO public.products (sku, barcode, name, brand_id, fragrance_name, fragrance_variant, category_id, product_type, is_decantable, default_supplier_id, bottle_size_ml, unit_of_measure, purchase_cost, selling_price, price_per_ml, min_stock_level, reorder_level, description)
  VALUES ('RAS-HWS-ECL-100', '6290171001059', 'Hawas Eclat 100ml EDP', v_b_rasasi, 'Hawas', 'Hawas Eclat', v_cat_perfumes, 'decantable', TRUE, v_sup_uae, 100, 'ml', 10800, 16500, 220, 2, 3, '[DEMO] Floral luminous flanker')
  ON CONFLICT (sku) DO NOTHING RETURNING id INTO v_p_id;
  IF v_p_id IS NOT NULL THEN
    INSERT INTO public.inventory_balances (product_id, sealed_bottles, open_bottles, open_bottle_ml, avg_cost_per_ml) VALUES (v_p_id, 1, 1, 90, 108);
  END IF;

  -- 6. Rayhaan Lion 100ml
  INSERT INTO public.products (sku, barcode, name, brand_id, fragrance_name, fragrance_variant, category_id, product_type, is_decantable, default_supplier_id, bottle_size_ml, unit_of_measure, purchase_cost, selling_price, price_per_ml, min_stock_level, reorder_level, description)
  VALUES ('RAY-LION-100', '6290222002014', 'Rayhaan Lion 100ml EDP', v_b_rayhaan, 'Rayhaan Lion', 'EDP', v_cat_perfumes, 'decantable', TRUE, v_sup_uae, 100, 'ml', 7200, 11500, 150, 3, 4, '[DEMO] Bold sweet spiced vanilla powerhouse')
  ON CONFLICT (sku) DO NOTHING RETURNING id INTO v_p_id;
  IF v_p_id IS NOT NULL THEN
    INSERT INTO public.inventory_balances (product_id, sealed_bottles, open_bottles, open_bottle_ml, avg_cost_per_ml) VALUES (v_p_id, 6, 1, 60, 72);
    INSERT INTO public.decant_products (product_id, decant_size_ml, available_qty, avg_liquid_cost_per_ml, avg_packaging_cost_per_unit, selling_price) VALUES
      (v_p_id, 10, 10, 72, 180, 1450);
  END IF;

  -- 7. Lattafa Khamrah 100ml (Multiple purchase cost demonstration: 100ml@8000 + 100ml@9000 -> avg 85/ml)
  INSERT INTO public.products (sku, barcode, name, brand_id, fragrance_name, fragrance_variant, category_id, product_type, is_decantable, default_supplier_id, bottle_size_ml, unit_of_measure, purchase_cost, selling_price, price_per_ml, min_stock_level, reorder_level, description)
  VALUES ('LAT-KHM-100', '6290333003017', 'Lattafa Khamrah 100ml EDP', v_b_lattafa, 'Khamrah', 'Original', v_cat_perfumes, 'decantable', TRUE, v_sup_uae, 100, 'ml', 8500, 12900, 165, 3, 5, '[DEMO] Warm cinnamon, dates & praline gourmand')
  ON CONFLICT (sku) DO NOTHING RETURNING id INTO v_p_id;
  IF v_p_id IS NOT NULL THEN
    INSERT INTO public.inventory_balances (product_id, sealed_bottles, open_bottles, open_bottle_ml, avg_cost_per_ml) VALUES (v_p_id, 7, 1, 80, 85);
    INSERT INTO public.inventory_batches (product_id, batch_code, initial_ml, remaining_ml, initial_units, remaining_units, cost_per_ml, unit_cost) VALUES
      (v_p_id, 'DEMO-KHM-B1', 400, 380, 4, 3.8, 80, 8000),
      (v_p_id, 'DEMO-KHM-B2', 400, 400, 4, 4, 90, 9000);
    INSERT INTO public.decant_products (product_id, decant_size_ml, available_qty, avg_liquid_cost_per_ml, avg_packaging_cost_per_unit, selling_price) VALUES
      (v_p_id, 5, 14, 85, 135, 950),
      (v_p_id, 10, 20, 85, 180, 1650);
  END IF;

  -- 8. Dior Sauvage EDP 100ml
  INSERT INTO public.products (sku, barcode, name, brand_id, fragrance_name, fragrance_variant, category_id, product_type, is_decantable, default_supplier_id, bottle_size_ml, unit_of_measure, purchase_cost, selling_price, price_per_ml, min_stock_level, reorder_level, description)
  VALUES ('DIOR-SVG-EDP-100', '3348901486385', 'Dior Sauvage 100ml EDP', v_b_dior, 'Sauvage', 'Eau de Parfum', v_cat_perfumes, 'decantable', TRUE, v_sup_lk, 100, 'ml', 32000, 44500, 540, 2, 2, '[DEMO] Iconic bergamot & ambroxan designer EDP')
  ON CONFLICT (sku) DO NOTHING RETURNING id INTO v_p_id;
  IF v_p_id IS NOT NULL THEN
    INSERT INTO public.inventory_balances (product_id, sealed_bottles, open_bottles, open_bottle_ml, avg_cost_per_ml) VALUES (v_p_id, 2, 1, 55, 320);
    INSERT INTO public.decant_products (product_id, decant_size_ml, available_qty, avg_liquid_cost_per_ml, avg_packaging_cost_per_unit, selling_price) VALUES
      (v_p_id, 5, 4, 320, 135, 2950),
      (v_p_id, 10, 5, 320, 180, 5400);
  END IF;

  -- 9. Armaf CDNIM 105ml
  INSERT INTO public.products (sku, barcode, name, brand_id, fragrance_name, fragrance_variant, category_id, product_type, is_decantable, default_supplier_id, bottle_size_ml, unit_of_measure, purchase_cost, selling_price, price_per_ml, min_stock_level, reorder_level, description)
  VALUES ('ARM-CDNIM-105', '6294015102512', 'Armaf Club de Nuit Intense Man 105ml EDT', v_b_armaf, 'Club de Nuit', 'Intense Man EDT', v_cat_perfumes, 'decantable', TRUE, v_sup_uae, 105, 'ml', 7800, 11800, 150, 3, 4, '[DEMO] Smoky birch & pineapple classic')
  ON CONFLICT (sku) DO NOTHING RETURNING id INTO v_p_id;
  IF v_p_id IS NOT NULL THEN
    INSERT INTO public.inventory_balances (product_id, sealed_bottles, open_bottles, open_bottle_ml, avg_cost_per_ml) VALUES (v_p_id, 5, 0, 0, 74.2857);
  END IF;

  -- 10. Accessory: Magnetic Travel Atomizer Case
  INSERT INTO public.products (sku, barcode, name, brand_id, fragrance_name, fragrance_variant, category_id, product_type, is_decantable, default_supplier_id, bottle_size_ml, unit_of_measure, purchase_cost, selling_price, price_per_ml, min_stock_level, reorder_level, description)
  VALUES ('ACC-TRV-8ML', '8901112009011', 'Luxury Gold Magnetic Travel Atomizer (8ml)', NULL, 'Travel Atomizer', 'Champagne Gold', v_cat_acc, 'accessory', FALSE, v_sup_lk, 0, 'piece', 950, 1850, 0, 10, 15, '[DEMO] Refillable leatherette pocket atomizer')
  ON CONFLICT (sku) DO NOTHING RETURNING id INTO v_p_id;
  IF v_p_id IS NOT NULL THEN
    INSERT INTO public.inventory_balances (product_id, unit_qty, avg_unit_cost) VALUES (v_p_id, 28, 950);
  END IF;
END $$;

-- Sample Expenses (Demo)
INSERT INTO public.expenses (expense_number, expense_date, category_id, description, amount, reference_number, notes)
SELECT 'EXP-DEMO-001', CURRENT_DATE - INTERVAL '5 days', id, '[DEMO] Colombo 03 Boutique Monthly Rent', 145000, 'CHQ-8821', 'Monthly showroom lease'
FROM public.expense_categories WHERE name = 'Rent'
ON CONFLICT (expense_number) DO NOTHING;

INSERT INTO public.expenses (expense_number, expense_date, category_id, description, amount, reference_number, notes)
SELECT 'EXP-DEMO-002', CURRENT_DATE - INTERVAL '3 days', id, '[DEMO] Meta & Instagram Fragrance Campaign', 28500, 'VISA-9910', 'Hawas Ice & Khamrah decant promotion'
FROM public.expense_categories WHERE name = 'Advertising'
ON CONFLICT (expense_number) DO NOTHING;

INSERT INTO public.expenses (expense_number, expense_date, category_id, description, amount, reference_number, notes)
SELECT 'EXP-DEMO-003', CURRENT_DATE - INTERVAL '1 day', id, '[DEMO] CEB Electricity Bill', 18400, 'CEB-NOV26', 'AC & display lighting'
FROM public.expense_categories WHERE name = 'Electricity'
ON CONFLICT (expense_number) DO NOTHING;
