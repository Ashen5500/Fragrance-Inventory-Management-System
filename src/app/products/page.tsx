import { getPageContext, AppShell } from "@/lib/page-guard";
import ProductsClient from "@/components/products/products-client";

export default async function ProductsPage() {
  const ctx = await getPageContext("/products");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <ProductsClient userRole={ctx.user?.role_code ?? "cashier"} />
    </AppShell>
  );
}
