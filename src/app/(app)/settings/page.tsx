import { requireSession } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { MyProfileForm, PasswordForm } from "@/components/employees/self-forms";

export const metadata = { title: "Settings" };

export default async function Settings() {
  const s = await requireSession();
  return (
    <div className="max-w-4xl">
      <PageHeader title="Settings" description="Your contact details and sign-in security. Role, department and manager are managed by HR." />
      <div className="grid gap-5 md:grid-cols-2">
        <Card><CardHeader title="My profile" description={s.employee.email} /><MyProfileForm phone={s.employee.phone} bio={s.employee.bio} /></Card>
        <Card><CardHeader title="Change password" description="You stay signed in on this device." /><PasswordForm /></Card>
      </div>
    </div>
  );
}
