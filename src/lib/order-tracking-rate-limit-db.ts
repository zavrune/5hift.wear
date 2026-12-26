import { db } from "@/db";
import { orderTrackingRateLimits } from "@/db/schema";
import { getSessionSecret } from "@/lib/session-secret";
import { createTrackingRateLimitBuckets, consumeTrackingRateLimits } from "@/lib/order-tracking-rate-limit";
import { lt, sql } from "drizzle-orm";

export async function checkOrderTrackingRateLimit(input: {
  clientIp: string;
  phone?: string;
  orderNumber?: string;
}) {
  const buckets = createTrackingRateLimitBuckets(getSessionSecret(), input);
  const nowMs = Date.now();

  return db.transaction(async (tx) =>
    consumeTrackingRateLimits(
      {
        increment: async (keyHash, windowStart) => {
          const [row] = await tx
            .insert(orderTrackingRateLimits)
            .values({ keyHash, windowStart, attempts: 1 })
            .onConflictDoUpdate({
              target: [orderTrackingRateLimits.keyHash, orderTrackingRateLimits.windowStart],
              set: { attempts: sql`${orderTrackingRateLimits.attempts} + 1` },
            })
            .returning({ attempts: orderTrackingRateLimits.attempts });
          return row.attempts;
        },
        pruneBefore: async (cutoff) => {
          await tx
            .delete(orderTrackingRateLimits)
            .where(lt(orderTrackingRateLimits.windowStart, cutoff));
        },
      },
      buckets,
      nowMs,
    ),
  );
}
