import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, THead, TH, TR, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { date, fullName, label } from "@/lib/format";

export const metadata = { title: "Audit log" };
const PAGE = 50;
const TABLES = ["employees", "employee_compensation", "departments", "roles", "role_permissions", "projects", "project_financials", "project_members", "milestones", "tasks", "approval_requests", "finance_transactions", "invoices", "announcements", "company_settings", "clients"];

type Change = { from: unknown; to: unknown };
function summarize(action: string, changes: Record<string, unknown> | null) {
  if (!changes) return "";
  if (action === "UPDATE") return Object.entries(changes as Record<string, Change>).slice(0, 4)
    .map(([k, v]) => `${k}: ${fmt(v.from)} → ${fmt(v.to)}`).join(" · ");
  const row = (changes.after ?? changes.before) as Record<string, unknown> | undefined;
  if (!row) return "";
  return String(row.name ?? row.title ?? (row.first_name ? `${row.first_name} ${row.last_name}` : row.permission_key ?? row.invoice_no ?? ""));
}
function fmt(v: unknown) { if (v === null || v === undefined) return "∅"; const s = typeof v === "object" ? JSON.stringify(v) : String(v); return s.length > 40 ? s.slice(0, 40) + "…" : s; }

export default async function Audit({ searchParams }: { searchParams: Promise<{ table?: string; action?: string; page?: string }> }) {
  await requirePermission("audit.read");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await createClient();
  let q = supabase.from("audit_logs").select("id,action,table_name,record_id,changes,created_at,actor:employees(id,first_name,last_name)", { count: "exact" })
    .order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  if (sp.table && TABLES.includes(sp.table)) q = q.eq("table_name", sp.table);
  if (sp.action && ["INSERT", "UPDATE", "DELETE"].includes(sp.action)) q = q.eq("action", sp.action);
  const { data, count } = await q;
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const qs = (p: number) => "?" + new URLSearchParams({ ...(sp.table ? { table: sp.table } : {}), ...(sp.action ? { action: sp.action } : {}), page: String(p) });

  return (
    <>
      <PageHeader title="Audit log" description={`${count ?? 0} recorded events. Entries are written by the database and cannot be edited.`} />
      <form className="mb-4 flex flex-wrap gap-2">
        <Select name="table" defaultValue={sp.table ?? ""} className="w-56"><option value="">All records</option>{TABLES.map((t) => <option key={t} value={t}>{label(t)}</option>)}</Select>
        <Select name="action" defaultValue={sp.action ?? ""} className="w-40"><option value="">All actions</option><option value="INSERT">Created</option><option value="UPDATE">Updated</option><option value="DELETE">Deleted</option></Select>
        <Button variant="outline" type="submit">Filter</Button>
      </form>
      <Card>
        <Table>
          <THead><tr><TH>When</TH><TH>Actor</TH><TH>Action</TH><TH>Record</TH><TH>Details</TH></tr></THead>
          <tbody>
            {(data ?? []).map((a) => {
              const actor = a.actor as unknown as { id: string; first_name: string; last_name: string } | null;
              return (
                <TR key={a.id}>
                  <TD className="whitespace-nowrap text-ink-2">{date(a.created_at, "d MMM yyyy, HH:mm:ss")}</TD>
                  <TD className="whitespace-nowrap">{actor ? <Link href={`/hr/employees/${actor.id}`} className="hover:text-navy-700">{fullName(actor)}</Link> : <span className="text-muted">System</span>}</TD>
                  <TD><Badge tone={a.action === "INSERT" ? "green" : a.action === "DELETE" ? "red" : "blue"}>{a.action === "INSERT" ? "Created" : a.action === "DELETE" ? "Deleted" : "Updated"}</Badge></TD>
                  <TD className="whitespace-nowrap">{label(a.table_name)}</TD>
                  <TD className="max-w-[520px] truncate font-mono text-[11.5px] text-ink-2" title={JSON.stringify(a.changes)}>{summarize(a.action, a.changes as Record<string, unknown>)}</TD>
                </TR>
              );
            })}
          </tbody>
        </Table>
        <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[12.5px] text-muted">
          <span>Page {page} of {pages}</span>
          <div className="flex gap-2">
            {page > 1 && <Button asChild size="sm" variant="outline"><Link href={qs(page - 1)}>Previous</Link></Button>}
            {page < pages && <Button asChild size="sm" variant="outline"><Link href={qs(page + 1)}>Next</Link></Button>}
          </div>
        </div>
      </Card>
    </>
  );
}
