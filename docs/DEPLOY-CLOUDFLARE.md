# Deploying DECHIPHER OS to Cloudflare Workers

The app runs on Cloudflare Workers (free plan) through OpenNext.
Live address: https://dechipher-os.dechipher.workers.dev

## Deploy

Needs `CLOUDFLARE_API_TOKEN` in the environment (an "Edit Cloudflare Workers" token).

```bash
npm ci
npx opennextjs-cloudflare build
npx wrangler deploy --dry-run   # prints the gzip size; the free plan allows 3 MiB
npx opennextjs-cloudflare deploy
```

- Build settings come from `.env.production` (public values only). A local `.env.local`
  overrides it, so move that aside before a production build.
- `wrangler.jsonc` holds the worker name, `APP_TIMEZONE` and `NEXT_PUBLIC_SITE_URL`.
- Workers run in UTC; dates are computed in Africa/Lagos via `lagosNow()`/`lagosToday()`
  in `src/lib/format.ts`.

## Secrets (set once, kept across deploys)

Set in Cloudflare → Workers & Pages → dechipher-os → Settings → Variables and Secrets,
or with `npx wrangler secret put NAME`:

| Name | What it is |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → service_role key |
| `ANTHROPIC_API_KEY` | Work Tool (Claude) |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Email alerts from the company Gmail |

Also add the live address in Supabase → Authentication → URL Configuration
(Site URL and Redirect URLs).
