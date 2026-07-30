import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getMyNotifications } from "@/lib/queries";

export const dynamic = "force-dynamic";

// Mirrors GET /api/notifications?phone= but non-destructive (does not pop).
export async function GET(req: Request) {
  const session = await auth();
  const user = session?.user;
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const phoneParam = new URL(req.url).searchParams.get("phone");
  // Patients may only read their own; staff/admin may query any phone.
  const phone =
    user.role === "patient" ? user.phone ?? "" : phoneParam ?? user.phone ?? "";
  if (!phone) return NextResponse.json({ messages: [] });

  const msgs = (await getMyNotifications(phone)).map((n) => n.message);
  return NextResponse.json({ messages: msgs });
}
