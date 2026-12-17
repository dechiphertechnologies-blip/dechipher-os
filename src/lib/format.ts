/** Nigerian English: renders Naira as ₦ and groups thousands correctly. */
export const LOCALE = "en-NG";

import { format, formatDistanceToNowStrict, parseISO } from "date-fns";
import { TZDate } from "@date-fns/tz";

/** Dechipher runs on Lagos time. Servers run in UTC (Cloudflare Workers can't change that), so clock times are
 *  always worked out in Lagos time, on the server and in the browser alike. */
export const TIME_ZONE = "Africa/Lagos";

/** Now, as a date whose hours, day, month and year are Lagos time. */
export const lagosNow = () => TZDate.tz(TIME_ZONE);

/** Today's date in Lagos, as yyyy-MM-dd. */
export const lagosToday = () => format(lagosNow(), "yyyy-MM-dd");

export function money(n: number | string | null | undefined, currency = "NGN", compact = false) {
  const v = Number(n ?? 0);
  return new Intl.NumberFormat(LOCALE, {
    style: "currency", currency, maximumFractionDigits: compact ? 1 : 0, notation: compact ? "compact" : "standard",
  }).format(v);
}
export function num(n: number | null | undefined) {
  return new Intl.NumberFormat(LOCALE).format(Number(n ?? 0));
}
export function date(d: string | Date | null | undefined, fmt = "d MMM yyyy") {
  if (!d) return "—";
  // a plain date ("2026-12-11") is the same day everywhere; a moment in time is shown in Lagos time
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) return format(parseISO(d), fmt);
  return format(new TZDate(typeof d === "string" ? parseISO(d) : d, TIME_ZONE), fmt);
}
export function ago(d: string | null | undefined) {
  if (!d) return "";
  return formatDistanceToNowStrict(parseISO(d), { addSuffix: true });
}
export function isOverdue(due: string | null | undefined, done = false) {
  if (!due || done) return false;
  return due.slice(0, 10) < lagosToday();
}
export function fullName(p: { first_name: string; last_name: string } | null | undefined) {
  return p ? `${p.first_name} ${p.last_name}` : "Unassigned";
}
export function initials(p: { first_name: string; last_name: string } | null | undefined) {
  return p ? `${p.first_name[0] ?? ""}${p.last_name[0] ?? ""}`.toUpperCase() : "—";
}
export const label = (s: string | null | undefined) =>
  (s ?? "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
