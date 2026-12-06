// EasyLaw live probe — checks the deployed site answers and serves the app.
// Run: node tests/live-probe.mjs [url]
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
const BASE = process.argv[2] || "https://easylaw-rtumma756.vercel.app"; // bare easylaw.vercel.app is taken by another project
let pass = 0, fail = 0;
function check(name, cond, extra = "") {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name} ${extra}`); }
}
async function get(path) {
  const res = await fetch(BASE + path, { redirect: "follow" });
  return { status: res.status, text: await res.text() };
}
const home = await get("/");
check("home returns 200", home.status === 200, `got ${home.status}`);
// index.html is a thin shell — the app renders client-side, so view markers
// live in the served JS, not in the static HTML.
check('home contains "EasyLaw"', home.text.includes("EasyLaw"));
check('home loads app.js', home.text.includes('src="app.js"'));
check('home loads styles.css', home.text.includes('href="styles.css"'));
for (const f of ["/rules.js", "/finance.js", "/permissions.js", "/seed.js", "/store.js", "/i18n.js", "/app.js", "/fin.js", "/reports.js", "/stepart.js", "/styles.css"]) {
  const r = await get(f);
  check(`${f} returns 200 (${r.text.length} bytes)`, r.status === 200 && r.text.length > 500, `got ${r.status}`);
}
const seed = (await get("/seed.js")).text;
check("seed.js served contains the storage key marker", seed.includes("easylaw-v1") || (await get("/store.js")).text.includes("easylaw-v1"));
check("seed.js served contains Singh v. Maple Developments", seed.includes("Singh v. Maple Developments"));
check("seed.js served contains the shared finance helpers (reconciliation lives there)",
  seed.includes("matterFinance") && seed.includes("firmTotals"));
check("seed.js served contains the spec's seed budgets (20,000 / 3,500)",
  seed.includes("20000") && seed.includes("3500"));
const store = (await get("/store.js")).text;
check("store.js served contains the easylaw-v1 key", store.includes("easylaw-v1"));
const i18nPre = (await get("/i18n.js")).text;
check("i18n.js served contains the demo banner copy", i18nPre.includes("Demo prototype"));
const appJs = (await get("/app.js")).text;
check("app.js served contains Today greeting", appJs.includes("greetingMorning") && appJs.includes("greetingEvening"));
check("app.js served contains Today tabs", appJs.includes("priorities") && appJs.includes("yourTasks") && appJs.includes("notifications"));
check("app.js served contains the DocketCA link", appJs.includes("https://docketca.vercel.app"));
check("app.js served contains the Legal Help link", appJs.includes("https://legal-help-app.vercel.app"));
check("app.js served contains the Today view + nav + search markers",
  appJs.includes("view-today") && appJs.includes("module-nav") && appJs.includes("search-box"));
const rules = (await get("/rules.js")).text;
check("rules.js served contains Rule 3.01", rules.includes("3.01"));
check("app.js served contains the time wizard", appJs.includes("openTimeWizard") && appJs.includes("wizardComputed"));
check("app.js served contains the Create menu", appJs.includes("CREATE_ITEMS") && appJs.includes("newTimeEntry"));
check("app.js served contains all eleven Create items", ["newEvent", "newTask", "newMatter", "newExpense", "newContact", "recordPayment", "newInvoice", "newDocument", "newNote", "newBill"].every((k) => appJs.includes(`"${k}"`)));
check("app.js served contains the header Start timer", appJs.includes("header-timer-btn") && appJs.includes("stopHeaderTimer"));
const finJs = (await get("/fin.js")).text;
check("fin.js served contains all module renderers", ["renderCalendar", "renderInbox", "renderDocuments", "renderTasks", "renderTime", "renderInvoices", "renderAccounts", "renderDocketing", "renderUpdates", "renderReports"].every((f) => finJs.includes(f)));
check("fin.js served contains the bill-generation + trust helpers", finJs.includes("billableActivities") && finJs.includes("trustAlert"));
check("fin.js served contains the DocketCA + Legal Help links", finJs.includes("https://docketca.vercel.app") && finJs.includes("https://legal-help-app.vercel.app"));
check("fin.js served contains the DEMO notice", finJs.includes("DEMO_NOTICE") && finJs.includes("demoRuleSets"));
check("fin.js served is under the 90KB upload cap", finJs.length < 90 * 1024, `${finJs.length} bytes`);
const reportsJs = (await get("/reports.js")).text;
check("reports.js served contains the sliced-KPI aggregation", reportsJs.includes("reportData") && reportsJs.includes("reportState") && reportsJs.includes("bi.collected") && reportsJs.includes("bi.trust"));
check("reports.js served is under the 90KB upload cap", reportsJs.length < 90 * 1024, `${reportsJs.length} bytes`);
const stepartJs = (await get("/stepart.js")).text;
check("stepart.js served contains the step-art + sample-strip helper", stepartJs.includes("stepArtHtml") && stepartJs.includes("step-art") && stepartJs.includes("sample-strip"));
check("stepart.js served is under the 90KB upload cap", stepartJs.length < 90 * 1024, `${stepartJs.length} bytes`);
check("fin.js served contains the repeatable contact fields", finJs.includes("data-f-list") && finJs.includes("data-add-field"));
check("i18n.js served contains the Add email / Add phone / Add address keys", i18nPre.includes("addEmail") && i18nPre.includes("addPhone") && i18nPre.includes("addAddress"));
check("styles.css served contains the step-art styles", (await get("/styles.css")).text.includes(".step-art") && (await get("/styles.css")).text.includes("@keyframes floaty"));
check("app.js served contains the Log time action", appJs.includes("logTime") && appJs.includes("todaysLoggedTime"));
check("seed.js served contains matter hourlyRate values", seed.includes("hourlyRate") && seed.includes("350"));
check("finance.js served contains the rate-option engine", (await get("/finance.js")).text.includes("rateSource"));
check("app.js served contains Clio-order nav", appJs.includes('"today"') && appJs.includes('"manage"'));
const i18n = (await get("/i18n.js")).text;
check("i18n.js served contains FR strings", i18n.includes("Aujourd'hui") && i18n.includes("Bonjour") && i18n.includes("Priorités"));
// Connected apps must be live.
for (const url of ["https://docketca.vercel.app", "https://legal-help-app.vercel.app"]) {
  try {
    const r = await fetch(url, { redirect: "follow" });
    check(`${url} returns 200`, r.status === 200, `got ${r.status}`);
  } catch (e) {
    check(`${url} returns 200`, false, String(e).slice(0, 120));
  }
}
// Fix round (Dec 5 UAT): billing honesty, trust "All", modal footer,
// contact-email wrap, DocketCA Why link.
const stylesCss = (await get("/styles.css")).text;
check("styles.css served caps the modal to the viewport with a scrolling body (footer always visible)",
  stylesCss.includes("max-height: calc(100vh - 4rem)") && stylesCss.includes("overflow-y: auto; overflow-x: hidden; min-height: 0;"));
check("styles.css served makes textareas full-width block fields",
  stylesCss.includes(".field > textarea"));
check("styles.css served wraps long tokens in .facts dd (contact emails)",
  stylesCss.includes("overflow-wrap: anywhere"));
check("fin.js served aggregates trust when the filter is All (no first-matter fall-back)",
  finJs.includes('mod.accMatter === "All"') && finJs.includes("retainerSummary(C.state.trustTx)"));
check("fin.js served keeps the forecast value to weeks only with the date in the sub line",
  finJs.includes('fc.expected.weeks === 1 ? C.t("week") : C.t("weeks")') && finJs.includes('C.t("depletes")'));
check("fin.js served maps the address add-button to the addAddress key (old computed key gone)",
  finJs.includes('addresses: "addAddress"') && !finJs.includes('key.slice(1, -1)'));
const financeJs = (await get("/finance.js")).text;
check("finance.js served logs billable entries as Unbilled (never Invoiced at log time)",
  financeJs.includes('billing: finalStatus === "Billable" ? "Unbilled"'));
check("finance.js served counts Billed only for Paid/Invoiced billing in summarizeBI",
  financeJs.includes('(entryBilling(e) === "Paid" || entryBilling(e) === "Invoiced")) ? d : 0;'));
const reportsJs2 = (await get("/reports.js")).text;
check("reports.js served shows the Billed + Unbilled = total work value line",
  reportsJs2.includes('} = ${C.esc(C.t("totalWorkValue"))}'));
check("i18n.js served rewords the Why-panel DocketCA link (no specific-deadline promise)",
  i18n.includes("Open DocketCA — deadline, rule and financial views") && !i18n.includes("Open this deadline in DocketCA"));

// Fix round 2 (Dec 5 UAT): dialog horizontal overflow, entry status after
// billing, trust forecast drift, $0 trust rows.
check("styles.css served caps the modal horizontally (min-width 0 + viewport cap)",
  stylesCss.includes("min-width: 0; max-width: min(560px, calc(100vw - 1.6rem))"));
check("styles.css served wraps the modal footer and keeps dialogs from scrolling sideways",
  stylesCss.includes(".modal-foot { display: flex; flex-wrap: wrap;") && stylesCss.includes("overflow-x: hidden;"));
check("styles.css served keeps checkboxes inline beside their label",
  stylesCss.includes('.field > input:not([type="checkbox"]):not([type="radio"])'));
check("finance.js served exposes the unified entry display status",
  financeJs.includes("export function entryStatusKey"));
check("finance.js served anchors the trust forecast on the local date (day granularity)",
  financeJs.includes("today.getFullYear(), today.getMonth(), today.getDate()"));
check("fin.js served renders the entry display status in Time & expenses",
  finJs.includes("C.t(entryStatusKey(e))"));
check("fin.js served suppresses $0 trust rows in the ledger",
  finJs.includes(".filter((x) => x.amount !== 0)"));
check("app.js served renders the entry display status in the matter Time entries table and suppresses $0 trust rows",
  appJs.includes("entryStatusKey(e)") && appJs.includes("x.matterId === m.id && x.amount !== 0"));

// Fix round 5 (Dec 5 UAT): matter sample strip follows the entered client.
check("fin.js served threads the matter flow's entered client/area/fee/rate into the sample strip (no strip on Review)",
  finJs.includes('flow.kind === "matter" ? { clientId: d.client, practiceArea: d.customArea || d.practiceArea, feeArrangement: d.feeArrangement, hourlyRate: d.hourlyRate, noSample: flow.step === 3 }'));
check("stepart.js served lets the matter strip follow the flow's selected client",
  stepartJs.includes('opts.clientId && st.contacts.find((c) => c.id === opts.clientId)'));
// Fix round 6 (Dec 5, 2026, user-reported): the wizard's activity list
// was disconnected from Manage categories — a category added there never
// appeared in Step 2 of the New time entry wizard.
check("finance.js served exposes the shared category list (built-ins + customs) with rates",
  financeJs.includes("export function allCategories") && financeJs.includes("export function categoryRate"));
check("finance.js served accepts a custom category in buildTimeEntry when the caller passes the shared list",
  financeJs.includes("allowedCategories") && financeJs.includes("activityRate"));
check("app.js served renders the wizard Step 2 dropdown from the shared list",
  appJs.includes("allCategories(state)") && appJs.includes('id="wiz-category"'));
check("fin.js served captures a rate when adding a category and guards delete for categories in use",
  finJs.includes("newCategoryRate") && finJs.includes('C.t("categoryInUseEntries")') && finJs.includes('C.t("categoryInUseExpenses")'));
check("stepart.js served lets the time sample follow the selected activity",
  stepartJs.includes("opts.category") && stepartJs.includes("categoryRate(st, catName)"));
check("store.js served migrates legacy string custom categories to {name, rate}",
  store.includes("customCategories") && store.includes("rate: 0"));
// The live deployment must serve exactly this commit's files — byte identity,
// not just markers (the bare easylaw.vercel.app name belongs to another
// project, so the fallback alias is the live URL).
{
  const localRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
  const hash = (s) => createHash("md5").update(s).digest("hex");
  for (const f of ["/rules.js", "/finance.js", "/permissions.js", "/seed.js", "/store.js", "/i18n.js", "/app.js", "/fin.js", "/reports.js", "/stepart.js", "/styles.css", "/index.html"]) {
    const served = await get(f);
    const local = fs.readFileSync(path.join(localRoot, f.replace(/^\//, "")), "utf-8");
    check(`live ${f} byte-matches the local commit`, hash(served.text) === hash(local), `served ${served.text.length}B local ${local.length}B`);
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
