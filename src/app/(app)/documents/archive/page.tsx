import Link from "next/link";
import { Folder, FolderLock, FileText, Link2, Briefcase } from "lucide-react";
import { requireSession, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Tabs, EmptyState } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fileSize } from "@/lib/records";
import { date } from "@/lib/format";
import { NewFolder, AddToFolder, FolderMenu, DeleteFile } from "@/components/documents/archive";

export const metadata = { title: "Archive folders" };

type F = { id: string; name: string; parent_id: string | null; project_id: string | null; visibility: string; created_by: string | null };
const UUID = /^[0-9a-f-]{36}$/i;

function FolderGrid({ folders, empty }: { folders: (F & { count?: number })[]; empty: string }) {
  if (!folders.length) return <p className="px-4 py-6 text-center text-[12.5px] text-muted">{empty}</p>;
  return (
    <ul className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">
      {folders.map((f) => (
        <li key={f.id}>
          <Link href={`/documents/archive?folder=${f.id}`} className="flex items-center gap-3 rounded-lg border border-line bg-white px-3 py-2.5 hover:border-navy-600 hover:bg-surface">
            {f.visibility === "leadership" ? <FolderLock className="size-5 shrink-0 text-brand-orange" /> : <Folder className="size-5 shrink-0 text-navy-700" />}
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-navy-900">{f.name}</span>
            {f.visibility === "leadership" && <Badge tone="amber">Executives</Badge>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function Archive({ searchParams }: { searchParams: Promise<{ folder?: string; project?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const supabase = await createClient();
  const leadership = can(s, "dashboard.executive") || can(s, "admin.access");
  const admin = can(s, "admin.access");
  const tabs = <Tabs active="archive" items={[{ key: "library", label: "Company library", href: "/documents" }, { key: "projects", label: "Project files", href: "/documents?view=projects" }, { key: "archive", label: "Archive folders", href: "/documents/archive" }]} />;
  const sel = "id,name,parent_id,project_id,visibility,created_by";

  // ---- Inside a folder
  if (sp.folder && UUID.test(sp.folder)) {
    const { data: folder } = await supabase.from("archive_folders").select(sel).eq("id", sp.folder).maybeSingle();
    if (!folder) return <>{tabs}<Card className="mt-4"><EmptyState icon={<Folder />} title="Folder not found" description="It may have been deleted, or you don't have access to it." /></Card></>;
    const chain: F[] = [folder];
    for (let p = folder.parent_id, i = 0; p && i < 20; i++) {
      const { data } = await supabase.from("archive_folders").select(sel).eq("id", p).maybeSingle();
      if (!data) break; chain.unshift(data); p = data.parent_id;
    }
    const [{ data: subs }, { data: files }, { data: project }] = await Promise.all([
      supabase.from("archive_folders").select(sel).eq("parent_id", folder.id).order("name"),
      supabase.from("archive_files").select("id,title,file_name,size_bytes,url,created_at,uploaded_by,uploader:employees!archive_files_uploaded_by_fkey(first_name,last_name)").eq("folder_id", folder.id).order("created_at", { ascending: false }),
      folder.project_id ? supabase.from("projects").select("id,name,manager_id").eq("id", folder.project_id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const rootHref = folder.project_id ? `/documents/archive?project=${folder.project_id}` : "/documents/archive";
    const parentHref = folder.parent_id ? `/documents/archive?folder=${folder.parent_id}` : rootHref;
    const canManage = folder.created_by === s.employee.id || leadership || admin || (project?.manager_id === s.employee.id);
    const breadcrumb = [{ label: "Archive", href: "/documents/archive" },
      ...(project ? [{ label: project.name, href: rootHref }] : [{ label: folder.visibility === "leadership" ? "Executives only" : "Company", href: rootHref }]),
      ...chain.slice(0, -1).map((c) => ({ label: c.name, href: `/documents/archive?folder=${c.id}` }))];
    return (
      <>
        <PageHeader title={folder.name} breadcrumb={breadcrumb}
          description={folder.visibility === "leadership" ? "Executives only." : project ? `Visible to the ${project.name} team and leadership.` : "Visible to all staff."}
          actions={canManage ? <FolderMenu id={folder.id} name={folder.name} parentHref={parentHref} /> : undefined} />
        {tabs}
        <Card className="mt-4">
          <CardHeader title="Folders" action={<NewFolder parentId={folder.id} projectId={null} leadership={leadership} />} />
          <FolderGrid folders={subs ?? []} empty="No subfolders yet." />
        </Card>
        <Card className="mt-4">
          <CardHeader title="Files" description="Up to 50 MB each. Pick several at once to upload them together." action={<AddToFolder folderId={folder.id} />} />
          {!files?.length ? <p className="px-4 py-6 text-center text-[12.5px] text-muted">This folder has no files yet.</p> : (
            <ul className="divide-y divide-line">
              {files.map((f) => {
                const u = f.uploader as unknown as { first_name: string; last_name: string } | null;
                return (
                  <li key={f.id} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="grid size-7 shrink-0 place-items-center rounded-md bg-surface text-navy-700">{f.url ? <Link2 className="size-3.5" /> : <FileText className="size-3.5" />}</span>
                    <a href={`/documents/archive/file/${f.id}`} target="_blank" rel="noopener" className="min-w-0 flex-1 truncate text-[13px] font-medium text-navy-900 hover:underline">{f.title}</a>
                    <span className="hidden text-[11.5px] text-muted sm:inline">{u ? `${u.first_name} ${u.last_name} · ` : ""}{date(f.created_at)}{f.file_name ? ` · ${fileSize(f.size_bytes)}` : " · link"}</span>
                    {(f.uploaded_by === s.employee.id || canManage) && <DeleteFile id={f.id} title={f.title} />}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </>
    );
  }

  // ---- A project's top-level folders
  if (sp.project && UUID.test(sp.project)) {
    const [{ data: project }, { data: roots }] = await Promise.all([
      supabase.from("projects").select("id,name").eq("id", sp.project).maybeSingle(),
      supabase.from("archive_folders").select(sel).eq("project_id", sp.project).is("parent_id", null).order("name"),
    ]);
    if (!project) return <>{tabs}<Card className="mt-4"><EmptyState icon={<Briefcase />} title="Project not found" description="You may not be on this project's team." /></Card></>;
    return (
      <>
        <PageHeader title={`${project.name}: folders`} breadcrumb={[{ label: "Archive", href: "/documents/archive" }, { label: project.name }]}
          description="Folders here are visible to the project team and leadership." />
        {tabs}
        <Card className="mt-4">
          <CardHeader title="Folders" action={<NewFolder parentId={null} projectId={project.id} leadership={leadership} />} />
          <FolderGrid folders={roots ?? []} empty="No folders on this project yet. Create one to start archiving its files." />
        </Card>
      </>
    );
  }

  // ---- Archive home: company folders and projects
  const [{ data: roots }, { data: projects }, { data: projectFolders }] = await Promise.all([
    supabase.from("archive_folders").select(sel).is("project_id", null).is("parent_id", null).order("name"),
    supabase.from("projects").select("id,name,code,status").in("status", ["planning", "active", "on_hold", "completed"]).order("name").limit(200),
    supabase.from("archive_folders").select("project_id").not("project_id", "is", null).is("parent_id", null),
  ]);
  const counts = new Map<string, number>();
  for (const f of projectFolders ?? []) if (f.project_id) counts.set(f.project_id, (counts.get(f.project_id) ?? 0) + 1);
  const company = (roots ?? []).filter((f) => f.visibility === "everyone");
  const execs = (roots ?? []).filter((f) => f.visibility === "leadership");
  return (
    <>
      <PageHeader title="Documents" description="Create folders to archive the company's files, or a project's. Anyone on staff can add folders and upload into folders they can see." />
      {tabs}
      <Card className="mt-4">
        <CardHeader title="Company folders" description={leadership ? "Choose “Executives only” when creating a folder to keep it to leadership." : "Visible to all staff."} action={<NewFolder parentId={null} projectId={null} leadership={leadership} />} />
        <FolderGrid folders={company} empty="No company folders yet. Create the first one, for example “Contracts” or “Receipts 2026”." />
      </Card>
      {leadership && (
        <Card className="mt-4">
          <CardHeader title="Executives only" description="Only leadership can see these folders and their files." />
          <FolderGrid folders={execs} empty="None yet. Create a company folder and choose “Executives only”." />
        </Card>
      )}
      <Card className="mt-4">
        <CardHeader title="Project folders" description="Each project has its own folders, visible to its team and leadership." />
        {!projects?.length ? <p className="px-4 py-6 text-center text-[12.5px] text-muted">You&apos;re not on any projects yet.</p> : (
          <ul className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">
            {projects.map((p) => (
              <li key={p.id}>
                <Link href={`/documents/archive?project=${p.id}`} className="flex items-center gap-3 rounded-lg border border-line bg-white px-3 py-2.5 hover:border-navy-600 hover:bg-surface">
                  <Briefcase className="size-5 shrink-0 text-navy-700" />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-navy-900">{p.name}</span>
                  <span className="text-[11.5px] text-muted">{counts.get(p.id) ?? 0} folder{counts.get(p.id) === 1 ? "" : "s"}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
