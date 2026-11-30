import { getPageContext, AppShell } from "@/lib/page-guard";
import SalesClient from "@/components/sales/sales-client";

export default async function SalesPage() {
  const ctx = await getPageContext("/sales");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <SalesClient />
    </AppShell>
  );
}
