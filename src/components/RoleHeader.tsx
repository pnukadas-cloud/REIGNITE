"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  GraduationCap,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from "lucide-react";
import { BrandMark } from "./BrandMark";
import { HostLoginForm } from "./HostLoginForm";
import { EventPinLoginForm } from "./event/EventPinLoginForm";
import {
  getRoleLabel,
  getTopNavItems,
  isAdminRole,
  type RoleSession,
} from "@/lib/rbac";

export function RoleHeader({
  session,
  pinEnabled = false,
  compact = false,
  rightActions,
  onAuthChange,
  onJoinClick,
  onLineupClick,
}: {
  session: RoleSession;
  pinEnabled?: boolean;
  compact?: boolean;
  rightActions?: ReactNode;
  onAuthChange?: (nextRole: "student" | "admin") => void;
  onJoinClick?: () => void;
  onLineupClick?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loginOpen, setLoginOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authTab, setAuthTab] = useState<"host" | "pin">("host");

  const isAdmin = isAdminRole(session);
  const roleLabel = getRoleLabel(session);
  const navItems = getTopNavItems(session);
  const hostMonogram = session.email
    ? session.email.split("@")[0].slice(0, 2).toUpperCase()
    : "AD";

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setMobileMenuOpen(false);
    onAuthChange?.("student");
    router.refresh();
  }

  function handleLoginSuccess() {
    setLoginOpen(false);
    setMobileMenuOpen(false);
    onAuthChange?.("admin");
    router.refresh();
  }

  function isItemActive(href: string): boolean {
    if (href.startsWith("/#")) {
      return pathname === "/" && href === "/#join-console";
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const baseLink =
    "whitespace-nowrap h-8 px-3 rounded-lg inline-flex items-center gap-1.5 font-display text-xs sm:text-sm font-medium transition-colors cursor-pointer";

  const renderNavLink = (
    item: { id: string; label: string; href: string },
    mobile = false
  ) => {
    const active = isItemActive(item.href);
    const cls = mobile
      ? `w-full h-11 px-3.5 rounded-xl font-display text-sm font-semibold flex items-center justify-between transition-colors ${
          active
            ? "bg-gold/20 text-ivory border border-gold/40"
            : "bg-card/70 text-champagne hover:text-ivory border border-ivory/8"
        }`
      : `${baseLink} ${
          active
            ? "bg-gold/20 text-ivory border border-gold/35"
            : "text-champagne hover:text-ivory hover:bg-gold/10 border border-transparent"
        }`;

    if (item.id === "join" && pathname === "/" && onJoinClick) {
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onJoinClick();
          }}
          className={cls}
        >
          {item.label}
        </button>
      );
    }

    if (item.id === "host-stage" && pathname === "/" && onLineupClick) {
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onLineupClick();
          }}
          className={cls}
        >
          {item.label}
        </button>
      );
    }

    return (
      <Link
        key={item.id}
        href={item.href}
        onClick={() => setMobileMenuOpen(false)}
        className={cls}
      >
        {item.label}
      </Link>
    );
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-gold/18 bg-hall/85 backdrop-blur-xl">
        <div className="page-wrap h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark compact={compact} />
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-[10px] font-bold uppercase tracking-[0.14em] shrink-0 border ${
                isAdmin
                  ? "bg-gold/16 border-gold/45 text-gold"
                  : "bg-card border-ivory/15 text-champagne/80"
              }`}
              title={`Active role: ${roleLabel}`}
            >
              {isAdmin ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : (
                <GraduationCap className="w-3.5 h-3.5" />
              )}
              <span>{roleLabel}</span>
            </span>
          </div>

          {/* Role-specific Desktop Navigation */}
          <nav
            aria-label={`${roleLabel} navigation`}
            className={`hidden lg:flex items-center gap-1 px-1.5 py-1 rounded-xl border ${
              isAdmin
                ? "bg-raised/85 border-gold/30"
                : "bg-card/85 border-gold/18"
            }`}
          >
            {navItems.map((item) => renderNavLink(item, false))}
          </nav>

          {/* Right Action Cluster */}
          <div className="flex items-center gap-2 shrink-0">
            {rightActions}

            {isAdmin ? (
              <>
                {session.email ? (
                  <span
                    className="hidden xl:inline-flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-card border border-gold/35 text-xs text-ivory"
                    title={session.email}
                  >
                    <span className="w-6 h-6 rounded-full btn-amber-pill text-deep font-tech font-bold text-[10px] flex items-center justify-center">
                      {hostMonogram}
                    </span>
                    <span className="max-w-[140px] truncate font-mono">
                      {session.email}
                    </span>
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="hidden sm:inline-flex h-9 px-3 rounded-xl bg-card border border-gold/25 hover:border-no/60 text-champagne hover:text-no font-display font-semibold text-xs items-center gap-1.5 transition-colors cursor-pointer"
                  title="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Sign out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setLoginOpen(true)}
                className="hidden sm:inline-flex whitespace-nowrap h-9 px-3.5 rounded-xl bg-card border border-gold/38 hover:border-gold text-champagne hover:text-ivory font-display font-semibold text-xs sm:text-sm items-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-gold" />
                <span>Admin login</span>
              </button>
            )}

            {/* Mobile Menu Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden h-9 w-9 rounded-xl bg-card border border-gold/25 hover:border-gold text-champagne hover:text-ivory inline-flex items-center justify-center cursor-pointer"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? (
                <X className="w-4 h-4" />
              ) : (
                <Menu className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Role-Specific Menu Drawer */}
        {mobileMenuOpen ? (
          <div className="lg:hidden border-t border-gold/15 bg-hall/96 backdrop-blur-xl px-4 py-4 space-y-3 animate-fade-up">
            <div className="flex items-center justify-between px-1">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-[10px] font-bold uppercase tracking-[0.14em] border ${
                  isAdmin
                    ? "bg-gold/16 border-gold/45 text-gold"
                    : "bg-card border-ivory/15 text-champagne/80"
                }`}
              >
                {isAdmin ? (
                  <ShieldCheck className="w-3.5 h-3.5" />
                ) : (
                  <GraduationCap className="w-3.5 h-3.5" />
                )}
                <span>{roleLabel} menu</span>
              </span>
              {session.email ? (
                <span className="font-mono text-[11px] text-champagne/65 truncate max-w-[180px]">
                  {session.email}
                </span>
              ) : null}
            </div>

            <div className="space-y-2">
              {navItems.map((item) => renderNavLink(item, true))}
            </div>

            <div className="pt-2 border-t border-ivory/10">
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="w-full h-11 rounded-xl bg-no/12 border border-no/40 text-no font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign out (Switch to Student view)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setLoginOpen(true);
                  }}
                  className="w-full h-11 rounded-xl btn-amber-pill text-well font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Admin login</span>
                </button>
              )}
            </div>
          </div>
        ) : null}
      </header>

      {/* Admin Login Modal */}
      {loginOpen ? (
        <div
          className="fixed inset-0 z-50 bg-void/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setLoginOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl glass-amber-card border border-ivory/12 p-6 sm:p-8 space-y-5 shadow-[0_24px_64px_rgba(0,0,0,0.75)] animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-gold">
                  Role Switch
                </p>
                <h2 className="font-display text-2xl font-bold text-ivory mt-1">
                  Admin sign in
                </h2>
                <p className="text-sm text-champagne/85 mt-1.5">
                  Sign in with an authorised IEEE CS email{pinEnabled ? " or event admin PIN" : ""} to unlock admin tools.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLoginOpen(false)}
                className="h-9 w-9 rounded-lg bg-card border border-ivory/12 hover:border-gold text-champagne hover:text-ivory inline-flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Close sign in"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {pinEnabled ? (
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-void border border-gold/20">
                <button
                  type="button"
                  onClick={() => setAuthTab("host")}
                  className={`h-9 rounded-lg font-display text-xs font-semibold cursor-pointer ${
                    authTab === "host"
                      ? "bg-gold/20 text-ivory border border-gold/40"
                      : "text-champagne/70 hover:text-ivory"
                  }`}
                >
                  Organiser login
                </button>
                <button
                  type="button"
                  onClick={() => setAuthTab("pin")}
                  className={`h-9 rounded-lg font-display text-xs font-semibold cursor-pointer ${
                    authTab === "pin"
                      ? "bg-gold/20 text-ivory border border-gold/40"
                      : "text-champagne/70 hover:text-ivory"
                  }`}
                >
                  Admin PIN
                </button>
              </div>
            ) : null}

            {pinEnabled && authTab === "pin" ? (
              <EventPinLoginForm
                submitLabel="Unlock Event Admin"
                onSuccess={handleLoginSuccess}
              />
            ) : (
              <HostLoginForm
                submitLabel="Unlock Admin Console"
                onSuccess={handleLoginSuccess}
              />
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
