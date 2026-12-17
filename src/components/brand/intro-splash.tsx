"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const KEY = "dos-intro-seen";
const GLYPHS = "01<>/\\{}[]#$%&*+=?ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const WORD = "DECHIPHER";
const R = 46, CX = 50, CY = 56;
const V = Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i - Math.PI / 2; return [CX + R * Math.cos(a), CY + R * Math.sin(a)] as const; });

/** Inline, pre-paint: decide whether the intro should play this session. */
export const introBootScript = `try{if(!sessionStorage.getItem("${KEY}")&&!matchMedia("(prefers-reduced-motion: reduce)").matches){document.documentElement.dataset.intro="playing"}}catch(e){}`;

/**
 * Opening "decrypt" sequence shown before the login screen:
 * the hexagon is traced like a circuit, the brackets lock in, the core powers up,
 * and the wordmark decrypts. Plays once per browser session; click or any key skips.
 */
export function IntroSplash() {
  const [phase, setPhase] = useState<"off" | "on" | "exit">("off");
  const [word, setWord] = useState(WORD.replace(/./g, " "));
  const [glitch, setGlitch] = useState(false);
  const timers = useRef<number[]>([]);
  const raf = useRef(0);

  const finish = useCallback(() => {
    timers.current.forEach(clearTimeout); cancelAnimationFrame(raf.current);
    try { sessionStorage.setItem(KEY, "1"); } catch {}
    setPhase((p) => (p === "on" ? "exit" : p));
    timers.current.push(window.setTimeout(() => { delete document.documentElement.dataset.intro; setPhase("off"); }, 600));
  }, []);

  useEffect(() => {
    if (document.documentElement.dataset.intro !== "playing") return;
    setPhase("on");
    const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
    at(1250, () => {
      const start = performance.now();
      const run = (now: number) => {
        const p = Math.min(1, (now - start) / 950);
        const reveal = Math.floor(p * WORD.length);
        setWord(WORD.split("").map((c, i) => (i < reveal ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)])).join(""));
        if (p < 1) raf.current = requestAnimationFrame(run);
      };
      raf.current = requestAnimationFrame(run);
    });
    at(2350, () => setGlitch(true));
    at(2700, () => setGlitch(false));
    at(3050, finish);
    const skip = () => finish();
    const pending = timers.current;
    window.addEventListener("keydown", skip, { once: true });
    return () => { window.removeEventListener("keydown", skip); pending.forEach(clearTimeout); cancelAnimationFrame(raf.current); };
  }, [finish]);

  if (phase === "off") return null;
  const d = (s: number) => ({ animationDelay: `${s}s` });

  return (
    <div onClick={finish} role="presentation" aria-hidden
      className={`fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-[radial-gradient(80%_70%_at_50%_45%,#11205a_0%,#08102f_60%,#040920_100%)] ${phase === "exit" ? "intro-exit" : ""}`}>
      <div className="dos-grid absolute inset-0 opacity-80" />
      <div className="intro-scan pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-transparent via-brand-orange/15 to-transparent" style={d(1.9)} />

      <svg viewBox="-30 -24 160 160" className={`relative h-[min(34vh,260px)] w-auto ${glitch ? "intro-glitch" : ""}`}>
        <defs>
          <radialGradient id="intro-glow"><stop offset="0" stopColor="#E07A1F" stopOpacity=".55" /><stop offset="1" stopColor="#E07A1F" stopOpacity="0" /></radialGradient>
        </defs>
        {/* circuit traces out from each vertex */}
        {V.map(([x, y], i) => {
          const dx = (x - CX) / R, dy = (y - CY) / R;
          const ex = x + dx * 24, ey = y + dy * 24;
          const kx = ex + (i % 2 ? 10 : -10), ky = ey;
          return (
            <g key={i}>
              <path d={`M${x} ${y} L${ex} ${ey} L${kx} ${ky}`} pathLength={1} fill="none" stroke="#5468ab" strokeWidth=".9" className="intro-draw" style={d(0.55 + i * 0.06)} />
              <circle cx={kx} cy={ky} r="1.6" fill={i % 3 === 0 ? "#E07A1F" : i % 3 === 1 ? "#D0161C" : "#8396c9"} className="intro-pop" style={d(1.05 + i * 0.06)} />
            </g>
          );
        })}
        <circle cx={CX} cy={CY} r="64" fill="url(#intro-glow)" className="intro-fill" style={d(1.0)} />
        {/* hexagon traced, then filled */}
        <path d="M50 10 89.8 33v46L50 102 10.2 79V33Z" fill="#12225D" className="intro-fill" style={d(0.85)} />
        <path d="M50 10 89.8 33v46L50 102 10.2 79V33Z" pathLength={1} fill="none" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" className="intro-draw" style={d(0.05)} />
        {V.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.4" fill="#fff" className="intro-pop" style={d(0.2 + i * 0.12)} />)}
        {/* brackets lock in */}
        <path d="M37.5 36 25 56l12.5 20" stroke="#E07A1F" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" fill="none" className="intro-slide-l" style={d(1.05)} />
        <path d="M62.5 36 75 56 62.5 76" stroke="#D0161C" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" fill="none" className="intro-slide-r" style={d(1.05)} />
        {/* core powers on */}
        <path d="M50 46v20" stroke="#fff" strokeWidth="2.2" pathLength={1} className="intro-draw" style={d(1.35)} />
        <circle cx="50" cy="41" r="3.1" fill="#E07A1F" className="intro-drop" style={d(1.45)} />
        <circle cx="50" cy="56" r="6.4" fill="#fff" className="intro-pop" style={d(1.55)} />
        <circle cx="50" cy="71" r="3.1" fill="#D0161C" className="intro-drop" style={d(1.6)} />
      </svg>

      <div className={`relative mt-6 font-display text-[clamp(28px,6vw,46px)] font-extrabold tracking-[0.18em] text-white ${glitch ? "intro-glitch" : ""}`}>
        {word.split("").map((c, i) => <span key={i} className={c === WORD[i] ? "" : "text-brand-orange/80"}>{c}</span>)}
      </div>
      <div className="intro-fill relative mt-2 text-[11px] font-semibold uppercase tracking-[0.32em] text-brand-orange" style={d(1.9)}>Tech solutions for everyday life</div>

      <div className="relative mt-10 w-[min(280px,70vw)]">
        <div className="flex justify-between font-mono text-[10px] uppercase tracking-[0.18em] text-navy-300"><span>Establishing secure session</span><span className="dos-caret">_</span></div>
        <div className="mt-2 h-px overflow-hidden bg-white/10"><div className="intro-progress h-full bg-brand-orange" /></div>
      </div>
      <span className="absolute bottom-6 right-6 font-mono text-[10.5px] uppercase tracking-[0.18em] text-navy-300/70">Click to skip</span>
    </div>
  );
}
