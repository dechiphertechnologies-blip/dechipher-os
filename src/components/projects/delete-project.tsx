"use client";
import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteProject } from "@/lib/actions/projects";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardBody } from "@/components/ui/card";

export function DeleteProject({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <Card className="border-red-200">
      <CardHeader title="Delete project" description="Removes the project, its tasks, milestones and team. Financial records are kept but unlinked." />
      <CardBody className="flex items-center justify-between gap-3">
        {err ? <p className="text-[12.5px] text-brand-red">{err}</p> : <span className="text-[12.5px] text-muted">This cannot be undone.</span>}
        <Button variant="danger" disabled={pending} onClick={() => {
          if (prompt(`Type the project name to confirm deletion:\n${name}`) !== name) return;
          start(async () => { const r = await deleteProject(id); if (r && !r.ok) setErr(r.error ?? "Failed"); });
        }}><Trash2 /> Delete project</Button>
      </CardBody>
    </Card>
  );
}
