import "server-only";
import { and, eq } from "drizzle-orm";
import { db, doctors, appointments, patients } from "@/db";
import type { Doctor, Appointment } from "@/db/schema";
import { dayAbbrOf, todayISO, nowHM } from "./constants";
import { nextAppointmentId } from "./ids";

export type SlotResult = {
  doctor?: string;
  specialty?: string;
  date?: string;
  day?: string;
  slots?: string[];
  note?: string;
  error?: string;
};

export async function getDoctors(): Promise<Doctor[]> {
  return db.select().from(doctors);
}

/** Match by (partial) name or specialty keyword — mirrors db.find_doctor. */
export async function findDoctor(query: string): Promise<Doctor | null> {
  const q = query.toLowerCase().replace("dr.", "").replace("dr ", "").trim();
  for (const d of await getDoctors()) {
    if (d.name.toLowerCase().includes(q) || d.specialty.toLowerCase().includes(q)) {
      return d;
    }
  }
  return null;
}

export async function findDoctorByName(name: string): Promise<Doctor | null> {
  const rows = await db.select().from(doctors).where(eq(doctors.name, name));
  return rows[0] ?? null;
}

function doctorWorksOn(doctor: Doctor, dateStr: string): boolean {
  return doctor.days.split(";").includes(dayAbbrOf(dateStr));
}

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

/** Port of db.available_slots. */
export async function availableSlots(
  doctorQuery: string,
  dateStr: string
): Promise<SlotResult> {
  const doctor = await findDoctor(doctorQuery);
  if (!doctor) {
    const all = await getDoctors();
    return {
      error: `No doctor found matching '${doctorQuery}'. Available: ${all
        .map((d) => `${d.name} (${d.specialty})`)
        .join(", ")}`,
    };
  }
  if (!isoDate.test(dateStr)) {
    return { error: "Date must be in YYYY-MM-DD format." };
  }
  const today = todayISO();
  if (dateStr < today) {
    return { error: "That date is in the past." };
  }
  if (!doctorWorksOn(doctor, dateStr)) {
    return {
      doctor: doctor.name,
      date: dateStr,
      slots: [],
      note: `${doctor.name} consults on ${doctor.days.replaceAll(";", ", ")} only.`,
    };
  }
  const rows = await db
    .select()
    .from(appointments)
    .where(and(eq(appointments.doctor, doctor.name), eq(appointments.date, dateStr)));
  const booked = new Set(
    rows.filter((a) => a.status !== "cancelled").map((a) => a.time)
  );
  let free = doctor.slots.split(";").filter((s) => !booked.has(s));
  if (dateStr === today) {
    const hm = nowHM();
    free = free.filter((s) => s > hm);
  }
  return {
    doctor: doctor.name,
    specialty: doctor.specialty,
    date: dateStr,
    day: dayAbbrOf(dateStr),
    slots: free,
  };
}

export type UpcomingDay = { date: string; day: string; slots: string[] };

/** Port of db.next_available_days. */
export async function nextAvailableDays(
  doctorQuery: string,
  count = 3
): Promise<{
  doctor?: string;
  specialty?: string;
  consulting_days?: string;
  upcoming: UpcomingDay[];
  error?: string;
}> {
  const doctor = await findDoctor(doctorQuery);
  if (!doctor) return { upcoming: [], error: `No doctor found matching '${doctorQuery}'.` };
  const days: UpcomingDay[] = [];
  const start = new Date(todayISO() + "T12:00:00");
  for (let i = 0; days.length < count && i < 21; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;
    const res = await availableSlots(doctor.name, iso);
    if (res.slots && res.slots.length > 0) {
      days.push({ date: iso, day: dayAbbrOf(iso), slots: res.slots });
    }
  }
  return {
    doctor: doctor.name,
    specialty: doctor.specialty,
    consulting_days: doctor.days.replaceAll(";", ", "),
    upcoming: days,
  };
}

export type BookResult =
  | { success: true; appointment: Appointment; note: string }
  | { success?: false; error: string };

/** Port of db.book_appointment — validated + transactional. */
export async function bookAppointment(input: {
  name: string;
  phone: string;
  doctorQuery: string;
  date: string;
  time: string;
  healthIssue: string;
}): Promise<BookResult> {
  const slots = await availableSlots(input.doctorQuery, input.date);
  if (slots.error) return { error: slots.error };
  if (!slots.slots || !slots.slots.includes(input.time)) {
    const free = slots.slots?.join(", ") || "none — try another day";
    return {
      error: `${input.time} is not available for ${slots.doctor} on ${input.date}. Free slots: ${free}.${
        slots.note ? " " + slots.note : ""
      }`,
    };
  }
  const doctorName = slots.doctor!;
  const createdAt = new Date().toISOString().slice(0, 19);

  const apt = await db.transaction(async (tx) => {
    const idRows = await tx
      .select({ id: appointments.id })
      .from(appointments);
    // compute next id inside the tx for atomicity
    let maxNum = 1000;
    for (const r of idRows) {
      const n = parseInt(r.id.slice(4), 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
    const id = `APT-${maxNum + 1}`;
    const row = {
      id,
      patientName: input.name,
      phone: input.phone,
      doctor: doctorName,
      date: input.date,
      time: input.time,
      healthIssue: input.healthIssue,
      status: "pending" as const,
      createdAt,
    };
    await tx.insert(appointments).values(row);

    const existing = await tx
      .select()
      .from(patients)
      .where(eq(patients.phone, input.phone));
    if (existing.length === 0) {
      await tx.insert(patients).values({
        name: input.name,
        phone: input.phone,
        knownConditions: input.healthIssue,
        registeredDate: todayISO(),
      });
    }
    return row;
  });

  return {
    success: true,
    appointment: apt,
    note: "Booked as PENDING — hospital staff will confirm shortly and the patient will get a confirmation message.",
  };
}

/** Port of db.cancel_appointment (guards phone ownership + already-cancelled). */
export async function cancelAppointment(
  phone: string,
  aptId: string
): Promise<{ success: true; cancelled: Appointment } | { error: string }> {
  const norm = (p: string) => p.replaceAll(" ", "");
  const rows = await db.select().from(appointments).where(eq(appointments.id, aptId));
  const row = rows[0];
  if (!row || norm(row.phone) !== norm(phone)) {
    return { error: `No appointment ${aptId} found for this phone number.` };
  }
  if (row.status === "cancelled") return { error: `${aptId} is already cancelled.` };
  await db.update(appointments).set({ status: "cancelled" }).where(eq(appointments.id, aptId));
  return { success: true, cancelled: { ...row, status: "cancelled" } };
}

/** Staff/admin status change by id (no phone guard). Port of db.set_status. */
export async function setStatus(
  aptId: string,
  status: "pending" | "confirmed" | "cancelled"
): Promise<Appointment | null> {
  const rows = await db.select().from(appointments).where(eq(appointments.id, aptId));
  const row = rows[0];
  if (!row) return null;
  await db.update(appointments).set({ status }).where(eq(appointments.id, aptId));
  return { ...row, status };
}

// nextAppointmentId re-exported for callers that need it standalone.
export { nextAppointmentId };
