import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { isSameOriginShippingMutation, shippingJson } from "../src/lib/shipping/admin-request";

const source = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

test("shipping mutations require a matching browser origin", () => {
  assert.equal(
    isSameOriginShippingMutation(new Request("https://preview.example/api/shipping", {
      method: "PUT",
      headers: { origin: "https://preview.example" },
    })),
    true,
  );
  assert.equal(
    isSameOriginShippingMutation(new Request("https://preview.example/api/shipping", {
      method: "PUT",
      headers: { origin: "https://attacker.example" },
    })),
    false,
  );
  assert.equal(isSameOriginShippingMutation(new Request("https://preview.example/api/shipping", { method: "PUT" })), false);
});

test("shipping JSON responses cannot be cached or sniffed", async () => {
  const response = shippingJson({ ok: true });
  assert.equal(response.headers.get("cache-control"), "private, no-store, max-age=0, must-revalidate");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
});

test("shipping API surfaces never select or serialize the encrypted carrier token", () => {
  const companyRoute = source("src/app/api/shipping/companies/route.ts");
  const service = source("src/lib/shipping/shipment-service.ts");
  const client = source("src/components/AdminShippingCompaniesManager.tsx");
  assert.match(companyRoute, /getShippingCompanyAdminState/);
  assert.doesNotMatch(companyRoute, /encryptedToken/);
  assert.doesNotMatch(client, /encryptedToken|Bearer\s+\w{8,}/i);
  assert.match(service, /select\(\{ enabled: shippingCompanies\.enabled, encryptedToken: shippingCompanies\.encryptedToken \}\)/);
  assert.match(service, /decryptShippingCredential/);
  assert.match(service, /new DhdEcotrackProvider\(decryptShippingCredential/);
});

test("shipment display objects never include the stored carrier credential", () => {
  const service = source("src/lib/shipping/shipment-service.ts");
  assert.match(service, /function toSummary\(row:[\s\S]*?return \{[\s\S]*?trackingNumber: row\.trackingNumber/);
  assert.doesNotMatch(service.match(/function toSummary[\s\S]*?\n\}/)?.[0] ?? "", /encryptedToken/);
});

test("order confirmation only triggers carrier submission when entering fulfillment", () => {
  const route = source("src/app/api/orders/[id]/route.ts");
  assert.match(route, /previousOrderStatus !== "confirmed"[\s\S]*?previousOrderStatus !== "preparing"/);
  assert.match(route, /updated\.status === status[\s\S]*?submitOrderToDhd/);
});
