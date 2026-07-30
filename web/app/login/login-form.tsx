"use client";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { useFormStatus } from "react-dom";
import { LogIn, Loader2 } from "lucide-react";
import { authenticate, type LoginState } from "./actions";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

const DEMO_ACCOUNTS = [
  { role: "Admin", email: "admin@jpneuro.test", password: "admin123" },
  { role: "Staff", email: "staff@jpneuro.test", password: "staff123" },
  { role: "Doctor", email: "doctor@jpneuro.test", password: "doctor123" },
  { role: "Patient", email: "ravi@patient.test", password: "patient123" },
];

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="w-full" disabled={pending}>
      {pending ? <Loader2 className="animate-spin" /> : <LogIn />}
      Sign in
    </Button>
  );
}

export function LoginForm() {
  const params = useSearchParams();
  const callbackUrl = params.get("callbackUrl") ?? "/";
  const [state, formAction] = useActionState<LoginState, FormData>(authenticate, undefined);

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle>Sign in</CardTitle>
        <CardDescription>Access your role-based dashboard.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          <input type="hidden" name="callbackUrl" value={callbackUrl} />
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              placeholder="you@jpneuro.test"
              autoComplete="username"
              required
              defaultValue="staff@jpneuro.test"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              placeholder="••••••••"
              autoComplete="current-password"
              required
              defaultValue="staff123"
            />
          </div>
          {state?.error && (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {state.error}
            </p>
          )}
          <SubmitButton />
        </form>

        <div className="mt-6 rounded-lg border border-dashed bg-muted/40 p-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            Demo accounts (click to fill)
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {DEMO_ACCOUNTS.map((a) => (
              <FillButton key={a.email} {...a} />
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function FillButton({
  role,
  email,
  password,
}: {
  role: string;
  email: string;
  password: string;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        const e = document.getElementById("email") as HTMLInputElement | null;
        const p = document.getElementById("password") as HTMLInputElement | null;
        if (e) e.value = email;
        if (p) p.value = password;
      }}
      className="rounded-md border bg-background px-2 py-1.5 text-left text-xs transition-colors hover:border-primary hover:bg-accent"
    >
      <span className="font-medium">{role}</span>
      <span className="block truncate text-[10px] text-muted-foreground">{email}</span>
    </button>
  );
}
