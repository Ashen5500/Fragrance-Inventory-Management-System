import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const supplierPaymentSchema = z.object({
  supplier_id: z.string().uuid(),
  purchase_id: z.string().uuid().optional().nullable(),
  payment_date: z.string().optional(),
  amount: z.coerce.number().positive(),
  payment_method_id: z.string().uuid().optional().nullable(),
  reference_number: z.string().optional().nullable(),
  is_advance: z.boolean().default(false),
  notes: z.string().optional().nullable(),
});

export async function GET() {
  const auth = await requireStaffApi("payments.manage");
  if (!auth.ok) return auth.response;
  const db = createAdminSupabaseClient() ?? auth.supabase;

  const [supPayRes, custPayRes, methodsRes, suppliersRes, customersRes] = await Promise.all([
    db
      .from("supplier_payments")
      .select("*, suppliers(name, code), purchases(purchase_number), payment_methods(name)")
      .order("payment_date", { ascending: false })
      .limit(100),
    db
      .from("customer_payments")
      .select("*, customers(name, code), sales(invoice_number), payment_methods(name)")
      .order("payment_date", { ascending: false })
      .limit(100),
    db.from("payment_methods").select("*").order("sort_order"),
    db.from("suppliers").select("id, name, code, current_balance").order("name"),
    db.from("customers").select("id, name, code, outstanding_balance").order("name"),
  ]);

  return NextResponse.json({
    supplierPayments: supPayRes.data ?? [],
    customerPayments: custPayRes.data ?? [],
    paymentMethods: methodsRes.data ?? [],
    suppliers: suppliersRes.data ?? [],
    customers: customersRes.data ?? [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("payments.manage");
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = supplierPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payment input" }, { status: 400 });
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const payNum = `SPAY-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random()
    .toString(36)
    .slice(2, 7)
    .toUpperCase()}`;

  const { data: payment, error } = await db
    .from("supplier_payments")
    .insert({
      payment_number: payNum,
      ...parsed.data,
      purchase_id: parsed.data.purchase_id || null,
      payment_method_id: parsed.data.payment_method_id || null,
      created_by: auth.user.id,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Update supplier balance
  const { data: sup } = await db
    .from("suppliers")
    .select("current_balance")
    .eq("id", parsed.data.supplier_id)
    .single();

  if (sup) {
    await db
      .from("suppliers")
      .update({ current_balance: Number(sup.current_balance) - parsed.data.amount })
      .eq("id", parsed.data.supplier_id);
  }

  // Update purchase paid & outstanding if linked
  if (parsed.data.purchase_id) {
    const { data: pur } = await db
      .from("purchases")
      .select("paid_amount, total_amount")
      .eq("id", parsed.data.purchase_id)
      .single();
    if (pur) {
      const nextPaid = Number(pur.paid_amount) + parsed.data.amount;
      const nextOut = Math.max(0, Number(pur.total_amount) - nextPaid);
      await db
        .from("purchases")
        .update({ paid_amount: nextPaid, outstanding_amount: nextOut })
        .eq("id", parsed.data.purchase_id);
    }
  }

  await db.from("audit_logs").insert({
    user_id: auth.user.id,
    action: "supplier_payment_recorded",
    module: "payments",
    record_id: payment.id,
    new_value: payment,
  });

  return NextResponse.json({ payment }, { status: 201 });
}
