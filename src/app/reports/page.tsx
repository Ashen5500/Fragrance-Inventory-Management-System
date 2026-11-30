import { getPageContext, AppShell } from "@/lib/page-guard";
import ReportsClient from "@/components/reports/reports-client";

export default async function ReportsPage() {
  const ctx = await getPageContext("/reports");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <ReportsClient />
    </AppShell>
  );
}
