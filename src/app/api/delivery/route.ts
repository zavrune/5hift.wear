import { NextResponse } from "next/server";
import { db } from "@/db";
import { wilayas } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { asc, eq } from "drizzle-orm";

function parsePrice(value: unknown): number | null {
  if (value === null || value === "") return null;
  const price = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(price) || price < 0) throw new Error("INVALID_PRICE");
  return price;
}

function formatWilaya<T extends { communes: string | null }>(wilaya: T) {
  let communes: string[] = [];
  if (wilaya.communes) {
    try {
      const parsed: unknown = JSON.parse(wilaya.communes);
      if (Array.isArray(parsed) && parsed.every((item) => typeof item === "string")) communes = parsed;
    } catch {
      communes = [];
    }
  }
  return { ...wilaya, communes };
}

export async function GET() {
  try {
    const list = await db.select().from(wilayas).orderBy(asc(wilayas.code));
    return NextResponse.json({ wilayas: list.map(formatWilaya) });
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
    if (body?.bulk && Array.isArray(body.updates)) {
      let count = 0;
      for (const item of body.updates) {
        const code = Number(item.code);
        if (!Number.isInteger(code) || code < 1 || code > 58) {
          return NextResponse.json({ error: "رقم الولاية غير صحيح" }, { status: 400 });
        }
        const [existing] = await db.select().from(wilayas).where(eq(wilayas.code, code)).limit(1);
        if (!existing) continue;
        const updateData: Partial<typeof existing> = {};
        if (item.homePrice !== undefined) updateData.homePrice = parsePrice(item.homePrice);
        if (item.officePrice !== undefined) updateData.officePrice = parsePrice(item.officePrice);
        const nextHome = updateData.homePrice === undefined ? existing.homePrice : updateData.homePrice;
        const nextOffice = updateData.officePrice === undefined ? existing.officePrice : updateData.officePrice;
        updateData.isDeliveryActive = typeof item.isDeliveryActive === "boolean"
          ? item.isDeliveryActive && (nextHome !== null || nextOffice !== null)
          : existing.isDeliveryActive && (nextHome !== null || nextOffice !== null);
        await db.update(wilayas).set(updateData).where(eq(wilayas.code, code));
        count++;
      }
      return NextResponse.json({ success: true, count });
    }

    const code = Number(body?.code);
    if (!Number.isInteger(code) || code < 1 || code > 58) {
      return NextResponse.json({ error: "رقم الولاية غير صحيح" }, { status: 400 });
    }
    const [existing] = await db.select().from(wilayas).where(eq(wilayas.code, code)).limit(1);
    if (!existing) return NextResponse.json({ error: "الولاية غير موجودة" }, { status: 404 });

    const updateData: Partial<typeof existing> = {};
    if (body.homePrice !== undefined) updateData.homePrice = parsePrice(body.homePrice);
    if (body.officePrice !== undefined) updateData.officePrice = parsePrice(body.officePrice);
    if (body.communes !== undefined) updateData.communes = JSON.stringify(body.communes);

    const nextHome = updateData.homePrice === undefined ? existing.homePrice : updateData.homePrice;
    const nextOffice = updateData.officePrice === undefined ? existing.officePrice : updateData.officePrice;
    if (body.isDeliveryActive !== undefined && typeof body.isDeliveryActive !== "boolean") {
      return NextResponse.json({ error: "حالة التوصيل غير صالحة" }, { status: 400 });
    }
    updateData.isDeliveryActive = body.isDeliveryActive === true
      ? nextHome !== null || nextOffice !== null
      : body.isDeliveryActive === false
        ? false
        : existing.isDeliveryActive && (nextHome !== null || nextOffice !== null);

    const [updated] = await db
      .update(wilayas)
      .set(updateData)
      .where(eq(wilayas.code, code))
      .returning();

    return NextResponse.json({ success: true, wilaya: formatWilaya(updated) });
  } catch (err) {
    if (err instanceof Error && err.message === "INVALID_PRICE") {
      return NextResponse.json({ error: "يجب أن يكون السعر عدداً صحيحاً غير سالب، أو فارغاً للسعر غير المؤكد/غير المتاح." }, { status: 400 });
    }
    console.error("Update wilaya error:", err);
    return NextResponse.json({ error: "فشل تحديث أسعار التوصيل للولاية" }, { status: 500 });
  }
}
