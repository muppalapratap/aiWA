import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth.config";
import { ROLE_LANDING, type Role } from "@/lib/constants";

const { auth } = NextAuth(authConfig);

// Which roles may enter each top-level section.
const SECTION_ROLES: Record<string, Role[]> = {
  "/admin": ["admin"],
  "/staff": ["staff", "admin"],
  "/doctor": ["doctor", "admin"],
  "/patient": ["patient", "admin"],
};

function landingFor(role?: Role): string {
  return role ? ROLE_LANDING[role] : "/login";
}

export default auth((req) => {
  const { nextUrl } = req;
  const path = nextUrl.pathname;
  const isLoggedIn = Boolean(req.auth);
  const role = req.auth?.user?.role as Role | undefined;

  // /login is public; bounce logged-in users to their dashboard.
  if (path === "/login") {
    if (isLoggedIn) return NextResponse.redirect(new URL(landingFor(role), nextUrl));
    return NextResponse.next();
  }

  if (!isLoggedIn) {
    const url = new URL("/login", nextUrl);
    if (path !== "/") url.searchParams.set("callbackUrl", path);
    return NextResponse.redirect(url);
  }

  // Role gating per section.
  for (const [prefix, allowed] of Object.entries(SECTION_ROLES)) {
    if (path.startsWith(prefix) && role && !allowed.includes(role)) {
      return NextResponse.redirect(new URL(landingFor(role), nextUrl));
    }
  }

  return NextResponse.next();
});

export const config = {
  // Run on everything except Next internals, auth API, and static assets.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|logo.svg|.*\\.svg).*)"],
};
