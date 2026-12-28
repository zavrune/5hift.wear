import assert from "node:assert/strict";
import { mock, test } from "node:test";
import {
  parseDeliveryCommunes,
  parseDeliveryPrice,
  resolveDeliveryActive,
} from "../src/lib/delivery-settings";

process.env.DATABASE_URL ||= "postgresql://test:test@127.0.0.1:5432/test";

async function loadDeliveryRoute() {
  const [{ GET }, { db }] = await Promise.all([
    import("../src/app/api/delivery/route"),
    import("../src/db/index"),
  ]);
  return { GET, db };
}

test("delivery API formats saved commune lists and safely handles malformed legacy data", async (t) => {
  const { GET, db } = await loadDeliveryRoute();
  const rows = [
    {
      code: 16,
      nameAr: "الجزائر",
      nameEn: "Algiers",
      homePrice: 500,
      officePrice: null,
      isDeliveryActive: true,
      communes: '["باب الوادي","القصبة"]',
    },
    {
      code: 31,
      nameAr: "وهران",
      nameEn: "Oran",
      homePrice: null,
      officePrice: null,
      isDeliveryActive: false,
      communes: "not-json",
    },
  ];
  const selectStub = mock.method(
    db,
    "select",
    () => ({
      from() { return this; },
      async orderBy() { return rows; },
    }) as never,
  );
  t.after(() => selectStub.mock.restore());

  const response = await GET();
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(data.wilayas.map((wilaya: { communes: string[] }) => wilaya.communes), [
    ["باب الوادي", "القصبة"],
    [],
  ]);
  assert.equal(data.wilayas[0].homePrice, 500);
  assert.equal(data.wilayas[1].isDeliveryActive, false);
});

test("delivery prices accept known non-negative whole numbers and preserve unavailable prices", () => {
  assert.equal(parseDeliveryPrice(0), 0);
  assert.equal(parseDeliveryPrice("500"), 500);
  assert.equal(parseDeliveryPrice(null), null);
  assert.equal(parseDeliveryPrice(""), null);

  for (const invalidPrice of [-1, 1.5, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1, "not-a-price"]) {
    assert.throws(() => parseDeliveryPrice(invalidPrice), /INVALID_PRICE/);
  }
});

test("delivery activation requires at least one known delivery method price", () => {
  assert.equal(resolveDeliveryActive(true, false, 500, null), true);
  assert.equal(resolveDeliveryActive(true, false, null, 0), true);
  assert.equal(resolveDeliveryActive(true, false, null, null), false);
  assert.equal(resolveDeliveryActive(false, true, 500, 400), false);
  assert.equal(resolveDeliveryActive(undefined, true, null, 400), true);
  assert.equal(resolveDeliveryActive(undefined, true, null, null), false);
  assert.equal(resolveDeliveryActive(undefined, false, 500, null), false);
});

test("delivery commune parsing accepts only arrays of strings", () => {
  assert.deepEqual(parseDeliveryCommunes('["قسنطينة","الخروب"]'), ["قسنطينة", "الخروب"]);
  assert.deepEqual(parseDeliveryCommunes(null), []);
  assert.deepEqual(parseDeliveryCommunes("not-json"), []);
  assert.deepEqual(parseDeliveryCommunes('["valid",2]'), []);
  assert.deepEqual(parseDeliveryCommunes('{"commune":"الخروب"}'), []);
});
