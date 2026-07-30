import { PageHeader } from "@/components/page-header";
import { AppointmentCalendar } from "@/components/appointment-calendar";
import { getCalendarAppointments } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function StaffCalendarPage() {
  const appointments = await getCalendarAppointments();
  return (
    <>
      <PageHeader
        title="Appointment Calendar"
        subtitle="Tap any day to see that date's schedule; tap an appointment for full details."
      />
      <div className="p-4 md:p-8">
        <AppointmentCalendar appointments={appointments} showDoctor />
      </div>
    </>
  );
}
