import { PageHeader } from "@/components/page-header";
import { getDoctors } from "@/lib/availability";
import { DoctorsManager } from "./doctors-manager";

export const dynamic = "force-dynamic";

export default async function AdminDoctorsPage() {
  const doctors = await getDoctors();
  return (
    <>
      <PageHeader
        title="Doctors"
        subtitle="Manage the roster, consulting days and time slots."
      />
      <div className="p-5 md:p-8">
        <DoctorsManager doctors={doctors} />
      </div>
    </>
  );
}
