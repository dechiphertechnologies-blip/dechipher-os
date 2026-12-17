import "server-only";
import { siteOrigin } from "@/lib/idcards";

/** Fetches a file shipped with the app under public/ (logos, fonts). On Cloudflare Workers it is read straight from the
 *  deployment's static assets, since a Worker can't reliably fetch its own address; elsewhere from the site itself. */
export async function fetchStaticFile(path: string): Promise<Response> {
  const cf = (globalThis as Record<symbol, { env?: { ASSETS?: { fetch: (u: string) => Promise<Response> } } } | undefined>)[Symbol.for("__cloudflare-context__")];
  if (cf?.env?.ASSETS) return cf.env.ASSETS.fetch(`https://assets.local${path}`);
  return fetch(`${await siteOrigin()}${path}`, { cache: "no-store" });
}
