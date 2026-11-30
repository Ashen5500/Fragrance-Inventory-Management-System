import { getPageContext, AppShell } from "@/lib/page-guard";
import MovementsClient from "@/components/inventory/movements-client";

export default async function StockMovementsPage() {
  const ctx = await getPageContext("/inventory");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <MovementsClient />
    </AppShell>
  );
}
