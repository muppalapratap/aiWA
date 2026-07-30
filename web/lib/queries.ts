import "server-only";
import { eq } from "drizzle-orm";
import { db, appointments, doctors, patients, notifications } from "@/db";
import type { Appointment } from "@/db/schema";
import { todayISO, DAY_ABBR, dayAbbrOf } from "./constants";

const norm = (p: string) => p.replaceAll(" ", "");

function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export type StaffSummary = {
  date: string;
  today: Appointment[];
  counts: { total: number; confirmed: number; pending: number; cancelled: number };
  all_pending: Appointment[];
  recent_cancellations: Appointment[];
};

/** Mirrors app.py staff_summary. */
export async function getStaffSummary(day?: string): Promise<StaffSummary> {
  const d = day || todayISO();
  const all = await db.select().from(appointments);
  const todays = all.filter((a) => a.date === d);
  return {
    date: d,
    today: todays.sort((a, b) => a.time.localeCompare(b.time)),
    counts: {
      total: todays.length,
      confirmed: todays.filter((a) => a.status === "confirmed").length,
      pending: todays.filter((a) => a.status === "pending").length,
      cancelled: todays.filter((a) => a.status === "cancelled").length,
    },
    all_pending: all.filter((a) => a.status === "pending"),
    recent_cancellations: all.filter((a) => a.status === "cancelled").slice(-10),
  };
}

export type DoctorDay = {
  doctor: string;
  specialty: string;
  count: number;
  appointments: Appointment[];
};

/** Mirrors app.py doctor_summary (cancelled excluded). Optional filter to one doctor. */
export async function getDoctorSummary(
  day?: string,
  onlyDoctorId?: number | null
): Promise<{ date: string; doctors: DoctorDay[] }> {
  const d = day || todayISO();
  let docs = await db.select().from(doctors);
  if (onlyDoctorId != null) docs = docs.filter((doc) => doc.id === onlyDoctorId);
  const allApts = await db.select().from(appointments);
  const out: DoctorDay[] = docs.map((doc) => {
    const apts = allApts
      .filter((a) => a.doctor === doc.name && a.date === d && a.status !== "cancelled")
      .sort((a, b) => a.time.localeCompare(b.time));
    return { doctor: doc.name, specialty: doc.specialty, count: apts.length, appointments: apts };
  });
  return { date: d, doctors: out };
}

export async function getMyAppointments(phone: string): Promise<Appointment[]> {
  const all = await db.select().from(appointments);
  return all
    .filter((a) => norm(a.phone) === norm(phone))
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
}

export async function getMyNotifications(phone: string) {
  const all = await db.select().from(notifications);
  return all
    .filter((n) => norm(n.phone) === norm(phone))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function markNotificationsRead(phone: string) {
  const rows = await db.select().from(notifications);
  for (const n of rows) {
    if (norm(n.phone) === norm(phone) && !n.read) {
      await db
        .update(notifications)
        .set({ read: true, delivered: true })
        .where(eq(notifications.id, n.id));
    }
  }
}

// ---------- Calendar ----------

export type CalendarAppointment = Pick<
  Appointment,
  "id" | "patientName" | "phone" | "doctor" | "date" | "time" | "healthIssue" | "status"
>;

/** All appointments (optionally one doctor) for the month calendar. */
export async function getCalendarAppointments(
  onlyDoctorId?: number | null
): Promise<CalendarAppointment[]> {
  const all = await db.select().from(appointments);
  let filtered = all;
  if (onlyDoctorId != null) {
    const docs = await db.select().from(doctors).where(eq(doctors.id, onlyDoctorId));
    const name = docs[0]?.name;
    filtered = name ? all.filter((a) => a.doctor === name) : [];
  }
  return filtered
    .map((a) => ({
      id: a.id,
      patientName: a.patientName,
      phone: a.phone,
      doctor: a.doctor,
      date: a.date,
      time: a.time,
      healthIssue: a.healthIssue,
      status: a.status,
    }))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

// ---------- Metrics ----------

export type StaffMetrics = {
  totalAppointments: number;
  upcoming: number; // today or later, not cancelled
  thisWeek: number;
  totalPatients: number;
  totalDoctors: number;
  byStatus: { confirmed: number; pending: number; cancelled: number };
  last7: { date: string; label: string; count: number }[];
  busiestUpcoming?: { date: string; count: number };
};

export async function getStaffMetrics(): Promise<StaffMetrics> {
  const today = todayISO();
  const weekEnd = addDays(today, 7);
  const [all, pats, docs] = await Promise.all([
    db.select().from(appointments),
    db.select().from(patients),
    db.select().from(doctors),
  ]);
  const active = all.filter((a) => a.status !== "cancelled");

  const last7 = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    return {
      date,
      label: DAY_ABBR[(new Date(date + "T12:00:00").getDay() + 6) % 7],
      count: all.filter((a) => a.date === date && a.status !== "cancelled").length,
    };
  });

  const upcomingByDay = new Map<string, number>();
  for (const a of active) {
    if (a.date >= today) upcomingByDay.set(a.date, (upcomingByDay.get(a.date) ?? 0) + 1);
  }
  let busiestUpcoming: { date: string; count: number } | undefined;
  for (const [date, count] of upcomingByDay) {
    if (!busiestUpcoming || count > busiestUpcoming.count) busiestUpcoming = { date, count };
  }

  return {
    totalAppointments: all.length,
    upcoming: active.filter((a) => a.date >= today).length,
    thisWeek: active.filter((a) => a.date >= today && a.date < weekEnd).length,
    totalPatients: pats.length,
    totalDoctors: docs.length,
    byStatus: {
      confirmed: all.filter((a) => a.status === "confirmed").length,
      pending: all.filter((a) => a.status === "pending").length,
      cancelled: all.filter((a) => a.status === "cancelled").length,
    },
    last7,
    busiestUpcoming,
  };
}

