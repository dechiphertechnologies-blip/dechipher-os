"use client";
import { useRef, useState } from "react";
import { Camera, CheckCircle2, ImagePlus, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const MAX_SIDE = 1024;

/** Shrinks a photo on-device to a JPEG of at most 1024px, so uploads stay small on mobile data. */
async function compress(file: File): Promise<File> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.86));
  return blob ? new File([blob], "kyc-photo.jpg", { type: "image/jpeg" }) : file;
}

/** KYC photo input: camera or file, on-device compression, preview, and guidance. Submits as `photo`. */
export function PhotoCapture({ required, error, compact }: { required?: boolean; error?: string; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [warn, setWarn] = useState<string | null>(null);

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setBusy(true); setWarn(null);
    const small = await compress(f);
    const dt = new DataTransfer(); dt.items.add(small);
    if (input.current) input.current.files = dt.files;
    setPreview(URL.createObjectURL(small));
    const bmp = await createImageBitmap(small).catch(() => null);
    if (bmp && Math.min(bmp.width, bmp.height) < 400) setWarn("This photo is small and may be rejected. Use a clearer one if you can.");
    setBusy(false);
  };

  return (
    <div className={cn("grid gap-5", !compact && "sm:grid-cols-[200px_1fr]")}>
      <button type="button" onClick={() => input.current?.click()}
        className={cn("group relative flex aspect-[4/5] w-full max-w-[200px] items-center justify-center overflow-hidden rounded-xl border-2 border-dashed bg-surface transition",
          error ? "border-brand-red" : preview ? "border-transparent" : "border-line-strong hover:border-navy-400")}>
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Your photo" className="size-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-2 px-4 text-center text-[12.5px] text-muted">
            {busy ? <Loader2 className="size-6 animate-spin" /> : <Camera className="size-7 text-navy-400" />}
            Take or upload a photo
          </span>
        )}
        {preview && <span className="absolute inset-x-0 bottom-0 bg-navy-950/70 py-1.5 text-center text-[11.5px] font-medium text-white opacity-0 transition group-hover:opacity-100">Change photo</span>}
      </button>
      <div className="text-[12.5px] leading-5 text-ink-2">
        <div className="mb-2 font-semibold text-ink">For a photo HR will approve:</div>
        <ul className="space-y-1.5">
          {["Face the camera, head and shoulders in frame", "Plain, light background (a wall works)", "Good, even light; no strong shadows", "No sunglasses, caps or filters", "Only you in the photo"].map((t) => (
            <li key={t} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" />{t}</li>
          ))}
        </ul>
        <input ref={input} type="file" name="photo" accept="image/jpeg,image/png,image/webp" capture="user" required={required} onChange={onPick} className="sr-only" aria-label="KYC photo" />
        <button type="button" onClick={() => input.current?.click()} className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-line-strong px-3 py-1.5 text-[12.5px] font-medium text-ink-2 hover:bg-surface">
          <ImagePlus className="size-4" /> {preview ? "Choose a different photo" : "Choose photo"}
        </button>
        {warn && <p className="mt-2 text-[12px] text-warning">{warn}</p>}
        {error && <p className="mt-2 text-[12px] text-brand-red">{error}</p>}
      </div>
    </div>
  );
}
