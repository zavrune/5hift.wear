import { db } from "@/db";
import { orderItems, orders } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { createOrderTrackingHandler } from "@/lib/order-tracking";
import { getTrackingClientIp } from "@/lib/order-tracking-rate-limit";
import { checkOrderTrackingRateLimit } from "@/lib/order-tracking-rate-limit-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const postTrackingRequest = createOrderTrackingHandler({
  getClientIp: (request) => getTrackingClientIp(request.headers),
  checkRateLimit: checkOrderTrackingRateLimit,
  findOrder: async (orderNumber, phone) => {
    // Both values are mandatory; a match on either one alone is never queried.
    const [order] = await db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        firstName: orders.firstName,
        lastName: orders.lastName,
        phone: orders.phone,
        wilayaName: orders.wilayaName,
        commune: orders.commune,
        deliveryMethod: orders.deliveryMethod,
        address: orders.address,
        notes: orders.notes,
        subtotal: orders.subtotal,
        deliveryPrice: orders.deliveryPrice,
        totalPrice: orders.totalPrice,
        status: orders.status,
        createdAt: orders.createdAt,
        updatedAt: orders.updatedAt,
      })
      .from(orders)
      .where(and(eq(orders.orderNumber, orderNumber), eq(orders.phone, phone)))
      .limit(1);

    if (!order) return null;

    const items = await db
      .select({
        id: orderItems.id,
        productNameAr: orderItems.productNameAr,
        productNameEn: orderItems.productNameEn,
        colorName: orderItems.colorName,
        colorHex: orderItems.colorHex,
        size: orderItems.size,
        price: orderItems.price,
        quantity: orderItems.quantity,
        totalPrice: orderItems.totalPrice,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id));

    const { id: _id, ...publicOrder } = order;
    return { ...publicOrder, items };
  },
});

export async function POST(request: Request) {
  return postTrackingRequest(request);
}
