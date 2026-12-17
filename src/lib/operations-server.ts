import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Departments, people and published SOPs a checklist can be set up with. */
export async function checklistOptions(isDesk: boolean, myDept: string | undefined, keepDept?: string | null) {
  const supabase = await createClient();
  const { data: home } = await supabase.rpc("home_company_id");
  const [{ data: depts }, { data: people }, { data: sops }] = await Promise.all([
    supabase.from("home_departments").select("id,name").order("name"),
    supabase.from("employees").select("id,first_name,last_name,department_id").eq("company_id", home ?? "").not("employment_status", "in", "(exited)").order("first_name"),
    supabase.from("ops_sops").select("id,title").eq("status", "published").order("title"),
  ]);
  return {
    departments: isDesk ? depts ?? [] : (depts ?? []).filter((d) => d.id === myDept || d.id === keepDept),
    people: (people ?? []).filter((p) => isDesk || p.department_id === myDept).map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}` })),
    sops: (sops ?? []).map((x) => ({ id: x.id, name: x.title })),
  };
}
