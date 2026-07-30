import Link from "next/link";
import {
  CalendarCheck,
  Stethoscope,
  Users,
  CalendarClock,
  CheckCircle2,
  Clock,
  XCircle,
  TrendingUp,
  ArrowRight,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { MetricTile } from "@/components/metric-tile";
import { MiniBars } from "@/components/mini-bars";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getAdminMetrics } from "@/lib/queries";
import { HOSPITAL } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const m = await getAdminMetrics();
  const total = m.byStatus.confirmed + m.byStatus.pending + m.byStatus.cancelled || 1;
  const pct = (n: number) => Math.round((n / total) * 100);

  return (
    <>
      <PageHeader
        title="Overview"
        subtitle={`${HOSPITAL.name} — operational snapshot`}
      />
      <div className="space-y-6 p-4 md:p-8">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <MetricTile label="Total appointments" value={m.totals.appointments} icon={CalendarCheck} />
          <MetricTile label="Upcoming" value={m.upcoming} icon={CalendarClock} tone="status-confirmed" />
          <MetricTile label="Doctors" value={m.totals.doctors} icon={Stethoscope} tone="bg-primary/15 text-primary" />
          <MetricTile label="Patients" value={m.totals.patients} icon={Users} tone="bg-accent text-accent-foreground" />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingUp className="size-4 text-primary" /> Bookings — last 7 days
              </CardTitle>
            </CardHeader>
            <CardContent>
              <MiniBars data={m.last7} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Status breakdown</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <StatusRow icon={CheckCircle2} label="Confirmed" value={m.byStatus.confirmed} pct={pct(m.byStatus.confirmed)} cls="status-confirmed" />
              <StatusRow icon={Clock} label="Pending" value={m.byStatus.pending} pct={pct(m.byStatus.pending)} cls="status-pending" />
              <StatusRow icon={XCircle} label="Cancelled" value={m.byStatus.cancelled} pct={pct(m.byStatus.cancelled)} cls="status-cancelled" />
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-base">Top doctors by volume</CardTitle>
              <Button asChild variant="ghost" size="sm">
                <Link href="/admin/doctors">Manage <ArrowRight /></Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {m.topDoctors.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">No data yet.</p>
              ) : (
                m.topDoctors.map((d) => {
                  const dmax = Math.max(1, ...m.topDoctors.map((x) => x.count));
                  return (
                    <div key={d.doctor} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className="truncate pr-2">{d.doctor}</span>
                        <span className="font-semibold tabular-nums">{d.count}</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${(d.count / dmax) * 100}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Quick actions</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3">
              <QuickLink href="/admin/appointments" label="Appointments" icon={CalendarCheck} />
              <QuickLink href="/staff/calendar" label="Calendar" icon={CalendarClock} />
              <QuickLink href="/admin/doctors" label="Doctors" icon={Stethoscope} />
              <QuickLink href="/admin/patients" label="Patients" icon={Users} />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

function StatusRow({
  icon: Icon,
  label,
  value,
  pct,
  cls,
}: {
  icon: React.ElementType;
  label: string;
  value: number;
  pct: number;
  cls: string;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-sm">
        <span className="flex items-center gap-1.5">
          <Icon className="size-4 text-muted-foreground" /> {label}
        </span>
        <span className="font-semibold tabular-nums">{value} · {pct}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div className={`h-full rounded-full ${cls}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function QuickLink({
  href,
  label,
  icon: Icon,
}: {
  href: string;
  label: string;
  icon: React.ElementType;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2 rounded-lg border bg-card p-3 text-sm font-medium transition-colors hover:border-primary hover:bg-accent/50"
    >
      <Icon className="size-4 text-primary" /> {label}
    </Link>
  );
}
