import "server-only";
import { db, notifications } from "@/db";
import type { Appointment } from "@/db/schema";

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}

// Byte-for-byte parity with the Python app's outbox templates.
export function confirmMessage(a: Appointment): string {
  return `✅ Good news, ${firstName(a.patientName)}! Your appointment *${a.id}* with ${a.doctor} on ${a.date} at ${a.time} is now *CONFIRMED* by our staff. Please arrive 15 minutes early. See you soon! 💙`;
}

export function cancelMessage(a: Appointment): string {
  return `⚠️ Hi ${firstName(a.patientName)}, unfortunately your appointment *${a.id}* with ${a.doctor} on ${a.date} at ${a.time} had to be cancelled by the hospital. Please message us to rebook — sorry for the trouble 🙏`;
}

export async function pushNotification(
  phone: string,
  message: string,
  kind: "confirmed" | "cancelled" | "info" = "info"
) {
  await db.insert(notifications).values({
    phone,
    message,
    kind,
    createdAt: new Date().toISOString(),
    delivered: false,
    read: false,
  });
}
