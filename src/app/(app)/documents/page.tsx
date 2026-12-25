import Link from "next/link";
import { FileText, Link2, Lock } from "lucide-react";
import { requireSession, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Tabs, EmptyState } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AddLibraryDocument, LibraryList, type LibraryDoc } from "@/components/documents/library";
import { DOC_CATEGORIES, fileSize, type DocCategory } from "@/lib/records";

export const metadata = { title: "Documents" };

type Named = { first_name: string; last_name: string } | null;

export default async function Documents({ searchParams }: { searchParams: Promise<{ view?: string; q?: string }> }) {
  const s = await requireSession();
  const { view = "library", q = "" } = await searchParams;
  const supabase = await createClient();
  const leadership = can(s, "dashboard.executive") || can(s, "admin.access");
  const admin = can(s, "admin.access");
  const audiences = [
    ...(leadership || can(s, "hr.manage") || can(s, "announcements.manage") ? ["everyone" as const] : []),
    ...(leadership || s.employee.department ? ["department" as const] : []),
    ...(leadership ? ["leadership" as const] : []),
  ];

  const tabs = <Tabs active={view === "projects" ? "projects" : "library"} items={[{ key: "library", label: "Company library", href: "/documents" }, { key: "projects", label: "Project files", href: "/documents?view=projects" }, { key: "archive", label: "Archive folders", href: "/documents/archive" }]} />;
  const header = <PageHeader title="Documents" description="One place for the company's own documents and every file filed on a project. You only see what you're allowed to." />;

  if (view === "projects") {
    let pq = supabase.from("project_documents")
      .select("id,project_id,title,category,file_name,size_bytes,url,created_at,project:projects(name),department:departments(name)")
      .order("created_at", { ascending: false }).limit(300);
    if (q.trim()) pq = pq.ilike("title", `%${q.trim().replace(/[%_,()]/g, "")}%`);
    const { data } = await pq;
    const groups = new Map<string, { name: string; docs: NonNullable<typeof data> }>();
    for (const d of data ?? []) {
      const g = groups.get(d.project_id) ?? { name: (d.project as unknown as { name: string } | null)?.name ?? "Project", docs: [] };
      g.docs.push(d); groups.set(d.project_id, g);
    }
    return (
      <>{header}{tabs}
        <form className="mt-4 flex gap-2" action="/documents"><input type="hidden" name="view" value="projects" />
          <input name="q" defaultValue={q} placeholder="Search file titles across your projects" aria-label="Search project files" className="h-9 w-full max-w-md rounded-md border border-line bg-white px-3 text-[13px] outline-none focus:border-navy-600" /></form>
        {!groups.size ? <Card className="mt-4"><EmptyState icon={<FileText />} title={q ? "Nothing matches" : "No project files yet"} description="Files are added on each project's “Files & records” tab." /></Card> : (
          <div className="mt-4 flex flex-col gap-4">
            {[...groups.entries()].map(([pid, g]) => (
              <Card key={pid}>
                <CardHeader title={g.name} action={<Link href={`/projects/${pid}?view=records`} className="text-[12.5px] text-navy-700 hover:underline">Open Files & records</Link>} />
                <ul className="divide-y divide-line">
                  {g.docs.map((d) => (
                    <li key={d.id} className="flex items-center gap-3 px-4 py-2.5">
                      <span className="grid size-7 shrink-0 place-items-center rounded-md bg-surface text-navy-700">{d.url ? <Link2 className="size-3.5" /> : d.category === "finance" ? <Lock className="size-3.5" /> : <FileText className="size-3.5" />}</span>
                      <a href={`/projects/${pid}/files/${d.id}`} target="_blank" rel="noopener" className="min-w-0 flex-1 truncate text-[13px] font-medium text-navy-900 hover:underline">{d.title}</a>
                      <span className="hidden text-[11.5px] text-muted sm:inline">{(d.department as unknown as { name: string } | null)?.name ?? "Whole project"}{d.file_name ? ` · ${fileSize(d.size_bytes)}` : ""}</span>
                      <Badge tone={d.category === "finance" ? "amber" : "neutral"}>{DOC_CATEGORIES[d.category as DocCategory] ?? d.category}</Badge>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        )}
      </>
    );
  }

  const [{ data: docs }, { data: depts }] = await Promise.all([
    supabase.from("company_documents").select("id,title,description,folder,audience,file_name,size_bytes,url,created_at,uploaded_by,department:departments(name),uploader:employees!company_documents_uploaded_by_fkey(first_name,last_name)").order("folder").order("title"),
    supabase.from("home_departments").select("id,name").order("name"),
  ]);
  const list: LibraryDoc[] = (docs ?? []).map((d) => {
    const u = d.uploader as unknown as Named;
    return { id: d.id, title: d.title, description: d.description, folder: d.folder, audience: d.audience, department: (d.department as unknown as { name: string } | null)?.name ?? null,
      file_name: d.file_name, size_bytes: d.size_bytes, url: d.url, created_at: d.created_at, uploader: u ? `${u.first_name} ${u.last_name}` : null,
      canEdit: d.uploaded_by === s.employee.id || admin };
  });

  return (
    <>{header}{tabs}
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card><LibraryList docs={list} /></Card>
        <div className="flex flex-col gap-4 self-start">
          {audiences.length > 0 && <Card><CardHeader title="Add to the library" /><AddLibraryDocument audiences={audiences} departments={depts ?? []} myDept={s.employee.department?.id ?? null} leadership={leadership} /></Card>}
          <Card className="p-4 text-[12.5px] leading-relaxed text-ink-2">
            <p className="font-semibold text-navy-900">How documents work</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-4">
              <li><b>Company library</b> (this page): policies, the handbook, templates, HR forms, the brand kit, registration papers. Choose who sees each one: everyone, one department, or leadership only.</li>
              <li><b>Project files</b>: anything about a client or venture project goes on that project&apos;s “Files &amp; records” tab, filed under a department. Only the project team sees them; finance files only finance and leadership. You can share a file with the client&apos;s portal.</li>
              <li>Upload files up to 25 MB, or add a link to Google Drive, Figma or GitHub for bigger or live documents.</li>
              <li>Files are stored privately. Download links work for 2 minutes and only for people allowed to see the file.</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
