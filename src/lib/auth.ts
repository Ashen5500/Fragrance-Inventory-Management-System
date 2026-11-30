import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { hasPermission, ROLE_PERMISSIONS } from "@/lib/domain/rbac";
import type { PermissionCode, StaffUser, UserRoleCode } from "@/types/database";

export async function getCurrentStaffUser(): Promise<StaffUser | null> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return null;

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;

  const db = createAdminSupabaseClient() ?? supabase;
  const { data: profile } = await db
    .from("users")
    .select(
      `
      id,
      role_id,
      full_name,
      email,
      phone,
      is_active,
      user_roles (
        code,
        name
      )
    `
    )
    .eq("id", user.id)
    .single();

  if (!profile || !profile.is_active) return null;

  const roleRecord = Array.isArray(profile.user_roles)
    ? profile.user_roles[0]
    : profile.user_roles;
  const roleCode = (roleRecord?.code ?? "cashier") as UserRoleCode;

  return {
    id: profile.id,
    role_id: profile.role_id,
    role_code: roleCode,
    role_name: roleRecord?.name ?? roleCode,
    full_name: profile.full_name,
    email: profile.email,
    phone: profile.phone,
    is_active: profile.is_active,
    permissions: ROLE_PERMISSIONS[roleCode] ?? [],
  };
}

export async function requireStaffApi(requiredPermission?: PermissionCode): Promise<
  | { ok: true; user: StaffUser; supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>> }
  | { ok: false; response: NextResponse }
> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Supabase is not configured. Add environment variables in .env.local." },
        { status: 503 }
      ),
    };
  }

  const staff = await getCurrentStaffUser();
  if (!staff) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  if (requiredPermission && !hasPermission(staff.role_code, requiredPermission, staff.permissions)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Forbidden: missing permission '${requiredPermission}'` },
        { status: 403 }
      ),
    };
  }

  return { ok: true, user: staff, supabase };
}
