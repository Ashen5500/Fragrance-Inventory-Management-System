import { getPageContext, AppShell } from "@/lib/page-guard";
import ProductForm from "@/components/products/product-form";

export default async function CreateProductPage() {
  const ctx = await getPageContext("/products");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <ProductForm mode="create" />
    </AppShell>
  );
}
