import { getPageContext, AppShell } from "@/lib/page-guard";
import PurchaseCreateClient from "@/components/purchases/purchase-create-client";

export default async function CreatePurchasePage() {
  const ctx = await getPageContext("/purchases");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <PurchaseCreateClient />
    </AppShell>
  );
}
