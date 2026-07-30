"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, patients } from "@/db";
import { requireAdmin } from "@/lib/admin-guard";
import { todayISO } from "@/lib/constants";

export type CrudResult = { ok: true; message: string } | { ok: false; error: string };

export async function savePatient(formData: FormData): Promise<CrudResult> {
  if (!(await requireAdmin()).ok) return { ok: false, error: "Not authorized." };
  const id = formData.get("id") ? Number(formData.get("id")) : null;
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const ageRaw = String(formData.get("age") ?? "").trim();
  const age = ageRaw ? Number(ageRaw) : null;
  const knownConditions = String(formData.get("knownConditions") ?? "").trim() || null;
  if (!name || !phone) return { ok: false, error: "Name and phone are required." };

  try {
    if (id) {
      await db.update(patients).set({ name, phone, age, knownConditions }).where(eq(patients.id, id));
    } else {
      await db.insert(patients).values({ name, phone, age, knownConditions, registeredDate: todayISO() });
    }
  } catch (e) {
    return { ok: false, error: "A patient with that phone number already exists." };
  }
  revalidatePath("/admin/patients");
  return { ok: true, message: id ? "Patient updated." : "Patient added." };
}

export async function deletePatient(id: number): Promise<CrudResult> {
  if (!(await requireAdmin()).ok) return { ok: false, error: "Not authorized." };
  await db.delete(patients).where(eq(patients.id, id));
  revalidatePath("/admin/patients");
  return { ok: true, message: "Patient removed." };
}
