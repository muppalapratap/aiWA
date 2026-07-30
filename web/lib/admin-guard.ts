import "server-only";
import { auth } from "@/lib/auth";

export async function requireAdmin(): Promise<{ ok: boolean }> {
  const session = await auth();
  return { ok: session?.user?.role === "admin" };
}
