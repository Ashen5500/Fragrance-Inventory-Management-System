import { getPageContext, AppShell } from "@/lib/page-guard";
import PurchasesClient from "@/components/purchases/purchases-client";

export default async function PurchasesPage() {
  const ctx = await getPageContext("/purchases");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <PurchasesClient />
    </AppShell>
  );
}
