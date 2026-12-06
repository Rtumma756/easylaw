// EasyLaw headless DOM smoke test — loads the shell in Chromium, exercises
// the shipped views (Today + tabs, Matters list + detail, Contacts, Manage,
// search, EN/FR, profile switch), fails on console errors or missing renders.
// Run: node tests/dom-smoke.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("/home/hatch/workspace/ad-maker/node_modules/playwright");
const ROOT = path.resolve(import.meta.dirname, "..");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };

const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": MIME[path.extname(p)] || "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;

let pass = 0, fail = 0;
const check = (name, cond, extra = "") => {
  if (cond) { pass++; console.log(`  PASS ${name}`); } else { fail++; console.log(`  FAIL ${name} ${extra}`); }
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto(base + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(500);

// Today renders with greeting, tabs, agenda and computed figures.
check("Today view renders", await page.locator("#view-today").count() === 1);
const h1 = await page.locator("#view-today h1").innerText();
check("greeting shows the current user", /Good (morning|afternoon|evening), A\. Tremblay/.test(h1), h1);
check("Today tabs present (Priorities / Your tasks / Notifications)",
  (await page.locator(".today-tabs button").allInnerTexts()).join("|") === "Priorities|Your tasks|Notifications");
check("Priorities tab lists the overdue task", (await page.locator("#today-tab-panel").innerText()).includes("Order title search"));
check("Today shows unbilled $3,600", (await page.locator("#view-today").innerText()).includes("$3,600"));
check("Today shows outstanding $7,000", (await page.locator("#view-today").innerText()).includes("$7,000"));
check("Today shows trust balance $7,000", (await page.locator("#view-today").innerText()).includes("$7,000"));
check("Today's agenda lists today's events", (await page.locator("#view-today").innerText()).includes("Case conference"));
check("demo banner on Today", (await page.locator(".demo-banner").innerText()).includes("Demo prototype"));
check("nav lists all seven modules in Clio order",
  (await page.locator(".module-nav a").allInnerTexts()).join("|") === "Today|Calendar|Inbox|Matters|Contacts|Documents|Manage");

// Your tasks tab: current user (Tremblay) has tasks.
await page.click('[data-today-tab="tasks"]');
await page.waitForTimeout(300);
check("Your tasks tab lists Tremblay's tasks", (await page.locator("#today-tab-panel").innerText()).includes("Call client re: support figures"));
// Notifications tab: honest empty state (audit is empty in the seed).
await page.click('[data-today-tab="notifications"]');
await page.waitForTimeout(300);
check("Notifications tab shows honest empty state", (await page.locator("#today-tab-panel").innerText()).includes("No notifications yet."));

// Matters list + detail.
await page.click('[data-nav="matters"]');
await page.waitForTimeout(400);
check("Matters list renders 4 matters", (await page.locator("#view-matters tbody tr").count()) === 4);
check("Matters list shows Singh v. Maple Developments", (await page.locator("#view-matters").innerText()).includes("Singh v. Maple Developments"));
await page.click('a[href="#/matter/m-0147"]');
await page.waitForTimeout(400);
const detail = await page.locator("#view-matter-detail").innerText();
check("Matter detail renders", await page.locator("#view-matter-detail").count() === 1);
check("Matter detail shows billed $6,600", detail.includes("$6,600"));
check("Matter detail shows budget remaining $13,400", detail.includes("$13,400"));
check("Matter detail shows trust balance $3,000", detail.includes("$3,000"));
check("Matter detail shows time entries + deadlines + invoices", detail.includes("Time entries") && detail.includes("Deadlines") && detail.includes("Invoices"));
check("Matter detail shows documents note (metadata only)", detail.includes("Document records only"));

// Contacts.
await page.click('[data-nav="contacts"]');
await page.waitForTimeout(400);
check("Contacts list renders 6 contacts", (await page.locator("#view-contacts .contact-card").count()) === 6);
check("contact card long email wraps instead of clipping", await page.evaluate(() => {
  const card = [...document.querySelectorAll(".contact-card")].find((c) => c.innerText.includes("Harpreet Singh"));
  if (!card) return false;
  const dd = [...card.querySelectorAll("dd")].find((d) => d.innerText.includes("harpreet.singh@example.ca"));
  return !!dd && dd.scrollWidth <= dd.clientWidth + 1;
}));
check("Contacts show linked matters", (await page.locator("#view-contacts").innerText()).includes("M-2026-0147"));

// Manage: Connected apps.
await page.click('[data-nav="manage"]');
await page.waitForTimeout(400);
check("Manage view renders", await page.locator("#view-manage").count() === 1);
check("Connected apps section present", await page.locator("#connected-apps").count() === 1);
check("DocketCA link href + target", await page.evaluate(() => {
  const a = [...document.querySelectorAll("#connected-apps a")].find((x) => x.href === "https://docketca.vercel.app/");
  return !!a && a.target === "_blank";
}));
check("Legal Help link href + target", await page.evaluate(() => {
  const a = [...document.querySelectorAll("#connected-apps a")].find((x) => x.href === "https://legal-help-app.vercel.app/");
  return !!a && a.target === "_blank";
}));

// Search: matters, contacts, deadlines.
await page.fill("#search-box", "Singh");
await page.waitForTimeout(500);
check("search 'Singh' finds the matter", (await page.locator("#view-search").innerText()).includes("Singh v. Maple Developments"));
await page.fill("#search-box", "mediation");
await page.waitForTimeout(500);
check("search 'mediation' finds the deadline", (await page.locator("#view-search").innerText()).includes("Mediation session"));
await page.fill("#search-box", "zzznomatch");
await page.waitForTimeout(500);
check("search with no match shows honest empty state", (await page.locator("#view-search").innerText()).includes("No matches"));

// EN/FR toggle + profile switcher.
await page.goto(base + "/#/today", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click("#lang-fr");
await page.waitForTimeout(400);
check("FR toggle translates nav", (await page.locator(".module-nav a").first().innerText()) === "Aujourd'hui");
check("FR toggle translates greeting", /Bon(jour| après-midi|soir), A\. Tremblay/.test(await page.locator("#view-today h1").innerText()));
await page.click("#lang-en");
await page.waitForTimeout(300);
await page.selectOption("#profile-select", "u-patel");
await page.waitForTimeout(400);
check("profile switch changes the greeting name", (await page.locator("#view-today h1").innerText()).includes("J. Patel"));

// ---- Time entry wizard, end to end, via both scaffold entry points ----
// Entry point 1: the + Create menu (New time entry, first item).
await page.goto(base + "/#/today", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
check("Today shows 0 h logged before any entry", (await page.locator("#view-today").innerText()).includes("0 h · $0"));
await page.click("#create-btn");
await page.waitForTimeout(300);
check("Create menu opens with New time entry first", (await page.locator(".create-dropdown button").first().innerText()) === "New time entry");
await page.click('[data-create="newTimeEntry"]');
await page.waitForTimeout(400);
check("wizard opens at step 1 (Matter)", await page.locator("#wiz-matter").count() === 1);
await page.selectOption("#wiz-matter", "m-0147");
await page.waitForTimeout(300);
check("wizard step 1 shows the matter rate $350/h", (await page.locator(".wizard-body").innerText()).includes("$350/h"));
check("wizard step 1 renders its background art + sample strip", await page.locator("#wiz-overlay .step-art").count() === 1 && await page.locator("#wiz-overlay .sample-strip").count() === 1);
check("wizard sample strip shows the computed sample (M-2026-0147, Research, 2 h, $600)", (await page.locator("#wiz-overlay .sample-strip").innerText()).includes("M-2026-0147") && (await page.locator("#wiz-overlay .sample-strip").innerText()).includes("$600"));
await page.click("#wiz-next");
await page.waitForTimeout(300);
check("wizard step 2 (Activity) renders", await page.locator("#wiz-category").count() === 1);
check("wizard step 2 renders a different background art than step 1", await page.locator("#wiz-overlay .step-art.art-b").count() === 1);
await page.selectOption("#wiz-category", "Research");
await page.fill("#wiz-item", "Smoke test research");
await page.click("#wiz-next");
await page.waitForTimeout(300);
check("wizard step 3 (Time) renders", await page.locator("#wiz-date").count() === 1);
await page.fill("#wiz-hours", "2");
await page.waitForTimeout(200);
check("live amount shows 2 h x $300 = $600", (await page.locator("#wiz-amount").innerText()).includes("$600"));
await page.click("#wiz-next");
await page.waitForTimeout(300);
const review = await page.locator(".wizard-body").innerText();
check("review shows duration, rate, amount and billing as Billable · Unbilled (never Invoiced at log time)", review.includes("2 h") && review.includes("$300/h") && review.includes("$600") && review.includes("Billable") && review.includes("Unbilled") && !review.includes("Invoiced"));
check("review step shows no sample strip (the fixed 2 h / $600 sample read as the entry's own values)",
  (await page.locator("#wiz-overlay .sample-strip").count()) === 0);
// Round 4: the UAT saw "3 (no label)" on this step bar at 1920x1000 — it
// does not reproduce in this browser (the label paints at every width and
// font tried), but the same bar DID cut the active "Review" label at 390px.
// Guard the actual invariant: every step label fully visible at Review.
const stepBarFit = await page.evaluate(() => {
  const ol = document.querySelector("#wiz-overlay .wizard-steps");
  if (!ol) return null;
  const or = ol.getBoundingClientRect();
  return [...ol.querySelectorAll("li")].map((li) => {
    const r = li.getBoundingClientRect();
    return { text: li.innerText.replace(/\n/g, " "), ok: r.left >= or.left - 0.5 && r.right <= or.right + 0.5 };
  });
});
check("time wizard Review: all four step labels fully visible (Matter, Activity, Time, Review)",
  !!stepBarFit && stepBarFit.length === 4 && stepBarFit.every((x) => x.ok), JSON.stringify(stepBarFit));
await page.click("#wiz-confirm");
await page.waitForTimeout(500);
check("entry saved flash shows", (await page.locator(".flash").innerText()).includes("Time entry saved"));
check("Today now shows 2 h logged today", (await page.locator("#view-today").innerText()).includes("2 h · $600"));
// The entry landed in the shared ledger as Unbilled: M-0147 billed stays
// 6,600, unbilled grows 1,000 -> 1,600 (nothing is "Invoiced" yet).
await page.click('a[href="#/matter/m-0147"]');
await page.waitForTimeout(400);
const detailStats = await page.evaluate(() => [...document.querySelectorAll("#view-matter-detail .stat")].map((s) => s.innerText));
const unbStat = detailStats.find((s) => s.startsWith("Unbilled"));
check("M-0147 billed stays $6,600 and unbilled is $1,600 after logging (not yet invoiced)",
  (await page.locator("#view-matter-detail").innerText()).includes("Billed $6,600") && !!unbStat && unbStat.includes("$1,600"),
  detailStats.join(" | "));

// Fix round 2: a freshly logged entry reads Unbilled (not "Billable") in
// Time & expenses — the displayed status is the billing state.
await page.goto(base + "/#/time", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
const freshRowStatus = await page.evaluate(() => {
  const tr = [...document.querySelectorAll("#view-time tbody tr")].find((r) => r.textContent.includes("Smoke test research"));
  return tr ? tr.cells[4].textContent.trim() : "ROW NOT FOUND";
});
check("freshly logged entry reads Unbilled in Time & expenses (not Billable)", freshRowStatus === "Unbilled", freshRowStatus);

// Entry point 2: the Today "Log time" action, Matter rate option.
await page.goto(base + "/#/today", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click('.view-head [data-action="open-time-wizard"]');
await page.waitForTimeout(400);
await page.selectOption("#wiz-matter", "m-0155");
await page.click("#wiz-next");
await page.waitForTimeout(300);
await page.selectOption("#wiz-category", "Drafting");
await page.fill("#wiz-item", "Smoke test drafting");
await page.check('input[name="wiz-rate"][value="matter"]');
await page.waitForTimeout(200);
await page.click("#wiz-next");
await page.waitForTimeout(300);
await page.fill("#wiz-hours", "1");
await page.waitForTimeout(200);
check("Matter rate live amount: 1 h x $300 = $300", (await page.locator("#wiz-amount").innerText()).includes("$300"));
await page.click("#wiz-next");
await page.waitForTimeout(300);
check("review shows Matter rate source", (await page.locator(".wizard-body").innerText()).includes("Matter"));
await page.click("#wiz-confirm");
await page.waitForTimeout(500);
check("Today now shows 3 h logged today", (await page.locator("#view-today").innerText()).includes("3 h · $900"));

// Fixed-fee path: time on M-0151 is Non-billable by arrangement, $0.
await page.click('.view-head [data-action="open-time-wizard"]');
await page.waitForTimeout(400);
await page.selectOption("#wiz-matter", "m-0151");
await page.waitForTimeout(300);
check("fixed-fee matter shows the $0 by-arrangement note", (await page.locator(".wizard-body").innerText()).includes("Non-billable by arrangement"));
await page.click("#wiz-next");
await page.waitForTimeout(300);
check("fixed-fee matter forces Non-billable", await page.locator('input[name="wiz-status"][value="Billable"]').isDisabled());
await page.fill("#wiz-item", "Smoke test fixed-fee time");
await page.click("#wiz-next");
await page.waitForTimeout(300);
await page.fill("#wiz-hours", "1");
await page.waitForTimeout(200);
check("fixed-fee live amount is $0", (await page.locator("#wiz-amount").innerText()).includes("$0"));
await page.click("#wiz-next");
await page.waitForTimeout(300);
await page.click("#wiz-confirm");
await page.waitForTimeout(500);
await page.click('a[href="#/matter/m-0151"]');
await page.waitForTimeout(400);
check("M-0151 billed stays $3,500 after fixed-fee time", (await page.locator("#view-matter-detail").innerText()).includes("$3,500"));

// ---- Fix round 6 (Dec 5, 2026, user-reported): wizard activity list
// disconnected from Manage categories ----
// A category added via Manage categories was saved but never appeared in
// Step 2 of the wizard (the dropdown read only the hardcoded CATEGORIES).
// End to end: add "Mediation" $275/h, use it in the wizard (with its
// rate), reload and confirm it persists, check the Step 2 sample follows
// the selected activity, and check delete: blocked while in use, allowed
// once unused. The entry goes on m-0155 (Rossi) — m-0147 (Singh) is kept
// clean for the later bill-generation checks ($1,850, then 0 lines).
await page.goto(base + "/#/time", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click('[data-flow="categories"]');
await page.waitForTimeout(300);
await page.fill('input[data-f="newCategory"]', "Mediation");
await page.fill('input[data-f="newCategoryRate"]', "275");
await page.click("#flow-confirm");
await page.waitForTimeout(400);
check("Manage categories saves the new category with its rate (flash Saved.)",
  (await page.locator(".flash").innerText()).includes("Saved."));
check("Time page categories line lists Mediation after adding",
  (await page.locator("#view-time").innerText()).includes("Mediation"));
// Validation: a duplicate name and a missing rate are both refused.
await page.click('[data-flow="categories"]');
await page.waitForTimeout(300);
await page.fill('input[data-f="newCategory"]', "Mediation");
await page.fill('input[data-f="newCategoryRate"]', "275");
await page.click("#flow-confirm");
await page.waitForTimeout(300);
check("adding a duplicate category name is refused in plain words",
  (await page.locator("#flow-overlay").innerText()).includes("already exists"));
await page.fill('input[data-f="newCategory"]', "No rate cat");
await page.fill('input[data-f="newCategoryRate"]', "");
await page.click("#flow-confirm");
await page.waitForTimeout(300);
check("adding a category without a rate is refused (Enter a rate above $0.)",
  (await page.locator("#flow-overlay").innerText()).includes("Enter a rate above $0."));
await page.click("#flow-cancel");
await page.waitForTimeout(300);
// The wizard's Step 2 dropdown is the same list: Mediation is there,
// selectable, with its $275/h activity rate.
await page.click('[data-action="open-time-wizard"]');
await page.waitForTimeout(400);
await page.selectOption("#wiz-matter", "m-0155");
await page.click("#wiz-next");
await page.waitForTimeout(300);
const wizCats = await page.locator("#wiz-category option").allInnerTexts();
check("wizard Step 2 dropdown includes the newly added category (Mediation)",
  wizCats.includes("Mediation"), wizCats.join("|"));
await page.selectOption("#wiz-category", "Mediation");
await page.waitForTimeout(300);
check("selecting Mediation shows its $275/h activity rate",
  (await page.locator(".wizard-body").innerText()).includes("Activity rate — $275/h"));
check("Step 2 sample strip follows Mediation (2 h × $275 = $550)",
  (await page.locator("#wiz-overlay .sample-strip").innerText()).includes("Mediation")
  && (await page.locator("#wiz-overlay .sample-strip").innerText()).includes("$550"));
await page.selectOption("#wiz-category", "Court prep");
await page.waitForTimeout(300);
check("Step 2 sample strip follows Court prep (2 h × $400 = $800)",
  (await page.locator("#wiz-overlay .sample-strip").innerText()).includes("Court prep")
  && (await page.locator("#wiz-overlay .sample-strip").innerText()).includes("$800"));
await page.selectOption("#wiz-category", "Mediation");
await page.waitForTimeout(300);
await page.fill("#wiz-item", "Smoke test mediation");
await page.click("#wiz-next");
await page.waitForTimeout(300);
await page.fill("#wiz-hours", "1");
await page.waitForTimeout(200);
check("Mediation live amount: 1 h x $275 = $275", (await page.locator("#wiz-amount").innerText()).includes("$275"));
await page.click("#wiz-next");
await page.waitForTimeout(300);
check("Review shows the Mediation entry at $275/h, $275",
  (await page.locator(".wizard-body").innerText()).includes("Mediation")
  && (await page.locator(".wizard-body").innerText()).includes("$275/h")
  && (await page.locator(".wizard-body").innerText()).includes("$275"));
await page.click("#wiz-confirm");
await page.waitForTimeout(500);
check("Mediation entry saved and listed in Time & expenses",
  (await page.locator("#view-time").innerText()).includes("Smoke test mediation")
  && (await page.locator("#view-time").innerText()).includes("Mediation"));
// The expense flow's category select is the same list.
await page.click('[data-flow="expense"]');
await page.waitForTimeout(300);
const expCats = await page.locator('select[data-f="category"] option').allInnerTexts();
check("Add expense category select also includes Mediation", expCats.includes("Mediation"), expCats.join("|"));
await page.click("#flow-cancel");
await page.waitForTimeout(300);
// Persistence across reload: the new category is still in the wizard.
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click('[data-action="open-time-wizard"]');
await page.waitForTimeout(400);
await page.selectOption("#wiz-matter", "m-0155");
await page.click("#wiz-next");
await page.waitForTimeout(300);
const wizCatsReload = await page.locator("#wiz-category option").allInnerTexts();
check("wizard Step 2 still lists Mediation after a full page reload",
  wizCatsReload.includes("Mediation"), wizCatsReload.join("|"));
await page.click("#wiz-cancel");
await page.waitForTimeout(300);
// Delete guard: Mediation now has a time entry, so delete is blocked with
// a plain-words reason and the category stays.
await page.click('[data-flow="categories"]');
await page.waitForTimeout(300);
check("Manage categories marks Mediation as in use",
  (await page.locator("#flow-overlay").innerText()).includes("Mediation — $275/h")
  && (await page.locator("#flow-overlay").innerText()).includes("(in use)"));
await page.click('[data-del-category="Mediation"]');
await page.waitForTimeout(400);
check("deleting a category used by time entries is blocked with the reason",
  (await page.locator(".flash").innerText()).includes("used by time entries"));
check("blocked delete leaves Mediation in the list",
  (await page.locator("#flow-overlay").innerText()).includes("Mediation — $275/h"));
await page.click("#flow-cancel");
await page.waitForTimeout(300);
// An unused category deletes cleanly from both places.
await page.click('[data-flow="categories"]');
await page.waitForTimeout(300);
await page.fill('input[data-f="newCategory"]', "Temp cat");
await page.fill('input[data-f="newCategoryRate"]', "100");
await page.click("#flow-confirm");
await page.waitForTimeout(400);
await page.click('[data-flow="categories"]');
await page.waitForTimeout(300);
await page.click('[data-del-category="Temp cat"]');
await page.waitForTimeout(400);
check("deleting an unused category removes it from the Manage list",
  !(await page.locator("#flow-overlay").innerText()).includes("Temp cat"));
await page.click("#flow-cancel");
await page.waitForTimeout(300);
check("deleted category is gone from the Time page line too",
  !(await page.locator("#view-time").innerText()).includes("Temp cat"));

// ---- Phase 2 modules ----
await page.goto(base + "/#/calendar", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
check("Calendar month view renders", await page.locator("#view-calendar .cal-table").count() === 1);
check("Calendar shows the case conference", (await page.locator("#view-calendar").innerText()).includes("Case conference"));
check("Calendar links out to DocketCA", await page.evaluate(() => [...document.querySelectorAll("#view-calendar a")].some((a) => a.href === "https://docketca.vercel.app/" && a.target === "_blank")));
await page.click('[data-cal-view="list"]');
await page.waitForTimeout(300);
check("Calendar List view renders items", (await page.locator("#view-calendar").innerText()).includes("Mediation session"));

await page.goto(base + "/#/inbox", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
check("Inbox renders with six tabs", (await page.locator("#view-inbox .today-tabs button").count()) === 6);
await page.click('[data-inbox-tab="portals"]');
await page.waitForTimeout(300);
check("Client portals shows Clio's empty state", (await page.locator("#view-inbox").innerText()).includes("No client portals yet"));
await page.click('[data-inbox-tab="emails"]');
await page.waitForTimeout(300);
check("Emails shows the honest browser-only empty state", (await page.locator("#view-inbox").innerText()).includes("no mail connection"));

await page.goto(base + "/#/documents", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
check("Documents renders 8 metadata records", (await page.locator("#view-documents tbody tr").count()) === 8);
check("Documents labels metadata-only honestly", (await page.locator("#view-documents").innerText()).includes("files are not stored"));

await page.goto(base + "/#/tasks", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
check("All tasks renders the Clio columns", (await page.locator("#view-tasks").innerText()).includes("Assigned by") && (await page.locator("#view-tasks").innerText()).includes("Time estimate"));
await page.click('[data-task-scope="all"]');
await page.waitForTimeout(300);
await page.click('[data-task-done="t-2"]');
await page.waitForTimeout(400);
check("task completes and leaves Outstanding", !(await page.locator("#view-tasks").innerText()).includes("Call client re: support figures"));
await page.click('[data-task-tab="completed"]');
await page.waitForTimeout(300);
check("completed task appears under Completed", (await page.locator("#view-tasks").innerText()).includes("Call client re: support figures"));

await page.goto(base + "/#/time", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
check("Time & expenses ledger renders", await page.locator("#view-time").count() === 1);
check("Time ledger shows per-matter totals", (await page.locator("#view-time").innerText()).includes("Per-matter totals"));
await page.selectOption("#time-matter-filter", "m-0147");
await page.waitForTimeout(300);
check("Time matter filter narrows the ledger", (await page.locator("#view-time").innerText()).includes("Singh v. Maple Developments"));

await page.goto(base + "/#/invoices", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
check("Invoices shows the bill-generation flow", (await page.locator("#view-invoices").innerText()).includes("Generate bills from your firm's billable activities"));
check("Invoices shows collected $7,500 / outstanding $7,000", (await page.locator("#view-invoices").innerText()).includes("$7,500") && (await page.locator("#view-invoices").innerText()).includes("$7,000"));
// Bill generation: Singh has $1,000 unbilled time + the freshly logged $600
// (now Unbilled, so it appears as a billable line) + $250 expense = $1,850.
await page.click('#view-invoices [data-action="open-flow"][data-flow="bill"]');
await page.waitForTimeout(400);
await page.selectOption('select[data-f="clientId"]', "c-singh");
await page.waitForTimeout(300);
check("bill step 1 shows 3 billable lines totalling $1,850", (await page.locator("#flow-overlay").innerText()).includes("$1,850"));
await page.click("#flow-next");
await page.waitForTimeout(300);
await page.click("#flow-next");
await page.waitForTimeout(300);
check("bill review shows the $1,850 total", (await page.locator("#flow-overlay").innerText()).includes("$1,850"));
await page.click("#flow-confirm");
await page.waitForTimeout(500);
check("draft invoice INV-2026-106 created for $1,850", (await page.locator("#view-invoices").innerText()).includes("INV-2026-106"));

// Fix round 2: after the bill, the same entry reads Invoiced in Time &
// expenses AND in the matter Time entries table; a fresh bill for Singh
// finds nothing left to bill.
await page.goto(base + "/#/time", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
const billedRowStatus = await page.evaluate(() => {
  const tr = [...document.querySelectorAll("#view-time tbody tr")].find((r) => r.textContent.includes("Smoke test research"));
  return tr ? tr.cells[4].textContent.trim() : "ROW NOT FOUND";
});
check("billed entry reads Invoiced in Time & expenses", billedRowStatus === "Invoiced", billedRowStatus);
await page.goto(base + "/#/matter/m-0147", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
const matterRowStatus = await page.evaluate(() => {
  const tr = [...document.querySelectorAll("#view-matter-detail tbody tr")].find((r) => r.textContent.includes("Smoke test research"));
  return tr ? tr.cells[4].textContent.trim() : "ROW NOT FOUND";
});
check("billed entry reads Invoiced in the matter Time entries table too", matterRowStatus === "Invoiced", matterRowStatus);
await page.goto(base + "/#/invoices", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click('#view-invoices [data-action="open-flow"][data-flow="bill"]');
await page.waitForTimeout(400);
await page.selectOption('select[data-f="clientId"]', "c-singh");
await page.waitForTimeout(300);
check("fresh bill for Singh finds no billable activities (0 lines, $0)",
  (await page.locator("#flow-overlay").innerText()).includes("0 billable lines")
  && (await page.locator("#flow-overlay").innerText()).includes("$0"));
await page.click("#flow-cancel");
await page.waitForTimeout(300);
// Record payment on INV-2026-001 ($4,600 Sent) -> Paid; collected becomes $12,100.
await page.click('[data-pay-invoice="inv-001"]');
await page.waitForTimeout(400);
await page.click("#flow-next");
await page.waitForTimeout(300);
await page.click("#flow-next");
await page.waitForTimeout(300);
await page.click("#flow-confirm");
await page.waitForTimeout(500);
check("INV-2026-001 now Paid", (await page.locator("#view-invoices").innerText()).includes("$12,100"));
await page.goto(base + "/#/today", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
check("Today collected is now $12,100 after the payment", (await page.locator("#view-today").innerText()).includes("$12,100"));

await page.goto(base + "/#/accounts", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
check("Accounts renders Operating + Trust", (await page.locator("#view-accounts").innerText()).includes("Operating account") && (await page.locator("#view-accounts").innerText()).includes("Trust account"));

// Fix round 2: a $0 trust row is not rendered in the Trust ledger (per-matter
// or All). The row is injected into the stored state, like the live browser's
// stored UAT entries — the seed itself has no $0 rows.
await page.evaluate(() => {
  const st = JSON.parse(localStorage.getItem("easylaw-v1"));
  st.trustTx.push({ id: "tt-smoke-zero", matterId: "m-0155", client: "c-rossi", date: "2026-12-01", type: "Used", amount: 0, note: "Trust transfer for fees" });
  localStorage.setItem("easylaw-v1", JSON.stringify(st));
});
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.goto(base + "/#/accounts", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click('[data-acc-tab="trust"]');
await page.waitForTimeout(400);
await page.selectOption("#acc-matter", "m-0155");
await page.waitForTimeout(400);
check("$0 trust row is not rendered in the per-matter trust ledger (real rows still show)",
  !(await page.locator("#view-accounts").innerText()).includes("Trust transfer for fees")
  && (await page.locator("#view-accounts").innerText()).includes("Retainer on account")
  && (await page.locator("#view-accounts").innerText()).includes("$2,500"));
check("trust forecast shows weeks + depletion date for M-2026-0155",
  (await page.locator("#view-accounts").innerText()).includes("weeks")
  && (await page.locator("#view-accounts").innerText()).includes("Depletes"));
await page.selectOption("#acc-matter", "All");
await page.waitForTimeout(400);
check("$0 trust row is not rendered under All either (aggregate still $11,000 / $4,000 / $7,000)",
  !(await page.locator("#view-accounts").innerText()).includes("Trust transfer for fees")
  && (await page.locator("#view-accounts").innerText()).includes("$7,000"));
// Clean up the injected row so later checks see the pristine seed state
// (it would otherwise add a 13th transaction to Reconciliation and leave
// the matter filter on "All"). Reload restores the default tab + matter.
await page.evaluate(() => {
  const st = JSON.parse(localStorage.getItem("easylaw-v1"));
  st.trustTx = st.trustTx.filter((x) => x.id !== "tt-smoke-zero");
  localStorage.setItem("easylaw-v1", JSON.stringify(st));
});
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(400);
check("Accounts states trust is never revenue", (await page.locator("#view-accounts").innerText()).includes("Trust is never revenue"));
await page.click('[data-acc-tab="trust"]');
await page.waitForTimeout(300);
check("Trust ledger shows M-0147 balance $3,000", (await page.locator("#view-accounts").innerText()).includes("$3,000"));
await page.selectOption("#acc-matter", "All");
await page.waitForTimeout(300);
check("Trust ledger 'All' shows the firm aggregate $11,000 / $4,000 / $7,000",
  (await page.locator("#view-accounts").innerText()).includes("$11,000")
  && (await page.locator("#view-accounts").innerText()).includes("$4,000")
  && (await page.locator("#view-accounts").innerText()).includes("$7,000"));
check("Trust ledger 'All' lists every matter's rows (6 transactions)",
  (await page.locator("#view-accounts tbody tr").count()) === 6);
check("Trust forecast keeps value and date together (value is weeks only, date in the sub line)", await page.evaluate(() => {
  const stats = [...document.querySelectorAll("#view-accounts .stat")].map((s) => s.innerText);
  const fc = stats.find((s) => s.startsWith("Forecast"));
  if (!fc) return false;
  const lines = fc.split("\n");
  return /^\d+(\.\d+)? weeks$/.test((lines[1] || "").trim()) && (lines[2] || "").includes("Depletes");
}));
await page.click('[data-acc-tab="reconciliation"]');
await page.waitForTimeout(300);
await page.click('[data-reconcile="pay-001"]');
await page.waitForTimeout(300);
check("reconciliation toggle marks a transaction reconciled", (await page.locator("#view-accounts").innerText()).includes("1 / 12"));

await page.goto(base + "/#/docketing", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
check("Docketing renders the ON rule chart", (await page.locator("#view-docketing").innerText()).includes("Serve statement of defence"));
check("Docketing carries the DEMO — not lawyer-verified badge", (await page.locator("#view-docketing").innerText()).includes("DEMO — not lawyer-verified"));
await page.click('[data-dock-why-chart="on-defence"]');
await page.waitForTimeout(300);
check("Why panel shows the rule math", (await page.locator("#why-panel").innerText()).includes("Exclude the first day"));
check("Why panel DocketCA link is honest (opens DocketCA, no specific-deadline promise)", await page.evaluate(() => {
  const a = [...document.querySelectorAll("#why-panel a")].find((x) => x.href === "https://docketca.vercel.app/");
  return !!a && a.innerText.includes("Open DocketCA");
}));

await page.goto(base + "/#/updates", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
check("Client updates shows real draft text (never —)", (await page.locator("#view-updates").innerText()).includes("Your case conference is scheduled"));

await page.goto(base + "/#/reports", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
check("Reports renders all 12 report types", (await page.locator("#view-reports [data-report-type]").count()) === 12);
check("Reports KPIs show collected $12,100 after the payment", (await page.locator("#view-reports").innerText()).includes("$12,100"));
await page.click('[data-report-type="creditNotes"]');
await page.waitForTimeout(300);
check("Credit notes shows the honest empty state", (await page.locator("#view-reports").innerText()).includes("No credit notes yet"));
await page.click('[data-report-type="trust"]');
await page.waitForTimeout(300);
check("Trust report shows axes with units", (await page.locator("#view-reports").innerText()).includes("Axis units"));

// Reports slice (fresh context = seed state): KPI cards follow the slice.
const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page2 = await ctx2.newPage();
page2.on("console", (m) => { if (m.type() === "error") errors.push("slice: " + m.text()); });
page2.on("pageerror", (e) => errors.push("slice: " + String(e)));
await page2.goto(base + "/#/reports", { waitUntil: "networkidle" });
await page2.waitForTimeout(400);
const defaultKpis = await page2.locator("#view-reports .stats-grid").innerText();
check("Reports default KPIs: collected $7,500 / outstanding $7,000 / unbilled $3,600 / trust $7,000 / billed $14,500 / 87%",
  ["$7,500", "$7,000", "$3,600", "$14,500", "87%"].every((v) => defaultKpis.includes(v)), defaultKpis);
await page2.selectOption("#slice-matter", "m-0147");
await page2.waitForTimeout(400);
const slicedKpis = await page2.locator("#view-reports .stats-grid").innerText();
check("Reports slice m-0147: KPI collected $2,000", slicedKpis.includes("$2,000"), slicedKpis);
check("Reports slice m-0147: KPI outstanding $4,600", slicedKpis.includes("$4,600"), slicedKpis);
check("Reports slice m-0147: KPI unbilled $1,000", slicedKpis.includes("$1,000"), slicedKpis);
check("Reports slice m-0147: KPI trust $3,000", slicedKpis.includes("$3,000"), slicedKpis);
check("Reports slice m-0147: KPI billed $6,600 / utilization 92%", slicedKpis.includes("$6,600") && slicedKpis.includes("92%"), slicedKpis);
check("Reports slice m-0147: sliced table shows only that matter", (await page2.locator("#view-reports").innerText()).includes("M-2026-0147") && !(await page2.locator("#view-reports tbody").innerText()).includes("M-2026-0155"));
await ctx2.close();

// Create (+) menu now lists all eleven items in Clio order.
await page.click("#create-btn");
await page.waitForTimeout(300);
check("Create menu lists all 11 items", (await page.locator(".create-dropdown button").count()) === 11
  && (await page.locator(".create-dropdown button").last().innerText()) === "New bill");
await page.click("#create-btn");
await page.waitForTimeout(200);

// Core-flow step art: New task and New matter via the Create menu.
await page.click("#create-btn");
await page.waitForTimeout(300);
await page.click('[data-create="newTask"]');
await page.waitForTimeout(400);
check("New task step 1 renders its background art + sample strip", await page.locator("#flow-overlay .step-art").count() === 1 && await page.locator("#flow-overlay .sample-strip").count() === 1);
check("New task sample strip shows the first task", (await page.locator("#flow-overlay .sample-strip").innerText()).includes("Draft affidavit of documents"));
await page.click("#flow-cancel");
await page.waitForTimeout(300);
await page.click("#create-btn");
await page.waitForTimeout(300);
await page.click('[data-create="newMatter"]');
await page.waitForTimeout(400);
check("New matter step 1 renders its background art + sample strip", await page.locator("#flow-overlay .step-art").count() === 1 && await page.locator("#flow-overlay .sample-strip").count() === 1);
check("New matter sample strip shows the client + fee", (await page.locator("#flow-overlay .sample-strip").innerText()).includes("Harpreet Singh") && (await page.locator("#flow-overlay .sample-strip").innerText()).includes("$350/h"));
await page.selectOption('select[data-f="client"]', "c-singh");
await page.fill('textarea[data-f="name"]', "Smoke test matter");
await page.click("#flow-next");
await page.waitForTimeout(300);
check("New matter step 2 renders a different background art than step 1", await page.locator("#flow-overlay .step-art.art-b").count() === 1);
await page.click("#flow-cancel");
await page.waitForTimeout(300);

// Clerk gates: switch to the Law Clerk (u-nair).
await page.selectOption("#profile-select", "u-nair");
await page.waitForTimeout(400);
await page.goto(base + "/#/invoices", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click('[data-writeoff-invoice="inv-004"]');
await page.waitForTimeout(400);
check("clerk write-off is blocked with Needs a lawyer", (await page.locator("#flow-overlay").innerText()).includes("Needs a lawyer"));
await page.click("#flow-cancel");
await page.waitForTimeout(300);
await page.goto(base + "/#/time", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click('[data-entry-edit="te-0147-1"]');
await page.waitForTimeout(400);
check("clerk edit of another's entry is blocked with Needs a lawyer", (await page.locator("#flow-overlay").innerText()).includes("Needs a lawyer"));
await page.click("#flow-cancel");
await page.waitForTimeout(300);
await page.selectOption("#profile-select", "u-tremblay");
await page.waitForTimeout(400);

// Header timer: start, then stop into the wizard prefilled.
await page.click("#header-timer-btn");
await page.waitForTimeout(1200);
check("header timer runs and shows Stop timer", (await page.locator("#header-timer-btn").innerText()).includes("Stop timer"));
await page.click("#header-timer-btn");
await page.waitForTimeout(400);
check("stopping the timer opens the wizard prefilled with 1 minute", await page.locator("#wiz-matter").count() === 1);
await page.selectOption("#wiz-matter", "m-0147");
await page.click("#wiz-next");
await page.waitForTimeout(300);
await page.fill("#wiz-item", "Timer entry check");
await page.click("#wiz-next");
await page.waitForTimeout(300);
check("wizard step 3 shows the timed 1 minute", (await page.locator("#wiz-minutes").inputValue()) === "1");
await page.click("#wiz-cancel");
await page.waitForTimeout(300);

// Matter detail: court section links to Legal Help; close/reopen works.
await page.goto(base + "/#/today", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click('a[href="#/matter/m-0147"]');
await page.waitForTimeout(400);
check("matter detail court section links to Legal Help", await page.evaluate(() => [...document.querySelectorAll("#view-matter-detail a")].some((a) => a.href === "https://legal-help-app.vercel.app/" && a.target === "_blank")));
await page.click('[data-matter-close="m-0147"]');
await page.waitForTimeout(400);
check("matter closes", (await page.locator("#view-matter-detail").innerText()).includes("Reopen matter"));
await page.click('[data-matter-close="m-0147"]');
await page.waitForTimeout(300);

// Contacts: conflict checks tab.
await page.goto(base + "/#/contacts", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click('[data-contacts-tab="conflicts"]');
await page.waitForTimeout(300);
await page.fill("#conflict-query", "Singh");
await page.waitForTimeout(400);
check("conflict search finds Singh", (await page.locator("#view-contacts").innerText()).includes("Harpreet Singh"));

// ---- Modal footer always visible (UAT: primary button clipped) ----
// Matter step 2 is ~910px tall, so at a short viewport the footer used to
// sit below the fold with the overlay's scroll out of reach. The modal is
// now a flex column capped to the viewport with a scrolling body.
await page.setViewportSize({ width: 1920, height: 800 });
await page.goto(base + "/#/matters", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click('#view-matters [data-action="open-flow"][data-flow="matter"]');
await page.waitForTimeout(400);
const matterNext1 = await page.locator("#flow-next").boundingBox();
check("New matter wizard step 1: Next is inside the viewport at 1920x800",
  !!matterNext1 && matterNext1.y >= 0 && matterNext1.y + matterNext1.height <= 800, JSON.stringify(matterNext1));
const taBox = await page.locator('textarea[data-f="name"]').boundingBox();
const modalBox = await page.locator("#flow-overlay .modal").boundingBox();
check("New matter description field is full-width (not a centred inline box)",
  !!taBox && !!modalBox && taBox.width > modalBox.width * 0.8, JSON.stringify(taBox));
await page.selectOption('select[data-f="client"]', { index: 1 });
await page.fill('textarea[data-f="name"]', "Smoke matter");
await page.click("#flow-next");
await page.waitForTimeout(300);
const matterNext2 = await page.locator("#flow-next").boundingBox();
check("New matter wizard step 2 (tallest): Next is inside the viewport at 1920x800",
  !!matterNext2 && matterNext2.y >= 0 && matterNext2.y + matterNext2.height <= 800, JSON.stringify(matterNext2));
await page.click("#flow-cancel");
await page.waitForTimeout(300);
await page.goto(base + "/#/invoices", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click('#view-invoices [data-action="open-flow"][data-flow="bill"]');
await page.waitForTimeout(400);
const billNext = await page.locator("#flow-next").boundingBox();
check("New bill dialog step 1: Next is inside the viewport at 1920x800",
  !!billNext && billNext.y >= 0 && billNext.y + billNext.height <= 800, JSON.stringify(billNext));
await page.selectOption('select[data-f="clientId"]', "c-singh");
await page.waitForTimeout(300);
await page.click("#flow-next");
await page.waitForTimeout(300);
await page.click("#flow-next");
await page.waitForTimeout(300);
const billConfirm = await page.locator("#flow-confirm").boundingBox();
check("New bill review: Confirm is inside the viewport at 1920x800",
  !!billConfirm && billConfirm.y >= 0 && billConfirm.y + billConfirm.height <= 800, JSON.stringify(billConfirm));
await page.click("#flow-cancel");
await page.waitForTimeout(300);

// Round 4: the bill sample strip used to always show the FIRST client
// (Harpreet Singh) — after selecting Maria Rossi it still read "Harpreet
// Singh / 0 billable lines / $0" above a real summary of "Maria Rossi ·
// 2 billable lines · $645". It must follow the selection, and Review shows
// no strip (the real summary is directly below). Totals are NOT hardcoded:
// earlier smoke steps save a Drafting entry for Rossi's matter, so the
// live figures differ from the seed — assert the strip's total matches the
// Review summary's total instead.
await page.click('#view-invoices [data-action="open-flow"][data-flow="bill"]');
await page.waitForTimeout(400);
const billStrip = () => page.locator("#flow-overlay .sample-strip").innerText();
await page.selectOption('select[data-f="clientId"]', "c-rossi");
await page.waitForTimeout(300);
const strip1 = await billStrip();
check("bill step 1: sample strip follows the selected client (Maria Rossi, not Harpreet Singh)",
  strip1.includes("Maria Rossi") && !strip1.includes("Harpreet Singh"), strip1);
await page.click("#flow-next");
await page.waitForTimeout(300);
const strip2 = await billStrip();
check("bill step 2: sample strip still follows the selected client (Rossi)",
  strip2.includes("Maria Rossi") && !strip2.includes("Harpreet Singh"), strip2);
await page.click("#flow-next");
await page.waitForTimeout(300);
check("bill Review: no sample strip (real summary directly below)",
  (await page.locator("#flow-overlay .sample-strip").count()) === 0);
const facts = await page.locator("#flow-overlay .facts").innerText();
const money = (s) => (s.match(/\$[\d,]+/) || [])[0];
check("bill Review: real summary names the selected client and its total matches the strip's total",
  facts.includes("Maria Rossi") && money(facts) === money(strip1) && !!money(facts), `strip=${strip1} facts=${facts}`);
await page.click("#flow-cancel");
await page.waitForTimeout(300);

// Round 5: the matter sample strip showed the FIRST client/matter while
// the user was creating a different one (same defect as the bill strip in
// round 4). It must follow the entered client, area and fee, and Review
// shows no strip (the real summary is directly below). The strip follows
// SELECT changes live (wireFlow re-renders on change).
await page.click("#create-btn");
await page.waitForTimeout(300);
await page.click('[data-create="newMatter"]');
await page.waitForTimeout(400);
await page.selectOption('select[data-f="client"]', "c-rossi");
await page.waitForTimeout(300);
const matterStrip1 = await page.locator("#flow-overlay .sample-strip").innerText();
check("matter step 1: sample strip follows the selected client (Maria Rossi, not Harpreet Singh)",
  matterStrip1.includes("Maria Rossi") && !matterStrip1.includes("Harpreet Singh"), matterStrip1);
await page.fill('textarea[data-f="name"]', "Smoke Rossi matter");
await page.click("#flow-next");
await page.waitForTimeout(300);
const matterStrip2 = await page.locator("#flow-overlay .sample-strip").innerText();
check("matter step 2: sample strip still follows the selected client (Rossi)",
  matterStrip2.includes("Maria Rossi") && !matterStrip2.includes("Harpreet Singh"), matterStrip2);
await page.selectOption('select[data-f="practiceArea"]', "Family");
await page.waitForTimeout(300);
const matterStrip3 = await page.locator("#flow-overlay .sample-strip").innerText();
check("matter step 2: sample strip follows the entered practice area (Family)",
  matterStrip3.includes("Family"), matterStrip3);
await page.selectOption('select[data-f="feeArrangement"]', "Fixed fee");
await page.waitForTimeout(300);
const matterStrip4 = await page.locator("#flow-overlay .sample-strip").innerText();
check("matter step 2: sample strip follows the entered fee (Fixed fee, no borrowed $350/h rate)",
  matterStrip4.includes("Fixed fee") && !matterStrip4.includes("$350/h"), matterStrip4);
await page.click("#flow-next");
await page.waitForTimeout(300);
check("matter Review: no sample strip (real summary directly below)",
  (await page.locator("#flow-overlay .sample-strip").count()) === 0);
const matterFacts = await page.locator("#flow-overlay .facts").innerText();
check("matter Review: real summary names the entered client, area and fee",
  matterFacts.includes("Maria Rossi") && matterFacts.includes("Family") && matterFacts.includes("Fixed fee"), matterFacts);
await page.click("#flow-cancel");
await page.waitForTimeout(300);

// Fix round 2: Next/Confirm visible + clickable at every step, every dialog,
// every viewport — and no horizontal overflow inside the modal. The round-1
// smoke only checked Y at 1920x800; the live browser still showed a
// horizontal scrollbar with Next off-screen right (the checkbox's 100%-wide
// block + the flex-item automatic minimum size). The steps row scrolls
// horizontally by design and is excluded from the overflow check.
const modalState = () => page.evaluate(() => {
  const modal = document.querySelector("#flow-overlay .modal, #wiz-overlay .modal");
  if (!modal) return null;
  const btn = document.querySelector("#flow-next, #flow-confirm, #wiz-next, #wiz-confirm");
  const bb = btn ? btn.getBoundingClientRect() : null;
  const over = [];
  modal.querySelectorAll("*").forEach((el) => {
    if (el.classList && el.classList.contains("wizard-steps")) return;
    if (el.scrollWidth > el.clientWidth + 1) over.push(`${el.tagName}.${typeof el.className === "string" ? el.className.split(" ")[0] : ""}`);
  });
  const cb = document.querySelector('input[data-f="grouped"]');
  return {
    vw: window.innerWidth, vh: window.innerHeight,
    docSW: document.documentElement.scrollWidth,
    btn: bb ? { id: btn.id, x: Math.round(bb.x), right: Math.round(bb.right), y: Math.round(bb.y), bottom: Math.round(bb.bottom) } : null,
    // Round 3: geometry is NOT visibility — the button was white text on a
    // white background (invisible in place) while every rect check passed.
    // The painted colours are asserted in checkModal.
    btnPaint: btn ? (() => { const s = getComputedStyle(btn); return { bg: s.backgroundColor, color: s.color }; })() : null,
    over,
    checkbox: cb ? { display: getComputedStyle(cb).display, w: Math.round(cb.getBoundingClientRect().width) } : null,
  };
});
async function checkModal(label, wantCheckbox = false) {
  const s = await modalState();
  const btnOk = !!s && !!s.btn && s.btn.x >= 0 && s.btn.right <= s.vw && s.btn.y >= 0 && s.btn.bottom <= s.vh;
  check(`${label}: primary button inside the viewport (x and y)`, btnOk, JSON.stringify(s && s.btn));
  // Round 3: the button was white-on-white (invisible in place) while the
  // rect checks passed — assert the PAINTED colours: accent background
  // (#1f4e79) with contrasting text.
  const paintOk = !!s && !!s.btnPaint && s.btnPaint.bg === "rgb(31, 78, 121)" && s.btnPaint.bg !== s.btnPaint.color;
  check(`${label}: primary button is painted readable (accent background, contrasting text)`, paintOk, JSON.stringify(s && s.btnPaint));
  check(`${label}: no horizontal overflow inside the modal`, !!s && s.over.length === 0, s ? s.over.join(", ") : "no modal");
  check(`${label}: no page-level horizontal overflow from the dialog`, !!s && s.docSW <= s.vw, s ? `scrollWidth ${s.docSW} vs viewport ${s.vw}` : "no modal");
  if (wantCheckbox) {
    check(`${label}: Group checkbox is inline beside its label (not a 100%-wide block)`,
      !!s && !!s.checkbox && (s.checkbox.display === "inline-block" || s.checkbox.display === "inline") && s.checkbox.w <= 24,
      JSON.stringify(s && s.checkbox));
  }
}
async function openMatterFlow() {
  await page.goto(base + "/#/matters", { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  await page.click('#view-matters [data-action="open-flow"][data-flow="matter"]');
  await page.waitForTimeout(350);
}
async function openBillFlow() {
  await page.goto(base + "/#/invoices", { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  await page.click('#view-invoices [data-action="open-flow"][data-flow="bill"]');
  await page.waitForTimeout(350);
}
for (const [vw, vh] of [[1920, 800], [1280, 800], [1024, 768], [390, 844]]) {
  await page.setViewportSize({ width: vw, height: vh });
  await openMatterFlow();
  await checkModal(`New matter step 1 at ${vw}x${vh}`, true);
  await page.selectOption('select[data-f="client"]', { index: 1 });
  await page.fill('textarea[data-f="name"]', "Smoke matter loop");
  await page.click("#flow-next");
  await page.waitForTimeout(300);
  await checkModal(`New matter step 2 at ${vw}x${vh}`);
  await page.fill('input[data-f="location"]', "Toronto");
  await page.fill('input[data-f="court"]', "Ontario Superior Court");
  await page.click("#flow-next");
  await page.waitForTimeout(300);
  await checkModal(`New matter step 3 at ${vw}x${vh}`);
  check(`New matter step 3 at ${vw}x${vh}: Review is a summary only (no form fields)`,
    (await page.locator("#flow-overlay .wizard-body input, #flow-overlay .wizard-body select, #flow-overlay .wizard-body textarea").count()) === 0);
  const reviewBody = await page.locator("#flow-overlay .wizard-body").innerText();
  check(`New matter step 3 at ${vw}x${vh}: Review summary shows the entered Location and Court`,
    reviewBody.includes("Toronto") && reviewBody.includes("Ontario Superior Court"));
  await page.click("#flow-cancel");
  await page.waitForTimeout(250);
}
// Bill + contact + time wizard at desktop and phone widths (Rossi still has
// billable lines after the Singh bill, so the bill flow reaches review).
for (const [vw, vh] of [[1920, 800], [390, 844]]) {
  await page.setViewportSize({ width: vw, height: vh });
  await openBillFlow();
  await checkModal(`New bill step 1 at ${vw}x${vh}`);
  await page.selectOption('select[data-f="clientId"]', "c-rossi");
  await page.waitForTimeout(250);
  await checkModal(`New bill step 1 (Rossi) at ${vw}x${vh}`);
  await page.click("#flow-next");
  await page.waitForTimeout(300);
  await checkModal(`New bill step 2 at ${vw}x${vh}`);
  await page.click("#flow-next");
  await page.waitForTimeout(300);
  await checkModal(`New bill step 3 at ${vw}x${vh}`);
  await page.click("#flow-cancel");
  await page.waitForTimeout(250);
  await page.goto(base + "/#/contacts", { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  await page.click("#create-btn");
  await page.waitForTimeout(250);
  await page.click('[data-create="newContact"]');
  await page.waitForTimeout(350);
  await checkModal(`New contact at ${vw}x${vh}`);
  await page.click("#flow-cancel");
  await page.waitForTimeout(250);
  await page.goto(base + "/#/today", { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  await page.click('.view-head [data-action="open-time-wizard"]');
  await page.waitForTimeout(350);
  await checkModal(`Time wizard step 1 at ${vw}x${vh}`);
  await page.click("#wiz-cancel");
  await page.waitForTimeout(250);
}
await page.setViewportSize({ width: 1280, height: 900 });

// New person with repeatable email / phone / address (Clio's Add fields).
await page.goto(base + "/#/contacts", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click("#create-btn");
await page.waitForTimeout(300);
await page.click('[data-create="newContact"]');
await page.waitForTimeout(400);
check("contact form add buttons read '+ Add email / phone / address'",
  (await page.locator('[data-add-field="emails"]').innerText()) === "+ Add email"
  && (await page.locator('[data-add-field="phones"]').innerText()) === "+ Add phone"
  && (await page.locator('[data-add-field="addresses"]').innerText()) === "+ Add address");
await page.fill('input[data-f="firstName"]', "Test");
await page.fill('input[data-f="lastName"]', "Person");
await page.locator('input[data-f-list="emails"]').nth(0).fill("a@example.ca");
await page.click('[data-add-field="emails"]');
await page.waitForTimeout(300);
await page.locator('input[data-f-list="emails"]').nth(1).fill("b@example.ca");
await page.locator('input[data-f-list="phones"]').nth(0).fill("416-555-0001");
await page.click('[data-add-field="phones"]');
await page.waitForTimeout(300);
await page.locator('input[data-f-list="phones"]').nth(1).fill("416-555-0002");
await page.locator('input[data-f-list="addresses"]').nth(0).fill("1 Main St");
await page.click('[data-add-field="addresses"]');
await page.waitForTimeout(300);
await page.locator('input[data-f-list="addresses"]').nth(1).fill("2 Second St");
await page.click("#flow-confirm");
await page.waitForTimeout(500);
await page.click('[data-contacts-tab="contacts"]');
await page.waitForTimeout(400);
check("contact saved with both emails / phones / addresses on the card",
  (await page.locator("#view-contacts").innerText()).includes("a@example.ca")
  && (await page.locator("#view-contacts").innerText()).includes("b@example.ca")
  && (await page.locator("#view-contacts").innerText()).includes("416-555-0002")
  && (await page.locator("#view-contacts").innerText()).includes("1 Main St")
  && (await page.locator("#view-contacts").innerText()).includes("2 Second St"));

check("zero console errors", errors.length === 0, errors.join(" | ").slice(0, 500));

await browser.close();
server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
