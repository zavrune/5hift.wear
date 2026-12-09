import { randomBytes, scrypt as scryptCallback, pbkdf2 as pbkdf2Callback, timingSafeEqual } from "node:crypto";

const SCRYPT_N = 1 << 15;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
const MAXMEM = 64 * 1024 * 1024;

function deriveScrypt(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, KEY_LENGTH, { N: n, r, p, maxmem: MAXMEM }, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

function deriveLegacyPbkdf2(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    pbkdf2Callback(password, salt, 1000, KEY_LENGTH, "sha512", (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const key = await deriveScrypt(password, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P);
  return ["scrypt", SCRYPT_N, SCRYPT_R, SCRYPT_P, salt.toString("base64url"), key.toString("base64url")].join("$");
}

function safeEqualHex(actual: Buffer, expectedHex: string): boolean {
  if (!/^[a-f\d]+$/i.test(expectedHex) || expectedHex.length % 2 !== 0) return false;
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  try {
    if (storedHash.startsWith("scrypt$")) {
      const [scheme, nValue, rValue, pValue, saltValue, keyValue, extra] = storedHash.split("$");
      if (scheme !== "scrypt" || extra !== undefined || !saltValue || !keyValue) return false;
      const n = Number(nValue);
      const r = Number(rValue);
      const p = Number(pValue);
      if (n !== SCRYPT_N || r !== SCRYPT_R || p !== SCRYPT_P) return false;
      const salt = Buffer.from(saltValue, "base64url");
      const key = Buffer.from(keyValue, "base64url");
      if (salt.length !== SALT_LENGTH || key.length !== KEY_LENGTH) return false;
      const actual = await deriveScrypt(password, salt, n, r, p);
      return actual.length === key.length && timingSafeEqual(actual, key);
    }

    // Backward-compatible verification for rows created by the old seed. A
    // successful login upgrades these hashes to scrypt in the login handler.
    const [saltHex, keyHex, extra] = storedHash.split(":");
    if (extra !== undefined || !saltHex || !keyHex || !/^[a-f\d]+$/i.test(saltHex)) return false;
    const salt = Buffer.from(saltHex, "hex");
    if (salt.length !== 16 || keyHex.length !== KEY_LENGTH * 2) return false;
    const actual = await deriveLegacyPbkdf2(password, salt);
    return safeEqualHex(actual, keyHex);
  } catch {
    return false;
  }
}

export function passwordNeedsRehash(storedHash: string): boolean {
  return !storedHash.startsWith("scrypt$");
}
