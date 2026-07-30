import { PageHeader } from "@/components/page-header";
import { db, appointments } from "@/db";
import { getDoctors } from "@/lib/availability";
import { AppointmentsManager } from "./appointments-manager";
import type { AppointmentStatus } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function AdminAppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; doctor?: string }>;
}) {
  const { status, doctor } = await searchParams;
  let rows = await db.select().from(appointments);
  if (status && status !== "all") rows = rows.filter((a) => a.status === status);
  if (doctor && doctor !== "all") rows = rows.filter((a) => a.doctor === doctor);
  rows.sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));

  const doctors = (await getDoctors()).map((d) => ({ name: d.name }));

  return (
    <>
      <PageHeader
        title="Appointments"
        subtitle="All bookings across dates — create, confirm, cancel or delete."
      />
      <div className="p-5 md:p-8">
        <AppointmentsManager
          rows={rows}
          doctors={doctors}
          activeStatus={(status as AppointmentStatus | "all") ?? "all"}
          activeDoctor={doctor ?? "all"}
        />
      </div>
    </>
  );
}
