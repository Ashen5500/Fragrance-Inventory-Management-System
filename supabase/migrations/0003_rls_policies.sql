-- Fragrance Asia IMS - Row Level Security & Auth Helpers

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT r.code
  FROM public.users u
  JOIN public.user_roles r ON r.id = u.role_id
  WHERE u.id = auth.uid() AND u.is_active = TRUE;
$$;

CREATE OR REPLACE FUNCTION public.has_permission(p_code TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    JOIN public.user_roles r ON r.id = u.role_id
    LEFT JOIN public.role_permissions rp ON rp.role_id = r.id
    LEFT JOIN public.permissions p ON p.id = rp.permission_id
    WHERE u.id = auth.uid()
      AND u.is_active = TRUE
      AND (r.code = 'admin' OR p.code = p_code)
  );
$$;

-- Enable RLS across core operational tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.decant_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.decant_production ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Authenticated active staff can read catalog & operational records
CREATE POLICY "Authenticated read users" ON public.users FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Admin manage users" ON public.users FOR ALL TO authenticated USING (public.current_user_role() = 'admin');

CREATE POLICY "Authenticated read settings" ON public.business_settings FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Admin/Manager update settings" ON public.business_settings FOR UPDATE TO authenticated USING (public.current_user_role() IN ('admin', 'manager'));

CREATE POLICY "Authenticated read products" ON public.products FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Inventory/Manager/Admin write products" ON public.products FOR ALL TO authenticated USING (public.current_user_role() IN ('admin', 'manager', 'inventory_staff'));

CREATE POLICY "Authenticated read inventory" ON public.inventory_balances FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Authenticated read movements" ON public.inventory_movements FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Authenticated read decants" ON public.decant_products FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Authenticated read decant_production" ON public.decant_production FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY "Authenticated read customers" ON public.customers FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "POS staff write customers" ON public.customers FOR ALL TO authenticated USING (public.current_user_role() IN ('admin', 'manager', 'cashier', 'accountant'));

CREATE POLICY "Authenticated read sales" ON public.sales FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "POS staff write sales" ON public.sales FOR ALL TO authenticated USING (public.current_user_role() IN ('admin', 'manager', 'cashier', 'accountant'));

CREATE POLICY "Authorized read purchases" ON public.purchases FOR SELECT TO authenticated USING (public.current_user_role() IN ('admin', 'manager', 'inventory_staff', 'accountant'));
CREATE POLICY "Authorized write purchases" ON public.purchases FOR ALL TO authenticated USING (public.current_user_role() IN ('admin', 'manager', 'inventory_staff'));

CREATE POLICY "Authorized read suppliers" ON public.suppliers FOR SELECT TO authenticated USING (public.current_user_role() IN ('admin', 'manager', 'inventory_staff', 'accountant'));
CREATE POLICY "Authorized write suppliers" ON public.suppliers FOR ALL TO authenticated USING (public.current_user_role() IN ('admin', 'manager'));

CREATE POLICY "Authorized read expenses" ON public.expenses FOR SELECT TO authenticated USING (public.current_user_role() IN ('admin', 'manager', 'accountant'));
CREATE POLICY "Authorized write expenses" ON public.expenses FOR ALL TO authenticated USING (public.current_user_role() IN ('admin', 'manager', 'accountant'));

CREATE POLICY "Authorized read audit logs" ON public.audit_logs FOR SELECT TO authenticated USING (public.current_user_role() IN ('admin', 'manager', 'accountant'));
