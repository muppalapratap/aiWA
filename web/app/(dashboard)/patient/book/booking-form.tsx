"use client";
import { useEffect, useState, useTransition, useActionState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarDays, Clock, Loader2, CheckCircle2, PartyPopper } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { todayISO } from "@/lib/constants";
import {
  bookAppointmentAction,
  fetchSlotsAction,
  type BookState,
} from "../actions";

type DoctorOpt = { name: string; specialty: string; days: string };

export function BookingForm({
  doctors,
  patientName,
  patientPhone,
}: {
  doctors: DoctorOpt[];
  patientName: string;
  patientPhone: string;
}) {
  const router = useRouter();
  const [doctor, setDoctor] = useState(doctors[0]?.name ?? "");
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState("");
  const [issue, setIssue] = useState("");

  const [slots, setSlots] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [loadingSlots, startSlots] = useTransition();

  const [state, formAction] = useActionState<BookState, FormData>(
    bookAppointmentAction,
    undefined
  );

  // Load slots whenever doctor or date changes.
  useEffect(() => {
    if (!doctor || !date) return;
    setTime("");
    startSlots(async () => {
      const res = await fetchSlotsAction(doctor, date);
      setSlots(res.slots ?? []);
      setNote(res.error ?? res.note ?? null);
    });
  }, [doctor, date]);

  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message);
      router.push("/patient");
      router.refresh();
    } else if (state && !state.ok) {
      toast.error(state.error);
    }
  }, [state, router]);

  const selectedDoctor = doctors.find((d) => d.name === doctor);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Appointment details</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="space-y-5">
            <input type="hidden" name="doctor" value={doctor} />
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="time" value={time} />
            <input type="hidden" name="name" value={patientName} />
            <input type="hidden" name="phone" value={patientPhone} />

            <div className="space-y-1.5">
              <Label>Doctor / branch</Label>
              <Select value={doctor} onChange={(e) => setDoctor(e.target.value)}>
                {doctors.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </Select>
              {selectedDoctor && (
                <p className="text-xs text-muted-foreground">
                  {selectedDoctor.specialty} · consults{" "}
                  {selectedDoctor.days.replaceAll(";", ", ")}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Date</Label>
              <div className="flex items-center gap-2">
                <CalendarDays className="size-4 text-muted-foreground" />
                <input
                  type="date"
                  value={date}
                  min={todayISO()}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-9 rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5">
                <Clock className="size-4" /> Available times
              </Label>
              {loadingSlots ? (
                <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> Checking availability…
                </div>
              ) : slots.length === 0 ? (
                <p className="rounded-md bg-muted/50 px-3 py-3 text-sm text-muted-foreground">
                  {note ?? "No free slots on this date. Try another day."}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {slots.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setTime(s)}
                      className={cn(
                        "rounded-md border px-3 py-1.5 text-sm transition-colors",
                        time === s
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-background hover:border-primary hover:bg-accent"
                      )}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="healthIssue">What health issue are you facing?</Label>
              <Textarea
                id="healthIssue"
                name="healthIssue"
                value={issue}
                onChange={(e) => setIssue(e.target.value)}
                placeholder="e.g. Recurring migraines for the past week…"
                required
              />
            </div>

            <SubmitButton disabled={!time || !issue.trim()} />
          </form>
        </CardContent>
      </Card>

      <Card className="h-fit">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckCircle2 className="size-4 text-primary" /> Summary
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <SummaryRow label="Patient" value={patientName || "—"} />
          <SummaryRow label="Phone" value={patientPhone || "—"} />
          <SummaryRow label="Doctor" value={doctor || "—"} />
          <SummaryRow label="Date" value={date || "—"} />
          <SummaryRow label="Time" value={time || "—"} />
          <div className="mt-3 flex items-start gap-2 rounded-md bg-accent/50 p-3 text-xs text-muted-foreground">
            <PartyPopper className="mt-0.5 size-4 shrink-0 text-primary" />
            Your booking will be created as <b>&nbsp;pending&nbsp;</b> — hospital staff
            confirm it and you&apos;ll get a notification here.
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}

function SubmitButton({ disabled }: { disabled: boolean }) {
  return (
    <Button type="submit" className="w-full" disabled={disabled}>
      Confirm booking
    </Button>
  );
}
