import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import {
  decryptShippingCredential,
  encryptShippingCredential,
  hasShippingEncryptionKey,
} from "../src/lib/shipping/credentials";

function withKey(value: string | undefined) {
  const previous = process.env.SHIPPING_CREDENTIALS_ENCRYPTION_KEY;
  if (value === undefined) delete process.env.SHIPPING_CREDENTIALS_ENCRYPTION_KEY;
  else process.env.SHIPPING_CREDENTIALS_ENCRYPTION_KEY = value;
  return () => {
    if (previous === undefined) delete process.env.SHIPPING_CREDENTIALS_ENCRYPTION_KEY;
    else process.env.SHIPPING_CREDENTIALS_ENCRYPTION_KEY = previous;
  };
}

test("carrier tokens are authenticated-encrypted with a fresh nonce and round-trip only on server", () => {
  const restore = withKey(randomBytes(32).toString("base64"));
  try {
    const token = "dhd-secret-token-never-returned-to-browser";
    const first = encryptShippingCredential(token);
    const second = encryptShippingCredential(token);
    assert.notEqual(first, token);
    assert.notEqual(first, second, "each save must use a new random IV");
    assert.equal(first.split(".")[0], "v1");
    assert.equal(decryptShippingCredential(first), token);
    assert.equal(hasShippingEncryptionKey(), true);
  } finally {
    restore();
  }
});

test("credential encryption fails closed for missing or malformed keys", () => {
  const restore = withKey(undefined);
  try {
    assert.equal(hasShippingEncryptionKey(), false);
    assert.throws(() => encryptShippingCredential("token"), /SHIPPING_CREDENTIALS_ENCRYPTION_KEY/);
  } finally {
    restore();
  }

  const restoreMalformed = withKey("not-a-base64-key");
  try {
    assert.equal(hasShippingEncryptionKey(), false);
    assert.throws(() => encryptShippingCredential("token"), /SHIPPING_CREDENTIALS_ENCRYPTION_KEY/);
  } finally {
    restoreMalformed();
  }
});

test("tampered or differently keyed ciphertext is rejected without exposing crypto details", () => {
  const firstKey = randomBytes(32).toString("base64");
  const restoreFirst = withKey(firstKey);
  let envelope = "";
  try {
    envelope = encryptShippingCredential("carrier-token");
  } finally {
    restoreFirst();
  }

  const restoreSecond = withKey(randomBytes(32).toString("base64"));
  try {
    assert.throws(() => decryptShippingCredential(envelope), /could not be decrypted/);
    const parts = envelope.split(".");
    parts[3] = `${parts[3].slice(0, -1)}${parts[3].endsWith("A") ? "B" : "A"}`;
    assert.throws(() => decryptShippingCredential(parts.join(".")), /could not be decrypted/);
  } finally {
    restoreSecond();
  }
});
