import { NextResponse } from "next/server";
import { db } from "@/db";
import { orders, orderItems, products, productVariants, wilayas, customers } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { validateVariantOrder } from "@/lib/order-validation";
import { createOrderAtomically, OrderNumberCollisionError } from "@/lib/order-number";
import { and, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";

class OrderCreationError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
    this.name = "OrderCreationError";
  }
}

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

    if (
      typeof firstName !== "string" || !firstName.trim()
      || typeof lastName !== "string" || !lastName.trim()
      || typeof phone !== "string" || !phone.trim()
      || wilayaCode === undefined || wilayaCode === null || wilayaCode === ""
      || typeof commune !== "string" || !commune.trim()
      || typeof deliveryMethod !== "string"
    ) {
      return NextResponse.json(
        { error: "يرجى ملء جميع بيانات التوصيل الإلزامية (الاسم، اللقب، الهاتف، الولاية، والبلدية)" },
        { status: 400 }
      );
    }

    if (!productId || typeof size !== "string" || !size.trim() || typeof color !== "string" || !color.trim()) {
      return NextResponse.json(
        { error: "يرجى اختيار المقاس واللون المناسبين" },
        { status: 400 }
      );
    }

    const parsedProductId = Number.parseInt(String(productId), 10);
    const parsedQty = Number.parseInt(String(quantity), 10);
    if (!Number.isSafeInteger(parsedProductId) || parsedProductId <= 0 || !Number.isSafeInteger(parsedQty) || parsedQty <= 0) {
      return NextResponse.json({ error: "معرف المنتج أو الكمية غير صالحة" }, { status: 400 });
    }

    const cleanPhone = phone.replace(/\s+/g, "").replace(/^(\+213|00213)/, "0");
    const phoneRegex = /^0(5|6|7|2)[0-9]{8}$/;
    if (!phoneRegex.test(cleanPhone)) {
      return NextResponse.json(
        { error: "يرجى إدخال رقم هاتف جزائري صحيح مكون من 10 أرقام (مثال: 0550123456)" },
        { status: 400 }
      );
    }

    if (deliveryMethod !== "home" && deliveryMethod !== "office") {
      return NextResponse.json({ error: "طريقة التوصيل المختارة غير صحيحة" }, { status: 400 });
    }

    const cleanFirstName = firstName.trim();
    const cleanLastName = lastName.trim();
    const cleanCommune = commune.trim();
    const cleanAddress = typeof address === "string" ? address.trim() : "";
    const cleanNotes = typeof notes === "string" ? notes.trim() : "";
    const cleanSize = size.trim();
    const cleanColor = color.trim();
    const parsedWilayaCode = Number.parseInt(String(wilayaCode), 10);
    if (!Number.isSafeInteger(parsedWilayaCode) || parsedWilayaCode <= 0) {
      return NextResponse.json({ error: "الولاية المحددة غير صحيحة" }, { status: 400 });
    }

    const creation = await createOrderAtomically(
      db,
      async (tx, orderNumber) => {
        // Lock the same product/variant rows as Admin edits so checkout cannot
        // create an item while a variant is being removed or reclassified.
        const [product] = await tx
          .select()
          .from(products)
          .where(eq(products.id, parsedProductId))
          .limit(1)
          .for("update");
        if (!product || product.status !== "active") {
          throw new OrderCreationError("المنتج المطلوب غير متوفر حالياً");
        }

        const [variant] = await tx
          .select()
          .from(productVariants)
          .where(and(
            eq(productVariants.productId, product.id),
            eq(productVariants.size, cleanSize),
            or(eq(productVariants.colorNameAr, cleanColor), eq(productVariants.colorNameEn, cleanColor)),
          ))
          .limit(1)
          .for("update");

        const variantValidation = validateVariantOrder(variant, parsedQty);
        if (!variantValidation.ok) {
          const error = variantValidation.reason === "missing"
            ? "المقاس واللون المختاران غير متوفرين لهذا المنتج"
            : `عذراً، الكمية المتوفرة حالياً في هذا المقاس واللون هي ${variantValidation.availableStock} فقط`;
          throw new OrderCreationError(error);
        }
        const selectedVariant = variantValidation.variant;

        const [wilaya] = await tx
          .select()
          .from(wilayas)
          .where(eq(wilayas.code, parsedWilayaCode))
          .limit(1);
        if (!wilaya) throw new OrderCreationError("الولاية المحددة غير صحيحة");
        if (!wilaya.isDeliveryActive) {
          throw new OrderCreationError("التوصيل إلى هذه الولاية متوقف مؤقتاً، يرجى التواصل معنا للاستفسار");
        }

        const deliveryPrice = deliveryMethod === "office" ? wilaya.officePrice : wilaya.homePrice;
        if (deliveryPrice === null) {
          throw new OrderCreationError("طريقة التوصيل المختارة غير متاحة أو لم يتم تأكيد سعرها لهذه الولاية");
        }

        const unitPrice = product.discountPrice || product.price;
        const subtotal = unitPrice * parsedQty;
        const totalPrice = subtotal + deliveryPrice;

        const [createdOrder] = await tx
          .insert(orders)
          .values({
            orderNumber,
            firstName: cleanFirstName,
            lastName: cleanLastName,
            phone: cleanPhone,
            wilayaCode: wilaya.code,
            wilayaName: wilaya.nameAr,
            commune: cleanCommune,
            deliveryMethod,
            address: cleanAddress || null,
            notes: cleanNotes || null,
            subtotal,
            deliveryPrice,
            totalPrice,
            status: "pending",
            stockDeducted: false,
            internalNotes: null,
          })
          .onConflictDoNothing({ target: orders.orderNumber })
          .returning();

        if (!createdOrder) return null;

        return {
          createdOrder,
          item: {
            orderId: createdOrder.id,
            productId: product.id,
            variantId: selectedVariant.id,
            productNameAr: product.nameAr,
            productNameEn: product.nameEn,
            colorName: cleanColor,
            colorHex: selectedVariant.colorHex,
            size: cleanSize,
            price: unitPrice,
            quantity: parsedQty,
            totalPrice: subtotal,
          },
          customer: {
            firstName: cleanFirstName,
            lastName: cleanLastName,
            phone: cleanPhone,
            wilayaCode: wilaya.code,
            wilayaName: wilaya.nameAr,
            commune: cleanCommune,
            address: cleanAddress,
            totalPrice,
          },
        };
      },
      async (tx, context) => {
        await tx.insert(orderItems).values(context.item);
      },
    );

    // Customer synchronization remains best-effort and cannot break the committed order.
    try {
      const customerData = creation.order.customer;
      const [existingCustomer] = await db
        .select()
        .from(customers)
        .where(eq(customers.phone, cleanPhone))
        .limit(1);

      if (existingCustomer) {
        await db
          .update(customers)
          .set({
            firstName: customerData.firstName,
            lastName: customerData.lastName,
            wilayaCode: customerData.wilayaCode,
            wilayaName: customerData.wilayaName,
            commune: customerData.commune,
            address: customerData.address || existingCustomer.address,
            ordersCount: existingCustomer.ordersCount + 1,
            totalSpent: existingCustomer.totalSpent + customerData.totalPrice,
            lastOrderAt: new Date(),
          })
          .where(eq(customers.id, existingCustomer.id));
      } else {
        await db.insert(customers).values({
          firstName: customerData.firstName,
          lastName: customerData.lastName,
          phone: customerData.phone,
          wilayaCode: customerData.wilayaCode,
          wilayaName: customerData.wilayaName,
          commune: customerData.commune,
          address: customerData.address || null,
          ordersCount: 1,
          totalSpent: customerData.totalPrice,
          lastOrderAt: new Date(),
        });
      }
    } catch (customerError) {
      console.warn("Customer record sync non-fatal error:", customerError);
    }

    return NextResponse.json({
      success: true,
      orderNumber: creation.orderNumber,
      order: creation.order.createdOrder,
    });
  } catch (err) {
    if (err instanceof OrderCreationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof OrderNumberCollisionError) {
      return NextResponse.json(
        { error: "تعذر إنشاء رقم فريد للطلب حالياً. يرجى المحاولة مجدداً." },
        { status: 503 },
      );
    }
    console.error("Order creation error:", err);
    return NextResponse.json(
      { error: "حدث خطأ أثناء تسجيل طلبك، يرجى المحاولة مرة أخرى أو الاتصال بنا" },
      { status: 500 }
    );
  }
}
