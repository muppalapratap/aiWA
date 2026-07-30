import type { Role } from "@/lib/constants";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: Role;
      doctorId?: number | null;
      phone?: string | null;
    } & DefaultSession["user"];
  }

  interface User {
    role: Role;
    doctorId?: number | null;
    phone?: string | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: Role;
    doctorId?: number | null;
    phone?: string | null;
  }
}
