"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, appointments } from "@/db";
import { requireAdmin } from "@/lib/admin-guard";
import { bookAppointment, setStatus } from "@/lib/availability";
import {
  confirmMessage,
  cancelMessage,
  pushNotification,
} from "@/lib/notifications";
import type { AppointmentStatus } from "@/lib/constants";

export type CrudResult = { ok: true; message: string } | { ok: false; error: string };

export async function createAppointment(formData: FormData): Promise<CrudResult> {
  if (!(await requireAdmin()).ok) return { ok: false, error: "Not authorized." };
  const name = String(formData.get("patientName") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const doctor = String(formData.get("doctor") ?? "").trim();
  const date = String(formData.get("date") ?? "").trim();
  const time = String(formData.get("time") ?? "").trim();
  const healthIssue = String(formData.get("healthIssue") ?? "").trim();
  if (!name || !phone || !doctor || !date || !time) {
    return { ok: false, error: "Patient, phone, doctor, date and time are required." };
  }
  const res = await bookAppointment({ name, phone, doctorQuery: doctor, date, time, healthIssue });
  if (!("success" in res) || !res.success) {
    return { ok: false, error: (res as { error: string }).error };
  }
  revalidatePath("/admin/appointments");
  revalidatePath("/staff");
  revalidatePath("/doctor");
  return { ok: true, message: `Created ${res.appointment.id} (pending).` };
}

export async function changeAppointmentStatus(
  id: string,
  status: AppointmentStatus,
  notify = true
): Promise<CrudResult> {
  if (!(await requireAdmin()).ok) return { ok: false, error: "Not authorized." };
  const apt = await setStatus(id, status);
  if (!apt) return { ok: false, error: `${id} not found.` };
  if (notify && status === "confirmed") await pushNotification(apt.phone, confirmMessage(apt), "confirmed");
  if (notify && status === "cancelled") await pushNotification(apt.phone, cancelMessage(apt), "cancelled");
  revalidatePath("/admin/appointments");
  revalidatePath("/staff");
  revalidatePath("/doctor");
  revalidatePath("/patient");
  return { ok: true, message: `${id} set to ${status}.` };
}

export async function deleteAppointment(id: string): Promise<CrudResult> {
  if (!(await requireAdmin()).ok) return { ok: false, error: "Not authorized." };
  await db.delete(appointments).where(eq(appointments.id, id));
  revalidatePath("/admin/appointments");
  revalidatePath("/staff");
  revalidatePath("/doctor");
  return { ok: true, message: `${id} deleted.` };
}
