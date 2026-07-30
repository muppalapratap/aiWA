import { sql } from "drizzle-orm";
import { db, appointments } from "@/db";

/**
 * Next sequential appointment id: "APT-1001", "APT-1002", ...
 * Uses MAX(numeric suffix)+1 (robust across deletes/cancellations, unlike the
 * Python count+1). Floors at 1001 so an empty table starts at APT-1001.
 */
export async function nextAppointmentId(): Promise<string> {
  const rows = await db
    .select({ maxNum: sql<number | null>`MAX(CAST(substr(${appointments.id}, 5) AS INTEGER))` })
    .from(appointments);
  const maxNum = rows[0]?.maxNum ?? 1000;
  const next = Math.max(1000, maxNum) + 1;
  return `APT-${next}`;
}
