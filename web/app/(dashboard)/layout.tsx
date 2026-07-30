import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { AppSidebar } from "@/components/app-sidebar";
import { LogoutButton } from "@/components/logout-button";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <AppSidebar
        role={session.user.role}
        name={session.user.name ?? session.user.email ?? "User"}
        email={session.user.email ?? ""}
        logout={<LogoutButton />}
      />
      <main className="min-w-0 flex-1 bg-background">{children}</main>
    </div>
  );
}
