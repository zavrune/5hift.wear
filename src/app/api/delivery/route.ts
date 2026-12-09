import { NextResponse } from "next/server";
import { db } from "@/db";
import { wilayas } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { asc, eq } from "drizzle-orm";

export async function GET() {
  try {
    const list = await db.select().from(wilayas).orderBy(asc(wilayas.code));
    const formatted = list.map((w) => ({
      ...w,
      communes: w.communes ? JSON.parse(w.communes) : [],
    }));
    return NextResponse.json({ wilayas: formatted });
  } catch (err) {
    console.error("Fetch wilayas error:", err);
    return NextResponse.json({ error: "Failed to fetch wilayas" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بالقيام بهذه العملية" }, { status: 401 });
  }

  try {
    const body = await request.json();

    // Check if bulk update or single update
    if (body.bulk && Array.isArray(body.updates)) {
      for (const item of body.updates) {
        await db
          .update(wilayas)
          .set({
            homePrice: parseInt(item.homePrice, 10),
            officePrice: parseInt(item.officePrice, 10),
            isDeliveryActive: item.isDeliveryActive !== undefined ? Boolean(item.isDeliveryActive) : true,
          })
          .where(eq(wilayas.code, item.code));
      }
      return NextResponse.json({ success: true, count: body.updates.length });
    }

    const { code, homePrice, officePrice, isDeliveryActive, communes } = body;
    const wilayaCode = parseInt(code, 10);
    if (isNaN(wilayaCode)) {
      return NextResponse.json({ error: "رقم الولاية غير صحيح" }, { status: 400 });
    }

    const updateData: Record<string, any> = {};
    if (homePrice !== undefined) updateData.homePrice = parseInt(homePrice, 10);
    if (officePrice !== undefined) updateData.officePrice = parseInt(officePrice, 10);
    if (isDeliveryActive !== undefined) updateData.isDeliveryActive = Boolean(isDeliveryActive);
    if (communes !== undefined) updateData.communes = JSON.stringify(communes);

    const [updated] = await db
      .update(wilayas)
      .set(updateData)
      .where(eq(wilayas.code, wilayaCode))
      .returning();

    return NextResponse.json({
      success: true,
      wilaya: {
        ...updated,
        communes: updated.communes ? JSON.parse(updated.communes) : [],
      },
    });
  } catch (err) {
    console.error("Update wilaya error:", err);
    return NextResponse.json({ error: "فشل تحديث أسعار التوصيل للولاية" }, { status: 500 });
  }
}
