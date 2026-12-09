import { NextResponse } from "next/server";
import { db } from "@/db";
import { orders, products, productVariants, customers } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { count, desc, eq, ne, sql } from "drizzle-orm";

export async function GET() {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  try {
    const [totalOrdersRes] = await db.select({ val: count() }).from(orders);
    const [pendingRes] = await db
      .select({ val: count() })
      .from(orders)
      .where(eq(orders.status, "pending"));
    const [confirmedRes] = await db
      .select({ val: count() })
      .from(orders)
      .where(eq(orders.status, "confirmed"));
    const [preparingRes] = await db
      .select({ val: count() })
      .from(orders)
      .where(eq(orders.status, "preparing"));
    const [shippedRes] = await db
      .select({ val: count() })
      .from(orders)
      .where(eq(orders.status, "shipped"));
    const [deliveredRes] = await db
      .select({ val: count() })
      .from(orders)
      .where(eq(orders.status, "delivered"));
    const [cancelledRes] = await db
      .select({ val: count() })
      .from(orders)
      .where(eq(orders.status, "cancelled"));

    // Total sales (exclude cancelled)
    const [salesRes] = await db
      .select({
        total: sql<number>`COALESCE(SUM(${orders.totalPrice}), 0)::int`,
      })
      .from(orders)
      .where(ne(orders.status, "cancelled"));

    // Products and variants count
    const [productCountRes] = await db.select({ val: count() }).from(products);
    const [customerCountRes] = await db.select({ val: count() }).from(customers);

    // Low stock count (<= 5)
    const [lowStockRes] = await db
      .select({ val: count() })
      .from(productVariants)
      .where(sql`${productVariants.stock} <= 5`);

    // Recent orders (last 8)
    const recentOrders = await db
      .select()
      .from(orders)
      .orderBy(desc(orders.createdAt))
      .limit(8);

    // Top Wilayas by orders
    const topWilayas = await db
      .select({
        wilayaName: orders.wilayaName,
        orderCount: count(),
        totalRevenue: sql<number>`COALESCE(SUM(${orders.totalPrice}), 0)::int`,
      })
      .from(orders)
      .where(ne(orders.status, "cancelled"))
      .groupBy(orders.wilayaName)
      .orderBy(desc(count()))
      .limit(6);

    return NextResponse.json({
      stats: {
        totalOrders: totalOrdersRes.val,
        pendingOrders: pendingRes.val,
        confirmedOrders: confirmedRes.val,
        preparingOrders: preparingRes.val,
        shippedOrders: shippedRes.val,
        deliveredOrders: deliveredRes.val,
        cancelledOrders: cancelledRes.val,
        totalSales: salesRes.total || 0,
        totalProducts: productCountRes.val,
        totalCustomers: customerCountRes.val,
        lowStockCount: lowStockRes.val,
      },
      recentOrders,
      topWilayas,
    });
  } catch (err) {
    console.error("Stats error:", err);
    return NextResponse.json({ error: "فشل تحميل الإحصائيات" }, { status: 500 });
  }
}
