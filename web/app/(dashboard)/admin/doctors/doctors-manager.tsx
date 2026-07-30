"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ALL_DAYS } from "@/lib/constants";
import type { Doctor } from "@/db/schema";
import { saveDoctor, deleteDoctor } from "./actions";

export function DoctorsManager({ doctors }: { doctors: Doctor[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Doctor | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function openNew() {
    setEditing(null);
    setOpen(true);
  }
  function openEdit(d: Doctor) {
    setEditing(d);
    setOpen(true);
  }

  function onSubmit(formData: FormData) {
    start(async () => {
      const res = await saveDoctor(formData);
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  function onDelete(d: Doctor) {
    if (!confirm(`Remove ${d.name}?`)) return;
    start(async () => {
      const res = await deleteDoctor(d.id);
      if (res.ok) toast.success(res.message);
      else toast.error(res.error);
      router.refresh();
    });
  }

  const editDays = new Set((editing?.days ?? "").split(";").filter(Boolean));

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={openNew}>
          <Plus /> Add doctor
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Specialty</TableHead>
                <TableHead>Days</TableHead>
                <TableHead>Slots</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {doctors.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-medium">{d.name}</TableCell>
                  <TableCell className="max-w-[240px] text-muted-foreground">{d.specialty}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {d.days.split(";").map((day) => (
                        <Badge key={day} variant="muted">{day}</Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {d.slots.split(";").length} slots
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="icon" variant="ghost" onClick={() => openEdit(d)}>
                        <Pencil />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => onDelete(d)}>
                        <Trash2 className="text-destructive" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogHeader>
          <DialogTitle>{editing ? "Edit doctor" : "Add doctor"}</DialogTitle>
          <DialogDescription>Set consulting days and time slots.</DialogDescription>
        </DialogHeader>
        <form action={onSubmit} className="space-y-4">
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="space-y-1.5">
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" defaultValue={editing?.name} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="specialty">Specialty</Label>
            <Input id="specialty" name="specialty" defaultValue={editing?.specialty} required />
          </div>
          <div className="space-y-1.5">
            <Label>Consulting days</Label>
            <div className="flex flex-wrap gap-2">
              {ALL_DAYS.map((day) => (
                <label
                  key={day}
                  className="flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm has-[:checked]:border-primary has-[:checked]:bg-accent"
                >
                  <input
                    type="checkbox"
                    name="days"
                    value={day}
                    defaultChecked={editDays.has(day)}
                    className="accent-[hsl(var(--primary))]"
                  />
                  {day}
                </label>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="slots">Time slots (comma-separated HH:MM)</Label>
            <Input
              id="slots"
              name="slots"
              defaultValue={editing?.slots.replaceAll(";", ", ")}
              placeholder="09:00, 09:30, 10:00"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="branch">Branch (optional)</Label>
            <Input id="branch" name="branch" defaultValue={editing?.branch ?? ""} placeholder="Tirupati" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} Save
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </>
  );
}
