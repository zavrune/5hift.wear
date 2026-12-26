import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createOrderTrackingHandler, type TrackedOrder } from "../src/lib/order-tracking";
import {
  consumeTrackingRateLimits,
  createTrackingRateLimitBuckets,
  getTrackingClientIp,
  type TrackingRateLimitStore,
} from "../src/lib/order-tracking-rate-limit";

const root = process.cwd();
const readSource = (path: string) => readFileSync(join(root, path), "utf8");
const validOrderNumber = "5HIFT-0123456789ABCDEF0123456789ABCDEF";
const validPhone = "0550123456";

function trackingRequest(body: unknown, ip = "203.0.113.10") {
  return new Request("https://shop.example.test/api/orders/track", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-real-ip": ip,
    },
    body: JSON.stringify(body),
  });
}

const sampleOrder: TrackedOrder = {
  orderNumber: validOrderNumber,
  firstName: "Test",
  lastName: "Customer",
  phone: validPhone,
  wilayaName: "Constantine",
  commune: "El Khroub",
  deliveryMethod: "home",
  address: "Private address",
  notes: null,
  subtotal: 5000,
  deliveryPrice: 500,
  totalPrice: 5500,
  status: "pending",
  createdAt: new Date("2026-12-01T10:00:00Z"),
  updatedAt: new Date("2026-12-01T10:00:00Z"),
  items: [{
    id: 1,
    productNameAr: "منتج تجريبي",
    productNameEn: "Test product",
    colorName: "Black",
    colorHex: "#111111",
    size: "M",
    price: 5000,
    quantity: 1,
    totalPrice: 5000,
  }],
};

class MemoryRateLimitStore implements TrackingRateLimitStore {
  readonly counts = new Map<string, number>();

  async increment(keyHash: string, windowStart: Date) {
    const key = `${keyHash}:${windowStart.getTime()}`;
    const next = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, next);
    return next;
  }
}

test("order-number-only and phone-only requests never reach the order lookup", async () => {
  let lookupCount = 0;
  const handler = createOrderTrackingHandler({
    getClientIp: () => "203.0.113.10",
    checkRateLimit: async () => ({ allowed: true, retryAfterSeconds: 900 }),
    findOrder: async () => {
      lookupCount += 1;
      return sampleOrder;
    },
  });

  const numberOnly = await handler(trackingRequest({ orderNumber: validOrderNumber }));
  const phoneOnly = await handler(trackingRequest({ phone: validPhone }));

  assert.equal(numberOnly.status, 400);
  assert.equal(phoneOnly.status, 400);
  assert.equal(lookupCount, 0);
});

test("a matching order number and phone preserve a usable private tracking response", async () => {
  const handler = createOrderTrackingHandler({
    getClientIp: () => "203.0.113.10",
    checkRateLimit: async () => ({ allowed: true, retryAfterSeconds: 900 }),
    findOrder: async (orderNumber, phone) =>
      orderNumber === validOrderNumber && phone === validPhone ? sampleOrder : null,
  });

  const response = await handler(trackingRequest({
    orderNumber: validOrderNumber.toLowerCase(),
    phone: "+213 550 123 456",
  }));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.order.orderNumber, validOrderNumber);
  assert.equal(body.order.status, "pending");
  assert.equal(body.order.items[0].productNameAr, "منتج تجريبي");
  assert.match(response.headers.get("cache-control") || "", /no-store/);
});

test("mismatched identifier combinations produce one generic response without revealing order existence", async () => {
  const lookups: Array<[string, string]> = [];
  const handler = createOrderTrackingHandler({
    getClientIp: () => "203.0.113.10",
    checkRateLimit: async () => ({ allowed: true, retryAfterSeconds: 900 }),
    findOrder: async (orderNumber, phone) => {
      lookups.push([orderNumber, phone]);
      return null;
    },
  });

  const first = await handler(trackingRequest({ orderNumber: validOrderNumber, phone: validPhone }));
  const second = await handler(trackingRequest({ orderNumber: "5HIFT-NOT-FOUND", phone: "0550111111" }));
  const firstBody = await first.json();
  const secondBody = await second.json();

  assert.equal(first.status, 404);
  assert.equal(second.status, 404);
  assert.deepEqual(firstBody, secondBody);
  assert.deepEqual(lookups, [
    [validOrderNumber, validPhone],
    ["5HIFT-NOT-FOUND", "0550111111"],
  ]);
});

test("IP identity fails closed for spoofed, malformed, and conflicting forwarding headers", () => {
  assert.equal(getTrackingClientIp(new Headers({ "x-real-ip": "203.0.113.12" })), null);
  assert.equal(getTrackingClientIp(new Headers({ "x-forwarded-for": "2001:db8::1, 203.0.113.12" })), null);
  assert.equal(getTrackingClientIp(new Headers({ "x-real-ip": "not-an-ip" })), null);
  assert.equal(getTrackingClientIp(new Headers({
    "x-real-ip": "198.51.100.9",
    "x-forwarded-for": "203.0.113.10, 192.0.2.1",
    "x-vercel-forwarded-for": "192.0.2.9",
    "cf-connecting-ip": "203.0.113.11",
  })), null);
  assert.equal(getTrackingClientIp(new Headers()), null);
});

