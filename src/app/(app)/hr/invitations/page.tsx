import Link from "next/link";
import { MailPlus, Send } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, THead, TH, TR, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { HrNav } from "@/components/employees/hr-nav";
import { InvitationActions } from "@/components/employees/invitation-actions";
import { ago, date, fullName } from "@/lib/format";

export const metadata = { title: "Invitations" };

export default async function Invitations() {
  await requirePermission("employees.manage");
  const supabase = await createClient();
  const { data } = await supabase.from("employee_invitations")
    .select("id,first_name,last_name,email,job_title,status,expires_at,created_at,accepted_at,employee_id, department:departments(name), role:roles(name), inviter:employees!employee_invitations_invited_by_fkey(first_name,last_name)")
    .order("created_at", { ascending: false });
  const now = new Date();
  const rows = (data ?? []).map((i) => ({ ...i, expired: i.status === "pending" && new Date(i.expires_at) < now }));
  const pending = rows.filter((r) => r.status === "pending" && !r.expired).length;

  return (
    <>
      <PageHeader title="Human Resources" description="Invite staff to set up their own accounts. You choose their role; they complete their details."
        actions={<Button asChild><Link href="/hr/invitations/new"><MailPlus /> Invite staff</Link></Button>} />
      <HrNav active="invitations" canManage pending={pending} />
      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={<Send />} title="No invitations yet" description="Invite your first team member. They'll receive a private link to set up their account."
            action={<Button asChild size="sm"><Link href="/hr/invitations/new"><MailPlus /> Invite staff</Link></Button>} />
        ) : (
          <Table>
            <THead><tr><TH>Person</TH><TH>Role</TH><TH>Status</TH><TH>Invited</TH><TH /></tr></THead>
            <tbody>
              {rows.map((i) => {
                const inviter = i.inviter as unknown as { first_name: string; last_name: string } | null;
                return (
                  <TR key={i.id}>
                    <TD>
                      <div className="flex items-center gap-2.5">
                        <Avatar person={i} size="md" className="ring-0" />
                        <div className="min-w-0">
                          {i.employee_id ? <Link href={`/hr/employees/${i.employee_id}`} className="font-medium hover:text-navy-700">{fullName(i)}</Link> : <span className="font-medium">{fullName(i)}</span>}
                          <div className="truncate text-[11.5px] text-muted">{i.email}</div>
                        </div>
                      </div>
                    </TD>
                    <TD><div className="text-ink">{i.job_title}</div><div className="text-[11.5px] text-muted">{(i.department as unknown as { name: string } | null)?.name ?? "—"} · {(i.role as unknown as { name: string })?.name}</div></TD>
                    <TD>
                      {i.status === "accepted" ? <Badge tone="green" dot>Joined {i.accepted_at ? date(i.accepted_at, "d MMM") : ""}</Badge>
                        : i.status === "revoked" ? <Badge dot>Revoked</Badge>
                        : i.expired ? <Badge tone="red" dot>Link expired</Badge>
                        : <Badge tone="amber" dot>Awaiting setup · expires {date(i.expires_at, "d MMM")}</Badge>}
                    </TD>
                    <TD className="whitespace-nowrap text-[12.5px] text-ink-2">{ago(i.created_at)}{inviter ? <div className="text-[11.5px] text-muted">by {fullName(inviter)}</div> : null}</TD>
                    <TD>{i.status === "pending" && <InvitationActions id={i.id} name={fullName(i)} />}</TD>
                  </TR>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
