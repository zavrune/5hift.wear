import { createHmac } from "node:crypto";

export const ORDER_TRACKING_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const ORDER_TRACKING_RATE_LIMIT_RETENTION_MS = 24 * 60 * 60 * 1000;

export type TrackingRateLimitScope = "ip" | "phone" | "order";

export interface TrackingRateLimitIdentity {
  scope: TrackingRateLimitScope;
  value: string;
}

export interface TrackingRateLimitBucket {
  keyHash: string;
  limit: number;
}

export interface TrackingRateLimitStore {
  increment(keyHash: string, windowStart: Date): Promise<number>;
  pruneBefore?(cutoff: Date): Promise<void>;
}

export interface TrackingRateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

const LIMITS: Record<TrackingRateLimitScope, number> = {
  ip: 20,
  phone: 10,
  order: 10,
};

/**
 * The Web Request API exposes headers but not the socket peer address. Until
 * staging proves a specific ingress header is overwritten by trusted Vercel
 * infrastructure, every request header is treated as attacker-controlled.
 * Returning null makes public tracking fail closed rather than let clients
 * choose their own IP-rate-limit bucket.
 */
export function getTrackingClientIp(_headers: Headers): string | null {
  return null;
}

/** Store only keyed digests; never persist raw IP addresses, phone numbers, or order numbers. */
export function createTrackingRateLimitBuckets(
  secret: string,
  input: {
    clientIp: string;
    phone?: string;
    orderNumber?: string;
  },
): TrackingRateLimitBucket[] {
  const identities: TrackingRateLimitIdentity[] = [
    { scope: "ip", value: input.clientIp },
  ];
  if (input.phone && /^0[2567][0-9]{8}$/.test(input.phone)) {
    identities.push({ scope: "phone", value: input.phone });
  }
  if (input.orderNumber && /^5HIFT-[A-Z0-9-]{1,44}$/.test(input.orderNumber)) {
    identities.push({ scope: "order", value: input.orderNumber });
  }

  return identities.map(({ scope, value }) => ({
    keyHash: createHmac("sha256", secret)
      .update(`${scope}\0${value}`)
      .digest("hex"),
    limit: LIMITS[scope],
  }));
}

/**
 * Increment all applicable, shared buckets in one database transaction. The
 * fixed window is keyed by its UTC start time; denied attempts count too.
 */
export async function consumeTrackingRateLimits(
  store: TrackingRateLimitStore,
  buckets: readonly TrackingRateLimitBucket[],
  nowMs = Date.now(),
): Promise<TrackingRateLimitResult> {
  const windowStartMs = Math.floor(nowMs / ORDER_TRACKING_RATE_LIMIT_WINDOW_MS)
    * ORDER_TRACKING_RATE_LIMIT_WINDOW_MS;
  const windowStart = new Date(windowStartMs);
  let allowed = true;

  for (const bucket of buckets) {
    const attempts = await store.increment(bucket.keyHash, windowStart);
    if (attempts > bucket.limit) allowed = false;
  }

  await store.pruneBefore?.(new Date(nowMs - ORDER_TRACKING_RATE_LIMIT_RETENTION_MS));

  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((windowStartMs + ORDER_TRACKING_RATE_LIMIT_WINDOW_MS - nowMs) / 1000),
  );
  return { allowed, retryAfterSeconds };
}
