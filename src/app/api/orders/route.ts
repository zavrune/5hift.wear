import { NextResponse } from "next/server";
import { db } from "@/db";
import { orders, orderItems, products, productVariants, wilayas, customers } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { validateVariantOrder } from "@/lib/order-validation";
import { and, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";

export async function GET(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search");
    const status = searchParams.get("status");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const limit = parseInt(searchParams.get("limit") || "100", 10);
    const offset = parseInt(searchParams.get("offset") || "0", 10);

    const conditions = [];

    if (status && status !== "all") {
      conditions.push(eq(orders.status, status));
    }

    if (search) {
      const s = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(orders.orderNumber, s),
          ilike(orders.firstName, s),
          ilike(orders.lastName, s),
          ilike(orders.phone, s),
          ilike(orders.wilayaName, s),
          ilike(orders.commune, s)
        )
      );
    }

    if (startDate) {
      conditions.push(gte(orders.createdAt, new Date(startDate)));
    }

    if (endDate) {
      // include the entire end date day
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      conditions.push(lte(orders.createdAt, end));
    }

    let query = db.select().from(orders).$dynamic();

    if (conditions.length > 0) {
      query = query.where(and(...conditions));
    }

    const orderList = await query
      .orderBy(desc(orders.createdAt))
      .limit(limit)
      .offset(offset);

    if (orderList.length === 0) {
      return NextResponse.json({ orders: [], total: 0 });
    }

    const orderIds = orderList.map((o) => o.id);

    const items = await db
      .select()
      .from(orderItems)
      .where(sql`${orderItems.orderId} IN ${orderIds}`);

    const result = orderList.map((order) => ({
      ...order,
      items: items.filter((item) => item.orderId === order.id),
    }));

    return NextResponse.json({ orders: result });
  } catch (err) {
    console.error("Fetch orders error:", err);
    return NextResponse.json({ error: "Failed to fetch orders" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      productId,
      size,
      color,
      quantity = 1,
      firstName,
      lastName,
      phone,
      wilayaCode,
      commune,
      deliveryMethod,
      address = "",
      notes = "",
    } = body;

    // Required field validation
    if (!firstName || !lastName || !phone || !wilayaCode || !commune || !deliveryMethod) {
      return NextResponse.json(
        { error: "يرجى ملء جميع بيانات التوصيل الإلزامية (الاسم، اللقب، الهاتف، الولاية، والبلدية)" },
        { status: 400 }
      );
    }

    if (!productId || !size || !color) {
      return NextResponse.json(
        { error: "يرجى اختيار المقاس واللون المناسبين" },
        { status: 400 }
      );
    }

    const parsedQty = Math.max(1, parseInt(quantity, 10) || 1);

    // Validate Algerian Phone Number: 10 digits starting with 05, 06, or 07 (or 02, etc.)
    const cleanPhone = phone.replace(/\s+/g, "").replace(/^(\+213|00213)/, "0");
    const phoneRegex = /^0(5|6|7|2)[0-9]{8}$/;
    if (!phoneRegex.test(cleanPhone)) {
      return NextResponse.json(
        { error: "يرجى إدخال رقم هاتف جزائري صحيح مكون من 10 أرقام (مثال: 0550123456)" },
        { status: 400 }
      );
    }

    // Fetch product
    const [product] = await db
      .select()
      .from(products)
      .where(eq(products.id, parseInt(productId, 10)))
      .limit(1);

    if (!product || product.status !== "active") {
      return NextResponse.json({ error: "المنتج المطلوب غير متوفر حالياً" }, { status: 400 });
    }

    // Fetch variant and check stock
    const [variant] = await db
      .select()
      .from(productVariants)
      .where(
        and(
          eq(productVariants.productId, product.id),
          eq(productVariants.size, size),
          or(eq(productVariants.colorNameAr, color), eq(productVariants.colorNameEn, color))
        )
      )
      .limit(1);

    const variantValidation = validateVariantOrder(variant, parsedQty);
    if (!variantValidation.ok) {
      const error = variantValidation.reason === "missing"
        ? "المقاس واللون المختاران غير متوفرين لهذا المنتج"
        : `عذراً، الكمية المتوفرة حالياً في هذا المقاس واللون هي ${variantValidation.availableStock} فقط`;
      return NextResponse.json({ error }, { status: 400 });
    }
    const selectedVariant = variantValidation.variant;

    // Fetch Wilaya
    const parsedWilayaCode = parseInt(wilayaCode, 10);
    const [wilaya] = await db
      .select()
      .from(wilayas)
      .where(eq(wilayas.code, parsedWilayaCode))
      .limit(1);

    if (!wilaya) {
      return NextResponse.json({ error: "الولاية المحددة غير صحيحة" }, { status: 400 });
    }

    if (!wilaya.isDeliveryActive) {
      return NextResponse.json(
        { error: "التوصيل إلى هذه الولاية متوقف مؤقتاً، يرجى التواصل معنا للاستفسار" },
        { status: 400 }
      );
    }

    // Calculate Delivery Price
    const deliveryPrice =
      deliveryMethod === "office" ? wilaya.officePrice : wilaya.homePrice;
    if (deliveryPrice === null) {
      return NextResponse.json(
        { error: "طريقة التوصيل المختارة غير متاحة أو لم يتم تأكيد سعرها لهذه الولاية" },
        { status: 400 }
      );
    }

    // Calculate item pricing
    const unitPrice = product.discountPrice || product.price;
    const subtotal = unitPrice * parsedQty;
    const totalPrice = subtotal + deliveryPrice;

    // Generate unique order number
    const dateStr = new Date().toISOString().slice(2, 7).replace("-", "");
    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    const orderNumber = `5HIFT-${dateStr}-${randomDigits}`;

    // Create Order
    const [createdOrder] = await db
      .insert(orders)
      .values({
        orderNumber,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: cleanPhone,
        wilayaCode: wilaya.code,
        wilayaName: wilaya.nameAr,
        commune: commune.trim(),
        deliveryMethod: deliveryMethod === "office" ? "office" : "home",
        address: address?.trim() || null,
        notes: notes?.trim() || null,
        subtotal,
        deliveryPrice,
        totalPrice,
        status: "pending",
        stockDeducted: false,
        internalNotes: null,
      })
      .returning();

    // Create Order Item
    await db.insert(orderItems).values({
      orderId: createdOrder.id,
      productId: product.id,
      variantId: selectedVariant.id,
      productNameAr: product.nameAr,
      productNameEn: product.nameEn,
      colorName: color,
      colorHex: selectedVariant.colorHex,
      size: size,
      price: unitPrice,
      quantity: parsedQty,
      totalPrice: subtotal,
    });

    // Update or Insert Customer
    try {
      const [existingCustomer] = await db
        .select()
        .from(customers)
        .where(eq(customers.phone, cleanPhone))
        .limit(1);

      if (existingCustomer) {
        await db
          .update(customers)
          .set({
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            wilayaCode: wilaya.code,
            wilayaName: wilaya.nameAr,
            commune: commune.trim(),
            address: address?.trim() || existingCustomer.address,
            ordersCount: existingCustomer.ordersCount + 1,
            totalSpent: existingCustomer.totalSpent + totalPrice,
            lastOrderAt: new Date(),
          })
          .where(eq(customers.id, existingCustomer.id));
      } else {
        await db.insert(customers).values({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: cleanPhone,
          wilayaCode: wilaya.code,
          wilayaName: wilaya.nameAr,
          commune: commune.trim(),
          address: address?.trim() || null,
          ordersCount: 1,
          totalSpent: totalPrice,
          lastOrderAt: new Date(),
        });
      }
    } catch (cErr) {
      console.warn("Customer record sync non-fatal error:", cErr);
    }

    return NextResponse.json({
      success: true,
      orderNumber: createdOrder.orderNumber,
      order: createdOrder,
    });
  } catch (err) {
    console.error("Order creation error:", err);
    return NextResponse.json(
      { error: "حدث خطأ أثناء تسجيل طلبك، يرجى المحاولة مرة أخرى أو الاتصال بنا" },
      { status: 500 }
    );
  }
}
