"use client";
/* eslint-disable @next/next/no-img-element */
import { useActionState, useEffect, useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { ImagePlus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { saveCompany, saveUnit, setCompanyLogo, type LogoKind } from "@/lib/actions/companies";
import { BRAND_FONTS, type CompanyBrand } from "@/lib/companies";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { CompanyLogo } from "./company-logo";

type Company = CompanyBrand & { annual_leave_days: number; is_active: boolean };

function ColorField({ name, label, value }: { name: string; label: string; value: string }) {
  const [v, setV] = useState(value);
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <input type="color" value={v} onChange={(e) => setV(e.target.value)} className="h-9 w-12 cursor-pointer rounded-md border border-line bg-white p-1" aria-label={label} />
        <Input name={name} value={v} onChange={(e) => setV(e.target.value)} pattern="#[0-9a-fA-F]{6}" className="w-28 font-mono uppercase" />
      </div>
    </Field>
  );
}

/** The company's details. Without `company` it creates a new venture and opens it. */
export function CompanyForm({ company, onDone }: { company?: Company; onDone?: () => void }) {
  const router = useRouter();
  const [state, action] = useActionState(saveCompany, null);
  useEffect(() => {
    if (!state?.ok) return;
    if (!company && state.id) router.push(`/hr/companies/${state.id}`);
    else router.refresh();
    onDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  const fe = state?.ok ? {} : state?.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={company?.id ?? ""} />
      <Field label="Name" required error={fe.name} hint="As staff know it, e.g. NaijaMove"><Input name="name" defaultValue={company?.name} required maxLength={80} /></Field>
      <Field label="Code" required error={fe.short_code} hint="On staff numbers and ID cards, e.g. NJM-E0001. Fixed once staff are added.">
        <Input name="short_code" defaultValue={company?.short_code} required maxLength={5} className="font-mono uppercase" placeholder="NJM" />
      </Field>
      <Field label="Registered name" error={fe.legal_name} hint="Printed on the back of ID cards. Optional."><Input name="legal_name" defaultValue={company?.legal_name ?? ""} maxLength={120} placeholder="NaijaMove Limited" /></Field>
      <Field label="Tagline" error={fe.tagline}><Input name="tagline" defaultValue={company?.tagline ?? ""} maxLength={80} /></Field>
      <Field label="Address" error={fe.address} className="sm:col-span-2" hint="Where a found ID card should be returned"><Input name="address" defaultValue={company?.address ?? ""} maxLength={160} /></Field>
      <Field label="Phone" error={fe.phone}><Input name="phone" defaultValue={company?.phone ?? ""} maxLength={40} /></Field>
      <Field label="Email" error={fe.email}><Input name="email" type="email" defaultValue={company?.email ?? ""} maxLength={120} /></Field>
      <ColorField name="brand_color" label="Main colour" value={company?.brand_color ?? "#0F5132"} />
      <ColorField name="accent_color" label="Accent colour" value={company?.accent_color ?? "#F2A900"} />
      {(["heading_font", "body_font"] as const).map((k) => (
        <Field key={k} label={k === "heading_font" ? "Heading font" : "Text font"} error={fe[k]} hint="Used in the staff portal, ID cards and letterheads">
          <Select name={k} defaultValue={company?.[k] ?? ""}>
            <option value="">Dechipher default</option>
            {BRAND_FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
          </Select>
        </Field>
      ))}
      <Field label="Annual leave (days)" error={fe.annual_leave_days}><Input name="annual_leave_days" type="number" min={0} max={60} defaultValue={company?.annual_leave_days ?? 5} className="w-28" /></Field>
      <label className="flex items-center gap-2 self-end pb-2 text-[13px]">
        <input type="checkbox" name="is_active" defaultChecked={company?.is_active ?? true} className="size-4 accent-navy-800" /> Active
      </label>
      <div className="sm:col-span-2"><FormMessage state={state} /></div>
      <div className="sm:col-span-2 flex justify-end gap-2">
        {onDone && <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>}
        <SubmitButton>{company ? "Save changes" : "Add company"}</SubmitButton>
      </div>
    </form>
  );
}

/** Opens with ?new=1 on the companies list. */
export function NewCompanyDialog() {
  const router = useRouter(); const pathname = usePathname(); const sp = useSearchParams();
  const close = () => router.replace(pathname, { scroll: false });
  return (
    <Dialog open={sp.get("new") === "1"} onOpenChange={(o) => !o && close()}>
      <DialogContent wide title="Add a venture company" description="Its staff get their own branded portal and ID cards. Dechipher HR manages them.">
        <CompanyForm onDone={close} />
      </DialogContent>
    </Dialog>
  );
}

const TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg" };

const SLOTS: { kind: LogoKind; label: string; hint: string }[] = [
  { kind: "dark", label: "Logo on brand colour", hint: "Light or white lettering. Staff portal header and ID cards." },
  { kind: "wide", label: "Logo for white paper", hint: "Dark lettering. Letterheads and reports." },
  { kind: "mark", label: "Square mark", hint: "The symbol alone. Small tiles and lists." },
];

/** The three logo slots a company can fill. */
export function CompanyLogos({ company, only }: { company: Company; only?: LogoKind[] }) {
  return <div className="space-y-5">{SLOTS.filter((s) => !only || only.includes(s.kind)).map((s) => <CompanyLogoUpload key={s.kind} company={company} {...s} />)}</div>;
}

function CompanyLogoUpload({ company, kind, label, hint }: { company: Company; kind: LogoKind; label: string; hint: string }) {
  const current = kind === "mark" ? company.logo_url : kind === "wide" ? company.logo_wide_url : company.logo_dark_url;
  const inputId = `company-logo-${kind}`;
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setMsg(null);
    if (!TYPES.includes(file.type)) return setMsg({ ok: false, text: "Use a PNG, JPG, WebP or SVG image." });
    if (file.size > 2 * 1048576) return setMsg({ ok: false, text: "The logo can be up to 2 MB." });
    setBusy(true);
    const path = `${company.id}/${crypto.randomUUID()}.${EXT[file.type]}`;
    const { error } = await createClient().storage.from("company-logos").upload(path, file, { contentType: file.type, upsert: false, cacheControl: "31536000" });
    if (error) { setBusy(false); return setMsg({ ok: false, text: /row-level|policy|403/i.test(error.message) ? "You can't change this company's logo." : `Upload failed: ${error.message}` }); }
    const r = await setCompanyLogo(company.id, path, kind);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Could not save the logo" });
    setMsg({ ok: true, text: "Logo saved." }); router.refresh();
  }
  async function remove() {
    if (!confirm(`Remove this logo from ${company.name}?`)) return;
    setBusy(true);
    const r = await setCompanyLogo(company.id, null, kind);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Could not remove the logo" });
    setMsg(null); router.refresh();
  }
  return (
    <div className="space-y-2">
      <div className="text-[12.5px] font-semibold text-ink">{label}</div>
      <div className={`flex h-20 items-center justify-center rounded-lg border border-line p-3 ${kind === "dark" ? "" : "bg-white"}`} style={kind === "dark" ? { background: company.brand_color } : undefined}>
        {kind === "mark" ? <CompanyLogo company={company} size="lg" />
          : current ? <img src={current} alt="" className="max-h-full max-w-full object-contain" />
          : <span className={`text-[12px] ${kind === "dark" ? "text-white/60" : "text-muted"}`}>Not uploaded</span>}
      </div>
      <div className="space-y-1.5">
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm" disabled={busy}>
            <label htmlFor={inputId} className="cursor-pointer"><ImagePlus /> {current ? "Replace" : "Upload"}</label>
          </Button>
          <input id={inputId} type="file" accept={TYPES.join(",")} className="sr-only" onChange={pick} disabled={busy} />
          {current && <Button variant="ghost" size="sm" onClick={remove} disabled={busy}><Trash2 /> Remove</Button>}
        </div>
        <p className="text-[11.5px] text-muted">{hint} PNG, JPG, WebP or SVG, up to 2 MB.</p>
        {msg && <p className={msg.ok ? "text-[12px] text-success" : "text-[12px] text-brand-red"}>{busy ? "Saving…" : msg.text}</p>}
      </div>
    </div>
  );
}

type Unit = { id: string; name: string; description: string | null; project_id: string | null; head_id: string | null; is_active: boolean };

/** Opens with ?unit=new or ?unit=<id>. */
export function UnitDialog({ companyId, units, projects, people }: { companyId: string; units: Unit[]; projects: { id: string; name: string }[]; people: { id: string; first_name: string; last_name: string; job_title: string }[] }) {
  const router = useRouter(); const pathname = usePathname(); const sp = useSearchParams();
  const key = sp.get("unit");
  const u = units.find((x) => x.id === key);
  const [state, action] = useActionState(saveUnit, null);
  const close = () => router.replace(pathname, { scroll: false });
  useEffect(() => {
    if (state?.ok) { close(); router.refresh(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <Dialog open={!!key && (key === "new" || !!u)} onOpenChange={(o) => !o && close()}>
      <DialogContent title={u ? `Edit ${u.name}` : "New unit"} description="A unit is a team or business line inside the company, like Musafir Express.">
        <form key={key ?? "none"} action={action} className="grid gap-4">
          <input type="hidden" name="id" value={u?.id ?? ""} />
          <input type="hidden" name="company_id" value={companyId} />
          <Field label="Name" required error={state?.fieldErrors?.name}><Input name="name" defaultValue={u?.name} required maxLength={100} /></Field>
          <Field label="Description"><Textarea name="description" rows={2} defaultValue={u?.description ?? ""} maxLength={500} /></Field>
          <Field label="Dechipher project" hint="The project this unit runs under, as Dechipher sees it">
            <Select name="project_id" defaultValue={u?.project_id ?? ""}>
              <option value="">Not linked</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label="Unit head">
            <Select name="head_id" defaultValue={u?.head_id ?? ""}>
              <option value="">Not assigned</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name} · {p.job_title}</option>)}
            </Select>
          </Field>
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="is_active" defaultChecked={u?.is_active ?? true} className="size-4 accent-navy-800" /> Active</label>
          <FormMessage state={state?.ok ? null : state} />
          <DialogFooter><Button type="button" variant="outline" onClick={close}>Cancel</Button><SubmitButton>{u ? "Save" : "Add unit"}</SubmitButton></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
