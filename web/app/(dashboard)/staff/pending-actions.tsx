"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setAppointmentStatus } from "./actions";

export function PendingActions({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();

  function run(action: "confirmed" | "cancelled") {
    start(async () => {
      const res = await setAppointmentStatus(id, action);
      if (res.ok) toast.success(res.message);
      else toast.error(res.error);
      router.refresh();
    });
  }

  return (
    <div className="flex justify-end gap-2">
      <Button
        size="sm"
        variant="success"
        disabled={pending}
        onClick={() => run("confirmed")}
      >
        {pending ? <Loader2 className="animate-spin" /> : <Check />} Confirm
      </Button>
      <Button
        size="sm"
        variant="destructive"
        disabled={pending}
        onClick={() => run("cancelled")}
      >
        <X /> Cancel
      </Button>
    </div>
  );
}
