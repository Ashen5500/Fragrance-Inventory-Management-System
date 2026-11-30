import { getPageContext, AppShell } from "@/lib/page-guard";
import DecantProductionClient from "@/components/decants/decant-production-client";

export default async function DecantProductionPage() {
  const ctx = await getPageContext("/decants");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <DecantProductionClient />
    </AppShell>
  );
}
