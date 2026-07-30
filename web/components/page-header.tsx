export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b bg-card/60 px-4 py-4 sm:flex-row sm:items-center sm:justify-between md:px-8">
      <div className="min-w-0">
        <h1 className="text-lg font-bold tracking-tight sm:text-xl md:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {children && (
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">{children}</div>
      )}
    </div>
  );
}
