import { getPageContext, AppShell } from "@/lib/page-guard";
import InventoryClient from "@/components/inventory/inventory-client";

export default async function InventoryPage() {
  const ctx = await getPageContext("/inventory");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <InventoryClient />
    </AppShell>
  );
}
