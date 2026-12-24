import { NextResponse } from "next/server";
import {
  EVENT_PIN_COOKIE_NAME,
  createEventPinToken,
  isEventPinEnabled,
  verifyEventPin,
} from "@/lib/event-auth";

export async function POST(req: Request) {
  try {
    if (!isEventPinEnabled()) {
      return NextResponse.json(
        {
          error:
            "Scorekeeper PIN is not configured on this server. Sign in with your organiser email and password instead.",
        },
        { status: 400 }
      );
    }

    const body = (await req.json()) as { pin?: string };
    const pin = String(body.pin ?? "").trim();
    if (!pin) {
      return NextResponse.json(
        { error: "Enter the event admin PIN." },
        { status: 400 }
      );
    }

    if (!verifyEventPin(pin)) {
      return NextResponse.json(
        { error: "Incorrect admin PIN." },
        { status: 401 }
      );
    }

    const token = createEventPinToken();
    const res = NextResponse.json({ ok: true, mode: "pin" });
    res.cookies.set({
      name: EVENT_PIN_COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return res;
  } catch (err) {
    console.error("POST /api/event/auth/pin error:", err);
    return NextResponse.json(
      { error: "PIN check failed. Please try again." },
      { status: 500 }
    );
  }
}
