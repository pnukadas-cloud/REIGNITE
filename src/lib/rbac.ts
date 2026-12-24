export type UserRole = "student" | "admin";
export type AdminAuthMethod = "host" | "pin" | null;

export type Permission =
  | "student:checkin"
  | "student:play"
  | "scoreboard:view"
  | "event:manage"
  | "scores:manage"
  | "quiz:manage"
  | "room:host";

export interface RoleSession {
  role: UserRole;
  authMethod: AdminAuthMethod;
  email: string | null;
  permissions: Permission[];
}

export const STUDENT_SESSION: RoleSession = {
  role: "student",
  authMethod: null,
  email: null,
  permissions: ["student:checkin", "student:play", "scoreboard:view"],
};

export const HOST_ADMIN_PERMISSIONS: Permission[] = [
  "student:checkin",
  "student:play",
  "scoreboard:view",
  "event:manage",
  "scores:manage",
  "quiz:manage",
  "room:host",
];

export const PIN_ADMIN_PERMISSIONS: Permission[] = [
  "student:checkin",
  "student:play",
  "scoreboard:view",
  "event:manage",
  "scores:manage",
];

export function hasPermission(
  session: RoleSession | null | undefined,
  permission: Permission
): boolean {
  if (!session) return STUDENT_SESSION.permissions.includes(permission);
  return session.permissions.includes(permission);
}

export function isAdminRole(session: RoleSession | null | undefined): boolean {
  return session?.role === "admin";
}

export function getRoleLabel(session: RoleSession | null | undefined): string {
  if (!session || session.role !== "admin") return "Student";
  return session.authMethod === "pin" ? "Event Admin" : "Admin";
}

export interface NavItem {
  id: string;
  label: string;
  href: string;
  exact?: boolean;
}

/**
 * Returns the top navigation menu items tailored strictly to the active role.
 * Students never see admin links; admins get direct access to management views.
 */
export function getTopNavItems(session: RoleSession): NavItem[] {
  if (session.role === "admin") {
    const items: NavItem[] = [
      { id: "event-admin", label: "Event Admin", href: "/admin/event" },
      { id: "scoreboard", label: "Scoreboard", href: "/scoreboard" },
    ];
    if (hasPermission(session, "quiz:manage")) {
      items.push({ id: "builder", label: "Quiz Studio", href: "/builder" });
    }
    if (hasPermission(session, "room:host")) {
      items.push({
        id: "host-stage",
        label: "Host Stage",
        href: "/#scheduled-lineup",
      });
    }
    items.push({ id: "checkin", label: "Check-in Desk", href: "/checkin" });
    return items;
  }

  // Student-only navigation menu
  return [
    { id: "join", label: "Join Quiz", href: "/#join-console" },
    { id: "checkin", label: "Check-in", href: "/checkin" },
    { id: "scoreboard", label: "Live Scoreboard", href: "/scoreboard" },
  ];
}
