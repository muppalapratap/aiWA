import { drizzle } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import path from "node:path";
import fs from "node:fs";
import * as schema from "./schema";

const rawUrl = process.env.DATABASE_URL ?? "file:./data/app.db";
const authToken = process.env.DATABASE_AUTH_TOKEN;
let url = rawUrl;
if (rawUrl.startsWith("file:")) {
  const rel = rawUrl.slice(5);
  const abs = path.isAbsolute(rel) ? rel : path.join(process.cwd(), rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  url = `file:${abs}`;
}
const client = createClient({ url, authToken });
const db = drizzle(client, { schema });

const { doctors, patients, appointments, notifications, users } = schema;

function hash(pw: string) {
  return bcrypt.hashSync(pw, 10);
}

async function main() {
console.log("Seeding database at", url);

// --- reset (idempotent) ---
await db.delete(notifications);
await db.delete(appointments);
await db.delete(users);
await db.delete(patients);
await db.delete(doctors);

// --- doctors ---
await db.insert(doctors)
  .values([
    {
      name: "Dr. M. Jayaprakash (Tirupati)",
      specialty:
        "General Medicine / Diabetology / Neurology — Tirupati centre (Mon–Sat)",
      days: "Mon;Tue;Wed;Thu;Fri;Sat",
      slots: "09:00;09:30;10:00;10:30;11:00;11:30;15:00;15:30;16:00;16:30;17:00",
      branch: "Tirupati",
    },
    {
      name: "Dr. M. Jayaprakash (Puttur)",
      specialty: "Sunday clinic — Puttur branch (9 AM – 7 PM)",
      days: "Sun",
      slots:
        "09:00;09:30;10:00;10:30;11:00;11:30;12:00;12:30;14:00;14:30;15:00;15:30;16:00;16:30;17:00;17:30;18:00;18:30",
      branch: "Puttur",
    },
  ]);

const [tirupati] = await db
  .select()
  .from(doctors)
  .where(eq(doctors.branch, "Tirupati"));

// --- patients ---
await db.insert(patients)
  .values([
    { name: "Ravi Kumar", phone: "+919876543210", age: 45, knownConditions: "Chronic migraine", registeredDate: "2025-11-02" },
    { name: "Lakshmi Menon", phone: "+919812345678", age: 62, knownConditions: "Post-stroke rehabilitation", registeredDate: "2026-01-15" },
    { name: "Arjun Nair", phone: "+919900112233", age: 34, knownConditions: "Lower back pain (L4-L5)", registeredDate: "2026-03-20" },
    { name: "Priya Sharma", phone: "+919000000001", age: null, knownConditions: "I have severe headaches for the past week", registeredDate: "2026-07-29" },
    { name: "Suresh Babu", phone: "+919000000002", age: null, knownConditions: "I have sugar and bp problem", registeredDate: "2026-07-29" },
    { name: "Ramesh", phone: "+919000000004", age: null, knownConditions: "nrml check up", registeredDate: "2026-07-29" },
  ]);

// --- appointments (exact rows from data/appointments.csv) ---
await db.insert(appointments)
  .values([
    { id: "APT-1001", patientName: "Ravi Kumar", phone: "+919876543210", doctor: "Dr. M. Jayaprakash (Tirupati)", date: "2026-07-29", time: "10:30", healthIssue: "Migraine follow-up", status: "confirmed", createdAt: "2026-07-25T10:00:00" },
    { id: "APT-1002", patientName: "Lakshmi Menon", phone: "+919812345678", doctor: "Dr. M. Jayaprakash (Tirupati)", date: "2026-07-29", time: "11:00", healthIssue: "Diabetes & BP review", status: "confirmed", createdAt: "2026-07-26T09:30:00" },
    { id: "APT-1003", patientName: "Arjun Nair", phone: "+919900112233", doctor: "Dr. M. Jayaprakash (Tirupati)", date: "2026-07-30", time: "09:30", healthIssue: "Back pain and tingling in legs", status: "confirmed", createdAt: "2026-07-27T14:20:00" },
    { id: "APT-1004", patientName: "Priya Sharma", phone: "+919000000001", doctor: "Dr. M. Jayaprakash (Tirupati)", date: "2026-07-31", time: "10:00", healthIssue: "I have severe headaches for the past week", status: "confirmed", createdAt: "2026-07-29T08:13:42" },
    { id: "APT-1005", patientName: "Ravi Kumar", phone: "+919876543210", doctor: "Dr. M. Jayaprakash (Tirupati)", date: "2026-07-29", time: "10:00", healthIssue: "just casual visist", status: "cancelled", createdAt: "2026-07-29T08:14:09" },
    { id: "APT-1006", patientName: "Suresh Babu", phone: "+919000000002", doctor: "Dr. M. Jayaprakash (Puttur)", date: "2026-08-02", time: "09:30", healthIssue: "I have sugar and bp problem", status: "confirmed", createdAt: "2026-07-29T08:25:36" },
    { id: "APT-1007", patientName: "Ramesh", phone: "+919000000004", doctor: "Dr. M. Jayaprakash (Puttur)", date: "2026-08-02", time: "11:00", healthIssue: "nrml check up", status: "pending", createdAt: "2026-07-29T09:12:01" },
  ]);

// --- users (one per role; dummy passwords) ---
await db.insert(users)
  .values([
    { email: "admin@jpneuro.test", passwordHash: hash("admin123"), name: "Admin User", role: "admin" },
    { email: "staff@jpneuro.test", passwordHash: hash("staff123"), name: "Front Desk", role: "staff" },
    { email: "doctor@jpneuro.test", passwordHash: hash("doctor123"), name: "Dr. M. Jayaprakash", role: "doctor", doctorId: tirupati.id },
    { email: "ravi@patient.test", passwordHash: hash("patient123"), name: "Ravi Kumar", role: "patient", phone: "+919876543210" },
    { email: "priya@patient.test", passwordHash: hash("patient123"), name: "Priya Sharma", role: "patient", phone: "+919000000001" },
  ]);

  console.log("✓ Seed complete:");
  console.log("  doctors:", (await db.select().from(doctors)).length);
  console.log("  patients:", (await db.select().from(patients)).length);
  console.log("  appointments:", (await db.select().from(appointments)).length);
  console.log("  users:", (await db.select().from(users)).length);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
