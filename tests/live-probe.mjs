// EasyLaw live probe — checks the deployed site answers and serves the app.
// Run: node tests/live-probe.mjs [url]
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
  stylesCss.includes("max-height: calc(100vh - 4rem)") && stylesCss.includes("overflow-y: auto; min-height: 0;"));
check("styles.css served makes textareas full-width block fields",
  stylesCss.includes(".field > textarea"));
check("styles.css served wraps long tokens in .facts dd (contact emails)",
  stylesCss.includes("overflow-wrap: anywhere"));
check("fin.js served aggregates trust when the filter is All (no first-matter fall-back)",
  finJs.includes('mod.accMatter === "All"') && finJs.includes("retainerSummary(C.state.trustTx)"));
check("fin.js served keeps the forecast value to weeks only with the date in the sub line",
  finJs.includes('${fc.expected.weeks} ${C.t("weeks")}`') && finJs.includes('C.t("depletes")'));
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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
