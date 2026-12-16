import assert from "node:assert/strict";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { test, mock } from "node:test";
import { hashPassword, passwordNeedsRehash, verifyPassword } from "../src/lib/password";
import { signSession, verifySession } from "../src/lib/session-token";
import { getSessionSecret } from "../src/lib/session-secret";

process.env.ADMIN_SESSION_SECRET = "unit-test-session-secret-with-more-than-32-bytes";
process.env.DATABASE_URL ||= "postgresql://test:test@127.0.0.1:5432/test";
Object.assign(process.env, { NODE_ENV: "production" });

const testPassword = "p".repeat(32);

test("password hashing uses scrypt and rejects incorrect passwords", async () => {
  const stored = await hashPassword(testPassword);
  assert.match(stored, /^scrypt\$32768\$8\$1\$/);
  assert.equal(await verifyPassword(testPassword, stored), true);
  assert.equal(await verifyPassword(`${testPassword}x`, stored), false);
  assert.equal(passwordNeedsRehash(stored), false);
});

test("legacy PBKDF2 hashes verify and are marked for one-time upgrade", async () => {
  const salt = randomBytes(16);
  const oldKey = pbkdf2Sync(testPassword, salt, 1000, 64, "sha512").toString("hex");
  const stored = `${salt.toString("hex")}:${oldKey}`;
  assert.equal(await verifyPassword(testPassword, stored), true);
  assert.equal(await verifyPassword(`${testPassword}x`, stored), false);
  assert.equal(passwordNeedsRehash(stored), true);
});

test("session tokens require the environment secret and reject tampering", () => {
  const token = signSession(23, "operator");
  assert.deepEqual(verifySession(token), { adminId: 23, username: "operator" });
  const tamperedToken = `${token.slice(0, -1)}${token.endsWith("0") ? "1" : "0"}`;
  assert.equal(verifySession(tamperedToken), null);
  const previous = process.env.ADMIN_SESSION_SECRET;
  delete process.env.ADMIN_SESSION_SECRET;
  assert.throws(() => signSession(23, "operator"), /ADMIN_SESSION_SECRET/);
  process.env.ADMIN_SESSION_SECRET = previous;
  assert.equal(getSessionSecret(), previous);
});

test("login rejects a wrong password and issues secure HTTP-only cookies on success", async (t) => {
  const [{ POST }, { db }] = await Promise.all([
    import("../src/app/api/auth/login/route"),
    import("../src/db/index"),
  ]);
  const user = {
    id: 23,
    username: "operator",
    email: "operator@example.test",
    name: "Operator",
    role: "admin",
    passwordHash: await hashPassword(testPassword),
  };
  const selectStub = mock.method(db, "select", () => ({
    from() { return this; },
    where() { return this; },
    async limit() { return [user]; },
  }) as never);
  t.after(() => selectStub.mock.restore());

  const wrong = await POST(new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: user.username, password: `${testPassword}x` }),
  }));
  assert.equal(wrong.status, 401);

  const correct = await POST(new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: user.username, password: testPassword }),
  }));
  assert.equal(correct.status, 200);
  const cookie = correct.headers.get("set-cookie") || "";
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /Secure/i);
  assert.match(cookie, /SameSite=Lax/i);
});

test("logout expires an HTTP-only secure session cookie", async () => {
  const { POST } = await import("../src/app/api/auth/logout/route");
  const response = await POST();
  assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie") || "";
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /Secure/i);
  assert.match(cookie, /Max-Age=0/i);
});
