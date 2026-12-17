/**
 * Runs once when the server starts. Hosting platforms (Netlify, Vercel, AWS)
 * run in UTC; pin server-side date formatting to the company's timezone so
 * meeting times, "today" and due dates match Lagos time.
 */
export function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    process.env.TZ = process.env.APP_TIMEZONE || "Africa/Lagos";
  }
}
