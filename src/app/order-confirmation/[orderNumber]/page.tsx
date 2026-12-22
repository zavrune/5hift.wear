import OrderConfirmationClient from "@/components/OrderConfirmationClient";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ orderNumber: string }>;
}

export default async function OrderConfirmationPage({ params }: PageProps) {
  const { orderNumber } = await params;
  return <OrderConfirmationClient orderNumber={orderNumber} />;
}
