import crypto from "crypto";
import { cookies } from "next/headers";
import { db } from "@/db";
import { adminUsers } from "@/db/schema";
import { eq } from "drizzle-orm";

const COOKIE_NAME = "5hift_admin_session";
const SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || "5hift_secure_session_secret_key_algeria_2025";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, "sha512").toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  try {
    const [salt, key] = storedHash.split(":");
    if (!salt || !key) return false;
    const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, "sha512").toString("hex");
    return hash === key;
  } catch {
    return false;
  }
}

export function signSession(adminId: number, username: string): string {
  const payload = JSON.stringify({ adminId, username, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 });
  const hmac = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("hex");
  return Buffer.from(payload).toString("base64") + "." + hmac;
}

export function verifySession(token: string): { adminId: number; username: string } | null {
  try {
    const [base64Payload, signature] = token.split(".");
    if (!base64Payload || !signature) return null;
    const payload = Buffer.from(base64Payload, "base64").toString("utf-8");
    const expectedHmac = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("hex");
    if (signature !== expectedHmac) return null;
    const data = JSON.parse(payload);
    if (data.exp && Date.now() > data.exp) return null;
    return { adminId: data.adminId, username: data.username };
  } catch {
    return null;
  }
}

export async function getAdminSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const verified = verifySession(token);
  if (!verified) return null;

  try {
    const [user] = await db.select().from(adminUsers).where(eq(adminUsers.id, verified.adminId)).limit(1);
    if (!user) return null;
    return {
      id: user.id,
      username: user.username,
      name: user.name,
      email: user.email,
      role: user.role,
    };
  } catch {
    return null;
  }
}

export { COOKIE_NAME };
