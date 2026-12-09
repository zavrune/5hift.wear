import { NextResponse } from "next/server";
import { db } from "@/db";
import { adminUsers } from "@/db/schema";
import { signSession, COOKIE_NAME } from "@/lib/auth";
import { getSessionSecret } from "@/lib/session-secret";
import { hashPassword, passwordNeedsRehash, verifyPassword } from "@/lib/password";
import { eq } from "drizzle-orm";

export async function POST(request: Request) {
  try {
    getSessionSecret();
    const body = await request.json();
    const username = typeof body?.username === "string" ? body.username.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!username || username.length > 50 || !password || password.length > 1024) {
      return NextResponse.json({ error: "اسم المستخدم أو كلمة المرور غير صحيحة" }, { status: 401 });
    }

    const [user] = await db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.username, username))
      .limit(1);

    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return NextResponse.json({ error: "اسم المستخدم أو كلمة المرور غير صحيحة" }, { status: 401 });
    }

    if (passwordNeedsRehash(user.passwordHash)) {
      const upgradedHash = await hashPassword(password);
      await db.update(adminUsers).set({ passwordHash: upgradedHash }).where(eq(adminUsers.id, user.id));
    }

    const token = signSession(user.id, user.username);
    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });

    response.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60,
      path: "/",
    });
    return response;
  } catch {
    // Never write submitted credentials or database parameters to application logs.
    return NextResponse.json({ error: "تعذر تسجيل الدخول حالياً. تحقق من إعدادات المصادقة." }, { status: 500 });
  }
}
