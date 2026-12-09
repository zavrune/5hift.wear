import { NextResponse } from "next/server";
import { db } from "@/db";
import { customers, orders } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { desc, ilike, or } from "drizzle-orm";

export async function GET(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search");

    let query = db.select().from(customers).$dynamic();

    if (search) {
      const s = `%${search.trim()}%`;
      query = query.where(
        or(
          ilike(customers.firstName, s),
          ilike(customers.lastName, s),
          ilike(customers.phone, s),
          ilike(customers.wilayaName, s),
          ilike(customers.commune, s)
        )
      );
    }

    const list = await query.orderBy(desc(customers.lastOrderAt)).limit(100);

    return NextResponse.json({ customers: list });
  } catch (err) {
    console.error("Customers error:", err);
    return NextResponse.json({ error: "فشل تحميل قائمة الزبائن" }, { status: 500 });
  }
}
