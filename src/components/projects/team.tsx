"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserMinus, UserPlus } from "lucide-react";
import { addProjectMember, removeProjectMember } from "@/lib/actions/projects";
import { Card, CardHeader } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";

type Member = { id: string; first_name: string; last_name: string; job_title: string; email: string; project_role: string; open: number };

export function Team({ projectId, members, candidates, canManage, managerId }: {
  projectId: string; members: Member[]; candidates: { id: string; first_name: string; last_name: string; job_title: string }[]; canManage: boolean; managerId: string | null;
}) {
  const router = useRouter();
  const [pick, setPick] = useState("");
  const [role, setRole] = useState("Member");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (p: () => Promise<{ ok: boolean; error?: string }>) => start(async () => { const r = await p(); if (!r.ok) setErr(r.error ?? "Failed"); else { setErr(null); setPick(""); router.refresh(); } });
  const available = candidates.filter((c) => !members.some((m) => m.id === c.id));

  return (
    <Card>
      <CardHeader title="Team" description={`${members.length} people on this project`} />
      {canManage && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface/60 px-4 py-3">
          <Select value={pick} onChange={(e) => setPick(e.target.value)} className="w-64" aria-label="Employee to add">
            <option value="">Select an employee…</option>
            {available.map((c) => <option key={c.id} value={c.id}>{c.first_name} {c.last_name} — {c.job_title}</option>)}
          </Select>
          <Input value={role} onChange={(e) => setRole(e.target.value)} className="w-44" aria-label="Project role" placeholder="Project role" />
          <Button disabled={!pick || pending} onClick={() => run(() => addProjectMember(projectId, pick, role))}><UserPlus /> Add to team</Button>
        </div>
      )}
      {err && <p className="mx-4 mt-3 rounded-md bg-brand-red-50 px-3 py-2 text-[12.5px] text-brand-red">{err}</p>}
      <ul className="grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-3">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-3 bg-white px-4 py-3">
            <Avatar person={m} size="md" className="ring-0" />
            <div className="min-w-0 flex-1">
              <Link href={`/hr/employees/${m.id}`} className="block truncate font-medium hover:text-navy-700">{m.first_name} {m.last_name}</Link>
              <div className="truncate text-[12px] text-muted">{m.job_title}</div>
              <div className="mt-1 flex items-center gap-1.5">
                <Badge tone={m.id === managerId ? "orange" : "navy"}>{m.project_role}</Badge>
                <span className="text-[11px] text-muted">{m.open} open task{m.open === 1 ? "" : "s"}</span>
              </div>
            </div>
            {canManage && m.id !== managerId && (
              <button onClick={() => confirm(`Remove ${m.first_name} from this project?`) && run(() => removeProjectMember(projectId, m.id))} className="rounded p-1.5 text-muted hover:bg-brand-red-50 hover:text-brand-red" aria-label={`Remove ${m.first_name}`}>
                <UserMinus className="size-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
