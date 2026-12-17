import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Lock } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Tabs, Stat, Progress } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ProjectLogo } from "@/components/projects/project-logo";
import { money, date, fullName } from "@/lib/format";
import { CLAIM_STATUS, INCOME_CATEGORIES, EXPENSE_CATEGORIES } from "@/lib/finance";
import { RecordEntry, DeleteEntry, DecideClaim, PayClaim, ReceiptLink } from "@/components/finance/finance-forms";

export const metadata = { title: "Finance" };
type Person = { first_name: string; last_name: string } | null;
const lagosToday = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);

export default async function Finance({ searchParams }: { searchParams: Promise<{ tab?: string; type?: string; cat?: string; from?: string; to?: string; project?: string }> }) {
  const s = await requireSession();
  if (!s.permissions.has("finance.read")) notFound();
  const canManage = s.permissions.has("finance.manage"), canApprove = s.permissions.has("finance.approve");
  const sp = await searchParams;
  const tab = ["overview", "ledger", "claims", "budgets"].includes(sp.tab ?? "") ? sp.tab! : "overview";
  const supabase = await createClient();
  const today = lagosToday(), month = today.slice(0, 7), year = today.slice(0, 4);
  const [{ data: projects }, { count: waiting }, { count: toPay }] = await Promise.all([
    supabase.from("projects").select("id,name").neq("status", "cancelled").order("name"),
    supabase.from("expense_claims").select("id", { count: "exact", head: true }).eq("status", "submitted"),
    supabase.from("expense_claims").select("id", { count: "exact", head: true }).eq("status", "approved"),
  ]);
  const projectList = projects ?? [];

  return (
    <>
      <PageHeader title="Finance" description="The company books: money in and out, staff expense claims and project budgets. Automatic entries from client funds, retainers, payroll and claims are locked so the books always explain themselves." />
      <Tabs active={tab} items={[
        { key: "overview", label: "Overview", href: "/finance" },
        { key: "ledger", label: "Ledger", href: "/finance?tab=ledger" },
        { key: "claims", label: "Expense claims", href: "/finance?tab=claims", count: (waiting ?? 0) + (toPay ?? 0) || undefined },
        { key: "budgets", label: "Project budgets", href: "/finance?tab=budgets" },
      ]} />

      {tab === "overview" && await (async () => {
        const [{ data: ytd }, { data: funds }, { data: recent }] = await Promise.all([
          supabase.from("finance_transactions").select("type,amount,txn_date").gte("txn_date", `${year}-01-01`).lte("txn_date", today),
          supabase.from("project_fund_summary").select("project_id,paid_in,utilised,balance"),
          supabase.from("finance_transactions").select("id,type,category,description,amount,txn_date,locked,project:projects(name)").order("txn_date", { ascending: false }).order("created_at", { ascending: false }).limit(8),
        ]);
        const sum = (rows: typeof ytd, type: string, m?: string) => (rows ?? []).filter((t) => t.type === type && (!m || t.txn_date.startsWith(m))).reduce((a, t) => a + Number(t.amount), 0);
        const mIn = sum(ytd, "income", month), mOut = sum(ytd, "expense", month), yIn = sum(ytd, "income"), yOut = sum(ytd, "expense");
        const held = (funds ?? []).reduce((a, f) => a + Math.max(0, Number(f.balance ?? 0)), 0);
        return (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="This month in" value={money(mIn, "NGN", true)} />
              <Stat label="This month out" value={money(mOut, "NGN", true)} />
              <Stat label={`Net ${year} so far`} value={money(yIn - yOut, "NGN", true)} sub={`${money(yIn, "NGN", true)} in · ${money(yOut, "NGN", true)} out`} tone={yIn - yOut >= 0 ? "good" : "bad"} />
              <Stat label="Client funds held" value={money(held, "NGN", true)} sub="Paid in by clients, not yet earned" />
            </div>
            <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
              <Card>
                <CardHeader title="Latest entries" action={<Link href="/finance?tab=ledger" className="text-[12.5px] text-navy-700 hover:underline">Open the ledger</Link>} />
                <EntryRows rows={recent ?? []} canManage={false} />
              </Card>
              <Card>
                <CardHeader title="Expense claims" />
                <div className="grid gap-3 p-4 text-[13px]">
                  <Link href="/finance?tab=claims" className="flex items-center justify-between rounded-md border border-line p-3 hover:bg-surface"><span>Waiting for a decision</span><Badge tone={waiting ? "amber" : "neutral"}>{waiting ?? 0}</Badge></Link>
                  <Link href="/finance?tab=claims" className="flex items-center justify-between rounded-md border border-line p-3 hover:bg-surface"><span>Approved, to be paid</span><Badge tone={toPay ? "navy" : "neutral"}>{toPay ?? 0}</Badge></Link>
                  <Link href={`/reports?r=finance&year=${year}`} className="text-[12.5px] text-navy-700 hover:underline">Full finance report and charts</Link>
                </div>
              </Card>
            </div>
          </div>
        );
      })()}

      {tab === "ledger" && await (async () => {
        let q = supabase.from("finance_transactions").select("id,type,category,description,amount,txn_date,locked,reference,receipt_path,project:projects(name)")
          .order("txn_date", { ascending: false }).order("created_at", { ascending: false }).limit(300);
        const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.from ?? "") ? sp.from! : `${year}-01-01`, to = /^\d{4}-\d{2}-\d{2}$/.test(sp.to ?? "") ? sp.to! : today;
        q = q.gte("txn_date", from).lte("txn_date", to);
        if (sp.type === "income" || sp.type === "expense") q = q.eq("type", sp.type);
        if (sp.cat) q = q.eq("category", sp.cat);
        if (sp.project && /^[0-9a-f-]{36}$/.test(sp.project)) q = q.eq("project_id", sp.project);
        const { data: rows } = await q;
        const list = rows ?? [];
        const tin = list.filter((r) => r.type === "income").reduce((a, r) => a + Number(r.amount), 0), tout = list.filter((r) => r.type === "expense").reduce((a, r) => a + Number(r.amount), 0);
        const cats = [...new Set([...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES, ...list.map((r) => r.category)])].sort();
        return (
          <div className={`grid gap-4 ${canManage ? "lg:grid-cols-[1fr_22rem]" : ""}`}>
            <Card className="min-w-0">
              <form className="flex flex-wrap items-end gap-2 border-b border-line p-3 text-[12.5px]" action="/finance">
                <input type="hidden" name="tab" value="ledger" />
                <label className="grid gap-1">From<input type="date" name="from" defaultValue={from} className="h-8 rounded-md border border-line-strong px-2" /></label>
                <label className="grid gap-1">To<input type="date" name="to" defaultValue={to} className="h-8 rounded-md border border-line-strong px-2" /></label>
                <label className="grid gap-1">Type<select name="type" defaultValue={sp.type ?? ""} className="h-8 rounded-md border border-line-strong px-2"><option value="">All</option><option value="income">Money in</option><option value="expense">Money out</option></select></label>
                <label className="grid gap-1">Category<select name="cat" defaultValue={sp.cat ?? ""} className="h-8 max-w-44 rounded-md border border-line-strong px-2"><option value="">All</option>{cats.map((c) => <option key={c}>{c}</option>)}</select></label>
                <label className="grid gap-1">Project<select name="project" defaultValue={sp.project ?? ""} className="h-8 max-w-44 rounded-md border border-line-strong px-2"><option value="">All</option>{projectList.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
                <button className="h-8 rounded-md bg-navy-800 px-3 font-medium text-white">Filter</button>
                <a href={`/reports/export?type=finance&year=${from.slice(0, 4)}`} className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-white px-3 font-medium text-ink-2 hover:bg-surface"><Download className="size-4" />CSV ({from.slice(0, 4)})</a>
              </form>
              <div className="flex flex-wrap gap-4 border-b border-line px-4 py-2 text-[12.5px] text-muted">
                <span>{list.length} entries{list.length === 300 ? " (latest 300)" : ""}</span><span>In <b className="text-ink">{money(tin)}</b></span><span>Out <b className="text-ink">{money(tout)}</b></span><span>Net <b className="text-ink">{money(tin - tout)}</b></span>
              </div>
              <EntryRows rows={list} canManage={canManage} />
            </Card>
            {canManage && <Card className="self-start"><CardHeader title="Record an entry" />
              <RecordEntry projects={projectList} /></Card>}
          </div>
        );
      })()}

      {tab === "claims" && await (async () => {
        const { data: claims } = await supabase.from("expense_claims")
          .select("id,code,title,category,amount,spent_on,status,description,receipt_path,decision_note,paid_at,paid_reference,bank_name,bank_account_no,bank_account_name,created_at,employee_id,employee:employees!expense_claims_employee_id_fkey(first_name,last_name),project:projects(name),decider:employees!expense_claims_decided_by_fkey(first_name,last_name)")
          .order("created_at", { ascending: false }).limit(200);
        const list = claims ?? [];
        const groups: [string, string, typeof list][] = [
          ["submitted", "Waiting for a decision", list.filter((c) => c.status === "submitted")],
          ["approved", "Approved, to be paid", list.filter((c) => c.status === "approved")],
          ["done", "Paid and declined", list.filter((c) => c.status === "paid" || c.status === "rejected").slice(0, 40)],
        ];
        return (
          <div className="flex flex-col gap-4">
            {groups.map(([key, title, items]) => (
              <Card key={key}>
                <CardHeader title={title} description={key === "submitted" ? "Approvers can't decide their own claims" : key === "approved" ? "Marking paid books the expense in the ledger" : undefined} action={<Badge>{items.length}</Badge>} />
                {!items.length ? <p className="p-5 text-center text-[12.5px] text-muted">Nothing here.</p> : (
                  <ul className="divide-y divide-line">
                    {items.map((c) => {
                      const st = CLAIM_STATUS[c.status];
                      const own = c.employee_id === s.employee.id;
                      return (
                        <li key={c.id} className="grid gap-2 px-4 py-3 text-[13px]">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <div><span className="font-medium text-ink">{c.title}</span> <span className="text-muted">· {c.code} · {fullName(c.employee as unknown as Person)} · {c.category}{c.project ? ` · ${(c.project as unknown as { name: string }).name}` : ""} · spent {date(c.spent_on)}</span></div>
                            <div className="flex items-center gap-2"><b className="tabular-nums">{money(Number(c.amount))}</b><Badge tone={st.tone}>{st.label}</Badge></div>
                          </div>
                          {c.description && <p className="text-[12.5px] text-ink-2">{c.description}</p>}
                          {c.bank_account_no ? (
                            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-surface px-3 py-2 text-[12.5px]">
                              <span className="text-muted">Pay into</span><b className="text-ink">{c.bank_name}</b>
                              <span className="font-mono tabular-nums text-ink">{c.bank_account_no}</span><span className="text-ink-2">{c.bank_account_name}</span>
                            </p>
                          ) : c.status !== "paid" && c.status !== "rejected" && <p className="text-[12px] text-amber-700">No account given (claim made before account details were required). Ask the claimant before paying.</p>}
                          <div className="flex flex-wrap items-center gap-3 text-[12px] text-muted">
                            {c.receipt_path ? <ReceiptLink kind="claim" id={c.id} /> : <span className="text-amber-700">No receipt attached</span>}
                            {c.decision_note && <span>Note: {c.decision_note}</span>}
                            {c.decider && <span>Decided by {fullName(c.decider as unknown as Person)}</span>}
                            {c.paid_reference && <span>Paid {date(c.paid_at)} · ref {c.paid_reference}</span>}
                          </div>
                          {c.status === "submitted" && canApprove && !own && <DecideClaim id={c.id} />}
                          {c.status === "submitted" && own && <p className="text-[12px] text-muted">This is your claim; another approver must decide it.</p>}
                          {c.status === "approved" && canManage && <PayClaim id={c.id} />}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            ))}
          </div>
        );
      })()}

      {tab === "budgets" && await (async () => {
        const [{ data: fin }, { data: funds }, { data: spent }, { data: ps }] = await Promise.all([
          supabase.from("project_financials").select("project_id,budget,contract_value,budget_status"),
          supabase.from("project_fund_summary").select("project_id,paid_in,utilised,balance"),
          supabase.from("finance_transactions").select("project_id,amount").eq("type", "expense").not("project_id", "is", null),
          supabase.from("projects").select("id,code,name,logo_url,status").in("status", ["planning", "active", "on_hold", "completed"]).order("code"),
        ]);
        const fm = new Map((fin ?? []).map((f) => [f.project_id, f])), fu = new Map((funds ?? []).map((f) => [f.project_id, f]));
        const sp2 = new Map<string, number>(); for (const t of spent ?? []) sp2.set(t.project_id!, (sp2.get(t.project_id!) ?? 0) + Number(t.amount));
        const rows = (ps ?? []).map((p) => ({ p, f: fm.get(p.id), u: fu.get(p.id), spent: sp2.get(p.id) ?? 0 })).filter((r) => r.f || r.u || r.spent);
        return (
          <Card>
            <CardHeader title="Budget against spending" description="Budget is set on each project's Funds tab. Spent counts company expenses tagged to the project, including paid claims." />
            {!rows.length ? <p className="p-6 text-center text-[12.5px] text-muted">No project has a budget or spending yet.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-[12.5px]">
                  <thead className="border-b border-line bg-surface text-[11px] uppercase tracking-wide text-muted"><tr>
                    <th className="px-3 py-2">Project</th><th className="px-3 py-2 text-right">Contract value</th><th className="px-3 py-2 text-right">Budget</th><th className="px-3 py-2 text-right">Spent</th><th className="px-3 py-2">Budget used</th><th className="px-3 py-2 text-right">Client paid in</th><th className="px-3 py-2 text-right">Earned</th><th className="px-3 py-2 text-right">Held</th>
                  </tr></thead>
                  <tbody className="divide-y divide-line">
                    {rows.map(({ p, f, u, spent }) => {
                      const budget = Number(f?.budget ?? 0), pct = budget ? Math.round((100 * spent) / budget) : null;
                      return (
                        <tr key={p.id} className="hover:bg-surface/60">
                          <td className="px-3 py-2"><ProjectLogo project={p} size="xs" className="mr-1.5 inline-flex align-middle" /><Link href={`/projects/${p.id}?view=funds`} className="font-medium text-navy-900 hover:underline">{p.name}</Link> <span className="text-muted">{p.code}</span>{f && f.budget_status !== "approved" && budget > 0 && <Badge tone="amber" className="ml-1">budget {f.budget_status}</Badge>}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{f ? money(Number(f.contract_value)) : "—"}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{budget ? money(budget) : "—"}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{money(spent)}</td>
                          <td className="w-40 px-3 py-2">{pct == null ? <span className="text-muted">No budget</span> : <div className="flex items-center gap-2"><Progress value={Math.min(100, pct)} tone={pct > 100 ? "orange" : "navy"} /><span className={`tabular-nums ${pct > 100 ? "font-semibold text-brand-red" : "text-muted"}`}>{pct}%</span></div>}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{money(Number(u?.paid_in ?? 0))}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{money(Number(u?.utilised ?? 0))}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{money(Number(u?.balance ?? 0))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        );
      })()}
    </>
  );
}

type Entry = { id: string; type: string; category: string; description: string | null; amount: number | string; txn_date: string; locked: boolean; reference?: string | null; receipt_path?: string | null; project: unknown };
function EntryRows({ rows, canManage }: { rows: Entry[]; canManage: boolean }) {
  if (!rows.length) return <p className="p-6 text-center text-[12.5px] text-muted">No entries for this view.</p>;
  return (
    <ul className="divide-y divide-line">
      {rows.map((t) => (
        <li key={t.id} className="flex items-start gap-3 px-4 py-2.5 text-[13px]">
          <span className="w-20 shrink-0 text-[12px] text-muted">{date(t.txn_date, "d MMM yy")}</span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-ink">{t.description || t.category}</div>
            <div className="flex flex-wrap items-center gap-x-2 text-[11.5px] text-muted">
              <span>{t.category}</span>
              {(t.project as { name: string } | null)?.name && <span>· {(t.project as { name: string }).name}</span>}
              {t.reference && <span>· ref {t.reference}</span>}
              {t.locked && <span className="inline-flex items-center gap-0.5" title="Created automatically; can't be edited"><Lock className="size-3" />auto</span>}
              {t.receipt_path && <ReceiptLink kind="txn" id={t.id} />}
            </div>
          </div>
          <span className={`shrink-0 tabular-nums font-medium ${t.type === "income" ? "text-success" : "text-ink"}`}>{t.type === "income" ? "+" : "−"}{money(Number(t.amount))}</span>
          {canManage && !t.locked && <DeleteEntry id={t.id} />}
        </li>
      ))}
    </ul>
  );
}
