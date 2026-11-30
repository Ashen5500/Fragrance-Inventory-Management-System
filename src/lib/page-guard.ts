import { redirect } from "next/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getCurrentStaffUser } from "@/lib/auth";
import { canAccessRoute } from "@/lib/domain/rbac";
import { AppShell } from "@/components/layout/app-shell";
import type { StaffUser } from "@/types/database";

export async function getPageContext(requiredPath?: string): Promise<{
  configured: boolean;
  user: StaffUser | null;
  businessName: string;
  db: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>> | null;
}> {
  const { isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    redirect("/login");
  }

  const supabase = await createServerSupabaseClient();
  const user = await getCurrentStaffUser();

  if (!user) {
    redirect("/login");
  }

  if (requiredPath && !canAccessRoute(user.role_code, requiredPath)) {
    redirect("/dashboard");
  }

  const db = createAdminSupabaseClient() ?? supabase;
  let businessName = "Fragrance Asia";
  if (db) {
    const { data } = await db
      .from("business_settings")
      .select("business_name")
      .limit(1)
      .maybeSingle();
    if (data?.business_name) businessName = data.business_name;
  }

  return { configured: true, user, businessName, db };
}

export { AppShell };
