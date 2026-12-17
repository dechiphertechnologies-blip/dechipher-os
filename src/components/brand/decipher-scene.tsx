"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------
   The "decipher" scene: industries on the outer ring send signals
   inward through the Dechipher hexagon to a core that resolves them.
   Pure SVG + CSS; motion stops for prefers-reduced-motion.
------------------------------------------------------------------- */

const C = 300;
const hex = (r: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return [C + r * Math.cos(a), C + r * Math.sin(a)] as const;
  });
const pts = (r: number) => hex(r).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

const SECTORS = ["Transport", "Logistics", "Commerce", "Media", "Education", "Health"];
const FLOW = ["#E07A1F", "#ffffff", "#D0161C", "#E07A1F", "#ffffff", "#D0161C"];

export function DecipherScene({ className, labels = true }: { className?: string; labels?: boolean }) {
  const outer = hex(258);
  const inner = hex(74);
  return (
    <svg viewBox={labels ? "-100 -40 800 680" : "0 0 600 600"} className={cn("select-none overflow-visible", className)} aria-hidden>
      <defs>
        <radialGradient id="dos-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#E07A1F" stopOpacity=".55" />
          <stop offset="55%" stopColor="#E07A1F" stopOpacity=".08" />
          <stop offset="100%" stopColor="#E07A1F" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="dos-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity=".28" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity=".04" />
        </linearGradient>
      </defs>

      {/* rings */}
      <polygon points={pts(258)} fill="none" stroke="#fff" strokeOpacity=".07" strokeDasharray="2 7" />
      <g className="dos-spin"><polygon points={pts(196)} fill="none" stroke="url(#dos-ring)" strokeWidth="1.2" />
        {hex(196).map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.6" fill="#fff" fillOpacity=".35" />)}
      </g>
      <g className="dos-spin-rev"><polygon points={pts(136)} fill="none" stroke="#fff" strokeOpacity=".14" strokeDasharray="14 10" /></g>

      {/* spokes + signals flowing inward */}
      {outer.map(([x, y], i) => {
        const [ix, iy] = inner[i];
        const d = `M${x.toFixed(1)} ${y.toFixed(1)} L${ix.toFixed(1)} ${iy.toFixed(1)}`;
        return (
          <g key={i}>
            <path d={d} stroke="#fff" strokeOpacity=".09" strokeWidth="1" />
            <path d={d} pathLength={260} stroke={FLOW[i]} strokeWidth="2.4" strokeLinecap="round" strokeDasharray="34 226"
              className="dos-flow" style={{ animationDelay: `${i * 0.6}s` }} />
          </g>
        );
      })}

      {/* sector nodes */}
      {outer.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="9" fill="none" stroke={FLOW[i] === "#ffffff" ? "#8396c9" : FLOW[i]} strokeOpacity=".6" className="dos-ping" style={{ animationDelay: `${i * 0.6}s` }} />
          <circle cx={x} cy={y} r="4.5" fill="#0d1947" stroke="#fff" strokeOpacity=".55" strokeWidth="1.4" />
          {labels && (
            <text x={x} y={y + (y < C ? -18 : y > C ? 28 : 5)} dx={x < C - 10 ? -14 : x > C + 10 ? 14 : 0}
              textAnchor={x < C - 10 ? "end" : x > C + 10 ? "start" : "middle"}
              className="fill-white/55 font-sans" style={{ fontSize: 13, letterSpacing: ".08em" }}>
              {SECTORS[i].toUpperCase()}
            </text>
          )}
        </g>
      ))}

      {/* core */}
      <circle cx={C} cy={C} r="120" fill="url(#dos-core)" className="dos-glow" />
      <polygon points={pts(62)} fill="#fff" />
      <g transform={`translate(${C - 31} ${C - 34.5}) scale(.62)`}>
        <path d="M50 2 96 28.5v55L50 110 4 83.5v-55Z" fill="#12225D" />
        <path d="M36.5 31 22 56l14.5 25" stroke="#E07A1F" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M63.5 31 78 56 63.5 81" stroke="#D0161C" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M50 46v20" stroke="#fff" strokeWidth="2.6" />
        <circle cx="50" cy="40.5" r="3.6" fill="#E07A1F" />
        <circle cx="50" cy="56" r="7.2" fill="#fff" />
        <circle cx="50" cy="72" r="3.6" fill="#D0161C" />
      </g>
    </svg>
  );
}

