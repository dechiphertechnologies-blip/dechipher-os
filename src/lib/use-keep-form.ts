"use client";
import { startTransition, useEffect, type FormEvent } from "react";
import type { ActionState } from "@/components/ui/form";

const MAX_FILE_MB = 5;
const SHRINKABLE = /^image\/(jpeg|png|webp)$/;

/** Phone camera photos are often 4–12 MB: shrink them on the phone (max 2000 px, JPEG) before sending. */
async function shrinkPhoto(file: File): Promise<File> {
  if (!SHRINKABLE.test(file.type) || file.size <= 1.5 * 1048576 || typeof createImageBitmap !== "function") return file;
  try {
    const img = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close?.();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[a-z0-9]+$/i, "") + ".jpg", { type: "image/jpeg" });
  } catch { return file; }
}

/** Marks a field with a message right where it is (works even with noValidate). */
function flag(el: HTMLInputElement | null, msg: string) {
  if (!el) return;
  el.setCustomValidity(msg);
  el.addEventListener("change", () => el.setCustomValidity(""), { once: true });
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.reportValidity();
}

/** A server action that never crashes the page: a failed send (lost signal, upload too big) becomes a message. */
export function safeAction<A extends unknown[]>(fn: (prev: ActionState, ...a: A) => Promise<ActionState>) {
  return async (prev: ActionState, ...a: A): Promise<ActionState> => {
    try { return await fn(prev, ...a); }
    catch {
      return { ok: false, error: "Couldn't send your details. Everything you typed is still here: check your internet connection and press Save again. If it keeps happening, upload smaller files (a photo or PDF under 5 MB)." };
    }
  };
}

/**
 * Submits a form to a server action without React clearing it afterwards. A plain `<form action>` resets every
 * field (and chosen file) once the action returns, so one mistake on a long form wiped everything the person typed.
 * Shrinks phone photos and stops files that are too big before sending. Also scrolls to the first field the server flagged.
 */
export function useKeepForm(action: (fd: FormData) => void, state: ActionState, form: React.RefObject<HTMLFormElement | null>) {
  useEffect(() => {
    const errs = state?.fieldErrors;
    if (!errs || !form.current) return;
    const first = Object.keys(errs).map((k) => form.current!.querySelector<HTMLElement>(`[name="${k}"]`)).find(Boolean);
    if (first) { first.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(() => first.focus({ preventScroll: true }), 300); }
  }, [state, form]);
  return async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    const fd = new FormData(el);
    for (const [name, v] of [...fd.entries()]) {
      if (!(v instanceof File) || v.size === 0) continue;
      const small = await shrinkPhoto(v);
      if (small.size > MAX_FILE_MB * 1048576) {
        flag(el.querySelector<HTMLInputElement>(`input[name="${name}"]`), `This file is ${(small.size / 1048576).toFixed(1)} MB. The limit is ${MAX_FILE_MB} MB: take a photo of the document instead, or upload a smaller PDF.`);
        return;
      }
      if (small !== v) fd.set(name, small);
    }
    startTransition(() => action(fd));
  };
}
