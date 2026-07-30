import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

// Doctors — days/slots kept as ';'-joined strings to mirror the Python CSV model 1:1.
export const doctors = sqliteTable("doctors", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  specialty: text("specialty").notNull(),
  days: text("days").notNull(), // "Mon;Tue;Wed;Thu;Fri;Sat"
  slots: text("slots").notNull(), // "09:00;09:30;..."
  branch: text("branch"), // "Tirupati" | "Puttur"
});

export const patients = sqliteTable("patients", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  phone: text("phone").notNull().unique(),
  age: integer("age"),
  knownConditions: text("known_conditions"),
  registeredDate: text("registered_date").notNull(), // YYYY-MM-DD
});

// Appointment id is the business id "APT-1001" and serves as the primary key.
export const appointments = sqliteTable("appointments", {
  id: text("id").primaryKey(),
  patientName: text("patient_name").notNull(),
  phone: text("phone").notNull(),
  doctor: text("doctor").notNull(), // doctor name string (matches Python equality filters)
  date: text("date").notNull(), // YYYY-MM-DD
  time: text("time").notNull(), // HH:MM
  healthIssue: text("health_issue"),
  status: text("status", { enum: ["pending", "confirmed", "cancelled"] })
    .notNull()
    .default("pending"),
  createdAt: text("created_at").notNull(),
});

// Outbox — replaces the Python in-memory notification queue (non-destructive).
export const notifications = sqliteTable("notifications", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  phone: text("phone").notNull(),
  message: text("message").notNull(),
  kind: text("kind"), // "confirmed" | "cancelled" | "info"
  createdAt: text("created_at").notNull(),
  delivered: integer("delivered", { mode: "boolean" }).notNull().default(false),
  read: integer("read", { mode: "boolean" }).notNull().default(false),
});

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name"),
  role: text("role", { enum: ["admin", "staff", "doctor", "patient"] }).notNull(),
  doctorId: integer("doctor_id"), // for doctor role -> doctors.id
  phone: text("phone"), // for patient role -> patients.phone
});

export type Doctor = typeof doctors.$inferSelect;
export type Patient = typeof patients.$inferSelect;
export type Appointment = typeof appointments.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type User = typeof users.$inferSelect;
