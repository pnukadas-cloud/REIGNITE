import { getHostSession } from "./auth";
import { getEventAdminSession } from "./event-auth";
import {
  HOST_ADMIN_PERMISSIONS,
  PIN_ADMIN_PERMISSIONS,
  STUDENT_SESSION,
  type RoleSession,
} from "./rbac";

/**
 * Server-side RBAC session resolver.
 * Checks organiser cookie first (full admin), then optional Event Admin PIN cookie
 * (event/scorekeeper admin), otherwise defaults to read-only/participant student role.
 */
export async function getRoleSession(): Promise<RoleSession> {
  const host = await getHostSession();
  if (host) {
    return {
      role: "admin",
      authMethod: "host",
      email: host.email,
      permissions: HOST_ADMIN_PERMISSIONS,
    };
  }

  const eventAdmin = await getEventAdminSession();
  if (eventAdmin && eventAdmin.mode === "pin") {
    return {
      role: "admin",
      authMethod: "pin",
      email: null,
      permissions: PIN_ADMIN_PERMISSIONS,
    };
  }

  return STUDENT_SESSION;
}
