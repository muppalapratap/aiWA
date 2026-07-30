import Image from "next/image";
import { cn } from "@/lib/utils";
import { HOSPITAL } from "@/lib/constants";

export function Logo({
  size = 36,
  withText = true,
  className,
  textClassName,
}: {
  size?: number;
  withText?: boolean;
  className?: string;
  textClassName?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span
        className="flex items-center justify-center rounded-full bg-white ring-1 ring-border shrink-0"
        style={{ width: size, height: size }}
      >
        <Image
          src="/logo.svg"
          alt={HOSPITAL.name}
          width={size - 4}
          height={size - 4}
          priority
        />
      </span>
      {withText && (
        <span className={cn("leading-tight", textClassName)}>
          <span className="block text-sm font-semibold text-foreground">
            JP Neuro Medical Centre
          </span>
          <span className="block text-[11px] text-muted-foreground">
            Neuro • Diabetology • General Medicine
          </span>
        </span>
      )}
    </div>
  );
}
