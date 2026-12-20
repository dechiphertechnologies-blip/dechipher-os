import { Tabs } from "@/components/ui/misc";
export function HrNav({ active, canManage, pending, kyc }: { active: "directory" | "structure" | "invitations" | "kyc" | "id-cards" | "leave" | "relations" | "companies" | "contract-staff"; canManage: boolean; pending?: number; kyc?: number }) {
  return <Tabs active={active} items={[
    { key: "directory", label: "Employee directory", href: "/hr/employees" },
    { key: "structure", label: "Team structure", href: "/hr/structure" },
    ...(canManage ? [
      { key: "invitations", label: "Invitations", href: "/hr/invitations", count: pending },
      { key: "kyc", label: "KYC review", href: "/hr/kyc", count: kyc },
      { key: "id-cards", label: "ID cards", href: "/hr/id-cards" },
      { key: "leave", label: "Leave", href: "/hr/leave" },
      { key: "relations", label: "Staff relations", href: "/hr/relations" },
      { key: "companies", label: "Companies", href: "/hr/companies" },
      { key: "contract-staff", label: "Contract staff", href: "/hr/contract-staff" },
    ] : []),
  ]} />;
}
