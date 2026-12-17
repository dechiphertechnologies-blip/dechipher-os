import { Tabs } from "@/components/ui/misc";

export function OpsNav({ active, counts = {} }: { active: "requests" | "incidents" | "assets" | "sops" | "checklists"; counts?: Partial<Record<string, number>> }) {
  return <Tabs active={active} items={[
    { key: "requests", label: "Requests", href: "/operations", count: counts.requests },
    { key: "incidents", label: "Incidents", href: "/operations/incidents", count: counts.incidents },
    { key: "assets", label: "Assets", href: "/operations/assets", count: counts.assets },
    { key: "sops", label: "SOPs", href: "/operations/sops", count: counts.sops },
    { key: "checklists", label: "Checklists", href: "/operations/checklists", count: counts.checklists },
  ]} />;
}

export const personName = (p: unknown) => { const x = p as { first_name: string; last_name: string } | null; return x ? `${x.first_name} ${x.last_name}` : "—"; };
