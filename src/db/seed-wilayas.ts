import dotenv from "dotenv";

import { SEED_WILAYAS } from "./wilaya-seed-data";

async function seedWilayas() {
  dotenv.config({ path: ".env.local" });
  dotenv.config();

  let pool: { end: () => Promise<void> } | undefined;
  try {
    const [{ db, pool: dbPool }, { wilayas }, { ALGERIA_WILAYAS }] = await Promise.all([
      import("./index"),
      import("./schema"),
      import("../lib/algeria-data"),
    ]);
    pool = dbPool;

    const existingData = new Map(ALGERIA_WILAYAS.map((item) => [item.code, item]));
    const rows = SEED_WILAYAS.map((item) => {
      const existing = existingData.get(item.code);
      if (!existing) throw new Error("Missing Arabic wilaya metadata.");
      return {
        code: item.code,
        nameAr: existing.nameAr,
        nameEn: item.nameEn,
        homePrice: item.homePrice,
        officePrice: item.officePrice,
        isDeliveryActive: item.homePrice !== null || item.officePrice !== null,
        communes: JSON.stringify(existing.communes),
      };
    });

    const inserted = await db
      .insert(wilayas)
      .values(rows)
      .onConflictDoNothing({ target: wilayas.code })
      .returning({ code: wilayas.code });
    const skipped = rows.length - inserted.length;
    console.log(`Wilaya seed complete: inserted ${inserted.length} of 58; ${skipped} existing rows left unchanged.`);
  } catch {
    // PostgreSQL errors can contain connection details or query parameters; do not print them.
    console.error("Wilaya seed failed. Check DATABASE_URL, schema compatibility, and database connectivity; credentials were not logged.");
    process.exitCode = 1;
  } finally {
    await pool?.end().catch(() => undefined);
  }
}

void seedWilayas();
