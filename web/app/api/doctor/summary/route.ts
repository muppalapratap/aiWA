import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getDoctorSummary } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await auth();
  const user = session?.user;
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const day = new URL(req.url).searchParams.get("day") ?? undefined;
  const onlyDoctorId = user.role === "doctor" ? user.doctorId ?? null : null;
  return NextResponse.json(await getDoctorSummary(day, onlyDoctorId));
}
