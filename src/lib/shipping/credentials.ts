import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const CIPHER = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

function readEncryptionKey(): Buffer {
  const configured = process.env.SHIPPING_CREDENTIALS_ENCRYPTION_KEY;
  if (!configured || !/^[A-Za-z0-9+/]{43}=$/.test(configured)) {
    throw new Error("SHIPPING_CREDENTIALS_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  }

  const key = Buffer.from(configured, "base64");
  if (key.length !== 32 || key.toString("base64") !== configured) {
    throw new Error("SHIPPING_CREDENTIALS_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  }
  return key;
}

export function hasShippingEncryptionKey(): boolean {
  try {
    readEncryptionKey();
    return true;
  } catch {
    return false;
  }
}

/** Encrypt a carrier credential with an independent random nonce and authenticated tag. */
export function encryptShippingCredential(value: string): string {
  const token = value.trim();
  if (!token) throw new Error("A non-empty shipping credential is required.");

  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(CIPHER, readEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), authTag.toString("base64url"), ciphertext.toString("base64url")].join(".");
}

/** Decrypt only on the server immediately before a provider request. */
export function decryptShippingCredential(envelope: string): string {
  const [version, encodedIv, encodedTag, encodedCiphertext, extra] = envelope.split(".");
  if (version !== "v1" || !encodedIv || !encodedTag || !encodedCiphertext || extra !== undefined) {
    throw new Error("Stored shipping credential is invalid.");
  }

  try {
    const iv = Buffer.from(encodedIv, "base64url");
    const authTag = Buffer.from(encodedTag, "base64url");
    const ciphertext = Buffer.from(encodedCiphertext, "base64url");
    if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH || ciphertext.length === 0) {
      throw new Error("invalid credential envelope");
    }
    const decipher = createDecipheriv(CIPHER, readEncryptionKey(), iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    // Avoid exposing ciphertext, key material, or low-level crypto details to callers/logs.
    throw new Error("Stored shipping credential could not be decrypted.");
  }
}

export const MASKED_SHIPPING_CREDENTIAL = "••••••••••••••••";
