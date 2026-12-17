import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// DECHIPHER OS renders every page per request (it is all behind sign-in), so no shared page cache is needed.
export default defineCloudflareConfig({});
