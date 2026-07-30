"use client";
import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Clock,
  Stethoscope,
  User,
  Phone,
  NotebookPen,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/status-badge";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { DAY_ABBR, todayISO, type AppointmentStatus } from "@/lib/constants";

export type CalAppt = {
  id: string;
  patientName: string;
  phone: string;
  doctor: string;
  date: string;
  time: string;
  healthIssue: string | null;
  status: AppointmentStatus;
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function iso(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function AppointmentCalendar({
  appointments,
  showDoctor = true,
}: {
  appointments: CalAppt[];
  showDoctor?: boolean;
}) {
  const today = todayISO();
  const [y0, m0] = today.split("-").map(Number);
  const [view, setView] = useState({ year: y0, month: m0 - 1 });
  const [selected, setSelected] = useState<string>(today);
  const [detail, setDetail] = useState<CalAppt | null>(null);

  const byDate = useMemo(() => {
    const map = new Map<string, CalAppt[]>();
    for (const a of appointments) {
      const arr = map.get(a.date) ?? [];
      arr.push(a);
      map.set(a.date, arr);
    }
    for (const arr of map.values()) arr.sort((a, b) => a.time.localeCompare(b.time));
    return map;
  }, [appointments]);

  // Build a 6-row grid starting on Monday.
  const cells = useMemo(() => {
    const first = new Date(view.year, view.month, 1);
    const jsDow = first.getDay(); // 0=Sun..6=Sat
    const mondayOffset = (jsDow + 6) % 7; // 0=Mon
    const start = new Date(view.year, view.month, 1 - mondayOffset);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const dateStr = iso(d.getFullYear(), d.getMonth(), d.getDate());
      return {
        dateStr,
        day: d.getDate(),
        inMonth: d.getMonth() === view.month,
        isToday: dateStr === today,
      };
    });
  }, [view, today]);

  const selectedAppts = byDate.get(selected) ?? [];

  function shiftMonth(delta: number) {
    setView((v) => {
      const m = v.month + delta;
      const year = v.year + Math.floor(m / 12);
      const month = ((m % 12) + 12) % 12;
      return { year, month };
    });
  }

  function dotColor(status: AppointmentStatus) {
    return status === "confirmed"
      ? "bg-[hsl(var(--success))]"
      : status === "pending"
      ? "bg-[hsl(var(--warning))]"
      : "bg-destructive";
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* Calendar */}
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarDays className="size-4 text-primary" />
            {MONTHS[view.month]} {view.year}
          </CardTitle>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" onClick={() => shiftMonth(-1)} aria-label="Previous month">
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setView({ year: y0, month: m0 - 1 });
                setSelected(today);
              }}
            >
              Today
            </Button>
            <Button variant="outline" size="icon" onClick={() => shiftMonth(1)} aria-label="Next month">
              <ChevronRight />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium uppercase text-muted-foreground">
            {DAY_ABBR.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((c) => {
              const appts = byDate.get(c.dateStr) ?? [];
              const isSel = c.dateStr === selected;
              return (
                <button
                  key={c.dateStr}
                  onClick={() => setSelected(c.dateStr)}
                  className={cn(
                    "relative flex aspect-square flex-col items-center justify-start rounded-lg border p-1 text-sm transition-colors sm:aspect-[4/3]",
                    c.inMonth ? "bg-background" : "bg-muted/30 text-muted-foreground/50",
                    isSel
                      ? "border-primary ring-2 ring-primary/30"
                      : "border-transparent hover:border-primary/40 hover:bg-accent/50",
                    c.isToday && !isSel && "border-primary/50"
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 items-center justify-center rounded-full text-xs",
                      c.isToday && "bg-primary font-semibold text-primary-foreground"
                    )}
                  >
                    {c.day}
                  </span>
                  {appts.length > 0 && (
                    <>
                      <span className="mt-0.5 hidden gap-0.5 sm:flex">
                        {appts.slice(0, 4).map((a, i) => (
                          <span key={i} className={cn("size-1.5 rounded-full", dotColor(a.status))} />
                        ))}
                      </span>
                      <span
                        className={cn(
                          "mt-auto rounded-full px-1.5 text-[10px] font-semibold",
                          c.inMonth ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
                        )}
                      >
                        {appts.length}
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[hsl(var(--success))]" /> Confirmed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[hsl(var(--warning))]" /> Pending
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-destructive" /> Cancelled
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Day detail */}
      <Card className="h-fit">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{formatLong(selected)}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {selectedAppts.length === 0
              ? "No appointments"
              : `${selectedAppts.length} appointment${selectedAppts.length === 1 ? "" : "s"}`}
          </p>
        </CardHeader>
        <CardContent className="space-y-2">
          {selectedAppts.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Pick a date with a marker to see its schedule.
            </p>
          ) : (
            selectedAppts.map((a) => (
              <button
                key={a.id}
                onClick={() => setDetail(a)}
                className="flex w-full items-center gap-3 rounded-lg border bg-card p-2.5 text-left transition-colors hover:border-primary/50 hover:bg-accent/40"
              >
                <span className="flex flex-col items-center rounded-md bg-primary/10 px-2 py-1 text-primary">
                  <span className="text-sm font-bold leading-none">{a.time}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{a.patientName}</span>
                  {showDoctor && (
                    <span className="block truncate text-xs text-muted-foreground">{a.doctor}</span>
                  )}
                </span>
                <StatusBadge status={a.status} />
              </button>
            ))
          )}
        </CardContent>
      </Card>

      {/* Appointment detail dialog */}
      <Dialog open={detail !== null} onOpenChange={(o) => !o && setDetail(null)}>
        {detail && (
          <>
            <DialogHeader>
              <DialogTitle>
                <span className="font-mono text-sm">{detail.id}</span>
              </DialogTitle>
              <DialogDescription>{formatLong(detail.date)} at {detail.time}</DialogDescription>
            </DialogHeader>
            <div className="space-y-3 text-sm">
              <Row icon={User} label="Patient" value={detail.patientName} />
              <Row icon={Phone} label="Phone" value={detail.phone} />
              <Row icon={Stethoscope} label="Doctor" value={detail.doctor} />
              <Row icon={Clock} label="Time" value={`${detail.date} · ${detail.time}`} />
              <Row icon={NotebookPen} label="Health issue" value={detail.healthIssue || "—"} />
              <div className="flex items-center gap-2 pt-1">
                <span className="text-muted-foreground">Status</span>
                <StatusBadge status={detail.status} />
              </div>
            </div>
          </>
        )}
      </Dialog>
    </div>
  );
}

function Row({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <span className="w-24 shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 flex-1 font-medium">{value}</span>
    </div>
  );
}

function formatLong(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d, 12);
  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
