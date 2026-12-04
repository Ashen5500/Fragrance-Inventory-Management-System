import { NextRequest, NextResponse } from "next/server";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { aggregatePaymentMethodAnalysis } from "@/lib/domain/payment-analysis";

export async function GET(req: NextRequest) {
  const auth = await requireStaffApi("payments.manage");
  if (!auth.ok) return auth.response;

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const from = req.nextUrl.searchParams.get("from") || "2000-01-01";
  const to = req.nextUrl.searchParams.get("to") || "2099-12-31";

  const [methodsRes, salesRes, custPayRes, supPayRes, expRes] = await Promise.all([
    db.from("payment_methods").select("id, name, category").order("sort_order"),
    db
      .from("sales")
      .select("id, sale_payments(payment_method_id, amount, fee_amount, payment_methods(name, category))")
      .eq("status", "completed")
      .gte("sale_date", `${from}T00:00:00+05:30`)
      .lte("sale_date", `${to}T23:59:59+05:30`),
    db
      .from("customer_payments")
      .select("payment_method_id, amount, payment_methods(name, category)")
      .gte("payment_date", from)
      .lte("payment_date", to),
    db
      .from("supplier_payments")
      .select("payment_method_id, amount, payment_methods(name, category)")
      .gte("payment_date", from)
      .lte("payment_date", to),
    db
      .from("expenses")
      .select("payment_method_id, amount, payment_methods(name, category)")
      .gte("expense_date", from)
      .lte("expense_date", to),
  ]);

  const salePayments = (salesRes.data ?? []).flatMap((s) =>
    ((s.sale_payments as Array<Record<string, unknown>> | undefined) ?? []).map((sp) => ({
      payment_method_id: (sp.payment_method_id as string | null) ?? null,
      amount: Number(sp.amount ?? 0),
      fee_amount: Number(sp.fee_amount ?? 0),
      payment_methods: Array.isArray(sp.payment_methods)
        ? (sp.payment_methods[0] as { name?: string | null; category?: string | null } | null)
        : (sp.payment_methods as { name?: string | null; category?: string | null } | null),
    }))
  );

  const normalizeMethodJoin = <T extends Record<string, unknown>>(rows: T[] | null) =>
    (rows ?? []).map((r) => ({
      payment_method_id: (r.payment_method_id as string | null) ?? null,
      amount: Number(r.amount ?? 0),
      payment_methods: Array.isArray(r.payment_methods)
        ? (r.payment_methods[0] as { name?: string | null; category?: string | null } | null)
        : (r.payment_methods as { name?: string | null; category?: string | null } | null),
    }));

  const analysis = aggregatePaymentMethodAnalysis({
    methods: methodsRes.data ?? [],
    salePayments,
    customerPayments: normalizeMethodJoin(custPayRes.data),
    supplierPayments: normalizeMethodJoin(supPayRes.data),
    expenses: normalizeMethodJoin(expRes.data),
  });

  return NextResponse.json({
    from,
    to,
    ...analysis,
  });
}
