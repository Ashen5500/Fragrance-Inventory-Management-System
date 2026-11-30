import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const createUserSchema = z.object({
  full_name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  phone: z.string().optional().nullable(),
  role_id: z.string().uuid(),
});

export async function GET() {
  const auth = await requireStaffApi("users.manage");
  if (!auth.ok) return auth.response;

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const [usersRes, rolesRes, permsRes, auditRes] = await Promise.all([
    db.from("users").select("*, user_roles(id, code, name)").order("created_at", { ascending: false }),
    db.from("user_roles").select("*").order("name"),
    db.from("permissions").select("*").order("module"),
    db.from("audit_logs").select("*, users(full_name, email)").order("created_at", { ascending: false }).limit(80),
  ]);

  return NextResponse.json({
    users: usersRes.data ?? [],
    roles: rolesRes.data ?? [],
    permissions: permsRes.data ?? [],
    auditLogs: auditRes.data ?? [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("users.manage");
  if (!auth.ok) return auth.response;

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is required in .env.local to provision new staff accounts." },
      { status: 503 }
    );
  }

  const body = await req.json();
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid staff account fields" }, { status: 400 });
  }

  const { data: createdAuth, error: authErr } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
  });

  if (authErr || !createdAuth.user) {
    return NextResponse.json({ error: authErr?.message ?? "Failed to create auth user" }, { status: 400 });
  }

  const { data: profile, error: profErr } = await admin
    .from("users")
    .insert({
      id: createdAuth.user.id,
      role_id: parsed.data.role_id,
      full_name: parsed.data.full_name,
      email: parsed.data.email,
      phone: parsed.data.phone ?? null,
      is_active: true,
    })
    .select("*, user_roles(id, code, name)")
    .single();

  if (profErr) {
    return NextResponse.json({ error: profErr.message }, { status: 400 });
  }

  await admin.from("audit_logs").insert({
    user_id: auth.user.id,
    action: "staff_user_created",
    module: "users",
    record_id: profile.id,
    new_value: { email: profile.email, full_name: profile.full_name, role_id: profile.role_id },
  });

  return NextResponse.json({ user: profile }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireStaffApi("users.manage");
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const db = createAdminSupabaseClient() ?? auth.supabase;

  const { data, error } = await db
    .from("users")
    .update({
      role_id: body.role_id,
      is_active: body.is_active,
    })
    .eq("id", body.user_id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await db.from("audit_logs").insert({
    user_id: auth.user.id,
    action: "staff_user_updated",
    module: "users",
    record_id: body.user_id,
    new_value: body,
  });

  return NextResponse.json({ user: data });
}
