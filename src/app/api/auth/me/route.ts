import { NextResponse } from "next/server";
import { getHostSession } from "@/lib/auth";

export async function GET() {
  const session = await getHostSession();
  return NextResponse.json({
    authenticated: Boolean(session),
    email: session?.email ?? null,
  });
}

