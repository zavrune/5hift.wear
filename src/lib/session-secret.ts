const MIN_SESSION_SECRET_BYTES = 32;

export function getSessionSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < MIN_SESSION_SECRET_BYTES) {
    throw new Error("ADMIN_SESSION_SECRET must be configured with at least 32 random bytes.");
  }
  return secret;
}
