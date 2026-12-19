import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { COMPANY_COLUMNS, type CompanyBrand } from "@/lib/companies";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CompanyLogo } from "@/components/companies/company-logo";
import { CompanyLogos } from "@/components/companies/forms";
import { ProjectLogo } from "@/components/projects/project-logo";
import { LogoUpload } from "@/components/projects/logo-upload";

export const metadata = { title: "Logos" };

/** One place for admins to give every company and project its logo. */
export default async function Logos() {
  await requirePermission("admin.access");
  const supabase = await createClient();
  const [{ data: companies }, { data: projects }] = await Promise.all([
    supabase.from("companies").select(`${COMPANY_COLUMNS},annual_leave_days,is_active`).order("is_home", { ascending: false }).order("name"),
    supabase.from("projects").select("id,name,code,status,logo_url").neq("status", "cancelled").order("name"),
  ]);
  const list = (companies ?? []) as unknown as (CompanyBrand & { annual_leave_days: number; is_active: boolean })[];
  const missing = list.filter((c) => !c.logo_url).length + (projects ?? []).filter((p) => !p.logo_url).length;
  return (
    <>
      <PageHeader title="Logos" breadcrumb={[{ label: "Administration", href: "/admin" }, { label: "Logos" }]}
        description={missing ? `${missing} still without a logo. They show initials until one is uploaded.` : "Every company and project has its logo."} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Companies" description="Square logo, shown on tiles, chats, ID cards and the staff portal. PNG, JPG, WebP or SVG, up to 2 MB." />
          <ul className="divide-y divide-line">
            {list.map((c) => (
              <li key={c.id}>
                <CardBody className="flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <CompanyLogo company={c} size="lg" />
                    <div className="min-w-0 flex-1"><div className="font-medium">{c.name}</div><div className="text-[11.5px] text-muted">{c.is_home ? "Home company" : "Venture"}</div></div>
                    {c.logo_url ? <Badge tone="green">Logo set</Badge> : <Badge tone="orange">{c.is_home ? "Built-in mark" : "No logo"}</Badge>}
                  </div>
                  <CompanyLogos company={c} only={["mark"]} />
                </CardBody>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Projects" description="Shown on project lists, the welcome page and task lists." />
          <ul className="divide-y divide-line">
            {(projects ?? []).map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                <ProjectLogo project={p} size="md" />
                <div className="min-w-0 flex-1"><div className="truncate font-medium">{p.name}</div><div className="text-[11.5px] text-muted">{p.code}</div></div>
                <LogoUpload project={{ id: p.id, name: p.name, logo_url: p.logo_url }} compact />
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
