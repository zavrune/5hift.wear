import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DhdEcotrackProvider,
  DhdProviderError,
  mapDhdStatus,
  type DhdShipmentInput,
} from "../src/lib/shipping/dhd-ecotrack";

const COMMUNES = {
  "0": { nom: "El Khroub", wilaya_id: 25, code_postal: "25100", has_stop_desk: 1 },
  "1": { nom: "Constantine", wilaya_id: 25, code_postal: "25000", has_stop_desk: 0 },
};

const ORDER: DhdShipmentInput = {
  orderNumber: "5HIFT-0123456789ABCDEF0123456789ABCDEF",
  firstName: "Amine",
  lastName: "Test",
  phone: "+213550123456",
  wilayaCode: 25,
  commune: "El Khroub",
  address: "Rue du Centre, lot 12",
  deliveryMethod: "home",
  totalPrice: 7850,
  items: [
    { productNameAr: "قميص", productNameEn: "Shift Tee", colorName: "Black", size: "L", quantity: 2 },
  ],
};

type Call = { url: URL; init: RequestInit };

function mockFetch(responses: Array<{ body: unknown; status?: number } | Error>) {
  const calls: Call[] = [];
  const fetchImpl: typeof fetch = async (input, init = {}) => {
    const url = input instanceof URL ? input : new URL(typeof input === "string" ? input : input.url);
    calls.push({ url, init });
    const next = responses.shift();
    if (!next) throw new Error("unexpected fetch call");
    if (next instanceof Error) throw next;
    return new Response(JSON.stringify(next.body), {
      status: next.status ?? 200,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetchImpl, calls, remaining: () => responses.length };
}

function hasErrorOptions(error: unknown, expected: Partial<DhdProviderError["options"]>) {
  assert.ok(error instanceof DhdProviderError);
  assert.deepEqual(
    Object.fromEntries(Object.keys(expected).map((key) => [key, error.options[key as keyof typeof error.options]])),
    expected,
  );
  return error;
}

test("DHD connection test uses the read-only wilayas endpoint and a Bearer header", async () => {
  const mock = mockFetch([{ body: [{ wilaya_id: 25, wilaya_name: "Constantine" }] }]);
  const provider = new DhdEcotrackProvider("secret-test-token", mock.fetchImpl);

  assert.deepEqual(await provider.testConnection(), { wilayaCount: 1 });
  assert.equal(mock.calls[0]?.url.toString(), "https://platform.dhd-dz.com/api/v1/get/wilayas");
  assert.equal(new Headers(mock.calls[0]?.init.headers).get("authorization"), "Bearer secret-test-token");
  assert.equal(mock.calls[0]?.url.search, "");
  assert.equal(mock.calls[0]?.init.redirect, "error", "carrier redirects are not followed to a different host");
  assert.equal(mock.remaining(), 0);

  const invalidBody = mockFetch([{ body: { message: "not authorized" } }]);
  const error = await new DhdEcotrackProvider("token", invalidBody.fetchImpl)
    .testConnection()
    .catch((caught: unknown) => caught);
  hasErrorOptions(error, { phase: "connection", safeToRetry: true, httpStatus: 200 });
});

test("home shipment sends COD, product detail, and order reference with DHD query fields", async () => {
  const mock = mockFetch([
    { body: COMMUNES },
    { body: { success: true, tracking: "DHD-TEST-100" } },
  ]);
  const provider = new DhdEcotrackProvider("Bearer token-value", mock.fetchImpl);

  const created = await provider.createShipment(ORDER);
  assert.deepEqual(created, { trackingNumber: "DHD-TEST-100" });
  const createCall = mock.calls[1];
  assert.ok(createCall);
  assert.equal(createCall.init.method, "POST");
  assert.equal(createCall.init.body, undefined, "DHD's single-order create request uses query parameters");
  assert.equal(new Headers(createCall.init.headers).get("authorization"), "Bearer token-value");
  assert.equal(createCall.url.pathname, "/api/v1/create/order");
  assert.equal(createCall.url.searchParams.get("nom_client"), "Amine Test");
  assert.equal(createCall.url.searchParams.get("telephone"), "0550123456");
  assert.equal(createCall.url.searchParams.get("adresse"), "Rue du Centre, lot 12");
  assert.equal(createCall.url.searchParams.get("code_wilaya"), "25");
  assert.equal(createCall.url.searchParams.get("commune"), "El Khroub");
  assert.equal(createCall.url.searchParams.get("montant"), "7850");
  assert.equal(createCall.url.searchParams.get("produit"), "Shift Tee (Black / L) x2");
  assert.equal(createCall.url.searchParams.get("type"), "1");
  assert.equal(createCall.url.searchParams.get("stop_desk"), "0");
  assert.equal(createCall.url.searchParams.get("reference"), ORDER.orderNumber);
  assert.equal(createCall.url.searchParams.get("token"), null);
});

test("office shipment resolves DHD's stop desk postal code and refuses unlisted desks", async () => {
  const mock = mockFetch([
    { body: COMMUNES },
    { body: { success: true, data: { order: { tracking_number: "DHD-OFFICE-1" } } } },
  ]);
  const provider = new DhdEcotrackProvider("token", mock.fetchImpl);

  await provider.createShipment({ ...ORDER, deliveryMethod: "office", address: null });
  const call = mock.calls[1];
  assert.equal(call?.url.searchParams.get("stop_desk"), "1");
  assert.equal(call?.url.searchParams.get("code_postal"), "25100");
  assert.equal(call?.url.searchParams.get("adresse"), "El Khroub");

  const noDesk = mockFetch([{ body: { "0": { ...COMMUNES["1"], nom: "El Khroub" } } }]);
  const err = await new DhdEcotrackProvider("token", noDesk.fetchImpl)
    .createShipment({ ...ORDER, deliveryMethod: "office", address: null })
    .catch((error: unknown) => error);
  hasErrorOptions(err, { phase: "preflight", safeToRetry: true });
  assert.equal(noDesk.calls.length, 1, "a bad stop-desk match must not call create/order");
});

test("a known HTTP create rejection is safe to retry; a success without tracking is not", async () => {
  const rejected = mockFetch([
    { body: COMMUNES },
    { body: { message: "validation failed" }, status: 422 },
  ]);
  const rejectedError = await new DhdEcotrackProvider("token", rejected.fetchImpl)
    .createShipment(ORDER)
    .catch((error: unknown) => error);
  hasErrorOptions(rejectedError, { phase: "create", safeToRetry: true, httpStatus: 422 });

  const ambiguous = mockFetch([
    { body: COMMUNES },
    { body: { success: true, message: "created" } },
  ]);
  const ambiguousError = await new DhdEcotrackProvider("token", ambiguous.fetchImpl)
    .createShipment(ORDER)
    .catch((error: unknown) => error);
  hasErrorOptions(ambiguousError, { phase: "create", safeToRetry: false, httpStatus: 200 });

  const serverError = mockFetch([
    { body: COMMUNES },
    { body: { success: false, error: "temporary provider failure" }, status: 500 },
  ]);
  const serverErrorResult = await new DhdEcotrackProvider("token", serverError.fetchImpl)
    .createShipment(ORDER)
    .catch((error: unknown) => error);
  hasErrorOptions(serverErrorResult, { phase: "create", safeToRetry: false, httpStatus: 500 });
});

test("a network loss after POST create is marked ambiguous rather than retryable", async () => {
  const mock = mockFetch([{ body: COMMUNES }, new Error("network failed")]);
  const error = await new DhdEcotrackProvider("token", mock.fetchImpl)
    .createShipment(ORDER)
    .catch((caught: unknown) => caught);

  hasErrorOptions(error, { phase: "create", safeToRetry: false });
  assert.doesNotMatch((error as Error).message, /network failed|token/i);
});

test("DHD already-validated business code is distinguished for safe validation recovery", async () => {
  const mock = mockFetch([{ body: { success: false, error: 10001 } }]);
  const error = await new DhdEcotrackProvider("token", mock.fetchImpl)
    .validateShipment("DHD-EXISTING")
    .catch((caught: unknown) => caught);
  hasErrorOptions(error, { phase: "validate", safeToRetry: false, code: "10001", alreadyValidated: true });
  assert.equal(mock.calls[0]?.url.pathname, "/api/v1/valid/order");
  assert.equal(mock.calls[0]?.url.searchParams.get("tracking"), "DHD-EXISTING");
});

test("tracking maps stable DHD status keys, preserves current state across notifications", async () => {
  const mock = mockFetch([{
    body: {
      tracking: "DHD-TRACK-1",
      activity: [
        { status: "picked", tracking: "DHD-TRACK-1" },
        { status: "notification_on_order", tracking: "DHD-TRACK-1" },
        { status: "livred", tracking: "DHD-TRACK-1" },
      ],
    },
  }]);
  const result = await new DhdEcotrackProvider("token", mock.fetchImpl).trackShipment("DHD-TRACK-1");
  assert.deepEqual(result, { status: "delivered", providerStatus: "livred" });
  assert.equal(mock.calls[0]?.url.pathname, "/api/v1/get/tracking/info");

  assert.equal(mapDhdStatus("prete_a_expedier"), "pending");
  assert.equal(mapDhdStatus("order_information_received_by_carrier"), "created");
  assert.equal(mapDhdStatus("vers_hub"), "in_transit");
  assert.equal(mapDhdStatus("en_preparation"), "created", "preparation must not automatically mark an order shipped");
  assert.equal(mapDhdStatus("suspendu"), "unknown", "suspension must not advance the order lifecycle");
  assert.equal(mapDhdStatus("Return_received"), "returned");
  assert.equal(mapDhdStatus("annule"), "cancelled");
  assert.equal(mapDhdStatus("تم التوصيل"), "unknown");
});
