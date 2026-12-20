import { requirePermission, can } from "@/lib/auth";
import { CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TestEmailButton } from "@/components/admin/test-email";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { CompanySettingsForm } from "@/components/admin/settings-form";

export const metadata = { title: "Company settings" };

export default async function CompanySettings() {
  const s = await requirePermission("settings.manage");
  // Only whether the secrets exist is checked here; their values never leave the server
  const gmailUser = process.env.GMAIL_USER ?? "";
  const emailReady = !!(gmailUser && process.env.GMAIL_APP_PASSWORD);
  const supabase = await createClient();
  const { data } = await supabase.from("company_settings").select("*").single();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Company settings" />
      <Card><CardHeader title="Organisation" description="Used across dashboards, financial figures and documents." /><CompanySettingsForm v={data!} /></Card>
      <Card className="mt-5">
        <CardHeader title="Email (Gmail)" description="Invitations, query and letter notices, leave decisions, payslips and meeting invites are emailed from the company Gmail."
          action={emailReady ? <Badge tone="green">Connected</Badge> : <Badge tone="orange">Not set up</Badge>} />
        <CardBody className="flex flex-col gap-3 text-[13px] text-ink-2">
          {emailReady ? (
            <p>Sending from <b className="text-ink">{gmailUser}</b>. Use the button to send yourself a test.</p>
          ) : (
            <ol className="list-decimal space-y-1.5 pl-5">
              <li>Sign in to the company Google account, open <b>Security</b>, and turn on <b>2-Step Verification</b> if it is off.</li>
              <li>Open <b>App passwords</b> (search for it in the Google Account settings), create one named &quot;DECHIPHER OS&quot;, and copy the 16-character password.</li>
              <li>In Cloudflare, open <b>Workers &amp; Pages → dechipher-os → Settings → Variables and Secrets</b> and add two items of type <b>Secret</b>: <code>GMAIL_USER</code> (the full Gmail address) and <code>GMAIL_APP_PASSWORD</code> (the app password). Click <b>Deploy</b>.</li>
              <li>Come back here and send a test email.</li>
            </ol>
          )}
          {can(s, "admin.access") && <TestEmailButton to={s.employee.email ?? "your address"} />}
        </CardBody>
      </Card>
    </div>
  );
}
