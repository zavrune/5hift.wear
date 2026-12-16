import { NextResponse } from "next/server";
import { db } from "@/db";
import { productImageColumns, orders, orderItems, productVariants, products, productImages } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { eq, sql } from "drizzle-orm";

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

    const [order] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);

    if (!order) {
      return NextResponse.json({ error: "الطلب غير موجود" }, { status: 404 });
    }

    const updateFields: Record<string, any> = {
      updatedAt: new Date(),
    };

    if (internalNotes !== undefined) {
      updateFields.internalNotes = internalNotes;
    }

    if (status && status !== order.status) {
      const validStatuses = ["pending", "confirmed", "preparing", "shipped", "delivered", "cancelled"];
      if (!validStatuses.includes(status)) {
        return NextResponse.json({ error: "حالة الطلب غير صالحة" }, { status: 400 });
      }

      updateFields.status = status;

      // INVENTORY DECREASE LOGIC:
      // When moving to confirmed/preparing/shipped/delivered and stock was not yet deducted:
      const isConfirmedState = ["confirmed", "preparing", "shipped", "delivered"].includes(status);
      if (isConfirmedState && !order.stockDeducted) {
        const items = await db
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, order.id));

        for (const item of items) {
          if (item.variantId) {
            await db
              .update(productVariants)
              .set({
                stock: sql`GREATEST(0, ${productVariants.stock} - ${item.quantity})`,
              })
              .where(eq(productVariants.id, item.variantId));
          }
        }
        updateFields.stockDeducted = true;
      }

      // INVENTORY RESTORATION LOGIC:
      // If moving to cancelled AND stock was deducted, restore stock once and set stockDeducted = false:
      if (status === "cancelled" && order.stockDeducted) {
        const items = await db
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, order.id));

        for (const item of items) {
          if (item.variantId) {
            await db
              .update(productVariants)
              .set({
                stock: sql`${productVariants.stock} + ${item.quantity}`,
              })
              .where(eq(productVariants.id, item.variantId));
          }
        }
        updateFields.stockDeducted = false;
      }
    }

    const [updated] = await db
      .update(orders)
      .set(updateFields)
      .where(eq(orders.id, orderId))
      .returning();

    return NextResponse.json({ success: true, order: updated });
  } catch (err) {
    console.error("Order patch error:", err);
    return NextResponse.json({ error: "فشل تحديث الطلب" }, { status: 500 });
  }
}
