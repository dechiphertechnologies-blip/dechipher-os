import { z } from "zod";

/* Nigerian phone numbers and NINs, accepted however people type them:
   0803 123 4567, 0803-123-4567, +234 803 123 4567, 234 803…, +234 (0) 803…, 0 803…  */

/** Loose browser-side check (exact rule is on the server): digits, spaces, + - ( ) . only. */
export const PHONE_PATTERN = "[+0-9 \\(\\)\\-.]{10,24}";
/** NIN typed with or without spaces. */
export const NIN_PATTERN = "[0-9 \\-]{11,15}";

/** Returns the number as 0XXXXXXXXXX, or null if it isn't a Nigerian mobile number. */
export function normalizeNgPhone(raw: string): string | null {
  let v = raw.replace(/[\s\-().]/g, "");
  v = v.replace(/^\+?2340?/, "0").replace(/^00?234/, "0");
  return /^0[789][01]\d{8}$/.test(v) ? v : null;
}

export const ngPhone = (msg = "Enter a valid Nigerian phone number, e.g. 0803 123 4567") =>
  z.string().trim().refine((v) => normalizeNgPhone(v) !== null, msg).transform((v) => normalizeNgPhone(v)!);

export const ninDigits = (msg = "Your NIN has 11 digits") =>
  z.string().trim().transform((v) => v.replace(/[\s-]/g, "")).refine((v) => /^\d{11}$/.test(v), msg);
