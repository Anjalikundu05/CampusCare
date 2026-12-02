"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  HeartPulse,
  LogOut,
  Menu,
  Search,
} from "lucide-react";
import { navigationByRole } from "@/lib/nav";
import { signOutAction } from "@/lib/actions/auth";
import { LiveNotificationBell } from "@/components/notifications/notification-center";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const roleLabels = {
  patient: "Patient",
  medical_officer: "Medical officer",
  opd_desk: "OPD desk",
  responder: "Responder",
  admin: "Administrator",
};

function isActivePath(pathname, href) {
  const [path, hash] = href.split("#");
  if (hash) return false;
  if (path === "/patient" || path === "/officer" || path === "/desk" || path === "/responder" || path === "/admin") {
    return pathname === path;
  }
  return pathname === path || pathname.startsWith(`${path}/`);
}

function initials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function NavigationGroups({ role, pathname, collapsed, onNavigate }) {
  return (
    <nav aria-label="Primary navigation" className="space-y-6">
      {navigationByRole[role].map((group) => (
        <div key={group.label}>
          {!collapsed ? (
            <p className="mb-2 px-3 text-[10px] font-bold tracking-[0.16em] text-[#97a59f]">
              {group.label}
            </p>
          ) : null}
          <ul className="space-y-1">
            {group.items.map(({ label, href, icon: Icon, disabled }) => {
              const active = isActivePath(pathname, href);
              const className = `group flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                disabled
                  ? "cursor-not-allowed text-muted-text"
                  : active
                    ? "bg-primary-soft text-primary"
                    : "text-[#65756f] hover:bg-[#f4f8f6] hover:text-text"
              } ${collapsed ? "justify-center px-0" : ""}`;
              return (
                <li key={label}>
                  {disabled ? (
                    <span
                      aria-label={`${label}, coming soon`}
                      aria-disabled="true"
                      className={className}
                      title={collapsed ? `${label} (coming soon)` : undefined}
                    >
                      <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
                      {!collapsed ? (
                        <>
                          <span className="min-w-0 flex-1 truncate">{label}</span>
                          <span className="text-[9px] font-semibold uppercase tracking-wide">
                            Soon
                          </span>
                        </>
                      ) : null}
                    </span>
                  ) : (
                    <Link
                      aria-current={active ? "page" : undefined}
                      className={className}
                      href={href}
                      onClick={onNavigate}
                      title={collapsed ? label : undefined}
                    >
                      <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
                      {!collapsed ? <span className="truncate">{label}</span> : null}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function SidebarContent({
  role,
  fullName,
  pathname,
  collapsed,
  onNavigate,
  onCollapse,
}) {
  return (
    <div className="flex h-full flex-col bg-white">
      <div className={`flex h-[76px] items-center border-b border-border ${collapsed ? "justify-center px-3" : "justify-between px-5"}`}>
        <Link
          aria-label="CampusCare home"
          className="flex min-w-0 items-center gap-3"
          href={`/${role === "medical_officer" ? "officer" : role === "opd_desk" ? "desk" : role}`}
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-white">
            <HeartPulse aria-hidden="true" size={21} strokeWidth={2} />
          </span>
          {!collapsed ? (
            <span className="min-w-0">
              <span className="block text-[15px] font-bold tracking-[-0.03em] text-text">CampusCare</span>
              <span className="mt-0.5 block text-[10px] font-medium tracking-wide text-muted-text">CAMPUS HEALTH SERVICES</span>
            </span>
          ) : null}
        </Link>
        {onCollapse ? (
          <button
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-text hover:bg-[#f4f8f6] hover:text-text"
            onClick={onCollapse}
            type="button"
          >
            {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          </button>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-6">
        <NavigationGroups
          collapsed={collapsed}
          onNavigate={onNavigate}
          pathname={pathname}
          role={role}
        />
      </div>

      <div className="border-t border-border p-3">
        <div className={`mb-3 flex items-center gap-3 rounded-xl bg-[#f7faf8] p-2.5 ${collapsed ? "justify-center" : ""}`}>
          <span className="relative grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary">
            {initials(fullName)}
            <span className="absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-white bg-primary" />
          </span>
          {!collapsed ? (
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold text-text">{fullName}</span>
              <span className="mt-0.5 block text-[10px] text-muted-text">{roleLabels[role]}</span>
            </span>
          ) : null}
        </div>
        <form action={signOutAction}>
          <button
            className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-[#65756f] hover:bg-[#f4f8f6] hover:text-text ${collapsed ? "justify-center px-0" : ""}`}
            title={collapsed ? "Sign out" : undefined}
            type="submit"
          >
            <LogOut aria-hidden="true" size={17} />
            {!collapsed ? "Sign out" : null}
          </button>
        </form>
      </div>
    </div>
  );
}

function ProfileMenu({ fullName, email, role }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Open ${fullName}'s profile menu`}
        className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-left transition-colors hover:bg-[#f4f8f6]"
      >
        <span className="relative grid size-9 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary">
          {initials(fullName)}
          <span aria-label="Online" className="absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-white bg-primary" />
        </span>
        <span className="hidden max-w-36 sm:block">
          <span className="block truncate text-xs font-semibold text-text">{fullName}</span>
          <span className="mt-0.5 block text-[10px] text-muted-text">{roleLabels[role]}</span>
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 rounded-xl border border-border p-3 shadow-card">
        <p className="truncate text-sm font-semibold text-text">{fullName}</p>
        <p className="mt-1 truncate text-xs text-muted-text">{email}</p>
        <p className="mt-3 flex items-center gap-2 text-xs text-muted-text">
          <span className="size-2 rounded-full bg-primary" /> Online
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppShell({
  children,
  role,
  profile,
  unreadCount,
  notificationCountError,
  initialNotifications = [],
  initialNotificationsError = false,
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const groups = navigationByRole[role];
  const pageTitle = useMemo(
    () =>
      groups.flatMap((group) => group.items).find((item) => isActivePath(pathname, item.href))?.label ??
      (pathname.split("/").pop() || "Dashboard").replace(/-/g, " "),
    [groups, pathname],
  );

  return (
    <div className="min-h-screen bg-background text-text">
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-border bg-white transition-[width] duration-200 lg:block ${collapsed ? "w-[82px]" : "w-[264px]"}`}
      >
        <SidebarContent
          collapsed={collapsed}
          fullName={profile.full_name}
          onCollapse={() => setCollapsed((value) => !value)}
          pathname={pathname}
          role={role}
        />
      </aside>

      <div className={`min-h-screen transition-[padding] duration-200 ${collapsed ? "lg:pl-[82px]" : "lg:pl-[264px]"}`}>
        <header className="sticky top-0 z-20 flex h-[76px] items-center gap-3 border-b border-border bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              aria-label="Open navigation menu"
              className="grid size-10 shrink-0 place-items-center rounded-xl text-[#65756f] hover:bg-[#f4f8f6] lg:hidden"
            >
              <Menu aria-hidden="true" size={20} />
            </SheetTrigger>
            <SheetContent aria-describedby={undefined} className="w-[min(84vw,300px)] border-border p-0" side="left">
              <SheetTitle className="sr-only">CampusCare navigation</SheetTitle>
              <SidebarContent
                collapsed={false}
                fullName={profile.full_name}
                onNavigate={() => setMobileOpen(false)}
                pathname={pathname}
                role={role}
              />
            </SheetContent>
          </Sheet>

          <h1 className="min-w-0 flex-1 truncate text-lg font-semibold capitalize tracking-[-0.03em] text-text sm:text-xl">
            {pageTitle}
          </h1>

          <label className="hidden h-10 w-full max-w-[280px] items-center gap-2 rounded-xl border border-border bg-[#fafcfb] px-3 text-muted-text md:flex">
            <Search aria-hidden="true" size={17} />
            <input
              aria-label="Search CampusCare"
              className="min-w-0 flex-1 bg-transparent text-xs text-text outline-none placeholder:text-muted-text"
              placeholder="Search"
              type="search"
            />
          </label>

          <LiveNotificationBell
            initialCount={unreadCount}
            initialError={notificationCountError}
            initialNotifications={initialNotifications}
            initialNotificationsError={initialNotificationsError}
            userId={profile.id}
          />
          <ProfileMenu email={profile.email} fullName={profile.full_name} role={role} />
        </header>

        <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 sm:py-8 lg:px-9">
          {children}
        </main>
      </div>
    </div>
  );
}
