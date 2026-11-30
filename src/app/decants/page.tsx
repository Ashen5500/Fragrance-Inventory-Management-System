import { getPageContext, AppShell } from "@/lib/page-guard";
import DecantsOverviewClient from "@/components/decants/decants-overview-client";

export default async function DecantsPage() {
  const ctx = await getPageContext("/decants");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <DecantsOverviewClient />
    </AppShell>
  );
}
