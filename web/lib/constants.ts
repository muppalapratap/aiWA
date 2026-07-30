// Hospital brand + domain constants (source of truth: data/hospital_context.md)

export const HOSPITAL = {
  name: "JP Neuro Medical Centre",
  fullName: "JP Super Speciality Hospital — Neuro Medical Centre",
  city: "Tirupati",
  assistant: "Neura",
  doctor: "Dr. M. Jayaprakash — M.B.B.S., M.D., D.M.",
  address:
    "Ground Floor, 10-3-204, Kotakommala St, beside Prameela Hospital, Reddy and Reddy's Colony, Tirupati, Andhra Pradesh 517501, India",
  phones: ["+91 93913 98245", "+91 98855 64693"],
  fees: { firstConsult: 500, followUp: 300 },
  languages: ["Telugu", "English", "Hindi"],
  mapsUrl:
    "https://www.google.com/maps/search/?api=1&query=JP+Super+Speciality+Hospital+Neuro+Medical+Centre+Kotakommala+St+Tirupati",
} as const;

// Matches Python DAY_ABBR indexed by weekday() where Mon=0 ... Sun=6
export const DAY_ABBR = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export type DayAbbr = (typeof DAY_ABBR)[number];

export const ALL_DAYS: DayAbbr[] = [...DAY_ABBR];

export type AppointmentStatus = "pending" | "confirmed" | "cancelled";
export type Role = "admin" | "staff" | "doctor" | "patient";

export const ROLE_LANDING: Record<Role, string> = {
  admin: "/admin/overview",
  staff: "/staff",
  doctor: "/doctor",
  patient: "/patient",
};

/**
 * Python-parity weekday abbreviation for a YYYY-MM-DD string.
 * JS getDay() is Sun=0..Sat=6; Python weekday() is Mon=0..Sun=6.
 * We parse the date as local noon to avoid TZ edge cases.
 */
export function dayAbbrOf(dateStr: string): DayAbbr {
  const [y, m, d] = dateStr.split("-").map(Number);
  const jsDay = new Date(y, m - 1, d, 12, 0, 0).getDay(); // 0=Sun..6=Sat
  const pyIndex = (jsDay + 6) % 7; // 0=Mon..6=Sun
  return DAY_ABBR[pyIndex];
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function nowHM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes()
  ).padStart(2, "0")}`;
}