/* ------------------------------------------------------------------
   Decoding headline: cycles sector names with a cipher-style reveal
------------------------------------------------------------------- */
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ<>/{}#*+=";

export function DecodingWord({ words, interval = 3200, className }: { words: string[]; interval?: number; className?: string }) {
  const [text, setText] = useState(words[0]);
  const idx = useRef(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const t = setInterval(() => { idx.current = (idx.current + 1) % words.length; setText(words[idx.current]); }, interval);
      return () => clearInterval(t);
    }
    let frame = 0; let raf = 0;
    const tick = setInterval(() => {
      idx.current = (idx.current + 1) % words.length;
      const target = words[idx.current];
      const start = performance.now();
      const run = (now: number) => {
        const p = Math.min(1, (now - start) / 700);
        const reveal = Math.floor(p * target.length);
        setText(target.split("").map((ch, i) => (i < reveal || ch === " " ? ch : GLYPHS[(i * 7 + frame++) % GLYPHS.length])).join(""));
        if (p < 1) raf = requestAnimationFrame(run);
      };
      raf = requestAnimationFrame(run);
    }, interval);
    return () => { clearInterval(tick); cancelAnimationFrame(raf); };
  }, [words, interval]);
  return (
    <span className={cn("inline-block whitespace-nowrap", className)} aria-live="polite">
      {text}<span className="dos-caret ml-0.5 inline-block h-[0.9em] w-[3px] translate-y-[0.08em] bg-brand-orange align-baseline" aria-hidden />
    </span>
  );
}

/* ------------------------------------------------------------------
   The Dechipher method, auto-advancing
------------------------------------------------------------------- */
const METHOD = [
  { k: "01", t: "Study the sector", d: "We go close to an industry before we build anything." },
  { k: "02", t: "Find the friction", d: "Listen to the people in it and locate where it breaks." },
  { k: "03", t: "Build the solution", d: "Technology and media, designed around real behaviour." },
  { k: "04", t: "Run it as a venture", d: "A dedicated team executes; Dechipher keeps the thinking." },
];

export function MethodSteps({ step = 3200 }: { step?: number }) {
  const [active, setActive] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setActive((a) => (a + 1) % METHOD.length), step);
    return () => clearInterval(t);
  }, [step]);
  return (
    <ol className="grid grid-cols-4 gap-3">
      {METHOD.map((m, i) => (
        <li key={m.k} className="min-w-0 cursor-default" onMouseEnter={() => setActive(i)}>
          <div className="mb-2.5 h-[2px] overflow-hidden rounded bg-white/10">
            {i === active && <div key={`${active}`} className="dos-bar h-full bg-brand-orange" style={{ ["--dos-step" as string]: `${step}ms` }} />}
            {i < active && <div className="h-full bg-white/35" />}
          </div>
          <div className={cn("font-mono text-[10.5px] tracking-wider transition-colors", i === active ? "text-brand-orange" : "text-navy-300/70")}>{m.k}</div>
          <div className={cn("mt-0.5 text-[12.5px] font-semibold leading-tight transition-colors", i === active ? "text-white" : "text-navy-200/70")}>{m.t}</div>
          <p className={cn("mt-1 text-[11.5px] leading-[1.45] transition-opacity duration-500", i === active ? "text-navy-200 opacity-100" : "text-navy-300 opacity-0")}>{m.d}</p>
        </li>
      ))}
    </ol>
  );
}
