import { NextResponse } from "next/server";
import { db } from "@/db";
import { orders, orderItems } from "@/db/schema";
import { and, eq, or } from "drizzle-orm";

export async function POST(request: Request) {
  try {
    const { orderNumber, phone } = await request.json();

    if (!orderNumber && !phone) {
      return NextResponse.json(
        { error: "يرجى إدخال رقم الطلب أو رقم الهاتف" },
        { status: 400 }
      );
    }

    const conditions = [];

    if (orderNumber) {
      conditions.push(eq(orders.orderNumber, orderNumber.trim().toUpperCase()));
    }

    if (phone) {
      const cleanPhone = phone.replace(/\s+/g, "").replace(/^(\+213|00213)/, "0");
      conditions.push(eq(orders.phone, cleanPhone));
    }

    const [order] = await db
      .select()
      .from(orders)
      .where(and(...conditions))
      .limit(1);

    if (!order) {
      return NextResponse.json(
        { error: "لم يتم العثور على طلب مطابق للمعلومات المدخلة. يرجى التحقق وإعادة المحاولة." },
        { status: 404 }
      );
    }

    const items = await db
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id));

    return NextResponse.json({
      success: true,
      order: {
        orderNumber: order.orderNumber,
        firstName: order.firstName,
        lastName: order.lastName,
        wilayaName: order.wilayaName,
        commune: order.commune,
        deliveryMethod: order.deliveryMethod,
        totalPrice: order.totalPrice,
        deliveryPrice: order.deliveryPrice,
        subtotal: order.subtotal,
        status: order.status,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
        items,
      },
    });
  } catch (err) {
    console.error("Track order error:", err);
    return NextResponse.json({ error: "فشل البحث عن الطلب" }, { status: 500 });
  }
}