test("forged client IP headers cannot reach the rate limiter or order lookup", async () => {
  let rateChecks = 0;
  let lookups = 0;
  const handler = createOrderTrackingHandler({
    getClientIp: (request) => getTrackingClientIp(request.headers),
    checkRateLimit: async () => {
      rateChecks += 1;
      return { allowed: true, retryAfterSeconds: 900 };
    },
    findOrder: async () => {
      lookups += 1;
      return sampleOrder;
    },
  });

  const response = await handler(trackingRequest({ orderNumber: validOrderNumber, phone: validPhone }));
  assert.equal(response.status, 503);
  assert.equal(rateChecks, 0);
  assert.equal(lookups, 0);
});

test("hashed target buckets are created only for valid phone/order formats", () => {
  const buckets = createTrackingRateLimitBuckets("test-secret", {
    clientIp: "203.0.113.10",
    phone: "malformed-phone",
    orderNumber: "arbitrary-user-input",
  });
  assert.equal(buckets.length, 1);
});

test("rate limiting counts attempts, shares target buckets across IPs, and returns a retry window", async () => {
  const store = new MemoryRateLimitStore();
  const firstRequestBuckets = createTrackingRateLimitBuckets("test-secret", {
    clientIp: "203.0.113.10",
    phone: validPhone,
    orderNumber: validOrderNumber,
  });
  const secondIpBuckets = createTrackingRateLimitBuckets("test-secret", {
    clientIp: "203.0.113.11",
    phone: validPhone,
    orderNumber: validOrderNumber,
  });

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const result = await consumeTrackingRateLimits(store, firstRequestBuckets, 0);
    assert.equal(result.allowed, true);
  }
  const blockedFromDifferentIp = await consumeTrackingRateLimits(store, secondIpBuckets, 0);
  assert.equal(blockedFromDifferentIp.allowed, false);
  assert.equal(blockedFromDifferentIp.retryAfterSeconds, 900);
});

test("the tracking handler returns 429 and skips lookup after the limiter blocks enumeration", async () => {
  let attempts = 0;
  let lookups = 0;
  const handler = createOrderTrackingHandler({
    getClientIp: () => "203.0.113.10",
    checkRateLimit: async () => {
      attempts += 1;
      return { allowed: attempts <= 2, retryAfterSeconds: 317 };
    },
    findOrder: async () => {
      lookups += 1;
      return null;
    },
  });

  assert.equal((await handler(trackingRequest({ orderNumber: validOrderNumber, phone: validPhone }))).status, 404);
  assert.equal((await handler(trackingRequest({ orderNumber: validOrderNumber, phone: validPhone }))).status, 404);
  const blocked = await handler(trackingRequest({ orderNumber: validOrderNumber, phone: validPhone }));

  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("retry-after"), "317");
  assert.equal(lookups, 2);
});

test("tracking fails closed when ingress IP identity or the shared limiter is unavailable", async () => {
  let lookups = 0;
  const noIpHandler = createOrderTrackingHandler({
    getClientIp: () => null,
    checkRateLimit: async () => ({ allowed: true, retryAfterSeconds: 900 }),
    findOrder: async () => {
      lookups += 1;
      return sampleOrder;
    },
  });
  const noLimiterHandler = createOrderTrackingHandler({
    getClientIp: () => "203.0.113.10",
    checkRateLimit: async () => { throw new Error("storage unavailable"); },
    findOrder: async () => {
      lookups += 1;
      return sampleOrder;
    },
  });

  assert.equal((await noIpHandler(trackingRequest({ orderNumber: validOrderNumber, phone: validPhone }))).status, 503);
  assert.equal((await noLimiterHandler(trackingRequest({ orderNumber: validOrderNumber, phone: validPhone }))).status, 503);
  assert.equal(lookups, 0);
});

test("tracking input is bounded and all responses are private no-store", async () => {
  const handler = createOrderTrackingHandler({
    getClientIp: () => "203.0.113.10",
    checkRateLimit: async () => ({ allowed: true, retryAfterSeconds: 900 }),
    findOrder: async () => sampleOrder,
  });
  const oversized = new Request("https://shop.example.test/api/orders/track", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "content-length": "5000",
      "x-real-ip": "203.0.113.10",
    },
    body: JSON.stringify({ orderNumber: validOrderNumber, phone: validPhone }),
  });
  const response = await handler(oversized);
  assert.equal(response.status, 413);
  assert.match(response.headers.get("cache-control") || "", /no-store/);
});

test("tracking and confirmation routes require paired credentials and expose no order data before verification", () => {
  const route = readSource("src/app/api/orders/track/route.ts");
  const confirmationPage = readSource("src/app/order-confirmation/[orderNumber]/page.tsx");
  const confirmationClient = readSource("src/components/OrderConfirmationClient.tsx");
  const trackingPage = readSource("src/app/track-order/page.tsx");

  assert.match(route, /eq\(orders\.orderNumber, orderNumber\), eq\(orders\.phone, phone\)/);
  assert.match(route, /checkOrderTrackingRateLimit/);
  assert.doesNotMatch(confirmationPage, /from "@\/db"|select\(\).*orders/);
  assert.match(confirmationClient, /fetch\("\/api\/orders\/track"/);
  assert.match(confirmationClient, /orderNumber, phone: cleanPhone/);
  assert.match(confirmationClient, /sessionStorage\.getItem\(ORDER_CONFIRMATION_STORAGE_KEY\)/);
  assert.doesNotMatch(confirmationClient, /phone=\$\{/);
  assert.doesNotMatch(trackingPage, /searchParams\.get\("phone"\)|initialPhone|fetchTracking\(initial/);
  assert.match(trackingPage, /const \[phone, setPhone\] = useState\(""\)/);
});
