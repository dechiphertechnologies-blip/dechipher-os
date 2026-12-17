import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { IncidentForm } from "@/components/operations/forms";

export const metadata = { title: "Report an incident" };

export default async function NewIncident() {
  await requireSession();
  const { data: projects } = await (await createClient()).from("projects").select("id,name").in("status", ["planning", "active", "on_hold"]).order("name");
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader breadcrumb={[{ label: "Operations", href: "/operations" }, { label: "Incidents", href: "/operations/incidents" }, { label: "Report" }]} title="Report an incident"
        description="Operations is told straight away. High and critical incidents also go to the CEO. Report near-misses too." />
      <Card><IncidentForm projects={projects ?? []} /></Card>
    </div>
  );
}
