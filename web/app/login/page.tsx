import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { Logo } from "@/components/logo";
import { HOSPITAL } from "@/lib/constants";

export default function LoginPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[hsl(30_100%_96%)] via-background to-[hsl(25_100%_94%)] p-4">
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />

      <div className="relative w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <Logo size={56} withText={false} className="mb-3" />
          <h1 className="text-2xl font-bold tracking-tight">
            {HOSPITAL.name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Care Portal — {HOSPITAL.city}
          </p>
        </div>

        <Suspense>
          <LoginForm />
        </Suspense>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          {HOSPITAL.fullName}
        </p>
      </div>
    </main>
  );
}
