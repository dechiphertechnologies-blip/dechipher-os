import { requireTeamSession } from "@/lib/auth";
import { MyDetailsForm } from "@/components/employees/my-details-form";
import { loadStaffRecord } from "@/lib/staff-record";

export const metadata = { title: "My details" };

export default async function TeamDetails() {
  const s = await requireTeamSession();
  const r = await loadStaffRecord(s.employee.id);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-display text-[22px] font-bold text-navy-900">My details</h1>
        <p className="text-[13px] text-muted">Your staff record. Only you and HR can see it.</p>
      </div>
      <MyDetailsForm {...r} />
    </div>
  );
}
