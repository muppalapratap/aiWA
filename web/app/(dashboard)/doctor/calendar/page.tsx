import { auth } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { AppointmentCalendar } from "@/components/appointment-calendar";
import { getCalendarAppointments } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function DoctorCalendarPage() {
  const session = await auth();
  const onlyDoctorId =
    session?.user?.role === "doctor" ? session.user.doctorId ?? null : null;
  const appointments = await getCalendarAppointments(onlyDoctorId);
  return (
    <>
      <PageHeader
        title="My Calendar"
        subtitle="Tap any day to see that date's schedule; tap an appointment for details."
      />
      <div className="p-4 md:p-8">
        <AppointmentCalendar appointments={appointments} showDoctor={onlyDoctorId == null} />
      </div>
    </>
  );
}
