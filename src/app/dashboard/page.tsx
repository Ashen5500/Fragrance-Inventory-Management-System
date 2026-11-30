import { getPageContext, AppShell } from "@/lib/page-guard";
import DashboardClient from "@/components/dashboard/dashboard-client";

export default async function DashboardPage() {
  const ctx = await getPageContext("/dashboard");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <DashboardClient />
    </AppShell>
  );
}
