import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { AssetForm } from "@/components/operations/forms";

export const metadata = { title: "Add asset" };

export default async function NewAsset() {
  const s = await requireSession();
  if (!s.permissions.has("operations.manage")) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader breadcrumb={[{ label: "Operations", href: "/operations" }, { label: "Assets", href: "/operations/assets" }, { label: "Add" }]} title="Add an asset" description="After adding it you can issue it to a member of staff." />
      <Card><AssetForm /></Card>
    </div>
  );
}
