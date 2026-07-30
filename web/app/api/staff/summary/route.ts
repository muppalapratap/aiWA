import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getStaffSummary } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await auth();
  const role = session?.user?.role;
  if (role !== "staff" && role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const day = new URL(req.url).searchParams.get("day") ?? undefined;
  return NextResponse.json(await getStaffSummary(day));
}
