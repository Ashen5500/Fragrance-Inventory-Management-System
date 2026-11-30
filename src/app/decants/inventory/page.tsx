import { getPageContext, AppShell } from "@/lib/page-guard";
import DecantInventoryClient from "@/components/decants/decant-inventory-client";

export default async function DecantInventoryPage() {
  const ctx = await getPageContext("/decants");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <DecantInventoryClient />
    </AppShell>
  );
}
