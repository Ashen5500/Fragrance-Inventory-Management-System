import { getPageContext, AppShell } from "@/lib/page-guard";
import SettingsClient from "@/components/settings/settings-client";

export default async function SettingsPage() {
  const ctx = await getPageContext("/settings");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <SettingsClient userRole={ctx.user?.role_code ?? "manager"} />
    </AppShell>
  );
}
