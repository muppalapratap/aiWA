import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";

export function MetricTile({
  label,
  value,
  icon: Icon,
  tone = "bg-primary/15 text-primary",
  hint,
}: {
  label: string;
  value: string | number;
  icon: React.ElementType;
  tone?: string;
  hint?: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4 sm:gap-4 sm:p-5">
        <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg sm:size-11", tone)}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <div className="text-xl font-bold leading-none sm:text-2xl">{value}</div>
          <div className="mt-1 truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </div>
          {hint && <div className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</div>}
        </div>
      </CardContent>
    </Card>
  );
}
