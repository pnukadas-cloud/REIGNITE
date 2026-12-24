import crypto from "node:crypto";
import { cookies } from "next/headers";

export const HOST_COOKIE_NAME = "reignite_host_session";

const ALLOWED_HOST_EMAILS = new Set<string>([
  "ieeecs_vzg@gitam.in",
  "umanna@student.gitam.edu",
  "asarkar1@student.gitam.edu",
  "psatyarthi@student.gitam.edu",
]);

const PASSWORD_SALT = "reignite_ieee_cs_gitam_2026_salt";
const PASSWORD_SCRYPT_HEX =
  "ac5b256cd32a6997b61d98a6ccb19a6d2207814fae93eedc8b2327f03fa4171e";

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function getSessionSecret(): string {
  const explicit = process.env.HOST_SESSION_SECRET;
  if (explicit && explicit.length >= 16) return explicit;
  const seed =
    process.env.DATABASE_URL ||
    process.env.NEON_PROJECT_ID ||
    "reignite-local-dev-session-key";
  return crypto
    .createHash("sha256")
    .update(`reignite-host:${seed}`)
    .digest("hex");
}

export function normalizeHostEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isAllowedHostEmail(email: string): boolean {
  return ALLOWED_HOST_EMAILS.has(normalizeHostEmail(email));
}

export function verifyHostCredentials(email: string, password: string): boolean {
  const cleanEmail = normalizeHostEmail(email);
  if (!isAllowedHostEmail(cleanEmail)) {
    return false;
  }

  const envOverride = process.env.HOST_ADMIN_PASSWORD;
  if (envOverride) {
    const a = Buffer.from(password, "utf8");
    const b = Buffer.from(envOverride, "utf8");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  const derived = crypto.scryptSync(password, PASSWORD_SALT, 32);
  const expected = Buffer.from(PASSWORD_SCRYPT_HEX, "hex");
  return (
    derived.length === expected.length &&
    crypto.timingSafeEqual(derived, expected)
  );
}

export function createHostSessionToken(email: string): string {
  const cleanEmail = normalizeHostEmail(email);
  const payload = Buffer.from(
    JSON.stringify({
      email: cleanEmail,
      exp: Date.now() + SESSION_TTL_MS,
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyHostSessionToken(
  token: string | undefined | null
): { email: string } | null {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, providedSig] = parts;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { email?: string; exp?: number };
    if (
      !parsed.email ||
      !isAllowedHostEmail(parsed.email) ||
      typeof parsed.exp !== "number" ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return { email: normalizeHostEmail(parsed.email) };
  } catch {
    return null;
  }
}

export async function getHostSession(): Promise<{ email: string } | null> {
  try {
    const store = await cookies();
    const token = store.get(HOST_COOKIE_NAME)?.value;
    return verifyHostSessionToken(token);
  } catch {
    return null;
  }
}

