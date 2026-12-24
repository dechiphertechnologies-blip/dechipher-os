import { requirePermission, can } from "@/lib/auth";
import { CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TestEmailButton } from "@/components/admin/test-email";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { CompanySettingsForm } from "@/components/admin/settings-form";
import { emailProvider, senderAddress } from "@/lib/email";

export const metadata = { title: "Company settings" };

export default async function CompanySettings() {
  const s = await requirePermission("settings.manage");
  // Only whether the secrets exist is checked here; their values never leave the server
  const provider = emailProvider();
  const sender = senderAddress();
  const supabase = await createClient();
  const { data } = await supabase.from("company_settings").select("*").single();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Company settings" />
      <Card><CardHeader title="Organisation" description="Used across dashboards, financial figures and documents." /><CompanySettingsForm v={data!} /></Card>
      <Card className="mt-5">
        <CardHeader title="Email" description="Invitations, query and letter notices, leave decisions, payslips and meeting invites are emailed to staff."
          action={provider ? <Badge tone="green">Connected</Badge> : <Badge tone="orange">Not set up</Badge>} />
        <CardBody className="flex flex-col gap-3 text-[13px] text-ink-2">
          {provider ? (
            <p>Sending from <b className="text-ink">{sender}</b> through {provider === "gmail-api" ? "the Gmail API" : "Brevo"}. Use the button to send yourself a test.</p>
          ) : (
            <>
              <p>Connect the company Gmail through Google (about 15 minutes, once):</p>
              <ol className="list-decimal space-y-1.5 pl-5">
                <li>Signed in as the company Google account, open <b>console.cloud.google.com</b>, create a project named &quot;DECHIPHER OS&quot;, then under <b>APIs &amp; Services → Library</b> enable the <b>Gmail API</b>.</li>
                <li>Under <b>Google Auth Platform</b> (or <b>OAuth consent screen</b>), choose <b>External</b>, fill in the app name and email, then under <b>Audience</b> click <b>Publish app</b> so it is <b>In production</b>. In &quot;Testing&quot; the connection stops after 7 days.</li>
                <li>Under <b>Clients</b> (or <b>Credentials</b>), create an <b>OAuth client ID</b> of type <b>Web application</b>, with authorised redirect URI <code>https://developers.google.com/oauthplayground</code>. Keep the client ID and secret.</li>
                <li>Open <b>developers.google.com/oauthplayground</b>, click the gear icon, tick <b>Use your own OAuth credentials</b> and paste the client ID and secret. In the scope box type <code>https://www.googleapis.com/auth/gmail.send</code>, click <b>Authorize APIs</b>, sign in as the company account (choose <b>Advanced → Go to DECHIPHER OS</b> if Google warns the app is unverified), then click <b>Exchange authorization code for tokens</b> and copy the <b>refresh token</b>.</li>
                <li>In Cloudflare, open <b>Workers &amp; Pages → dechipher-os → Settings → Variables and Secrets</b> and add three items of type <b>Secret</b>: <code>GMAIL_CLIENT_ID</code>, <code>GMAIL_CLIENT_SECRET</code> and <code>GMAIL_REFRESH_TOKEN</code>. Click <b>Deploy</b>.</li>
                <li>Come back here and send a test email.</li>
              </ol>
            </>
          )}
          {can(s, "admin.access") && <TestEmailButton to={s.employee.email ?? "your address"} />}
        </CardBody>
      </Card>
    </div>
  );
}
