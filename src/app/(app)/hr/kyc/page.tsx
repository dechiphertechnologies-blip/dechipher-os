import Link from "next/link";
import { ScanFace } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { HrNav } from "@/components/employees/hr-nav";
import { KycDecision } from "@/components/employees/kyc-review";
import { ago, fullName } from "@/lib/format";

export const metadata = { title: "KYC review" };

export default async function KycReview() {
  await requirePermission("employees.manage");
  const supabase = await createClient();
  const [{ data: staff }, { data: personal }, { count: pendingInv }] = await Promise.all([
    supabase.from("employees").select("id,first_name,last_name,job_title,avatar_url,department:departments!employees_department_id_fkey(name)").neq("employment_status", "exited").order("first_name"),
    supabase.from("employee_personal").select("employee_id,kyc_status,kyc_photo_path,kyc_submitted_at,kyc_note"),
    supabase.from("employee_invitations").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  const pm = new Map((personal ?? []).map((p) => [p.employee_id, p]));
  const rows = (staff ?? []).map((e) => ({ ...e, k: pm.get(e.id) }));
  const queue = rows.filter((r) => r.k?.kyc_status === "submitted");
  const paths = queue.map((q) => q.k!.kyc_photo_path!).filter(Boolean);
  const { data: signed } = paths.length ? await supabase.storage.from("staff-kyc").createSignedUrls(paths, 600) : { data: [] };
  const urlFor = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const missing = rows.filter((r) => !r.k || r.k.kyc_status === "missing" || r.k.kyc_status === "rejected");

  return (
    <>
      <PageHeader title="Human Resources" description="Verify each staff member's photo. Approved photos become their profile picture." />
      <HrNav active="kyc" canManage pending={pendingInv ?? 0} kyc={queue.length} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader title="Awaiting review" description="Check: face clearly visible, plain background, no filters, matches the person" action={<Badge tone={queue.length ? "orange" : "neutral"}>{queue.length}</Badge>} />
          {queue.length === 0 ? <EmptyState icon={<ScanFace />} title="Nothing to review" description="New photos appear here when staff submit them." /> : (
            <ul className="grid gap-px bg-line sm:grid-cols-2">
              {queue.map((r) => (
                <li key={r.id} className="flex gap-4 bg-white p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={urlFor.get(r.k!.kyc_photo_path!) ?? ""} alt={`KYC photo of ${fullName(r)}`} className="aspect-[4/5] w-28 shrink-0 rounded-lg object-cover ring-1 ring-line" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/hr/employees/${r.id}`} className="font-medium hover:text-navy-700">{fullName(r)}</Link>
                    <div className="text-[12px] text-muted">{r.job_title} · submitted {ago(r.k!.kyc_submitted_at)}</div>
                    <div className="mt-3"><KycDecision employeeId={r.id} /></div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="No approved photo yet" description="Remind them to upload from their profile" action={<Badge>{missing.length}</Badge>} />
          <ul className="divide-y divide-line">
            {missing.map((r) => (
              <li key={r.id} className="flex items-center gap-2.5 px-4 py-2.5">
                <Avatar person={r} size="sm" className="ring-0" />
                <span className="min-w-0 flex-1 truncate text-[13px]">{fullName(r)}</span>
                <Badge tone={r.k?.kyc_status === "rejected" ? "red" : "neutral"}>{r.k?.kyc_status === "rejected" ? "Retake requested" : "Not submitted"}</Badge>
              </li>
            ))}
            {!missing.length && <li className="px-4 py-4 text-[12.5px] text-muted">Everyone is verified.</li>}
          </ul>
        </Card>
      </div>
    </>
  );
}
