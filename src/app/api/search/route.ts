import { NextRequest, NextResponse } from "next/server";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function GET(req: NextRequest) {
  const auth = await requireStaffApi();
  if (!auth.ok) return auth.response;

  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const pattern = `%${q}%`;

  const [productsRes, salesRes, customersRes, suppliersRes] = await Promise.all([
    db
      .from("products")
      .select("id, name, sku, fragrance_variant")
      .or(`name.ilike.${pattern},sku.ilike.${pattern},barcode.ilike.${pattern},fragrance_name.ilike.${pattern}`)
      .limit(5),
    db
      .from("sales")
      .select("id, invoice_number, total_amount")
      .ilike("invoice_number", pattern)
      .limit(5),
    db
      .from("customers")
      .select("id, name, phone, code")
      .or(`name.ilike.${pattern},phone.ilike.${pattern},code.ilike.${pattern}`)
      .limit(5),
    db
      .from("suppliers")
      .select("id, name, company, code")
      .or(`name.ilike.${pattern},company.ilike.${pattern},code.ilike.${pattern}`)
      .limit(5),
  ]);

  const results = [
    ...(productsRes.data ?? []).map((p) => ({
      type: "product" as const,
      id: p.id,
      title: p.name,
      subtitle: `SKU: ${p.sku}${p.fragrance_variant ? ` · ${p.fragrance_variant}` : ""}`,
      href: `/products/${p.id}`,
    })),
    ...(salesRes.data ?? []).map((s) => ({
      type: "sale" as const,
      id: s.id,
      title: s.invoice_number,
      subtitle: `Rs. ${Number(s.total_amount).toLocaleString("en-LK")}`,
      href: `/sales/${s.id}`,
    })),
    ...(customersRes.data ?? []).map((c) => ({
      type: "customer" as const,
      id: c.id,
      title: c.name,
      subtitle: `${c.code} · ${c.phone ?? "No phone"}`,
      href: `/customers/${c.id}`,
    })),
    ...(suppliersRes.data ?? []).map((s) => ({
      type: "supplier" as const,
      id: s.id,
      title: s.name,
      subtitle: `${s.code}${s.company ? ` · ${s.company}` : ""}`,
      href: `/suppliers/${s.id}`,
    })),
  ];

  return NextResponse.json({ results });
}
