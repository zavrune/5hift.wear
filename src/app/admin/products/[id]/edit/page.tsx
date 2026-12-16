import { notFound } from "next/navigation";
import { db } from "@/db";
import { productImageColumns, products, productImages, productVariants } from "@/db/schema";
import AdminProductForm from "@/components/AdminProductForm";
import { eq } from "drizzle-orm";
import { getAdminSession } from "@/lib/auth";
import { redirect } from "next/navigation";

export const revalidate = 0;

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EditProductPage({ params }: PageProps) {
  if (!(await getAdminSession())) redirect("/admin/login");

  const { id } = await params;
  const productId = parseInt(id, 10);

  if (isNaN(productId)) {
    notFound();
  }

  const [product] = await db
    .select()
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);

  if (!product) {
    notFound();
  }

  const images = await db
    .select(productImageColumns)
    .from(productImages)
    .where(eq(productImages.productId, product.id))
    .orderBy(productImages.displayOrder);

  const variants = await db
    .select()
    .from(productVariants)
    .where(eq(productVariants.productId, product.id));

  const fullProduct = {
    ...product,
    images,
    variants,
  };

  return <AdminProductForm initialProduct={fullProduct} />;
}
