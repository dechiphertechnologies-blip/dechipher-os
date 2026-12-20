"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { saveSignatory, setSignatorySignature } from "@/lib/actions/contracts";
import { SIGNATORY_SLOTS, type SignatorySlot } from "@/lib/contracts";
import { Field, Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export type SignatoryRow = { slot: SignatorySlot; employee_id: string; title: string; signature_url: string | null };
type Person = { id: string; name: string; company: string };

/** The two people who sign this company's contracts and contract staff ID cards, with their signatures. */
export function Signatories({ companyId, rows, people }: { companyId: string; rows: SignatoryRow[]; people: Person[] }) {
  return (
    <div className="grid gap-5">
      {(Object.keys(SIGNATORY_SLOTS) as SignatorySlot[]).map((slot) => (
        <SignatorySlotForm key={slot} companyId={companyId} slot={slot} row={rows.find((r) => r.slot === slot) ?? null} people={people} />
      ))}
      <p className="text-[12px] text-muted">Each contract and contract staff ID card copies these signatures when it is issued, so changing a signatory later doesn&apos;t alter documents already issued.</p>
    </div>
  );
}

function SignatorySlotForm({ companyId, slot, row, people }: { companyId: string; slot: SignatorySlot; row: SignatoryRow | null; people: Person[] }) {
  const router = useRouter();
  const [person, setPerson] = useState(row?.employee_id ?? "");
  const [title, setTitle] = useState(row?.title ?? SIGNATORY_SLOTS[slot].defaultTitle);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const dirty = person !== (row?.employee_id ?? "") || title !== (row?.title ?? SIGNATORY_SLOTS[slot].defaultTitle);

  async function save() {
    setBusy(true); setMsg(null);
    const r = await saveSignatory(companyId, slot, person, title);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, t: r.error ?? "Could not save" });
    setMsg({ ok: true, t: "Saved." }); router.refresh();
  }
  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return setMsg({ ok: false, t: "Use a PNG, JPG or WebP image." });
    if (file.size > 1048576) return setMsg({ ok: false, t: "The signature image can be up to 1 MB." });
    setBusy(true); setMsg(null);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `signatories/${companyId}/${slot}-${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient().storage.from("signatures").upload(path, file, { contentType: file.type, upsert: false });
    if (error) { setBusy(false); return setMsg({ ok: false, t: `Upload failed: ${error.message}` }); }
    const r = await setSignatorySignature(companyId, slot, path);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, t: r.error ?? "Could not save the signature" });
    setMsg({ ok: true, t: "Signature saved." }); router.refresh();
  }

  return (
    <div className="grid gap-3 rounded-lg border border-line p-4">
      <div className="text-[13px] font-semibold text-ink">{SIGNATORY_SLOTS[slot].label}</div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Person">
          <Select value={person} onChange={(e) => setPerson(e.target.value)}>
            <option value="">Choose a member of staff…</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.company})</option>)}
          </Select>
        </Field>
        <Field label="Title on documents"><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></Field>
      </div>
      {dirty && <Button size="sm" className="self-start" disabled={busy || !person} onClick={save}><Check /> Save signatory</Button>}
      {row && !dirty && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-14 w-44 items-center justify-center rounded-md border border-dashed border-line bg-white">
            {row.signature_url ? <img src={row.signature_url} alt="Signature" className="max-h-12 max-w-40 object-contain" /> : <span className="text-[11.5px] text-muted">No signature yet</span>}
          </div>
          <Button asChild size="sm" variant="outline" disabled={busy}>
            <label className="cursor-pointer"><Upload /> {row.signature_url ? "Replace signature" : "Upload signature"}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={upload} disabled={busy} /></label>
          </Button>
          <span className="text-[11.5px] text-muted">A clear signature on a white or transparent background (PNG is best).</span>
        </div>
      )}
      {msg && <p className={`text-[12.5px] ${msg.ok ? "text-emerald-700" : "text-brand-red"}`}>{msg.t}</p>}
    </div>
  );
}
