import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { getDoctors } from "@/lib/availability";
import { HOSPITAL } from "@/lib/constants";
import { BookingForm } from "./booking-form";

export const dynamic = "force-dynamic";

export default async function BookPage() {
  const session = await auth();
  const user = session?.user;
  if (!user) redirect("/login");

  const doctors = (await getDoctors()).map((d) => ({
    name: d.name,
    specialty: d.specialty,
    days: d.days,
  }));

  return (
    <>
      <PageHeader
        title="Book an appointment"
        subtitle={`${HOSPITAL.doctor} · first consult ₹${HOSPITAL.fees.firstConsult}, follow-up ₹${HOSPITAL.fees.followUp}`}
      />
      <div className="p-5 md:p-8">
        <BookingForm
          doctors={doctors}
          patientName={user.name ?? ""}
          patientPhone={user.phone ?? ""}
        />
      </div>
    </>
  );
}
