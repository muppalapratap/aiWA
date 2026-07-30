"use server";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { createBooking, cancelBooking, getAvailability } from "@/lib/calcom";

export type BookState =
  | { ok: true; message: string; appointmentId: string }
  | { ok: false; error: string }
  | undefined;

export async function bookAppointmentAction(
  _prev: BookState,
  formData: FormData
): Promise<BookState> {
  const session = await auth();
  const user = session?.user;
  if (!user || (user.role !== "patient" && user.role !== "admin")) {
    return { ok: false, error: "Not authorized." };
  }

  const doctor = String(formData.get("doctor") ?? "");
  const date = String(formData.get("date") ?? "");
  const time = String(formData.get("time") ?? "");
  const healthIssue = String(formData.get("healthIssue") ?? "").trim();
  const name = String(formData.get("name") ?? user.name ?? "Patient");
  const phone = String(formData.get("phone") ?? user.phone ?? "");

  if (!doctor || !date || !time) return { ok: false, error: "Please pick a doctor, date, and time." };
  if (!healthIssue) return { ok: false, error: "Please describe your health issue." };
  if (!phone) return { ok: false, error: "No phone number on file for this account." };

  const res = await createBooking({ name, phone, doctor, date, time, healthIssue });
  if (!("success" in res) || !res.success) {
    return { ok: false, error: (res as { error: string }).error };
  }

  revalidatePath("/patient");
  revalidatePath("/staff");
  revalidatePath("/doctor");
  return {
    ok: true,
    appointmentId: res.appointment.id,
    message: `Booked as PENDING — ${res.appointment.id}. Our staff will confirm shortly.`,
  };
}

export async function cancelMyAppointmentAction(
  appointmentId: string
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const session = await auth();
  const user = session?.user;
  if (!user?.phone) return { ok: false, error: "Not authorized." };

  const res = await cancelBooking({ phone: user.phone, appointmentId });
  if ("error" in res) return { ok: false, error: res.error };

  revalidatePath("/patient");
  revalidatePath("/staff");
  revalidatePath("/doctor");
  return { ok: true, message: `${appointmentId} cancelled.` };
}

/** Server action used by the booking UI to fetch free slots for a doctor+date. */
export async function fetchSlotsAction(doctor: string, date: string) {
  const session = await auth();
  if (!session?.user) return { error: "Not authorized." };
  return getAvailability(doctor, date);
}
