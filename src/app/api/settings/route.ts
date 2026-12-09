import { NextResponse } from "next/server";
import { db } from "@/db";
import { storeSettings } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { eq } from "drizzle-orm";

export async function GET() {
  try {
    const [settings] = await db.select().from(storeSettings).limit(1);
    if (!settings) {
      return NextResponse.json({
        persisted: false,
        settings: {
          storeName: "5HIFT",
          tagline: "SHIFT YOUR STYLE.",
          phone: "0550 88 12 34",
          whatsappNumber: "0550881234",
          instagramUrl: "https://instagram.com/5hift.dz",
          announcementBar: "توصيل سريع لكافة الـ 58 ولاية جزائرية 🇩🇿 | الدفع عند الاستلام بعد المعاينة",
          announcementActive: true,
          heroHeadline: "SHIFT YOUR STYLE",
          heroSubheadline: "أحدث تصاميم الستريتوير والملابس العصرية في الجزائر.",
          currency: "د.ج",
        },
      });
    }
    return NextResponse.json({ persisted: true, settings });
  } catch (err) {
    console.error("Fetch settings error:", err);
    return NextResponse.json({ error: "Failed to fetch settings" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const {
      storeName,
      tagline,
      phone,
      whatsappNumber,
      instagramUrl,
      announcementBar,
      announcementActive,
      heroHeadline,
      heroSubheadline,
      currency,
    } = body;

    const [existing] = await db.select().from(storeSettings).limit(1);

    if (existing) {
      const [updated] = await db
        .update(storeSettings)
        .set({
          storeName: storeName || existing.storeName,
          tagline: tagline || existing.tagline,
          phone: phone || existing.phone,
          whatsappNumber: whatsappNumber || existing.whatsappNumber,
          instagramUrl: instagramUrl || existing.instagramUrl,
          announcementBar: announcementBar !== undefined ? announcementBar : existing.announcementBar,
          announcementActive: announcementActive !== undefined ? Boolean(announcementActive) : existing.announcementActive,
          heroHeadline: heroHeadline || existing.heroHeadline,
          heroSubheadline: heroSubheadline || existing.heroSubheadline,
          currency: currency || existing.currency,
          updatedAt: new Date(),
        })
        .where(eq(storeSettings.id, existing.id))
        .returning();

      return NextResponse.json({ success: true, settings: updated });
    } else {
      const [created] = await db
        .insert(storeSettings)
        .values({
          storeName: storeName || "5HIFT",
          tagline: tagline || "SHIFT YOUR STYLE.",
          phone: phone || "0550 88 12 34",
          whatsappNumber: whatsappNumber || "0550881234",
          instagramUrl: instagramUrl || "https://instagram.com/5hift.dz",
          announcementBar: announcementBar || "توصيل سريع لكافة الـ 58 ولاية جزائرية",
          announcementActive: announcementActive !== undefined ? Boolean(announcementActive) : true,
          heroHeadline: heroHeadline || "SHIFT YOUR STYLE",
          heroSubheadline: heroSubheadline || "أحدث تصاميم الستريتوير",
          currency: currency || "د.ج",
        })
        .returning();

      return NextResponse.json({ success: true, settings: created });
    }
  } catch (err) {
    console.error("Update settings error:", err);
    return NextResponse.json({ error: "فشل تحديث إعدادات المتجر" }, { status: 500 });
  }
}
