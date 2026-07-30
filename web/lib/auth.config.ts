import type { NextAuthConfig } from "next-auth";
import type { Role } from "./constants";

// Edge-safe config (NO database / bcrypt imports). Imported by middleware.
export const authConfig = {
  trustHost: true,
  pages: { signIn: "/login" },
  session: { strategy: "jwt" },
  providers: [], // real providers added in lib/auth.ts (Node runtime)
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as { role: Role }).role;
        token.doctorId = (user as { doctorId?: number | null }).doctorId ?? null;
        token.phone = (user as { phone?: string | null }).phone ?? null;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = (token.id as string) ?? "";
        session.user.role = token.role as Role;
        session.user.doctorId = (token.doctorId as number | null) ?? null;
        session.user.phone = (token.phone as string | null) ?? null;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
