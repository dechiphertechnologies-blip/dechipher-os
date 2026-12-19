import Link from "next/link";
import { Building2, ShieldCheck, ScrollText, Settings2, Users, KeyRound, Image as ImageIcon } from "lucide-react";
import { requireSession, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { ago } from "@/lib/format";

export const metadata = { title: "Administration" };

export default async function AdminHome() {
  const s = await requireSession();
  const supabase = await createClient();
  const [{ count: emp }, { count: noLogin }, { count: depts }, { count: roles }, { data: lastAudit }] = await Promise.all([
    supabase.from("employees").select("id", { count: "exact", head: true }).eq("company_id", s.company.id).neq("employment_status", "exited"),
    supabase.from("employees").select("id", { count: "exact", head: true }).eq("company_id", s.company.id).neq("employment_status", "exited").is("user_id", null),
    supabase.from("home_departments").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase.from("roles").select("id", { count: "exact", head: true }),
    supabase.from("audit_logs").select("created_at").order("created_at", { ascending: false }).limit(1),
  ]);
  const tiles = [
    { href: "/hr/employees", icon: Users, title: "Employees", stat: `${emp ?? 0} current`, desc: `${noLogin ?? 0} without a login`, show: true },
    { href: "/admin/logos", icon: ImageIcon, title: "Logos", stat: "Companies & projects", desc: "Upload each company's and project's logo", show: true },
    { href: "/admin/departments", icon: Building2, title: "Departments", stat: `${depts ?? 0} active`, desc: "Structure, heads and hierarchy", show: true },
    { href: "/admin/roles", icon: ShieldCheck, title: "Roles & permissions", stat: `${roles ?? 0} roles`, desc: "Configure what each role can access", show: true },
    { href: "/admin/audit", icon: ScrollText, title: "Audit log", stat: lastAudit?.[0] ? `Last event ${ago(lastAudit[0].created_at)}` : "No events", desc: "Every change to sensitive records", show: can(s, "audit.read") },
    { href: "/admin/settings", icon: Settings2, title: "Company settings", stat: s.settings.currency, desc: "Name, currency, timezone, fiscal year", show: can(s, "settings.manage") },
    { href: "/settings", icon: KeyRound, title: "My security", stat: "Password", desc: "Change your own password", show: true },
  ].filter((t) => t.show);
  return (
    <>
      <PageHeader title="Administration" description="Organisation structure, access control and system oversight." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {tiles.map((t) => (
          <Link key={t.href} href={t.href}>
            <Card className="flex h-full gap-4 p-4 transition hover:border-navy-200 hover:shadow-pop">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-navy-800 text-white"><t.icon className="size-5" /></span>
              <div>
                <div className="font-display text-[14px] font-semibold text-navy-900">{t.title}</div>
                <div className="text-[12.5px] font-medium text-brand-orange-600">{t.stat}</div>
                <div className="mt-1 text-[12px] text-muted">{t.desc}</div>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
