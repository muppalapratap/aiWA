"use server";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { setStatus } from "@/lib/availability";
import {
  confirmMessage,
  cancelMessage,
  pushNotification,
} from "@/lib/notifications";

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

/** Mirrors POST /api/staff/confirm: flips status + pushes a WhatsApp-style notification. */
export async function setAppointmentStatus(
  appointmentId: string,
  action: "confirmed" | "cancelled"
): Promise<ActionResult> {
  const session = await auth();
  const role = session?.user?.role;
  if (role !== "staff" && role !== "admin") {
    return { ok: false, error: "Not authorized." };
  }

  const apt = await setStatus(appointmentId, action);
  if (!apt) return { ok: false, error: `Appointment ${appointmentId} not found.` };

  if (action === "confirmed") {
    await pushNotification(apt.phone, confirmMessage(apt), "confirmed");
  } else {
    await pushNotification(apt.phone, cancelMessage(apt), "cancelled");
  }

  revalidatePath("/staff");
  revalidatePath("/doctor");
  revalidatePath("/patient");
  return {
    ok: true,
    message:
      action === "confirmed"
        ? `${apt.id} confirmed — patient notified.`
        : `${apt.id} cancelled — patient notified.`,
  };
}
