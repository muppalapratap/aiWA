"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard,
  CalendarCheck,
  CalendarRange,
  Stethoscope,
  Users,
  CalendarPlus,
  ListChecks,
  Gauge,
  Menu,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/logo";
import type { Role } from "@/lib/constants";

type NavItem = { href: string; label: string; icon: React.ElementType };

const NAV: Record<Role, NavItem[]> = {
  admin: [
    { href: "/admin/overview", label: "Overview", icon: Gauge },
    { href: "/admin/appointments", label: "Appointments", icon: CalendarCheck },
    { href: "/staff/calendar", label: "Calendar", icon: CalendarRange },
    { href: "/admin/doctors", label: "Doctors", icon: Stethoscope },
    { href: "/admin/patients", label: "Patients", icon: Users },
    { href: "/staff", label: "Staff desk", icon: ListChecks },
    { href: "/doctor", label: "Doctor view", icon: LayoutDashboard },
  ],
  staff: [
    { href: "/staff", label: "Front desk", icon: ListChecks },
    { href: "/staff/calendar", label: "Calendar", icon: CalendarRange },
  ],
  doctor: [
    { href: "/doctor", label: "My schedule", icon: LayoutDashboard },
    { href: "/doctor/calendar", label: "My calendar", icon: CalendarRange },
  ],
  patient: [
    { href: "/patient", label: "My appointments", icon: CalendarCheck },
    { href: "/patient/book", label: "Book appointment", icon: CalendarPlus },
  ],
};

const ROLE_LABEL: Record<Role, string> = {
  admin: "Administrator",
  staff: "Front Desk",
  doctor: "Doctor",
  patient: "Patient",
};

export function AppSidebar({
  role,
  name,
  email,
  logout,
}: {
  role: Role;
  name: string;
  email: string;
  logout: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = NAV[role] ?? [];

  // Most-specific match wins so nested routes don't light up their parent.
  const activeHref = items
    .filter((i) => pathname === i.href || pathname.startsWith(i.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const nav = (
    <nav className="flex flex-1 flex-col gap-1 px-3 py-2">
      {items.map((item) => {
        const active = item.href === activeHref;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground"
            )}
          >
            <Icon className="size-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="flex items-center justify-between border-b bg-sidebar px-4 py-3 md:hidden">
        <Logo size={32} />
        <button
          onClick={() => setOpen((v) => !v)}
          className="rounded-md p-2 hover:bg-sidebar-accent"
          aria-label="Toggle menu"
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {/* Sidebar */}
      <aside
        className={cn(
          "z-40 flex w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar",
          "md:sticky md:top-0 md:h-screen",
          open ? "fixed inset-y-0 left-0" : "hidden md:flex"
        )}
      >
        <div className="hidden items-center border-b border-sidebar-border px-4 py-4 md:flex">
          <Logo size={38} />
        </div>
        {nav}
        <div className="border-t border-sidebar-border p-3">
          <div className="mb-2 flex items-center gap-3 rounded-md px-2 py-2">
            <span className="flex size-9 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
              {name.slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {ROLE_LABEL[role]}
              </span>
            </span>
          </div>
          {logout}
        </div>
      </aside>

      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}
    </>
  );
}