export type DoctorMetrics = {
  today: number;
  thisWeek: number;
  uniquePatients: number;
  next?: { date: string; time: string; patientName: string };
  todayConfirmed: number;
  todayPending: number;
};

export async function getDoctorMetrics(onlyDoctorId?: number | null): Promise<DoctorMetrics> {
  const today = todayISO();
  const nowT = new Date().toTimeString().slice(0, 5);
  const weekEnd = addDays(today, 7);
  let all = await db.select().from(appointments);
  if (onlyDoctorId != null) {
    const docs = await db.select().from(doctors).where(eq(doctors.id, onlyDoctorId));
    const name = docs[0]?.name;
    all = name ? all.filter((a) => a.doctor === name) : [];
  }
  const active = all.filter((a) => a.status !== "cancelled");
  const todays = active.filter((a) => a.date === today);
  const future = active
    .filter((a) => a.date > today || (a.date === today && a.time >= nowT))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return {
    today: todays.length,
    thisWeek: active.filter((a) => a.date >= today && a.date < weekEnd).length,
    uniquePatients: new Set(active.map((a) => a.phone)).size,
    next: future[0]
      ? { date: future[0].date, time: future[0].time, patientName: future[0].patientName }
      : undefined,
    todayConfirmed: todays.filter((a) => a.status === "confirmed").length,
    todayPending: todays.filter((a) => a.status === "pending").length,
  };
}

export type AdminMetrics = {
  totals: { appointments: number; doctors: number; patients: number; notifications: number };
  byStatus: { confirmed: number; pending: number; cancelled: number };
  upcoming: number;
  last7: { date: string; label: string; count: number }[];
  topDoctors: { doctor: string; count: number }[];
};

export async function getAdminMetrics(): Promise<AdminMetrics> {
  const today = todayISO();
  const [all, docs, pats, notifs] = await Promise.all([
    db.select().from(appointments),
    db.select().from(doctors),
    db.select().from(patients),
    db.select().from(notifications),
  ]);
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    return {
      date,
      label: DAY_ABBR[(new Date(date + "T12:00:00").getDay() + 6) % 7],
      count: all.filter((a) => a.date === date && a.status !== "cancelled").length,
    };
  });
  const byDoctor = new Map<string, number>();
  for (const a of all) {
    if (a.status !== "cancelled") byDoctor.set(a.doctor, (byDoctor.get(a.doctor) ?? 0) + 1);
  }
  const topDoctors = [...byDoctor.entries()]
    .map(([doctor, count]) => ({ doctor, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return {
    totals: {
      appointments: all.length,
      doctors: docs.length,
      patients: pats.length,
      notifications: notifs.length,
    },
    byStatus: {
      confirmed: all.filter((a) => a.status === "confirmed").length,
      pending: all.filter((a) => a.status === "pending").length,
      cancelled: all.filter((a) => a.status === "cancelled").length,
    },
    upcoming: all.filter((a) => a.date >= today && a.status !== "cancelled").length,
    last7,
    topDoctors,
  };
}

export type PatientMetrics = {
  upcoming: number;
  past: number;
  cancelled: number;
  next?: { id: string; date: string; time: string; doctor: string; status: string };
  unreadNotifications: number;
};

export async function getPatientMetrics(phone: string): Promise<PatientMetrics> {
  const today = todayISO();
  const [apts, notifs] = await Promise.all([getMyAppointments(phone), getMyNotifications(phone)]);
  const active = apts.filter((a) => a.status !== "cancelled");
  const future = active
    .filter((a) => a.date >= today)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return {
    upcoming: future.length,
    past: active.filter((a) => a.date < today).length,
    cancelled: apts.filter((a) => a.status === "cancelled").length,
    next: future[0]
      ? {
          id: future[0].id,
          date: future[0].date,
          time: future[0].time,
          doctor: future[0].doctor,
          status: future[0].status,
        }
      : undefined,
    unreadNotifications: notifs.filter((n) => !n.read).length,
  };
}
