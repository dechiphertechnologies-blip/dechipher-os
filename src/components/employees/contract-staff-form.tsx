"use client";
import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createContractStaff } from "@/lib/actions/contracts";
import { CEO_ONLY, CONTRACT_KINDS, DEFAULT_DUTIES, PAY_BASIS, draftContractLetter, type ContractKind, type PayBasis } from "@/lib/contracts";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { PhotoCapture } from "./photo-capture";
import { PHONE_PATTERN, NIN_PATTERN } from "@/lib/phone";


/** HR adds a driver, student representative or student ambassador and issues their signed contract. */
export function ContractStaffForm({ company, units, signatories, defaultKind }: {
  company: { id: string; name: string }; units: { id: string; name: string }[];
  signatories: { ceo: string | null; partner: string | null }; defaultKind?: ContractKind;
}) {
  const router = useRouter();
  const [state, action] = useActionState(createContractStaff, null);
  const fe = state?.fieldErrors ?? {};
  const [kind, setKind] = useState<ContractKind>(defaultKind ?? "driver");
  const [first, setFirst] = useState(""), [last, setLast] = useState("");
  const [unit, setUnit] = useState(""), [starts, setStarts] = useState(new Date().toISOString().slice(0, 10)), [ends, setEnds] = useState("");
  const [basis, setBasis] = useState<PayBasis>("per_trip"), [amount, setAmount] = useState("");
  const [duties, setDuties] = useState(DEFAULT_DUTIES[defaultKind ?? "driver"]), [institution, setInstitution] = useState(""), [plate, setPlate] = useState("");
  const [position, setPosition] = useState("");
  const ceoOnly = CEO_ONLY.includes(kind);
  const missingSigner = !signatories.ceo ? "the CEO" : !ceoOnly && !signatories.partner ? "the Head of Student Relations & Partnership" : null;
  const [edited, setEdited] = useState<string | null>(null);

  useEffect(() => { if (state?.ok && state.id) router.push(`/hr/contract-staff/${state.id}?issued=1`); }, [state, router]);
  const pickKind = (k: ContractKind) => {
    setKind(k); setDuties(DEFAULT_DUTIES[k]); setEdited(null);
    setBasis(k === "driver" ? "per_trip" : k === "student_representative" ? "stipend" : k === "non_executive" ? "monthly" : "commission");
  };
  const auto = useMemo(() => draftContractLetter({
    company: company.name, name: `${first} ${last}`.trim() || "[name]", kind, startsOn: starts, endsOn: ends || null, payBasis: basis,
    payAmount: amount ? Number(amount.replace(/[,\s₦]/g, "")) || null : null, duties, unit: units.find((u) => u.id === unit)?.name ?? null,
    institution: kind.startsWith("student_") ? institution || null : null, vehiclePlate: kind === "driver" ? plate.toUpperCase() || null : null,
    positionTitle: kind === "non_executive" ? position || null : null,
  }), [company.name, first, last, kind, starts, ends, basis, amount, duties, unit, units, institution, plate, position]);
  const letter = edited ?? auto;


  return (
    <form action={action} encType="multipart/form-data" className="flex flex-col gap-5">
      <input type="hidden" name="company_id" value={company.id} />
      <input type="hidden" name="letter" value={letter} />
      <Card>
        <CardHeader title="Role" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-wrap gap-2 sm:col-span-2" role="radiogroup" aria-label="Role">
            {(Object.keys(CONTRACT_KINDS) as ContractKind[]).map((k) => (
              <label key={k} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-[13px] font-medium ${k === kind ? "border-navy-700 bg-navy-50 text-navy-900 ring-1 ring-navy-700" : "border-line text-ink-2 hover:bg-surface"}`}>
                <input type="radio" name="kind" value={k} checked={k === kind} onChange={() => pickKind(k)} className="accent-navy-800" />{CONTRACT_KINDS[k]}
              </label>
            ))}
          </div>
          {units.length > 0 && (
            <Field label="Unit"><Select name="department_id" value={unit} onChange={(e) => setUnit(e.target.value)}><option value="">—</option>{units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></Field>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Person" description="Email is optional. Add it if they should be able to sign in later." />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" required error={fe.first_name}><Input name="first_name" required value={first} onChange={(e) => setFirst(e.target.value)} /></Field>
          <Field label="Last name" required error={fe.last_name}><Input name="last_name" required value={last} onChange={(e) => setLast(e.target.value)} /></Field>
          <Field label="Phone number" required error={fe.phone}><Input name="phone" type="tel" inputMode="tel" required pattern={PHONE_PATTERN} placeholder="0803 123 4567" /></Field>
          <Field label="Email (optional)" error={fe.email}><Input name="email" type="email" /></Field>
          <Field label="Address" required error={fe.residential_address} className="sm:col-span-2"><Input name="residential_address" required minLength={8} /></Field>
          <Field label="NIN (optional)" error={fe.nin}><Input name="nin" inputMode="numeric" pattern={NIN_PATTERN} maxLength={15} placeholder="11 digits" /></Field>
          <div className="sm:col-span-2"><Field label="Photo" required error={fe.photo} hint="Used on their ID card. A clear, front-facing photo."><PhotoCapture required compact /></Field></div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={kind === "driver" ? "Licence and vehicle" : kind === "non_executive" ? "Position" : "School"} />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          {kind === "non_executive" ? (
            <Field label="Job title" required error={fe.position_title} className="sm:col-span-2" hint="Shown on their contract and ID card">
              <Input name="position_title" required maxLength={120} value={position} onChange={(e) => setPosition(e.target.value)} placeholder="e.g. Operations Associate, Community Lead" />
            </Field>
          ) : kind === "driver" ? <>
            <Field label="Driver's licence number" required error={fe.licence_no}><Input name="licence_no" required maxLength={40} /></Field>
            <Field label="Licence expires"><Input name="licence_expiry" type="date" /></Field>
            <Field label="Vehicle type"><Input name="vehicle_type" maxLength={60} placeholder="e.g. Toyota Sienna, Keke, Motorcycle" /></Field>
            <Field label="Plate number" required error={fe.vehicle_plate}><Input name="vehicle_plate" required maxLength={20} value={plate} onChange={(e) => setPlate(e.target.value)} className="uppercase" /></Field>
          </> : <>
            <Field label="School or institution" required error={fe.institution} className="sm:col-span-2"><Input name="institution" required value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="e.g. University of Ibadan" /></Field>
            <Field label="Faculty / department"><Input name="faculty" maxLength={160} /></Field>
            <Field label="Level"><Input name="level" maxLength={30} placeholder="e.g. 300L" /></Field>
            <Field label="Matric number"><Input name="matric_no" maxLength={40} /></Field>
          </>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Terms" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts" required error={fe.starts_on}><Input name="starts_on" type="date" required value={starts} onChange={(e) => setStarts(e.target.value)} /></Field>
          <Field label="Ends (optional)" error={fe.ends_on} hint="Leave blank for an open-ended engagement"><Input name="ends_on" type="date" min={starts} value={ends} onChange={(e) => setEnds(e.target.value)} /></Field>
          <Field label="Pay basis"><Select name="pay_basis" value={basis} onChange={(e) => setBasis(e.target.value as PayBasis)}>{(Object.keys(PAY_BASIS) as PayBasis[]).map((b) => <option key={b} value={b}>{PAY_BASIS[b]}</option>)}</Select></Field>
          {basis !== "unpaid" && <Field label="Amount (₦)" error={fe.pay_amount} hint="Leave blank if agreed separately"><Input name="pay_amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>}
          <Field label="Duties" className="sm:col-span-2"><Textarea name="duties" rows={3} value={duties} onChange={(e) => setDuties(e.target.value)} /></Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Contract letter" description={`${missingSigner ? "Not ready to sign" : ceoOnly ? `Signed by ${signatories.ceo} (CEO) alone` : `Signed by ${signatories.ceo} and ${signatories.partner}`}. Drafted from the details above; you can edit it.`} />
        <CardBody className="grid gap-2">
          <Textarea rows={14} className="font-mono text-[12px]" value={letter} onChange={(e) => setEdited(e.target.value)} aria-label="Contract letter" />
          {edited !== null && <button type="button" className="justify-self-start text-[12px] text-navy-700 underline" onClick={() => setEdited(null)}>Redraft from the details</button>}
          {fe.letter && <p className="text-[12px] text-brand-red">{fe.letter}</p>}
        </CardBody>
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex-1">{missingSigner
          ? <p className="text-[12.5px] text-brand-red">Set {missingSigner} as a signatory and upload their signature first, under Human Resources → Companies → {company.name} → Signatories.</p>
          : <FormMessage state={state?.ok ? null : state} />}</div>
        <SubmitButton size="lg" pendingText="Adding…" disabled={!!missingSigner}>Add and issue contract</SubmitButton>
      </div>
    </form>
  );
}
