"use client";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { todayISO } from "@/lib/constants";

/** A native date input that pushes ?day=YYYY-MM-DD to the current route. */
export function DateNav({ value }: { value: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function setDay(day: string) {
    const p = new URLSearchParams(params);
    if (day) p.set("day", day);
    else p.delete("day");
    router.push(`${pathname}?${p.toString()}`);
  }

  return (
    <div className="flex items-center gap-2">
      <CalendarDays className="size-4 text-muted-foreground" />
      <input
        type="date"
        value={value}
        onChange={(e) => setDay(e.target.value)}
        className="h-9 rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {value !== todayISO() && (
        <button
          onClick={() => setDay(todayISO())}
          className="text-xs text-primary underline-offset-2 hover:underline"
        >
          Today
        </button>
      )}
    </div>
  );
}
