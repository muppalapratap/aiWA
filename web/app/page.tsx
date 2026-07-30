import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ROLE_LANDING } from "@/lib/constants";

export default async function Home() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  redirect(ROLE_LANDING[session.user.role] ?? "/login");
}
