import Link from "next/link";
import { CalendarClock, CalendarRange, Users, UserCheck, CalendarDays } from "lucide-react";
import { auth } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { DateNav } from "@/components/date-nav";
import { AutoRefresh } from "@/components/auto-refresh";
import { Button } from "@/components/ui/button";
import { MetricTile } from "@/components/metric-tile";
import { getDoctorSummary, getDoctorMetrics } from "@/lib/queries";
import { todayISO, dayAbbrOf } from "@/lib/constants";
import { DoctorCard } from "./doctor-card";

export const dynamic = "force-dynamic";

export default async function DoctorPage({
  searchParams,
}: {
  searchParams: Promise<{ day?: string }>;
}) {
  const session = await auth();
  const { day } = await searchParams;
  const d = day || todayISO();

  // A doctor sees only their own schedule; admin sees all doctors.
  const onlyDoctorId =
    session?.user?.role === "doctor" ? session.user.doctorId ?? null : null;
  const [summary, m] = await Promise.all([
    getDoctorSummary(d, onlyDoctorId),
    getDoctorMetrics(onlyDoctorId),
  ]);
  const weekday = dayAbbrOf(d);

  return (
    <>
      <PageHeader
        title="Doctor Overview"
        subtitle={`Appointments for ${d} (${weekday}) · cancelled hidden`}
      >
        <AutoRefresh seconds={8} />
        <DateNav value={d} />
        <Button asChild variant="outline" size="sm">
          <Link href="/doctor/calendar">
            <CalendarRange /> Calendar
          </Link>
        </Button>
      </PageHeader>

      <div className="space-y-6 p-4 md:p-8">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <MetricTile label="Today" value={m.today} icon={CalendarDays} tone="bg-primary/15 text-primary" hint={`${m.todayConfirmed} confirmed · ${m.todayPending} pending`} />
          <MetricTile label="Next 7 days" value={m.thisWeek} icon={CalendarRange} tone="status-confirmed" />
          <MetricTile label="Unique patients" value={m.uniquePatients} icon={Users} tone="bg-accent text-accent-foreground" />
          <MetricTile
            label="Next appointment"
            value={m.next ? m.next.time : "—"}
            icon={CalendarClock}
            tone="status-pending"
            hint={m.next ? `${m.next.date} · ${m.next.patientName}` : "None scheduled"}
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {summary.doctors.map((doc) => (
            <DoctorCard key={doc.doctor} data={doc} />
          ))}
        </div>
        {summary.doctors.length === 0 && (
          <p className="py-12 text-center text-sm text-muted-foreground">
            No doctor records found.
          </p>
        )}
      </div>
    </>
  );
}
