import { requireSession } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { MyDetailsForm } from "@/components/employees/my-details-form";
import { loadStaffRecord } from "@/lib/staff-record";

export const metadata = { title: "My details" };

export default async function MyDetails() {
  const s = await requireSession();
  const r = await loadStaffRecord(s.employee.id);
  return (
    <>
      <PageHeader title="My details" description="Your staff record: identity, contacts, next of kin, guarantor and education. Only you and HR can see it." />
      <div className="max-w-3xl"><MyDetailsForm {...r} /></div>
    </>
  );
}
