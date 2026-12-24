import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getHostSession } from "./auth";

export const EVENT_PIN_COOKIE_NAME = "reignite_event_pin_session";
const PIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function getPinSecret(): string {
  const seed =
    process.env.HOST_SESSION_SECRET ||
    process.env.DATABASE_URL ||
    process.env.NEON_PROJECT_ID ||
    "reignite-local-dev-event-pin-key";
  return crypto
    .createHash("sha256")
    .update(`reignite-event-pin:${seed}`)
    .digest("hex");
}

export function getConfiguredEventPin(): string | null {
  const pin = (process.env.EVENT_ADMIN_PIN ?? "").trim();
  return pin.length >= 4 ? pin : null;
}

export function isEventPinEnabled(): boolean {
  return getConfiguredEventPin() !== null;
}

export function verifyEventPin(input: string): boolean {
  const configured = getConfiguredEventPin();
  if (!configured) return false;
  const a = Buffer.from(input.trim(), "utf8");
  const b = Buffer.from(configured, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createEventPinToken(): string {
  const pin = getConfiguredEventPin() ?? "";
  const pinFingerprint = crypto
    .createHash("sha256")
    .update(pin)
    .digest("hex")
    .slice(0, 12);
  const payload = Buffer.from(
    JSON.stringify({
      scope: "event_admin",
      fp: pinFingerprint,
      exp: Date.now() + PIN_SESSION_TTL_MS,
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getPinSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyEventPinToken(token: string | undefined | null): boolean {
  const configured = getConfiguredEventPin();
  if (!configured || !token || !token.includes(".")) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, providedSig] = parts;

  const expectedSig = crypto
    .createHmac("sha256", getPinSecret())
    .update(payload)
    .digest("base64url");
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return false;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { scope?: string; fp?: string; exp?: number };
    const expectedFp = crypto
      .createHash("sha256")
      .update(configured)
      .digest("hex")
      .slice(0, 12);
    return (
      parsed.scope === "event_admin" &&
      parsed.fp === expectedFp &&
      typeof parsed.exp === "number" &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

export interface EventAdminSession {
  mode: "host" | "pin";
  email: string | null;
}

export async function getEventAdminSession(): Promise<EventAdminSession | null> {
  const host = await getHostSession();
  if (host) {
    return { mode: "host", email: host.email };
  }
  try {
    const store = await cookies();
    const token = store.get(EVENT_PIN_COOKIE_NAME)?.value;
    if (verifyEventPinToken(token)) {
      return { mode: "pin", email: null };
    }
  } catch {
    // ignore outside request context
  }
  return null;
}
