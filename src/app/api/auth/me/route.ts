import { NextResponse } from "next/server";
import { getRoleSession } from "@/lib/rbac-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getRoleSession();
  return NextResponse.json({
    authenticated: session.role === "admin",
    role: session.role,
    authMethod: session.authMethod,
    email: session.email,
    permissions: session.permissions,
  });
}
