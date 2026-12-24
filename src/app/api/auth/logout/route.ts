import { NextResponse } from "next/server";
import { HOST_COOKIE_NAME } from "@/lib/auth";
import { EVENT_PIN_COOKIE_NAME } from "@/lib/event-auth";

export async function POST() {
  const res = NextResponse.json({ ok: true, role: "student" });
  res.cookies.set({
    name: HOST_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  res.cookies.set({
    name: EVENT_PIN_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
