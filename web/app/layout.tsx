import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { HOSPITAL } from "@/lib/constants";

export const metadata: Metadata = {
  title: `${HOSPITAL.name} — Care Portal`,
  description: `Appointment management portal for ${HOSPITAL.fullName}, ${HOSPITAL.city}.`,
  icons: { icon: "/logo.svg" },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
