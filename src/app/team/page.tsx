import Link from "next/link";
import { IdCard, Bell, AlertTriangle, MessagesSquare } from "lucide-react";
import { requireTeamSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadCardView } from "@/lib/idcards";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { IdCardFront } from "@/components/idcards/id-card";
import { MyKycForm } from "@/components/employees/my-kyc";
import { ago, date, fullName, label } from "@/lib/format";

export const metadata = { title: "Home" };

export default async function TeamHome() {
  const s = await requireTeamSession();
  const e = s.employee;
  const supabase = await createClient();
  const [v, { data: manager }, { data: notes }, { data: kyc }, { data: missingRaw }] = await Promise.all([
    loadCardView(e.id),
    e.manager_id ? supabase.from("employees").select("first_name,last_name,job_title").eq("id", e.manager_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("notifications").select("id,title,body,created_at,is_read").eq("recipient_id", e.id).order("created_at", { ascending: false }).limit(6),
    supabase.from("employee_personal").select("kyc_status,kyc_note").eq("employee_id", e.id).maybeSingle(),
    supabase.rpc("missing_staff_details", { p_employee: e.id }),
  ]);
  const missing = (missingRaw as string[] | null) ?? [];
  const kycStatus = kyc?.kyc_status ?? "missing";
  const card = v?.card;
  const rows: [string, React.ReactNode][] = [
    ["Staff number", <span key="n" className="font-mono">{e.employee_no}</span>],
    ["Position", v?.person.position ?? e.job_title],
    ["Unit", s.employee.department?.name ?? "—"],
    ["Line manager", manager ? `${fullName(manager)} · ${manager.job_title}` : "—"],
    ["Employment", label(e.employment_type)],
    ["Started", date(e.hire_date)],
    ["Work email", e.email],
  ];
  return (
    <div className="space-y-6">
      {missing.length > 0 && (
        <Link href="/team/details" className="flex items-center gap-3 rounded-lg border border-[var(--accent)]/50 bg-white px-4 py-3 hover:bg-surface">
          <AlertTriangle className="size-5 shrink-0 text-[var(--accent)]" />
          <span className="min-w-0 flex-1 text-[13px] text-ink-2"><b className="text-ink">Complete your staff record.</b> HR still needs: {missing.slice(0, 5).join(", ")}{missing.length > 5 ? ` and ${missing.length - 5} more` : ""}.</span>
          <span className="shrink-0 text-[12.5px] font-medium text-navy-700">Complete now →</span>
        </Link>
      )}
      <Link href="/team/chat" className="flex items-center gap-3 rounded-lg border border-line bg-white px-4 py-3 hover:bg-surface">
        <MessagesSquare className="size-5 shrink-0 text-navy-700" />
        <span className="min-w-0 flex-1 text-[13px] text-ink-2"><b className="text-ink">{s.company.name} group chat.</b> Talk to everyone at {s.company.name} and to Dechipher HR.</span>
        <span className="shrink-0 text-[12.5px] font-medium text-navy-700">Open →</span>
      </Link>
      <div>
        <h1 className="font-display text-[22px] font-bold text-ink">Welcome, {e.first_name}</h1>
        <p className="mt-1 text-[13.5px] text-muted">Your {s.company.name} staff record and ID card. HR services are run by Dechipher Technologies.</p>
      </div>
      {kycStatus !== "approved" && (
        <Card className="border-[var(--accent)]/40">
          <CardHeader title="Your ID card photo"
            description={kycStatus === "submitted" ? "Thanks. HR is reviewing your photo; your ID card is issued once it's approved."
              : kycStatus === "rejected" ? `HR asked for a new photo: ${kyc?.kyc_note ?? "please retake it"}.`
              : "Your ID card needs a clear photo of you: face the camera, plain background, no sunglasses or cap."} />
          {kycStatus !== "submitted" && <CardBody className="pt-0"><MyKycForm label="Submit photo" /></CardBody>}
        </Card>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_auto]">
        <Card>
          <CardHeader title="My details" description="If anything here is wrong, tell HR." />
          <CardBody className="pt-0">
            <dl className="divide-y divide-line">
              {rows.map(([k, val]) => (
                <div key={k} className="grid grid-cols-[9rem_1fr] gap-3 py-2.5 text-[13px]"><dt className="text-muted">{k}</dt><dd className="min-w-0 break-words font-medium text-ink">{val}</dd></div>
              ))}
            </dl>
          </CardBody>
        </Card>
        <Card className="lg:w-[19rem]">
          <CardHeader title="My ID card" action={card ? <Badge tone={card.status === "active" ? "green" : "red"} dot>{card.status === "active" ? "Active" : label(card.status)}</Badge> : undefined} />
          <CardBody className="flex flex-col items-center gap-4 pt-0">
            {v && card ? (
              <>
                <div className="[zoom:0.9]"><IdCardFront v={v} /></div>
                <Link href="/team/id-card" className="text-[13px] font-medium text-[var(--brand)] underline-offset-2 hover:underline">View front and back</Link>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2 py-8 text-center text-[13px] text-muted">
                <IdCard className="size-8 text-muted/60" />
                Your ID card hasn&apos;t been issued yet. HR will let you know when it&apos;s ready.
              </div>
            )}
          </CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title="Updates" />
        <CardBody className="pt-0">
          {notes?.length ? (
            <ul className="divide-y divide-line">
              {notes.map((n) => (
                <li key={n.id} className="py-2.5">
                  <div className="flex items-baseline justify-between gap-3"><span className="text-[13px] font-semibold text-ink">{n.title}</span><span className="shrink-0 text-[11.5px] text-muted">{ago(n.created_at)}</span></div>
                  {n.body && <p className="mt-0.5 text-[12.5px] text-ink-2">{n.body}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex items-center gap-2 py-4 text-[13px] text-muted"><Bell className="size-4" /> Nothing new.</div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
