import { CalendarDays, CheckCircle2, Clock, XCircle, CalendarClock, CalendarRange, Users, TrendingUp } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/status-badge";
import { MetricTile } from "@/components/metric-tile";
import { MiniBars } from "@/components/mini-bars";
import { getStaffSummary, getStaffMetrics } from "@/lib/queries";
import { AutoRefresh } from "@/components/auto-refresh";
import { PendingActions } from "./pending-actions";

export const dynamic = "force-dynamic";

function SummaryCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  icon: React.ElementType;
  tone: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-5">
        <span className={`flex size-11 items-center justify-center rounded-lg ${tone}`}>
          <Icon className="size-5" />
        </span>
        <div>
          <div className="text-2xl font-bold leading-none">{value}</div>
          <div className="mt-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default async function StaffPage() {
  const [d, m] = await Promise.all([getStaffSummary(), getStaffMetrics()]);

  return (
    <>
      <PageHeader
        title="Front Desk"
        subtitle={`Overview for ${d.date} · confirming or cancelling notifies the patient 📲`}
      >
        <AutoRefresh seconds={5} />
        <Button asChild variant="outline" size="sm">
          <Link href="/staff/calendar">
            <CalendarRange /> Calendar
          </Link>
        </Button>
      </PageHeader>

      <div className="space-y-6 p-4 md:p-8">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <SummaryCard label="Today's bookings" value={d.counts.total} icon={CalendarDays} tone="bg-primary/15 text-primary" />
          <SummaryCard label="Confirmed" value={d.counts.confirmed} icon={CheckCircle2} tone="status-confirmed" />
          <SummaryCard label="Pending" value={d.counts.pending} icon={Clock} tone="status-pending" />
          <SummaryCard label="Cancelled" value={d.counts.cancelled} icon={XCircle} tone="status-cancelled" />
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <MetricTile label="Upcoming" value={m.upcoming} icon={CalendarClock} tone="status-confirmed" />
            <MetricTile label="Next 7 days" value={m.thisWeek} icon={CalendarRange} />
            <MetricTile label="Total patients" value={m.totalPatients} icon={Users} tone="bg-accent text-accent-foreground" />
            <MetricTile
              label="Busiest day"
              value={m.busiestUpcoming ? m.busiestUpcoming.count : 0}
              icon={TrendingUp}
              tone="bg-primary/15 text-primary"
              hint={m.busiestUpcoming?.date}
            />
          </div>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingUp className="size-4 text-primary" /> Bookings — last 7 days
              </CardTitle>
            </CardHeader>
            <CardContent>
              <MiniBars data={m.last7} />
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="size-4 text-primary" /> Pending bookings — action needed
            </CardTitle>
          </CardHeader>
          <CardContent>
            {d.all_pending.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No pending bookings 🎉
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ID</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Doctor</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Time</TableHead>
                    <TableHead>Health issue</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.all_pending.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-mono text-xs">{a.id}</TableCell>
                      <TableCell className="font-medium">{a.patientName}</TableCell>
                      <TableCell className="text-muted-foreground">{a.phone}</TableCell>
                      <TableCell>{a.doctor}</TableCell>
                      <TableCell>{a.date}</TableCell>
                      <TableCell>{a.time}</TableCell>
                      <TableCell className="max-w-[220px] truncate" title={a.healthIssue ?? ""}>
                        {a.healthIssue}
                      </TableCell>
                      <TableCell className="text-right">
                        <PendingActions id={a.id} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">📅 Today&apos;s appointments</CardTitle>
            </CardHeader>
            <CardContent>
              {d.today.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No appointments today.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>ID</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Time</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.today.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell className="font-mono text-xs">{a.id}</TableCell>
                        <TableCell className="font-medium">{a.patientName}</TableCell>
                        <TableCell>{a.time}</TableCell>
                        <TableCell>
                          <StatusBadge status={a.status} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">❌ Recent cancellations</CardTitle>
            </CardHeader>
            <CardContent>
              {d.recent_cancellations.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No cancellations.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>ID</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Doctor</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Time</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.recent_cancellations.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell className="font-mono text-xs">{a.id}</TableCell>
                        <TableCell className="font-medium">{a.patientName}</TableCell>
                        <TableCell>{a.doctor}</TableCell>
                        <TableCell>{a.date}</TableCell>
                        <TableCell>{a.time}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
