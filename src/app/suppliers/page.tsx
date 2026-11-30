import { getPageContext, AppShell } from "@/lib/page-guard";
import SuppliersClient from "@/components/suppliers/suppliers-client";

export default async function SuppliersPage() {
  const ctx = await getPageContext("/suppliers");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <SuppliersClient />
    </AppShell>
  );
}
