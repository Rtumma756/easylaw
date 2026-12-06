// EasyLaw 390px sweep — Today + Matters at a 390px viewport.
// Fails on horizontal overflow or on clipped/truncated content the user
// cannot read. Run: node tests/viewport-390.mjs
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
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto(base + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(500);

const overflow = async (name) => {
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  check(`390px ${name}: no horizontal overflow`, sw <= 390, `scrollWidth ${sw}`);
};
const clipped = async (name) => {
  const bad = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll("h1, h2, h3, p, li, td, th, .stat-value, .stat-label, a, button, dt, dd").forEach((el) => {
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== "auto") {
        out.push(`${el.tagName} "${el.textContent.slice(0, 40)}"`);
      }
    });
    return out;
  });
  check(`390px ${name}: no clipped text`, bad.length === 0, bad.slice(0, 5).join(" | "));
};

await overflow("Today");
await clipped("Today");
check("390px Today: stat values legible", await page.locator(".stat-value").first().isVisible());

await page.click('[data-nav="matters"]');
await page.waitForTimeout(400);
await overflow("Matters");
await clipped("Matters");

await page.click('a[href="#/matter/m-0147"]');
await page.waitForTimeout(400);
await overflow("Matter detail");
await clipped("Matter detail");

await page.click('[data-nav="contacts"]');
await page.waitForTimeout(400);
await overflow("Contacts");
await clipped("Contacts");

