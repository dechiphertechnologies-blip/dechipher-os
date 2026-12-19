// End-to-end journeys against a running app with freshly seeded DEMO data.
// Usage: npm run build && npm start, then: node tests/e2e.cjs
const { chromium } = require("playwright");
const SHOTS = (process.env.SHOTS_DIR ?? require("os").tmpdir()) + "/";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let fails = 0;
const ok = (name, cond, extra = "") => { console.log(`${cond ? "✓" : "✗"} ${name} ${extra}`); if (!cond) fails++; };

async function login(browser, email) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("  [pageerror]", e.message));
  await page.goto(BASE + "/login");
  await page.fill("#email", email);
  await page.fill("#password", "Dechipher#2026");
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 }), page.click("button[type=submit]")]);
  return { ctx, page };
}

(async () => {
  const browser = await chromium.launch();
  // Login page
  { const c = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage();
    await p.goto(BASE + "/login"); await p.screenshot({ path: SHOTS + "01-login.png" });
    await p.fill("#email", "daniel.mensah@dechipher.demo"); await p.fill("#password", "wrong-password"); await p.click("button[type=submit]");
    await p.waitForSelector("form [role=alert]"); ok("wrong password shows error", (await p.textContent("form [role=alert]")).includes("Incorrect"));
    await c.close(); }

  // ---- CEO
  const { ctx: ceoCtx, page } = await login(browser, "daniel.mensah@dechipher.demo");
  await page.locator("main h1").waitFor(); ok("CEO lands on the welcome page", (await page.textContent("main h1")).includes("Welcome, Daniel"));
  await page.screenshot({ path: SHOTS + "01-welcome.png", fullPage: true });
  await page.goto(BASE + "/executive"); await page.locator("main h1").waitFor();
  ok("CEO opens executive dashboard", (await page.textContent("main h1")).includes("Executive dashboard"));
  await page.waitForSelector(".recharts-bar-rectangle");
  await page.screenshot({ path: SHOTS + "02-dashboard.png", fullPage: true });
  ok("Finance nav visible to CEO", await page.locator("aside a[href='/finance']").count() > 0);

  // approve a pending budget
  await page.getByRole("button", { name: "Approve" }).first().waitFor();
  const before = await page.getByRole("button", { name: "Approve" }).count();
  const approveBtn = page.getByRole("button", { name: "Approve" }).first();
  ok("pending approvals listed", before > 0, `(${before})`);
  await approveBtn.click(); await page.getByText("Approved", { exact: true }).first().waitFor();
  await page.reload(); await page.getByText("Decisions waiting on leadership").waitFor(); await page.waitForSelector(".recharts-bar-rectangle");
  const remaining = await page.getByRole("button", { name: "Approve" }).count();
  ok("approval persisted after reload", remaining === before - 1, `(remaining ${remaining})`);

  // create project
  await page.goto(BASE + "/projects/new");
  await page.fill("#name", "E2E Customer Portal");
  await page.fill("#description", "Self-service portal built during the end-to-end test.");
  await page.selectOption("#department_id", { label: "Software Development" });
  await page.selectOption("#status", "active");
  await page.fill("#start_date", "2026-11-20"); await page.fill("#due_date", "2027-02-28");
  await page.fill("#budget", "18000000"); await page.fill("#contract_value", "30000000");
  await page.locator("label", { hasText: "Kofi Owusu" }).click();
  await Promise.all([page.waitForURL(/\/projects\/[0-9a-f-]{36}/), page.getByRole("button", { name: "Create project" }).click()]);
  const projectUrl = page.url().split("?")[0];
  ok("project created and opened", (await page.textContent("h1")).includes("E2E Customer Portal"));

  // add milestone
  await page.goto(projectUrl + "?view=milestones"); await page.getByText("Add milestone").first().waitFor();
  await page.fill("input[name=title]", "Discovery complete"); await page.fill("input[name=due_date]", "2026-12-15");
  await page.getByRole("button", { name: "Add milestone" }).click(); await page.getByText("Milestone added.").waitFor();
  ok("milestone saved", await page.getByText("Discovery complete").count() > 0);

  // create task via dialog, assign to Kofi
  await page.goto(projectUrl + "?view=board&new=1"); await page.locator("#t-title").waitFor();
  await page.fill("#t-title", "Design login flow");
  await page.selectOption("#t-assignee", { label: "Kofi Owusu" });
  await page.fill("#t-due", "2026-12-05");
  await page.getByRole("button", { name: "Create task" }).click();
  await page.locator("article", { hasText: "Design login flow" }).waitFor();
  ok("task appears on board", true);

  // drag task to In progress
  const card = page.locator("article", { hasText: "Design login flow" });
  const col = page.locator("section[aria-label='In progress']");
  await card.dragTo(col); await page.waitForTimeout(1500); await page.reload();
  ok("drag & drop status persisted", await page.locator("section[aria-label='In progress'] article", { hasText: "Design login flow" }).count() === 1);
  await page.screenshot({ path: SHOTS + "03-board.png" });

  // open task detail, add subtask
  await page.locator("article", { hasText: "Design login flow" }).click();
  await page.getByPlaceholder("Add a subtask and press Enter").fill("Wireframes");
  await page.keyboard.press("Enter"); await page.getByText("Wireframes").waitFor();
  ok("subtask added", true);
  await page.screenshot({ path: SHOTS + "04-task-detail.png" });
  await page.keyboard.press("Escape");

  await page.goto(projectUrl + "?view=timeline"); await page.screenshot({ path: SHOTS + "05-timeline.png" });
  await page.goto(BASE + "/projects"); await page.screenshot({ path: SHOTS + "06-projects.png" });

  // global search
  await page.keyboard.press("Control+k"); await page.getByPlaceholder("Search DECHIPHER OS…").fill("fleet");
  await page.getByText("Fleet Tracking Platform").first().waitFor();
  ok("global search finds project", true);
  await page.screenshot({ path: SHOTS + "07-search.png" });
  await page.keyboard.press("Escape");

  await page.goto(BASE + "/admin/roles"); await page.screenshot({ path: SHOTS + "08-roles.png" });
  await page.goto(BASE + "/admin/audit"); await page.getByText("recorded events").waitFor(); ok("audit log shows project creation", await page.getByText("E2E Customer Portal").count() > 0);
  await page.goto(BASE + "/hr/employees"); await page.screenshot({ path: SHOTS + "09-directory.png" });

  // ---- Developer
  const dev = await login(browser, "kofi.owusu@dechipher.demo");
  await dev.page.locator("main h1").waitFor(); ok("developer lands on the welcome page", (await dev.page.textContent("main h1")).includes("Welcome, Kofi"));
  ok("no Executive dashboard for developer", await dev.page.locator("aside a[href='/executive']").count() === 0);
  ok("no Finance in developer nav", await dev.page.locator("aside a[href='/finance']").count() === 0);
  ok("no Administration in developer nav", await dev.page.locator("aside a[href='/admin']").count() === 0);
  await dev.page.locator("button[aria-label^='Notifications']").click();
  ok("developer received task notification", await dev.page.getByText("New task assigned: Design login flow").count() > 0);
  await dev.page.screenshot({ path: SHOTS + "10-dev-notifications.png" });
  await dev.page.keyboard.press("Escape");
  const r = await dev.page.goto(BASE + "/admin/roles"); ok("developer gets 404 on admin", r.status() === 404);
  const r2 = await dev.page.goto(BASE + "/finance"); ok("developer gets 404 on finance", r2.status() === 404);
  await dev.page.goto(projectUrl); await dev.page.getByText("Progress").first().waitFor(); ok("developer sees no budget on project", await dev.page.getByText("Budget").count() === 0);

  // realtime: CEO assigns another task, dev bell updates without reload
  await dev.page.goto(BASE + "/workspace"); await dev.page.waitForTimeout(1500);
  await page.goto(projectUrl + "?view=board&new=1"); await page.locator("#t-title").waitFor();
  await page.fill("#t-title", "Realtime check task"); await page.selectOption("#t-assignee", { label: "Kofi Owusu" });
  await page.getByRole("button", { name: "Create task" }).click(); await page.locator("article", { hasText: "Realtime check task" }).waitFor();
  await dev.page.waitForTimeout(2500);
  await dev.page.locator("button[aria-label^='Notifications']").click();
  ok("realtime notification arrived without reload", await dev.page.getByText("New task assigned: Realtime check task").count() > 0);

  // ---- HR creates employee with login
  const hr = await login(browser, "amara.nwosu@dechipher.demo");
  await hr.page.goto(BASE + "/hr/employees/new");
  await hr.page.fill("input[name=first_name]", "Efua"); await hr.page.fill("input[name=last_name]", "Mensah");
  await hr.page.fill("input[name=email]", "efua.mensah@dechipher.demo"); await hr.page.fill("input[name=job_title]", "Junior Developer");
  await hr.page.selectOption("select[name=department_id]", { label: "Software Development" });
  await hr.page.fill("input[name=password]", "Welcome#2026x");
  await Promise.all([hr.page.waitForURL(/created=1/), hr.page.getByRole("button", { name: "Add employee" }).click()]);
  await hr.page.getByText("Employee added.").waitFor(); ok("HR created employee", (await hr.page.textContent("h1")).includes("Efua Mensah"));
  ok("HR cannot pick Super Administrator", await hr.page.goto(BASE + "/hr/employees/new").then(() => hr.page.locator("select[name=role_id]").waitFor()).then(() => hr.page.locator("select[name=role_id] option", { hasText: "Super Administrator" }).count()) === 0);
  const c2 = await browser.newContext(); const p2 = await c2.newPage();
  await p2.goto(BASE + "/login"); await p2.fill("#email", "efua.mensah@dechipher.demo"); await p2.fill("#password", "Welcome#2026x");
  await Promise.all([p2.waitForURL((u) => !u.pathname.startsWith("/login")), p2.click("button[type=submit]")]);
  ok("new employee can sign in", true);

  // sign out
  await dev.page.keyboard.press("Escape"); await dev.page.locator("button[aria-label='Account menu']").click(); await dev.page.getByText("Sign out").click();
  await dev.page.waitForURL(/login/); ok("sign out works", true);

  // mobile
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const mp = await m.newPage(); await mp.goto(BASE + "/login"); await mp.fill("#email", "daniel.mensah@dechipher.demo"); await mp.fill("#password", "Dechipher#2026");
  await Promise.all([mp.waitForURL(BASE + "/"), mp.click("button[type=submit]")]);
  await mp.screenshot({ path: SHOTS + "11-mobile.png" });
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  ok("no horizontal overflow on mobile dashboard", !overflow);

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : "\nAll end-to-end checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
