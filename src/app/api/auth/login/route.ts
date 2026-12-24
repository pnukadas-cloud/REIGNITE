import { NextResponse } from "next/server";
import {
  HOST_COOKIE_NAME,
  createHostSessionToken,
  normalizeHostEmail,
  verifyHostCredentials,
} from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
    };

    const email = normalizeHostEmail(body.email ?? "");
    const password = String(body.password ?? "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Enter both your authorised IEEE email and password." },
        { status: 400 }
      );
    }

    if (!verifyHostCredentials(email, password)) {
      return NextResponse.json(
        {
          error:
            "Access denied. Only authorised IEEE CS GITAM organisers with the valid password may open the Host Console.",
        },
        { status: 401 }
      );
    }

    const token = createHostSessionToken(email);
    const res = NextResponse.json({ ok: true, email });
    res.cookies.set({
      name: HOST_COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    return res;
  } catch (err) {
    console.error("POST /api/auth/login error:", err);
    return NextResponse.json(
      { error: "Login failed. Please try again." },
      { status: 500 }
    );
  }
}

