import { notFound } from "next/navigation";
import { db } from "@/db";
import { orders, orderItems, shippingShipments } from "@/db/schema";
import AdminOrderDetailClient from "@/components/AdminOrderDetailClient";
import { eq } from "drizzle-orm";
import { getAdminSession } from "@/lib/auth";
import { redirect } from "next/navigation";

export const revalidate = 0;

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminOrderDetailPage({ params }: PageProps) {
  if (!(await getAdminSession())) redirect("/admin/login");

  const { id } = await params;
  const orderId = parseInt(id, 10);

  if (isNaN(orderId)) {
    notFound();
  }

  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);

  if (!order) {
    notFound();
  }

  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id));

  const [shipment] = await db
    .select({
      id: shippingShipments.id,
      orderId: shippingShipments.orderId,
      provider: shippingShipments.provider,
      trackingNumber: shippingShipments.trackingNumber,
      status: shippingShipments.status,
      providerStatus: shippingShipments.providerStatus,
      failurePhase: shippingShipments.failurePhase,
      retryable: shippingShipments.retryable,
      attemptCount: shippingShipments.attemptCount,
      lastError: shippingShipments.lastError,
      lastSyncedAt: shippingShipments.lastSyncedAt,
      createdAt: shippingShipments.createdAt,
      updatedAt: shippingShipments.updatedAt,
    })
    .from(shippingShipments)
    .where(eq(shippingShipments.orderId, order.id))
    .limit(1);

  const shipmentSummary = shipment ?? null;
  const fullOrder = {
    ...order,
    items,
  };

  return <AdminOrderDetailClient order={fullOrder} shipment={shipmentSummary} />;
}
