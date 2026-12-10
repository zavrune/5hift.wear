import assert from "node:assert/strict";
import { test } from "node:test";
import { SEED_WILAYAS } from "../src/db/wilaya-seed-data";

test("wilaya seed contains each code from 1 through 58 exactly once", () => {
  assert.equal(SEED_WILAYAS.length, 58);
  assert.deepEqual(SEED_WILAYAS.map((item) => item.code).sort((a, b) => a - b), Array.from({ length: 58 }, (_, index) => index + 1));
  assert.equal(new Set(SEED_WILAYAS.map((item) => item.code)).size, 58);
});

test("unavailable and unverified seed prices remain null", () => {
  const priceFor = (code: number) => SEED_WILAYAS.find((item) => item.code === code);
  assert.deepEqual([priceFor(50)?.homePrice, priceFor(50)?.officePrice], [null, null]);
  assert.deepEqual([priceFor(54)?.homePrice, priceFor(54)?.officePrice], [null, null]);
  assert.deepEqual([priceFor(56)?.homePrice, priceFor(56)?.officePrice], [null, null]);
  assert.deepEqual([priceFor(57)?.homePrice, priceFor(57)?.officePrice], [900, null]);
  assert.deepEqual([priceFor(25)?.homePrice, priceFor(25)?.officePrice], [500, 350]);
});
