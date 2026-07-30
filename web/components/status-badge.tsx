import { cn } from "@/lib/utils";
import type { AppointmentStatus } from "@/lib/constants";

const LABEL: Record<AppointmentStatus, string> = {
  confirmed: "Confirmed",
  pending: "Pending",
  cancelled: "Cancelled",
};

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize",
        status === "confirmed" && "status-confirmed",
        status === "pending" && "status-pending",
        status === "cancelled" && "status-cancelled"
      )}
    >
      {LABEL[status]}
    </span>
  );
}
