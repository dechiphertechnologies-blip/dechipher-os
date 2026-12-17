"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eraser, PenLine, Check } from "lucide-react";
import { saveMySignature } from "@/lib/actions/idcards";
import { Button } from "@/components/ui/button";

/** Draw-to-sign pad (finger, stylus or mouse). Saves a transparent PNG used on every card HR issues. */
export function SignaturePad({ current }: { current: string | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [editing, setEditing] = useState(!current);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  useEffect(() => {
    const c = canvas.current; if (!c || !editing) return;
    const r = c.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
    c.width = r.width * dpr; c.height = r.height * dpr;
    const ctx = c.getContext("2d")!; ctx.scale(dpr, dpr);
    ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = 2.4; ctx.strokeStyle = "#0d1947";
  }, [editing]);

  const pos = (e: React.PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const down = (e: React.PointerEvent) => { canvas.current!.setPointerCapture(e.pointerId); drawing.current = true; const [x, y] = pos(e); const ctx = canvas.current!.getContext("2d")!; ctx.beginPath(); ctx.moveTo(x, y); };
  const move = (e: React.PointerEvent) => { if (!drawing.current) return; const [x, y] = pos(e); const ctx = canvas.current!.getContext("2d")!; ctx.lineTo(x, y); ctx.stroke(); setDirty(true); };
  const up = () => { drawing.current = false; };
  const clear = () => { const c = canvas.current!; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setDirty(false); };
  const save = () => start(async () => {
    const r = await saveMySignature(canvas.current!.toDataURL("image/png"));
    if (!r.ok) setErr(r.error ?? "Failed"); else { setErr(null); setEditing(false); setDirty(false); router.refresh(); }
  });

  if (!editing && current) return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex h-24 w-72 items-center justify-center rounded-lg border border-line bg-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={current} alt="Your signature" className="max-h-20 max-w-64 object-contain" />
      </div>
      <Button variant="outline" onClick={() => setEditing(true)}><PenLine /> Replace signature</Button>
    </div>
  );
  return (
    <div className="flex flex-col gap-3">
      <canvas ref={canvas} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up}
        className="h-36 w-full max-w-md touch-none rounded-lg border-2 border-dashed border-line-strong bg-white [background-image:linear-gradient(transparent_calc(100%-36px),#cfd4e0_calc(100%-36px),#cfd4e0_calc(100%-35px),transparent_calc(100%-35px))]"
        aria-label="Signature pad: sign with your finger, stylus or mouse" />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={clear} disabled={!dirty}><Eraser /> Clear</Button>
        <Button onClick={save} disabled={!dirty || pending}><Check /> Save signature</Button>
        {current && <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
      </div>
      {err && <p className="text-[12px] text-brand-red">{err}</p>}
    </div>
  );
}
