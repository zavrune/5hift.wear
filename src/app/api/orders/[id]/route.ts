import { NextResponse } from "next/server";
import { db } from "@/db";
import { productImageColumns, orders, orderItems, productVariants, products, productImages, shippingShipments } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import {
  applyOrderLifecycleUpdate,
  OrderLifecycleError,
  type OrderLifecyclePatch,
  type OrderLifecycleTransaction,
} from "@/lib/order-lifecycle";
import { and, eq, gte, sql } from "drizzle-orm";
import { submitOrderToDhd } from "@/lib/shipping/shipment-service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  const { id } = await params;
  const isNumeric = /^\d+$/.test(id);

  try {
    let orderQuery = db.select().from(orders).$dynamic();
    if (isNumeric) {
      orderQuery = orderQuery.where(eq(orders.id, parseInt(id, 10)));
    } else {
      orderQuery = orderQuery.where(eq(orders.orderNumber, id));
    }

    const [order] = await orderQuery.limit(1);

    if (!order) {
      return NextResponse.json({ error: "الطلب غير موجود" }, { status: 404 });
    }

    const items = await db
      .select({
        id: orderItems.id,
        orderId: orderItems.orderId,
        productId: orderItems.productId,
        variantId: orderItems.variantId,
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

    // Fetch primary images for items
    const productIds = items.map((it) => it.productId).filter(Boolean) as number[];
    let images: any[] = [];
    if (productIds.length > 0) {
      images = await db
        .select(productImageColumns)
        .from(productImages)
        .where(sql`${productImages.productId} IN ${productIds}`);
    }

    const itemsWithImages = items.map((it) => {
      const primaryImg = images.find((im) => im.productId === it.productId && im.isPrimary) ||
        images.find((im) => im.productId === it.productId);
      return {
        ...it,
        imageUrl: primaryImg ? primaryImg.imageUrl : null,
      };
    });

    return NextResponse.json({
      order: {
        ...order,
        items: itemsWithImages,
      },
    });
  } catch (err) {
    console.error("Order detail error:", err);
    return NextResponse.json({ error: "فشل تحميل تفاصيل الطلب" }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  const { id } = await params;
  const orderId = parseInt(id, 10);
  if (isNaN(orderId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const { status, internalNotes } = body;
    const patch: OrderLifecyclePatch = {
      status,
      ...(internalNotes === undefined ? {} : { internalNotes }),
    };

    let previousOrderStatus: string | null = null;
    const updated = await db.transaction(async (tx) => {
      const [lockedOrder] = await tx
        .select({ status: orders.status })
        .from(orders)
        .where(eq(orders.id, orderId))
        .limit(1)
        .for("update");
      previousOrderStatus = lockedOrder?.status ?? null;
      return applyOrderLifecycleUpdate(
        {
          lockOrder: async (id) => {
            const [order] = await tx
              .select()
              .from(orders)
              .where(eq(orders.id, id))
              .limit(1)
              .for("update");
            return order ?? null;
          },
          getOrderItems: (id) =>
            tx
              .select({ variantId: orderItems.variantId, quantity: orderItems.quantity })
              .from(orderItems)
              .where(eq(orderItems.orderId, id)),
          decrementStockIfAvailable: async (variantId, quantity) => {
            const [updatedVariant] = await tx
              .update(productVariants)
              .set({
                stock: sql`${productVariants.stock} - ${quantity}`,
                stockVersion: sql`${productVariants.stockVersion} + 1`,
              })
              .where(and(eq(productVariants.id, variantId), gte(productVariants.stock, quantity)))
              .returning({ id: productVariants.id });
            return Boolean(updatedVariant);
          },
          restoreStock: async (variantId, quantity) => {
            const [updatedVariant] = await tx
              .update(productVariants)
              .set({
                stock: sql`${productVariants.stock} + ${quantity}`,
                stockVersion: sql`${productVariants.stockVersion} + 1`,
              })
              .where(eq(productVariants.id, variantId))
              .returning({ id: productVariants.id });
            return Boolean(updatedVariant);
          },
          canCancel: async (id) => {
            const [shipment] = await tx
              .select({ status: shippingShipments.status, retryable: shippingShipments.retryable })
              .from(shippingShipments)
              .where(eq(shippingShipments.orderId, id))
              .limit(1);
            return !shipment || (shipment.status === "failed" && shipment.retryable);
          },
          updateOrder: async (id, update) => {
            const [updatedOrder] = await tx
              .update(orders)
              .set({
                status: update.status,
                stockDeducted: update.stockDeducted,
                updatedAt: update.updatedAt,
                ...(update.internalNotes === undefined ? {} : { internalNotes: update.internalNotes }),
              })
              .where(eq(orders.id, id))
              .returning();
            return updatedOrder ?? null;
          },
        } satisfies OrderLifecycleTransaction<typeof orders.$inferSelect>,
        orderId,
        patch,
      );
    });

    if (!updated) {
      return NextResponse.json({ error: "الطلب غير موجود" }, { status: 404 });
    }

    let shipment = null;
    let shippingMessage: string | undefined;
    if (
      (status === "confirmed" || status === "preparing")
      && updated.status === status
      && previousOrderStatus !== "confirmed"
      && previousOrderStatus !== "preparing"
    ) {
      try {
        const outcome = await submitOrderToDhd(orderId, "send");
        shipment = outcome.shipment;
        shippingMessage = outcome.message;
      } catch {
        // The order lifecycle is already committed. Keep its response independent from
        // the carrier; a durable shipment claim/result is shown on the order detail page.
        shippingMessage = "Order saved. DHD submission could not be completed; review the Shipping section before retrying.";
      }
    }

    return NextResponse.json({
      success: true,
      order: updated,
      ...(shipment ? { shipment } : {}),
      ...(shippingMessage ? { shippingMessage } : {}),
    });
  } catch (err) {
    if (err instanceof OrderLifecycleError) {
      if (err.code === "invalid-status") {
        return NextResponse.json({ error: "حالة الطلب غير صالحة" }, { status: 400 });
      }
      if (err.code === "insufficient-stock") {
        return NextResponse.json({ error: "الكمية المطلوبة غير متوفرة في المخزون" }, { status: 409 });
      }
      if (err.code === "missing-variant") {
        return NextResponse.json({ error: "أحد المنتجات لم يعد متوفراً لإعادة المخزون" }, { status: 409 });
      }
      if (err.code === "active-shipment") {
        return NextResponse.json({ error: "لا يمكن إلغاء الطلب بعد إنشاء شحنة لدى شركة التوصيل. راجع حالة الشحنة مع الناقل أولاً." }, { status: 409 });
      }
    }

    console.error("Order patch error:", err);
    return NextResponse.json({ error: "فشل تحديث الطلب" }, { status: 500 });
  }
}
