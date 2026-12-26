import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { test } from "node:test";
import {
  DEFAULT_INSTAGRAM_URL,
  DEFAULT_STORE_CONTACT,
  getInstagramHandle,
  getTelephoneHref,
  getWhatsAppHref,
  normalizeWhatsAppNumber,
} from "../src/lib/store-contact";

const repoRoot = resolve(process.cwd());

function collectFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? collectFiles(path) : [path];
  });
}

test("store contact and Instagram defaults match the canonical public settings", () => {
  assert.deepEqual(DEFAULT_STORE_CONTACT, {
    phone: "0555970149",
    whatsappNumber: "+213555970149",
  });
  assert.equal(DEFAULT_INSTAGRAM_URL, "https://instagram.com/5hift.dz");
});

test("Instagram gallery handles are derived from the configured canonical profile URL", () => {
  assert.equal(getInstagramHandle("https://instagram.com/another.brand/"), "another.brand");
  assert.equal(getInstagramHandle("https://www.instagram.com/5hift.dz"), "5hift.dz");
  assert.equal(getInstagramHandle("https://instagram.com/p/ABC123"), null);
  assert.equal(getInstagramHandle("javascript:alert(1)"), null);
  assert.equal(getInstagramHandle(""), null);
});

test("tel links use the persisted phone value without display separators", () => {
  assert.equal(getTelephoneHref("0555 970 149"), "tel:0555970149");
  assert.equal(getTelephoneHref("+213 555 970 149"), "tel:+213555970149");
  assert.equal(getTelephoneHref("   "), null);
});

test("WhatsApp links accept local and international Algerian formats", () => {
  assert.equal(normalizeWhatsAppNumber("0555970149"), "213555970149");
  assert.equal(normalizeWhatsAppNumber("+213 555 970 149"), "213555970149");
  assert.equal(normalizeWhatsAppNumber("00213 555 970 149"), "213555970149");
  assert.equal(getWhatsAppHref("+213555970149"), "https://wa.me/213555970149");
  assert.equal(
    getWhatsAppHref("0555970149", "Order 123"),
    "https://wa.me/213555970149?text=Order%20123",
  );
  assert.equal(getWhatsAppHref("  "), null);
});

test("no customer-facing app or shared component links to an admin route", () => {
  const sourceDirectories = [join(repoRoot, "src/app"), join(repoRoot, "src/components")];
  const publicSources = sourceDirectories
    .flatMap(collectFiles)
    .filter((path) => !relative(repoRoot, path).split(/[\\/]/).some((part) => part === "admin"))
    .filter((path) => !/[/\\]Admin[^/\\]*\.(?:tsx|ts)$/.test(path))
    .filter((path) => /\.(?:tsx|ts)$/.test(path));
  const adminLinkPattern = /(?:href\s*=\s*["'`]|href\s*:\s*["'`])\/admin(?:\/|["'`])/;

  for (const path of publicSources) {
    const source = readFileSync(path, "utf8");
    assert.doesNotMatch(source, adminLinkPattern, relative(repoRoot, path));
    assert.doesNotMatch(source, /لوحة\s*(?:الإدارة|تحكم)/, relative(repoRoot, path));
  }
});

test("public contact components contain no historic hard-coded contact numbers", () => {
  const publicSources = [
    "src/components/Footer.tsx",
    "src/components/PublicContactMethods.tsx",
    "src/components/StoreWhatsAppLink.tsx",
    "src/app/contact/page.tsx",
    "src/app/track-order/page.tsx",
    "src/app/order-confirmation/[orderNumber]/page.tsx",
  ];
  const historicNumberPattern = /0550\s*88\s*12\s*34|0550881234|213550881234|0770\s*12\s*34\s*56|0770123456/;

  for (const path of publicSources) {
    const source = readFileSync(join(repoRoot, path), "utf8");
    assert.doesNotMatch(source, historicNumberPattern, path);
  }
});
