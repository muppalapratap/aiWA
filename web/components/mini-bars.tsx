import { cn } from "@/lib/utils";

/** Dependency-free bar chart for small daily series. */
export function MiniBars({
  data,
  className,
}: {
  data: { label: string; count: number; date?: string }[];
  className?: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div className={cn("flex items-end gap-2", className)}>
      {data.map((d, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-1">
          <div className="flex h-24 w-full items-end">
            <div
              className="w-full rounded-t-md bg-primary/80 transition-all"
              style={{ height: `${(d.count / max) * 100}%`, minHeight: d.count > 0 ? 4 : 0 }}
              title={`${d.count}`}
            />
          </div>
          <span className="text-[10px] font-semibold tabular-nums">{d.count}</span>
          <span className="text-[10px] text-muted-foreground">{d.label}</span>
        </div>
      ))}
    </div>
  );
}