for (const [nav, name] of [
  ["calendar", "Calendar"], ["inbox", "Inbox"], ["documents", "Documents"],
]) {
  await page.click(`[data-nav="${nav}"]`);
  await page.waitForTimeout(400);
  await overflow(name);
  await clipped(name);
}
for (const [hash, name] of [
  ["#/tasks", "Tasks"], ["#/time", "Time & expenses"], ["#/invoices", "Invoices"],
  ["#/accounts", "Accounts"], ["#/docketing", "Docketing"], ["#/updates", "Client updates"],
  ["#/reports", "Reports"],
]) {
  await page.goto(base + "/" + hash, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  await overflow(name);
  await clipped(name);
}
check("390px Reports: report tabs wrap without overflow", await page.evaluate(() => document.documentElement.scrollWidth) <= 390);

await page.click('[data-nav="manage"]');
await page.waitForTimeout(400);
await overflow("Manage");
await clipped("Manage");

await page.goto(base + "/#/today", { waitUntil: "networkidle" });
await page.waitForTimeout(500);
// Fix round 6: a category added via Manage categories must appear in the
// wizard's Step 2 dropdown at phone width too — add it first.
await page.goto(base + "/#/time", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click('[data-flow="categories"]');
await page.waitForTimeout(300);
await page.fill('input[data-f="newCategory"]', "Sweep Mediation");
await page.fill('input[data-f="newCategoryRate"]', "275");
await page.click("#flow-confirm");
await page.waitForTimeout(400);
await page.goto(base + "/#/today", { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await page.click('.view-head [data-action="open-time-wizard"]');
await page.waitForTimeout(400);
await overflow("Time wizard step 1");
await clipped("Time wizard step 1");
await page.selectOption("#wiz-matter", "m-0147");
await page.click("#wiz-next");
await page.waitForTimeout(300);
await overflow("Time wizard step 2");
await clipped("Time wizard step 2");
{
  const wizCats390 = await page.locator("#wiz-category option").allInnerTexts();
  check("390px time wizard step 2: dropdown lists the added category (Sweep Mediation)",
    wizCats390.includes("Sweep Mediation"), wizCats390.join("|"));
  const catBox = await page.locator("#wiz-category").boundingBox();
  check("390px time wizard step 2: category dropdown fully inside the viewport",
    !!catBox && catBox.x >= 0 && catBox.x + catBox.width <= 390, JSON.stringify(catBox));
  await page.selectOption("#wiz-category", "Sweep Mediation");
  await page.waitForTimeout(300);
  check("390px time wizard step 2: custom activity rate $275/h shows",
    (await page.locator(".wizard-body").innerText()).includes("Activity rate — $275/h"));
  const strip390 = await page.locator("#wiz-overlay .sample-strip").innerText();
  check("390px time wizard step 2: sample strip follows Sweep Mediation (2 h × $275 = $550)",
    strip390.includes("Sweep Mediation") && strip390.includes("$550"), strip390);
}
await page.selectOption("#wiz-category", "Research");
await page.fill("#wiz-item", "390 sweep research");
await page.click("#wiz-next");
await page.waitForTimeout(300);
await overflow("Time wizard step 3");
await clipped("Time wizard step 3");
await page.fill("#wiz-hours", "1");
await page.click("#wiz-next");
await page.waitForTimeout(300);
await overflow("Time wizard step 4");
await clipped("Time wizard step 4");
// Round 4: the step bar overflowed here by ~30px and the active "Review"
// label was half-cut ("Revi"). The generic clipped() helper skips the bar
// (its overflow-x is auto), so assert the invariant directly: every step
// label fully visible inside the bar, at Review.
const barFit = await page.evaluate(() => {
  const ol = document.querySelector("#wiz-overlay .wizard-steps");
  if (!ol) return null;
  const or = ol.getBoundingClientRect();
  return { scrollW: ol.scrollWidth, clientW: ol.clientWidth,
    labels: [...ol.querySelectorAll("li")].map((li) => {
      const r = li.getBoundingClientRect();
      return { text: li.innerText.replace(/\n/g, " "), ok: r.left >= or.left - 0.5 && r.right <= or.right + 0.5 };
    }) };
});
check("390px time wizard Review: all four step labels fully visible (no cut-off)",
  !!barFit && barFit.scrollW <= barFit.clientW && barFit.labels.length === 4 && barFit.labels.every((x) => x.ok),
  JSON.stringify(barFit));
await page.click("#wiz-cancel");
await page.waitForTimeout(300);
check("390px wizard cancels cleanly", await page.locator("#wiz-overlay").count() === 0);

// Bill generation flow (3 steps, step art + sample strip) at 390px.
await page.goto(base + "/#/invoices", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click('#view-invoices [data-action="open-flow"][data-flow="bill"]');
await page.waitForTimeout(400);
await overflow("Bill flow step 1");
await clipped("Bill flow step 1");
check("390px bill flow renders step art + sample strip", await page.locator("#flow-overlay .step-art").count() === 1 && await page.locator("#flow-overlay .sample-strip").count() === 1);
await page.click("#flow-cancel");
await page.waitForTimeout(300);

// New contact flow (repeatable email/phone/address rows) at 390px.
await page.goto(base + "/#/contacts", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click('[data-action="open-flow"][data-flow="contact"]');
await page.waitForTimeout(400);
await page.click('[data-add-field="emails"]');
await page.waitForTimeout(300);
await page.click('[data-add-field="phones"]');
await page.waitForTimeout(300);
await page.click('[data-add-field="addresses"]');
await page.waitForTimeout(300);
await overflow("Contact flow with repeat rows");
await clipped("Contact flow with repeat rows");
check("390px contact flow shows 2 email + 2 phone + 2 address rows",
  (await page.locator('input[data-f-list="emails"]').count()) === 2
  && (await page.locator('input[data-f-list="phones"]').count()) === 2
  && (await page.locator('input[data-f-list="addresses"]').count()) === 2);
await page.click("#flow-cancel");
await page.waitForTimeout(300);

// Fix round 2: New matter dialog at 390px — Next/Confirm in view at every
// step, no horizontal overflow, and the Group checkbox inline beside its label.
await page.goto(base + "/#/matters", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click('#view-matters [data-action="open-flow"][data-flow="matter"]');
await page.waitForTimeout(400);
await overflow("New matter step 1");
await clipped("New matter step 1");
{
  const next1 = await page.locator("#flow-next").boundingBox();
  check("390px New matter step 1: Next inside the viewport",
    !!next1 && next1.x >= 0 && next1.x + next1.width <= 390 && next1.y >= 0 && next1.y + next1.height <= 844, JSON.stringify(next1));
  const cb = await page.evaluate(() => {
    const inp = document.querySelector('input[data-f="grouped"]');
    if (!inp) return null;
    return { display: getComputedStyle(inp).display, w: Math.round(inp.getBoundingClientRect().width) };
  });
  check("390px Group checkbox is inline beside its label (not a 100%-wide block)",
    !!cb && (cb.display === "inline-block" || cb.display === "inline") && cb.w <= 24, JSON.stringify(cb));
}
await page.selectOption('select[data-f="client"]', { index: 1 });
await page.fill('textarea[data-f="name"]', "390px matter");
await page.click("#flow-next");
await page.waitForTimeout(300);
await overflow("New matter step 2");
await clipped("New matter step 2");
{
  const next2 = await page.locator("#flow-next").boundingBox();
  check("390px New matter step 2: Next inside the viewport",
    !!next2 && next2.x >= 0 && next2.x + next2.width <= 390 && next2.y >= 0 && next2.y + next2.height <= 844, JSON.stringify(next2));
}
await page.click("#flow-next");
await page.waitForTimeout(300);
await overflow("New matter step 3");
await clipped("New matter step 3");
{
  const conf = await page.locator("#flow-confirm").boundingBox();
  check("390px New matter step 3: Confirm inside the viewport",
    !!conf && conf.x >= 0 && conf.x + conf.width <= 390 && conf.y >= 0 && conf.y + conf.height <= 844, JSON.stringify(conf));
}
await page.click("#flow-cancel");
await page.waitForTimeout(300);

check("zero console errors at 390px", errors.length === 0, errors.join(" | ").slice(0, 300));

await browser.close();
server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
