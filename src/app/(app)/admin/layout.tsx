import { requirePermission } from "@/lib/auth";
import { AdminNav } from "@/components/admin/admin-nav";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await requirePermission(["admin.access", "roles.manage", "departments.manage", "audit.read", "settings.manage"]);
  const items = [
    { href: "/admin", label: "Overview", show: true },
    { href: "/admin/departments", label: "Departments", show: true },
    { href: "/admin/roles", label: "Roles & permissions", show: true },
    { href: "/admin/audit", label: "Audit log", show: s.permissions.has("audit.read") },
    { href: "/admin/settings", label: "Company settings", show: s.permissions.has("settings.manage") },
  ].filter((i) => i.show);
  return (
    <>
      <div className="mb-1 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-brand-orange">Administration</div>
      <AdminNav items={items} />
      {children}
    </>
  );
}
