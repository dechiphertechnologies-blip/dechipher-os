import { LogoMark } from "@/components/brand/logo";
import type { BriefDocument } from "@/lib/claude/brief";
import { money } from "@/lib/format";

const H = ({ n, children }: { n: number; children: React.ReactNode }) => (
  <h2 className="mb-3 mt-9 flex items-baseline gap-3 font-display text-[19px] font-bold text-navy-900 break-after-avoid">
    <span className="font-mono text-[12px] font-semibold text-brand-orange">{String(n).padStart(2, "0")}</span>{children}
  </h2>
);
const List = ({ items }: { items: string[] }) => <ul className="ml-4 list-disc space-y-1 text-[13.5px] leading-6 text-ink-2 marker:text-brand-orange">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;

/** The branded document Claude's draft renders into (also prints cleanly to PDF). */
export function BriefDocumentView({ doc, kind, engagement, preparedOn }: { doc: BriefDocument; kind: string; engagement: string; preparedOn: string }) {
  const weeks = Math.max(doc.timeline_weeks, ...doc.deliverables.map((d) => d.week_end), 1);
  const total = doc.deliverables.reduce((a, d) => a + d.cost_ngn, 0);
  let n = 0;
  return (
    <article className="mx-auto max-w-[860px] overflow-hidden rounded-xl border border-line bg-white shadow-card print:max-w-none print:rounded-none print:border-0 print:shadow-none">
      <header className="relative overflow-hidden bg-navy-900 px-8 pb-9 pt-8 text-white sm:px-12">
        <div className="dos-grid absolute inset-0 opacity-70" />
        <div className="relative flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5"><span className="rounded-md bg-white p-1"><LogoMark className="h-8" /></span>
            <div className="leading-none"><div className="font-display text-[15px] font-extrabold tracking-[0.04em]">DECHIPHER</div><div className="mt-1 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-brand-orange">Tech solutions for everyday life</div></div></div>
          <div className="text-right text-[11px] uppercase tracking-[0.16em] text-navy-200">{kind}<div className="mt-0.5 normal-case tracking-normal text-navy-300">{preparedOn}</div></div>
        </div>
        <h1 className="relative mt-10 font-display text-[30px] font-bold leading-[1.15] sm:text-[36px]">{doc.title}</h1>
        <p className="relative mt-3 max-w-2xl text-[15px] leading-7 text-navy-100">{doc.subtitle}</p>
      </header>

      <div className="px-8 pb-12 pt-2 sm:px-12">
        <table className="mt-8 w-full border-collapse text-[13px]">
          <tbody>
            {[["Client", `${doc.client.name} · ${doc.client.sector}`], ["Engagement", engagement], ["Investment", `${money(doc.investment.total_ngn)}${doc.investment.is_indicative ? " (indicative estimate)" : ""}`],
              ["Timeline", `${doc.timeline_weeks} weeks`], ["Payment terms", doc.investment.payment_terms], ["Delivered by", "Dechipher Technologies, Roberta Junction, Ososami, Ibadan"]].map(([k, v]) => (
              <tr key={k} className="border-b border-line"><td className="w-44 py-2.5 pr-4 align-top text-muted">{k}</td><td className="py-2.5 font-medium text-ink">{v}</td></tr>
            ))}
          </tbody>
        </table>

        <H n={++n}>Executive summary</H>
        <p className="text-[14px] leading-7 text-ink-2">{doc.executive_summary}</p>

        <H n={++n}>About {doc.client.name}</H>
        <p className="text-[13.5px] leading-6 text-ink-2">{doc.client.about}</p>

        <H n={++n}>The problem and the opportunity</H>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-line bg-surface p-4"><div className="text-[11px] font-semibold uppercase tracking-wide text-brand-red">The friction</div><p className="mt-1.5 text-[13.5px] leading-6 text-ink-2">{doc.problem}</p></div>
          <div className="rounded-lg border border-line bg-surface p-4"><div className="text-[11px] font-semibold uppercase tracking-wide text-success">The opportunity</div><p className="mt-1.5 text-[13.5px] leading-6 text-ink-2">{doc.opportunity}</p></div>
        </div>
        <div className="mt-4 border-l-[3px] border-brand-orange bg-brand-orange-50/60 px-4 py-3 text-[13.5px] leading-6 text-ink-2"><span className="font-semibold text-navy-900">Why Dechipher. </span>{doc.why_dechipher}</div>

        <H n={++n}>Objectives</H>
        <List items={doc.objectives} />

        <H n={++n}>Our approach</H>
        <ol className="space-y-3">{doc.approach.map((a, i) => (
          <li key={i} className="flex gap-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-navy-800 text-[11px] font-bold text-white">{i + 1}</span>
            <div><div className="text-[13.5px] font-semibold text-navy-900">{a.phase}</div><p className="text-[13px] leading-6 text-ink-2">{a.description}</p></div></li>
        ))}</ol>

        <H n={++n}>Deliverables and investment</H>
        <table className="w-full border-collapse text-[13px] tnum">
          <thead><tr className="border-b-2 border-navy-800 text-left text-[11px] uppercase tracking-wide text-muted"><th className="py-2 pr-3">Deliverable</th><th className="py-2 pr-3">Weeks</th><th className="py-2 text-right">Allocation</th></tr></thead>
          <tbody>{doc.deliverables.map((d, i) => (
            <tr key={i} className="border-b border-line align-top"><td className="py-2.5 pr-3"><div className="font-medium text-ink">{d.name}</div><div className="text-[12.5px] text-muted">{d.description}</div></td>
              <td className="whitespace-nowrap py-2.5 pr-3 text-ink-2">{d.week_start === d.week_end ? d.week_start : `${d.week_start}–${d.week_end}`}</td><td className="whitespace-nowrap py-2.5 text-right font-medium">{money(d.cost_ngn)}</td></tr>
          ))}</tbody>
          <tfoot><tr><td className="pt-3 font-display text-[14px] font-bold text-navy-900">Total</td><td /><td className="pt-3 text-right font-display text-[15px] font-bold text-navy-900">{money(total)}</td></tr></tfoot>
        </table>
        <p className="mt-3 text-[12.5px] text-muted">{doc.investment.payment_terms}. Payments appear in your Dechipher client portal as available balance; each allocation is drawn only when its deliverable is completed, and any unused balance is refundable if the engagement ends early.</p>
        {doc.investment.exclusions.length > 0 && <><div className="mt-4 text-[12.5px] font-semibold text-ink">Outside this scope (quoted separately)</div><List items={doc.investment.exclusions} /></>}

        <H n={++n}>Timeline</H>
        <div className="space-y-1.5">
          <div className="ml-[38%] flex justify-between text-[10.5px] text-muted"><span>Week 1</span><span>Week {weeks}</span></div>
          {doc.deliverables.map((d, i) => (
            <div key={i} className="flex items-center gap-3 text-[12px]"><span className="w-[38%] truncate text-ink-2">{d.name}</span>
              <div className="relative h-3 flex-1 rounded bg-navy-50"><span className="absolute inset-y-0 rounded bg-navy-700" style={{ left: `${((d.week_start - 1) / weeks) * 100}%`, width: `${Math.max(((d.week_end - d.week_start + 1) / weeks) * 100, 3)}%` }} /></div></div>
          ))}
        </div>

        <H n={++n}>Team and responsibilities</H>
        <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2">{doc.team.map((t, i) => <div key={i} className="border-b border-line py-2 text-[13px]"><span className="font-semibold text-navy-900">{t.role}</span><span className="block text-ink-2">{t.responsibility}</span></div>)}</div>
        <div className="mt-5 text-[13px] font-semibold text-ink">What we need from {doc.client.name}</div>
        <List items={doc.client_responsibilities} />

        <H n={++n}>How we will measure success</H>
        <List items={doc.success_measures} />

        <H n={++n}>Risks and how we manage them</H>
        <table className="w-full border-collapse text-[13px]"><tbody>{doc.risks.map((r, i) => (
          <tr key={i} className="border-b border-line align-top"><td className="w-1/2 py-2.5 pr-4 text-ink">{r.risk}</td><td className="py-2.5 text-ink-2">{r.mitigation}</td></tr>
        ))}</tbody></table>

        <H n={++n}>Assumptions and open questions</H>
        <div className="grid gap-6 sm:grid-cols-2">
          <div><div className="mb-1.5 text-[12px] font-semibold uppercase tracking-wide text-muted">Assumptions</div><List items={doc.assumptions} /></div>
          <div><div className="mb-1.5 text-[12px] font-semibold uppercase tracking-wide text-muted">To confirm</div>
            <ul className="space-y-1.5">{doc.open_questions.map((q, i) => <li key={i} className="flex gap-2 text-[13px] text-ink-2"><span className="mt-1 size-3.5 shrink-0 rounded border border-line-strong" />{q}</li>)}</ul></div>
        </div>

        <H n={++n}>Next steps</H>
        <ol className="ml-4 list-decimal space-y-1 text-[13.5px] leading-6 text-ink-2 marker:font-semibold marker:text-navy-700">{doc.next_steps.map((x, i) => <li key={i}>{x}</li>)}</ol>

        <footer className="mt-12 flex items-center justify-center gap-3 rounded-lg bg-surface px-4 py-4 text-[12px] text-muted">
          Prepared for {doc.client.name} by <LogoMark className="h-6" /><span className="font-display font-extrabold tracking-[0.04em] text-navy-900">DECHIPHER</span>
        </footer>
      </div>
    </article>
  );
}
