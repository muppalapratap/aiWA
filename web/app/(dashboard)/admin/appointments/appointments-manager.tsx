"use client";
import { useState, useTransition } from "react";
import { useRouter, usePathname } from "next/navigation";
import { toast } from "sonner";
import { Plus, Check, X, Trash2, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/status-badge";
import { cn } from "@/lib/utils";
import { todayISO, type AppointmentStatus } from "@/lib/constants";
import type { Appointment } from "@/db/schema";
import {
  createAppointment, changeAppointmentStatus, deleteAppointment,
} from "./actions";

const STATUSES: (AppointmentStatus | "all")[] = ["all", "pending", "confirmed", "cancelled"];

export function AppointmentsManager({
  rows,
  doctors,
  activeStatus,
  activeDoctor,
}: {
  rows: Appointment[];
  doctors: { name: string }[];
  activeStatus: AppointmentStatus | "all";
  activeDoctor: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function setFilter(key: "status" | "doctor", value: string) {
    const p = new URLSearchParams();
    if (key === "status" ? value !== "all" : activeStatus !== "all")
      p.set("status", key === "status" ? value : activeStatus);
    if (key === "doctor" ? value !== "all" : activeDoctor !== "all")
      p.set("doctor", key === "doctor" ? value : activeDoctor);
    router.push(`${pathname}?${p.toString()}`);
  }

  function onCreate(formData: FormData) {
    start(async () => {
      const res = await createAppointment(formData);
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  function status(id: string, s: AppointmentStatus) {
    start(async () => {
      const res = await changeAppointmentStatus(id, s);
      if (res.ok) toast.success(res.message);
      else toast.error(res.error);
      router.refresh();
    });
  }

  function remove(id: string) {
    if (!confirm(`Delete ${id}? This cannot be undone.`)) return;
    start(async () => {
      const res = await deleteAppointment(id);
      if (res.ok) toast.success(res.message);
      else toast.error(res.error);
      router.refresh();
    });
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {STATUSES.map((s) => (
            <button
              key={s}
              onClick={() => setFilter("status", s)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors",
                activeStatus === s
                  ? "border-primary bg-primary text-primary-foreground"
                  : "hover:bg-accent"
              )}
            >
              {s}
            </button>
          ))}
          <div className="w-56">
            <Select value={activeDoctor} onChange={(e) => setFilter("doctor", e.target.value)}>
              <option value="all">All doctors</option>
              {doctors.map((d) => (
                <option key={d.name} value={d.name}>{d.name}</option>
              ))}
            </Select>
          </div>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus /> New appointment
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Patient</TableHead>
                <TableHead>Doctor</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Time</TableHead>
                <TableHead>Issue</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                    No appointments match these filters.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="font-mono text-xs">{a.id}</TableCell>
                    <TableCell className="font-medium">{a.patientName}</TableCell>
                    <TableCell className="max-w-[180px] truncate">{a.doctor}</TableCell>
                    <TableCell>{a.date}</TableCell>
                    <TableCell>{a.time}</TableCell>
                    <TableCell className="max-w-[180px] truncate text-muted-foreground" title={a.healthIssue ?? ""}>
                      {a.healthIssue}
                    </TableCell>
                    <TableCell><StatusBadge status={a.status} /></TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {a.status !== "confirmed" && (
                          <Button size="icon" variant="ghost" title="Confirm" onClick={() => status(a.id, "confirmed")}>
                            <Check className="text-[hsl(var(--success))]" />
                          </Button>
                        )}
                        {a.status !== "cancelled" && (
                          <Button size="icon" variant="ghost" title="Cancel" onClick={() => status(a.id, "cancelled")}>
                            <X className="text-destructive" />
                          </Button>
                        )}
                        {a.status === "cancelled" && (
                          <Button size="icon" variant="ghost" title="Reopen (pending)" onClick={() => status(a.id, "pending")}>
                            <RotateCcw />
                          </Button>
                        )}
                        <Button size="icon" variant="ghost" title="Delete" onClick={() => remove(a.id)}>
                          <Trash2 className="text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogHeader>
          <DialogTitle>New appointment</DialogTitle>
          <DialogDescription>
            Created as pending. The slot is validated against the doctor&apos;s availability.
          </DialogDescription>
        </DialogHeader>
        <form action={onCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="patientName">Patient name</Label>
              <Input id="patientName" name="patientName" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">Phone</Label>
              <Input id="phone" name="phone" placeholder="+9199..." required />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Doctor</Label>
            <Select name="doctor" required defaultValue={doctors[0]?.name}>
              {doctors.map((d) => (
                <option key={d.name} value={d.name}>{d.name}</option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="date">Date</Label>
              <Input id="date" name="date" type="date" min={todayISO()} defaultValue={todayISO()} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="time">Time (HH:MM)</Label>
              <Input id="time" name="time" placeholder="10:00" required />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="healthIssue">Health issue</Label>
            <Input id="healthIssue" name="healthIssue" placeholder="Reason for visit" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} Create
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </>
  );
}
