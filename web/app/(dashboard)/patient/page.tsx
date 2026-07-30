import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarPlus, Bell, CalendarCheck2, Stethoscope, NotebookPen, CalendarClock, History, CalendarX } from "lucide-react";
import { auth } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { AutoRefresh } from "@/components/auto-refresh";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/status-badge";
import { MetricTile } from "@/components/metric-tile";
import { getMyAppointments, getMyNotifications, markNotificationsRead, getPatientMetrics } from "@/lib/queries";
import { HOSPITAL } from "@/lib/constants";
import { CancelButton } from "./cancel-button";

export const dynamic = "force-dynamic";

export default async function PatientPage() {
  const session = await auth();
  const user = session?.user;
  if (!user) redirect("/login");
  const phone = user.phone ?? "";

  const appointments = await getMyAppointments(phone);
  const notifications = await getMyNotifications(phone);
  const metrics = await getPatientMetrics(phone);
  await markNotificationsRead(phone); // mark delivered on view

  return (
    <>
      <PageHeader
        title={`Hello, ${(user.name ?? "there").split(" ")[0]} 👋`}
        subtitle={`Your appointments at ${HOSPITAL.name}`}
      >
        <AutoRefresh seconds={6} />
        <Button asChild size="sm">
          <Link href="/patient/book">
            <CalendarPlus /> Book appointment
          </Link>
        </Button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 p-4 pb-0 sm:gap-4 md:px-8 md:pt-8 lg:grid-cols-4">
        <MetricTile label="Upcoming" value={metrics.upcoming} icon={CalendarClock} tone="status-confirmed" hint={metrics.next ? `Next: ${metrics.next.date} ${metrics.next.time}` : "None"} />
        <MetricTile label="Past visits" value={metrics.past} icon={History} tone="bg-accent text-accent-foreground" />
        <MetricTile label="Cancelled" value={metrics.cancelled} icon={CalendarX} tone="status-cancelled" />
        <MetricTile label="New messages" value={metrics.unreadNotifications} icon={Bell} tone="bg-primary/15 text-primary" />
      </div>

      <div className="grid gap-6 p-4 md:p-8 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <CalendarCheck2 className="size-4" /> MY APPOINTMENTS
          </h2>
          {appointments.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
                <p className="text-sm text-muted-foreground">
                  You have no appointments yet.
                </p>
                <Button asChild size="sm">
                  <Link href="/patient/book">
                    <CalendarPlus /> Book your first appointment
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            appointments.map((a) => (
              <Card key={a.id}>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">{a.id}</span>
                      <StatusBadge status={a.status} />
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 font-medium">
                      <Stethoscope className="size-4 text-primary" />
                      {a.doctor}
                    </div>
                    <div className="mt-0.5 text-sm text-muted-foreground">
                      📅 {a.date} at {a.time}
                    </div>
                    {a.healthIssue && (
                      <div className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground">
                        <NotebookPen className="mt-0.5 size-3.5 shrink-0" /> {a.healthIssue}
                      </div>
                    )}
                  </div>
                  {a.status !== "cancelled" && <CancelButton id={a.id} />}
                </CardContent>
              </Card>
            ))
          )}
        </div>

        <div className="space-y-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <Bell className="size-4" /> NOTIFICATIONS
          </h2>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Messages from the hospital</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {notifications.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  No messages yet.
                </p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg border bg-accent/40 p-3 text-sm"
                  >
                    <p className="whitespace-pre-wrap leading-relaxed">{n.message}</p>
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
