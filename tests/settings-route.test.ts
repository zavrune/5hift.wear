import assert from "node:assert/strict";
import { test, mock } from "node:test";

process.env.DATABASE_URL ||= "postgresql://test:test@127.0.0.1:5432/test";

async function loadSettingsRoute() {
  const [{ GET }, { db }] = await Promise.all([
    import("../src/app/api/settings/route"),
    import("../src/db/index"),
  ]);
  return { GET, db };
}

test("public settings GET reads the canonical saved contact row without caching", async (t) => {
  const { GET, db } = await loadSettingsRoute();
  const persistedSettings = {
    id: 7,
    phone: "0555970149",
    whatsappNumber: "+213555970149",
  };
  let ordered = false;
  const selectStub = mock.method(
    db,
    "select",
    () => ({
      from() { return this; },
      orderBy() {
        ordered = true;
        return this;
      },
      async limit() { return [persistedSettings]; },
    }) as never,
  );
  t.after(() => selectStub.mock.restore());

  const response = await GET();
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store, max-age=0, must-revalidate");
  assert.equal(data.persisted, true);
  assert.equal(data.settings.phone, "0555970149");
  assert.equal(data.settings.whatsappNumber, "+213555970149");
  assert.equal(ordered, true);
});

test("public settings GET fallback uses the current store contact, not historic values", async (t) => {
  const { GET, db } = await loadSettingsRoute();
  const selectStub = mock.method(
    db,
    "select",
    () => ({
      from() { return this; },
      orderBy() { return this; },
      async limit() { return []; },
    }) as never,
  );
  t.after(() => selectStub.mock.restore());

  const response = await GET();
  const data = await response.json();

  assert.equal(data.persisted, false);
  assert.equal(data.settings.phone, "0555970149");
  assert.equal(data.settings.whatsappNumber, "+213555970149");
  assert.equal(response.headers.get("cache-control"), "private, no-store, max-age=0, must-revalidate");
});
