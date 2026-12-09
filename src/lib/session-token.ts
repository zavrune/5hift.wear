import crypto from "node:crypto";
import { getSessionSecret } from "@/lib/session-secret";

export function signSession(adminId: number, username: string): string {
  const payload = JSON.stringify({ adminId, username, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 });
  const signature = crypto.createHmac("sha256", getSessionSecret()).update(payload).digest("hex");
  return `${Buffer.from(payload).toString("base64url")}.${signature}`;
}

export function verifySession(token: string): { adminId: number; username: string } | null {
  const secret = getSessionSecret();
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encodedPayload, signature] = parts;
    if (!/^[a-f\d]{64}$/i.test(signature)) return null;

    const payloadBuffer = Buffer.from(encodedPayload, "base64url");
    const payload = payloadBuffer.toString("utf8");
    if (payloadBuffer.toString("base64url") !== encodedPayload) return null;

    const expected = crypto.createHmac("sha256", secret).update(payload).digest();
    const supplied = Buffer.from(signature, "hex");
    if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return null;

    const data = JSON.parse(payload);
    if (!Number.isInteger(data.adminId) || typeof data.username !== "string" || !Number.isFinite(data.exp) || Date.now() > data.exp) {
      return null;
    }
    return { adminId: data.adminId, username: data.username };
  } catch {
    return null;
  }
}
