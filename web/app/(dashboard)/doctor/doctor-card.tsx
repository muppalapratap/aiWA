"use client";
import { useState } from "react";
import { ChevronDown, Stethoscope, NotebookPen } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import type { DoctorDay } from "@/lib/queries";

export function DoctorCard({ data }: { data: DoctorDay }) {
  const [open, setOpen] = useState(true);

  return (
    <Card className="overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-start justify-between gap-3 p-5 text-left transition-colors hover:bg-accent/40"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 font-semibold">
            <Stethoscope className="size-4 text-primary" />
            {data.doctor}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{data.specialty}</p>
          <p className="mt-2 text-sm">
            <span className="text-2xl font-bold text-primary">{data.count}</span>{" "}
            <span className="text-muted-foreground">
              appointment{data.count === 1 ? "" : "s"} this day
            </span>
          </p>
        </div>
        <ChevronDown
          className={cn(
            "mt-1 size-5 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <CardContent className="border-t bg-muted/30 pt-4">
          {data.appointments.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              No appointments this day.
            </p>
          ) : (
            <ul className="space-y-2">
              {data.appointments.map((a) => (
                <li
                  key={a.id}
                  className="rounded-lg border bg-card p-3 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold">{a.time}</span>
                      <span className="font-medium">{a.patientName}</span>
                    </span>
                    <StatusBadge status={a.status} />
                  </div>
                  {a.healthIssue && (
                    <p className="mt-1.5 flex items-start gap-1.5 text-sm text-muted-foreground">
                      <NotebookPen className="mt-0.5 size-3.5 shrink-0" />
                      {a.healthIssue}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      )}
    </Card>
  );
}
