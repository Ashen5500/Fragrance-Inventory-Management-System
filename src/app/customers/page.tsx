import { getPageContext, AppShell } from "@/lib/page-guard";
import CustomersClient from "@/components/customers/customers-client";

export default async function CustomersPage() {
  const ctx = await getPageContext("/customers");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <CustomersClient />
    </AppShell>
  );
}
