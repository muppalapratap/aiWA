import { PageHeader } from "@/components/page-header";
import { db, patients } from "@/db";
import { PatientsManager } from "./patients-manager";

export const dynamic = "force-dynamic";

export default async function AdminPatientsPage() {
  const rows = await db.select().from(patients);
  return (
    <>
      <PageHeader title="Patients" subtitle="Registered patient records." />
      <div className="p-5 md:p-8">
        <PatientsManager patients={rows} />
      </div>
    </>
  );
}
