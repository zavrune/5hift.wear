import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { DHD_API_CONTRACT_VERIFIED, DHD_API_NOT_READY_MESSAGE } from "../src/lib/shipping/dhd-contract-status";

const source = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

test("DHD is fail-closed until official contract and non-production test-account verification", () => {
  assert.equal(DHD_API_CONTRACT_VERIFIED, false);
  assert.match(DHD_API_NOT_READY_MESSAGE, /official API contract/i);
  assert.match(DHD_API_NOT_READY_MESSAGE, /non-production DHD test account/i);

  const service = source("src/lib/shipping/shipment-service.ts");
  const testRoute = source("src/app/api/shipping/companies/[provider]/test/route.ts");
  const settingsRoute = source("src/app/api/shipping/companies/route.ts");
  const admin = source("src/components/AdminShippingCompaniesManager.tsx");

  assert.match(service, /if \(!DHD_API_CONTRACT_VERIFIED\) throw new Error\(DHD_API_NOT_READY_MESSAGE\)/);
  assert.match(service, /if \(!DHD_API_CONTRACT_VERIFIED && \(input\.enabled \|\| input\.token !== undefined\)\)/);
  assert.match(service, /if \(!DHD_API_CONTRACT_VERIFIED && requestedAction !== "send"\)/);
  assert.match(service, /if \(!DHD_API_CONTRACT_VERIFIED\) return \{ unverified: true as const, shipment \}/);
  assert.match(testRoute, /if \(!DHD_API_CONTRACT_VERIFIED\)[\s\S]*?return shippingJson\(\{ success: false, error: DHD_API_NOT_READY_MESSAGE \}, 503\)/);
  assert.match(settingsRoute, /error\.message === DHD_API_NOT_READY_MESSAGE/);
  assert.match(admin, /disabled=\{!company\.apiContractVerified\}/);
  assert.match(admin, /التكامل غير جاهز للتفعيل/);
});
