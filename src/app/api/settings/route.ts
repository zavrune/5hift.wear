import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { storeSettings } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { DEFAULT_INSTAGRAM_URL, DEFAULT_STORE_CONTACT } from "@/lib/store-contact";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0, must-revalidate",
};

function jsonNoStore(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

export async function GET() {
  try {
    // Use the same canonical row as PUT if old deployments left duplicate rows.
    const [settings] = await db
      .select()
      .from(storeSettings)
      .orderBy(asc(storeSettings.id))
      .limit(1);

    if (!settings) {
      return jsonNoStore({
        persisted: false,
        settings: {
          storeName: "5HIFT",
          tagline: "SHIFT YOUR STYLE.",
          phone: DEFAULT_STORE_CONTACT.phone,
          whatsappNumber: DEFAULT_STORE_CONTACT.whatsappNumber,
          instagramUrl: DEFAULT_INSTAGRAM_URL,
          announcementBar: "توصيل سريع لكافة الـ 58 ولاية جزائرية 🇩🇿 | الدفع عند الاستلام بعد المعاينة",
          announcementActive: true,
          heroHeadline: "SHIFT YOUR STYLE",
          heroSubheadline: "أحدث تصاميم الستريتوير والملابس العصرية في الجزائر.",
          currency: "د.ج",
        },
      });
    }

    return jsonNoStore({ persisted: true, settings });
  } catch (err) {
    console.error("Fetch settings error:", err);
    return jsonNoStore({ error: "Failed to fetch settings" }, 500);
  }
}

export async function PUT(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return jsonNoStore({ error: "غير مصرح" }, 401);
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

    const [existing] = await db
      .select()
      .from(storeSettings)
      .orderBy(asc(storeSettings.id))
      .limit(1);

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

      return jsonNoStore({ success: true, settings: updated });
    }

    const [created] = await db
      .insert(storeSettings)
      .values({
        storeName: storeName || "5HIFT",
        tagline: tagline || "SHIFT YOUR STYLE.",
        phone: phone || DEFAULT_STORE_CONTACT.phone,
        whatsappNumber: whatsappNumber || DEFAULT_STORE_CONTACT.whatsappNumber,
        instagramUrl: instagramUrl || DEFAULT_INSTAGRAM_URL,
        announcementBar: announcementBar || "توصيل سريع لكافة الـ 58 ولاية جزائرية",
        announcementActive: announcementActive !== undefined ? Boolean(announcementActive) : true,
        heroHeadline: heroHeadline || "SHIFT YOUR STYLE",
        heroSubheadline: heroSubheadline || "أحدث تصاميم الستريتوير",
        currency: currency || "د.ج",
      })
      .returning();

    return jsonNoStore({ success: true, settings: created });
  } catch (err) {
    console.error("Update settings error:", err);
    return jsonNoStore({ error: "فشل تحديث إعدادات المتجر" }, 500);
  }
}
