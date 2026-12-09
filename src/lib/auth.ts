import { cookies } from "next/headers";
import { db } from "@/db";
import { adminUsers } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getSessionSecret } from "@/lib/session-secret";
import { signSession, verifySession } from "@/lib/session-token";

const COOKIE_NAME = "5hift_admin_session";

export async function getAdminSession() {
  // Missing/weak configuration must not silently fall back to a signing key.
  getSessionSecret();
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

export { COOKIE_NAME, signSession, verifySession };
