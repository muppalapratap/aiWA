"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, doctors } from "@/db";
import { requireAdmin } from "@/lib/admin-guard";

export type CrudResult = { ok: true; message: string } | { ok: false; error: string };

function parseForm(formData: FormData) {
  const days = formData.getAll("days").map(String).filter(Boolean).join(";");
  const slots = String(formData.get("slots") ?? "")
    .split(/[,\s;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .join(";");
  return {
    name: String(formData.get("name") ?? "").trim(),
    specialty: String(formData.get("specialty") ?? "").trim(),
    days,
    slots,
    branch: String(formData.get("branch") ?? "").trim() || null,
  };
}

export async function saveDoctor(formData: FormData): Promise<CrudResult> {
  if (!(await requireAdmin()).ok) return { ok: false, error: "Not authorized." };
  const id = formData.get("id") ? Number(formData.get("id")) : null;
  const data = parseForm(formData);
  if (!data.name || !data.specialty || !data.days || !data.slots) {
    return { ok: false, error: "Name, specialty, at least one day and one slot are required." };
  }
  if (id) {
    await db.update(doctors).set(data).where(eq(doctors.id, id));
  } else {
    await db.insert(doctors).values(data);
  }
  revalidatePath("/admin/doctors");
  return { ok: true, message: id ? "Doctor updated." : "Doctor added." };
}

export async function deleteDoctor(id: number): Promise<CrudResult> {
  if (!(await requireAdmin()).ok) return { ok: false, error: "Not authorized." };
  await db.delete(doctors).where(eq(doctors.id, id));
  revalidatePath("/admin/doctors");
  return { ok: true, message: "Doctor removed." };
}
