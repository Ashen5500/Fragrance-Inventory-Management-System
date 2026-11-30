import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const customerPaymentSchema = z.object({
  customer_id: z.string().uuid(),
  sale_id: z.string().uuid().optional().nullable(),
  payment_date: z.string().optional(),
  amount: z.coerce.number().positive(),
  payment_method_id: z.string().uuid().optional().nullable(),
  reference_number: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("payments.manage");
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = customerPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid customer payment" }, { status: 400 });
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const payNum = `CPAY-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random()
    .toString(36)
    .slice(2, 7)
    .toUpperCase()}`;

  const { data: payment, error } = await db
    .from("customer_payments")
    .insert({
      payment_number: payNum,
      ...parsed.data,
      sale_id: parsed.data.sale_id || null,
      payment_method_id: parsed.data.payment_method_id || null,
      created_by: auth.user.id,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const { data: cust } = await db
    .from("customers")
    .select("outstanding_balance")
    .eq("id", parsed.data.customer_id)
    .single();

  if (cust) {
    await db
      .from("customers")
      .update({
        outstanding_balance: Math.max(0, Number(cust.outstanding_balance) - parsed.data.amount),
      })
      .eq("id", parsed.data.customer_id);
  }

  if (parsed.data.sale_id) {
    const { data: sale } = await db
      .from("sales")
      .select("paid_amount, total_amount")
      .eq("id", parsed.data.sale_id)
      .single();
    if (sale) {
      const nextPaid = Number(sale.paid_amount) + parsed.data.amount;
      const nextDue = Math.max(0, Number(sale.total_amount) - nextPaid);
      await db
        .from("sales")
        .update({
          paid_amount: nextPaid,
          balance_due: nextDue,
          payment_status: nextDue <= 0 ? "paid" : "partial",
        })
        .eq("id", parsed.data.sale_id);
    }
  }

  await db.from("audit_logs").insert({
    user_id: auth.user.id,
    action: "customer_payment_recorded",
    module: "payments",
    record_id: payment.id,
    new_value: payment,
  });

  return NextResponse.json({ payment }, { status: 201 });
}
