// EasyLaw regression suite — engine math, seed reconciliation, trust
// separation, permissions, links, i18n, Clio-map naming.
// Run: node tests/regression.mjs   (no dependencies)
import fs from "node:fs";
import {
  computeDeadline, computeDaysBefore, computeLimitation, buildChart,
  buildLimitation, iso, parseISO,
} from "../rules.js";
import { STRINGS } from "../i18n.js";
import { buildSeed, matterFinance, firmTotals, SEED_VERSION } from "../seed.js";
import {
  summarizeFinance, summarizeFinanceFull, summarizeBI, avgWeeklyFees, forecastRunway,
  retainerSummary, RATES, entryDollars, entryBilling, entryStatusKey, buildTimeEntry,
  findOverlap, fmtCAD, fmtHours, allCategories, customCategoryObjects, categoryRate,
} from "../finance.js";
import { canDo, LAWYER_ONLY_ACTIONS, roleLabelKey, canEditEntry } from "../permissions.js";
import { billableActivities, billTotalForLines, trustAlert, conflictSearch, allTransactions, REPORT_TYPES, openFlow, closeFlow, confirmFlow, handleInline, renderTime, renderAccounts, mod, flow, flowHtml } from "../fin.js";
import { reportData, reportState, setReportSlice } from "../reports.js";
import { stepArtHtml } from "../stepart.js";
import { cascadeRows } from "../rules.js";

let pass = 0, fail = 0;
function check(name, cond, extra = "") {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name} ${extra}`); }
}
const eq = (a, b) => a === b;

const appJs = fs.readFileSync(new URL("../app.js", import.meta.url), "utf-8");
const i18nJs = fs.readFileSync(new URL("../i18n.js", import.meta.url), "utf-8");
const seed = buildSeed();

// ---- 1. Rule 3.01 engine spot-checks (adapted from DocketCA) ----
{
  const r = computeDeadline(parseISO("2026-01-05"), 20, "ON"); // Mon trigger
  check("3.01 20d from Mon Jan 5 2026 -> Mon Jan 26 (25th is Sunday)", eq(iso(r.date), "2026-01-26"), `got ${iso(r.date)}`);
  check("3.01 steps explain exclude-first/include-last", r.steps.some((s) => /Exclude the first day/.test(s)));
}
{
  const r = computeDeadline(parseISO("2026-01-02"), 7, "ON"); // Fri trigger
  check("3.01 7d from Fri Jan 2 2026 -> Tue Jan 13 (weekends skipped)", eq(iso(r.date), "2026-01-13"), `got ${iso(r.date)}`);
  check("3.01 short period skips Saturday+Sunday", r.holidaysSkipped.some((h) => h.name === "Saturday"));
}
{
  const r = computeDeadline(parseISO("2026-01-05"), 20, "ON", "17:30");
  check("deemed service after 4pm -> deemed Jan 6", r.deemed && eq(iso(r.deemed), "2026-01-06"), `got ${r.deemed && iso(r.deemed)}`);
}
{
  const r = computeLimitation(parseISO("2024-12-06"), 2, "ON");
  check("2y limitation from Dec 6 2024 -> Mon Dec 7 2026 (6th is Sunday)", eq(iso(r.date), "2026-12-07"), `got ${iso(r.date)}`);
}
{
  const chart = buildChart("ON", { date: "2026-01-05", time: "12:00", event: "Service" });
  check("ON chart has 4 lines", chart.length === 4, `got ${chart.length}`);
  const byId = Object.fromEntries(chart.map((c) => [c.lineId, c]));
  check("ON defence 20d -> Jan 26", byId["on-defence"].dateISO === "2026-01-26", `got ${byId["on-defence"].dateISO}`);
  check("ON reply depends on defence (+10d)", byId["on-reply"].dateISO === "2026-02-05", `got ${byId["on-reply"].dateISO}`);
}

// ---- 2. Seed shape ----
check("seed version is 1", seed.version === 1 && SEED_VERSION === 1);
check("4 matters", seed.matters.length === 4, `got ${seed.matters.length}`);
check("6 contacts (4 clients + opposing counsel + 1 company)", seed.contacts.length === 6, `got ${seed.contacts.length}`);
check("12 time entries", seed.timeEntries.length === 12, `got ${seed.timeEntries.length}`);
check("5 invoices", seed.invoices.length === 5, `got ${seed.invoices.length}`);
check("3 payments", seed.payments.length === 3, `got ${seed.payments.length}`);
check("6 trust transactions", seed.trustTx.length === 6, `got ${seed.trustTx.length}`);
check("2 expenses", seed.expenses.length === 2, `got ${seed.expenses.length}`);
check("4 events (2 court dates, 1 meeting, 1 filing)",
  seed.events.length === 4
  && seed.events.filter((e) => e.kind === "Court date").length === 2
  && seed.events.filter((e) => e.kind === "Meeting").length === 1
  && seed.events.filter((e) => e.kind === "Filing").length === 1);
check("5 tasks (1 overdue, 1 done)", seed.tasks.length === 5
  && seed.tasks.filter((x) => x.status === "Done").length === 1
  && seed.tasks.filter((x) => x.status === "Open" && x.dueDate < iso(new Date())).length === 1);
check("8 documents (2 per matter)", seed.documents.length === 8, `got ${seed.documents.length}`);
check("4 client updates (1 draft per matter)", seed.clientUpdates.length === 4
  && seed.clientUpdates.every((u) => u.status === "Draft" && u.bodyEN && u.bodyFR));
check("each matter has an ON chart + 1 manual deadline",
  seed.matters.every((m) => {
    const dls = seed.deadlines.filter((x) => x.matterId === m.id);
    return dls.filter((x) => x.source === "chart").length === 4 && dls.filter((x) => x.source === "manual").length === 1;
  }));
check("chart deadlines match engine recomputation from the trigger",
  seed.matters.every((m) => {
    const fresh = buildChart(m.jur, m.trigger, new Set(), "en");
    return fresh.every((f) => seed.deadlines.some((x) => x.matterId === m.id && x.lineId === f.lineId && x.date === f.dateISO));
  }));
check("2 events + 1 task due today (Today view never empty)",
  seed.events.filter((e) => e.date === iso(new Date())).length === 2
  && seed.tasks.filter((x) => x.dueDate === iso(new Date()) && x.status === "Open").length === 1);

// ---- 3. Per-matter reconciliation (spec seed table, every line) ----
const fin = {};
for (const m of seed.matters) fin[m.id] = matterFinance(seed, m);
{
  const f = fin["m-0147"];
  check("M-0147 billed 6,600", f.billed === 6600, `got ${f.billed}`);
  check("M-0147 unbilled 1,000", f.unbilled === 1000, `got ${f.unbilled}`);
  check("M-0147 hours 23", f.hours === 23, `got ${f.hours}`);
  check("M-0147 remaining 13,400 (33%)", f.remaining === 13400 && f.pct === 33, `got ${f.remaining} ${f.pct}%`);
  check("M-0147 collected 2,000 / outstanding 4,600", f.collected === 2000 && f.outstanding === 4600, `got ${f.collected}/${f.outstanding}`);
  check("M-0147 trust 3,000 (5,000 - 2,000)", f.trust.balance === 3000 && f.trust.received === 5000 && f.trust.used === 2000);
  check("M-0147 time lines price by activity rate", f.entries.find((e) => e.category === "Research").hours === 10 && entryDollars(f.entries.find((e) => e.category === "Research")) === 3000);
}
{
  const f = fin["m-0151"];
  check("M-0151 billed 3,500 (fixed fee invoiced)", f.billed === 3500 && f.fixedFeeInvoiced === 3500, `got ${f.billed}`);
  check("M-0151 unbilled 0, hours 0 (time non-billable by arrangement)", f.unbilled === 0 && f.hours === 0, `got ${f.unbilled}/${f.hours}`);
  check("M-0151 remaining 0 (100%)", f.remaining === 0 && f.pct === 100, `got ${f.remaining} ${f.pct}%`);
  check("M-0151 collected 3,500 / outstanding 0", f.collected === 3500 && f.outstanding === 0);
  check("M-0151 trust 1,500 (2,000 - 500)", f.trust.balance === 1500);
  check("M-0151 time entries are $0 by arrangement", f.entries.every((e) => e.status === "Non-billable" && entryDollars(e) === 0));
}
{
  const f = fin["m-0155"];
  check("M-0155 billed 4,400", f.billed === 4400, `got ${f.billed}`);
  check("M-0155 unbilled 600", f.unbilled === 600, `got ${f.unbilled}`);
  check("M-0155 hours 16", f.hours === 16, `got ${f.hours}`);
  check("M-0155 remaining 3,600 (55%)", f.remaining === 3600 && f.pct === 55, `got ${f.remaining} ${f.pct}%`);
  check("M-0155 collected 2,000 / outstanding 2,400", f.collected === 2000 && f.outstanding === 2400);
  check("M-0155 trust 2,500 (4,000 - 1,500)", f.trust.balance === 2500);
}
{
  const f = fin["m-0160"];
  check("M-0160 billed 0, budget 0, pct 0 (no fee budget)", f.billed === 0 && f.pct === 0, `got ${f.billed} ${f.pct}%`);
  check("M-0160 unbilled 2,000, hours 6", f.unbilled === 2000 && f.hours === 6, `got ${f.unbilled}/${f.hours}`);
  check("M-0160 collected 0 / outstanding 0", f.collected === 0 && f.outstanding === 0);
  check("M-0160 trust 0 (none)", f.trust.balance === 0 && f.trust.received === 0);
}

// ---- 4. Firm totals (spec) ----
{
  const t = firmTotals(seed);
  check("firm billed 14,500", t.billed === 14500, `got ${t.billed}`);
  check("firm unbilled time 3,600", t.unbilled === 3600, `got ${t.unbilled}`);
  check("firm total work value 18,100", t.totalWorkValue === 18100, `got ${t.totalWorkValue}`);
  check("firm recorded hours 45", t.recordedHours === 45, `got ${t.recordedHours}`);
  check("firm total hours 52 (incl. 7 non-billable)", t.totalHours === 52 && t.nonBillHours === 7, `got ${t.totalHours}/${t.nonBillHours}`);
  check("firm utilization 87%", t.utilization === 87, `got ${t.utilization}`);
  check("firm collected 7,500", t.collected === 7500, `got ${t.collected}`);
  check("firm outstanding 7,000", t.outstanding === 7000, `got ${t.outstanding}`);
  check("firm invoiced 14,500 = collected + outstanding", t.invoiced === 14500 && t.invoiced === t.collected + t.outstanding, `got ${t.invoiced}`);
  check("payments total equals collected", t.paymentsTotal === t.collected, `got ${t.paymentsTotal}`);
  check("firm trust received 11,000 / used 4,000 / balance 7,000",
    t.trust.received === 11000 && t.trust.used === 4000 && t.trust.balance === 7000,
    `got ${t.trust.received}/${t.trust.used}/${t.trust.balance}`);
  check("per-matter billed sums to firm billed",
    seed.matters.reduce((a, m) => a + matterFinance(seed, m).billed, 0) === t.billed);
  check("per-matter trust balances sum to firm trust balance",
    seed.matters.reduce((a, m) => a + matterFinance(seed, m).trust.balance, 0) === t.trust.balance);
}

// ---- 5. Ledger identities (per matter, via finance.js directly) ----
for (const m of seed.matters) {
  const entries = seed.timeEntries.filter((e) => e.matterId === m.id);
  const s = summarizeFinance(entries, m.budget, 0);
  check(`${m.number}: billed + unbilled = total work value (time)`, s.billed + s.unbilled === s.total);
  check(`${m.number}: category hours sum to recorded hours`,
    Object.values(s.byCat).reduce((a, c) => a + c.hours, 0) === s.hours);
  check(`${m.number}: hours = billed + unbilled hours`, s.hours === s.billedHours + s.unbilledHours);
}
check("invoice totals equal their billable line amounts (except fixed-fee INV-003)",
  seed.invoices.every((inv) => {
    if (inv.fixedFee) return inv.total === inv.fixedFee;
    return inv.total === inv.lines.reduce((a, id) => {
      const e = seed.timeEntries.find((x) => x.id === id);
      return a + (e ? entryDollars(e) : 0);
    }, 0);
  }));
check("every Paid invoice has a matching payment", seed.invoices.filter((i) => i.status === "Paid").every((i) => seed.payments.some((p) => p.invoiceId === i.id && p.amount === i.total)));

// ---- 6. Trust separation (hard rule) ----
check("trust never enters billed", firmTotals(seed).billed === 14500 && firmTotals(seed).trust.balance === 7000);
check("trust never enters collected/outstanding", firmTotals(seed).collected + firmTotals(seed).outstanding === 14500);
check("trust never enters budget remaining", seed.matters.every((m) => matterFinance(seed, m).remaining === m.budget - matterFinance(seed, m).billed));
check("no trustTx type other than Received/Used/Replenished", seed.trustTx.every((x) => ["Received", "Used", "Replenished"].includes(x.type)));
check("retainerSummary: received - used = balance", (() => {
  const r = retainerSummary(seed.trustTx);
  return r.balance === r.received - r.used;
})());

// ---- 7. Finance engine spot-checks ----
check("RATES: Research 300, Court prep 400, Client comm 250, Drafting 400, Admin 200",
  RATES.Research === 300 && RATES["Court prep"] === 400 && RATES["Client comm"] === 250 && RATES.Drafting === 400 && RATES.Admin === 200);
check("entryDollars: Non-billable is $0", entryDollars({ status: "Non-billable", category: "Research", hours: 5 }) === 0);
check("entryBilling: Billable without billing -> Unbilled (never Invoiced at log time)", entryBilling({ status: "Billable" }) === "Unbilled");
check("buildTimeEntry rejects future date", buildTimeEntry({ matter: seed.matters[0], category: "Research", item: "x", date: "2999-01-01", durationMin: 60, owner: "u-tremblay", today: iso(new Date()) }).ok === false);
check("buildTimeEntry rejects end before start", buildTimeEntry({ matter: seed.matters[0], category: "Research", item: "x", date: iso(new Date()), startMin: 600, endMin: 540, owner: "u-tremblay" }).ok === false);
check("buildTimeEntry: fixed-fee matter time is Non-billable by arrangement",
  (() => {
    const r = buildTimeEntry({ matter: seed.matters[1], category: "Research", item: "x", date: iso(new Date()), durationMin: 60, owner: "u-patel" });
    return r.ok && r.entry.status === "Non-billable" && r.entry.byArrangement === "Fixed fee";
  })());
check("findOverlap warns on overlapping same-day ranges",
  findOverlap(
    [{ owner: "u-tremblay", date: "2026-12-05", startMin: 600, endMin: 660 }],
    { owner: "u-tremblay", date: "2026-12-05", startMin: 630, endMin: 700 }) !== null);
check("fmtCAD rounds and formats", fmtCAD(14500) === "$14,500");
check("fmtHours trims .0", fmtHours(23) === "23 h" && fmtHours(1.5) === "1.5 h");
check("forecastRunway: no burn -> null", forecastRunway(1000, 0).expected === null);
check("avgWeeklyFees: no billable -> 0", avgWeeklyFees([]) === 0);

// ---- 8. Permissions ----
check("lawyer-only actions are the five (four from DocketCA + writeOff)",
  LAWYER_ONLY_ACTIONS.length === 5
  && ["approveReplenishment", "verifyCritical", "acceptRuleChange", "approveSuggestion", "writeOff"].every((a) => LAWYER_ONLY_ACTIONS.includes(a)));
check("clerk blocked from lawyer-only actions", LAWYER_ONLY_ACTIONS.every((a) => canDo("Law Clerk", a) === false));
check("lawyer can do lawyer-only actions", LAWYER_ONLY_ACTIONS.every((a) => canDo("Lawyer", a) === true));
check("clerk can do working flows", canDo("Law Clerk", "addMatter") === true);
check("lawyer edits any entry; others only their own",
  canEditEntry("Lawyer", "u-patel", "u-tremblay") === true
  && canEditEntry("Paralegal", "u-patel", "u-patel") === true
  && canEditEntry("Paralegal", "u-tremblay", "u-patel") === false);
check("roleLabelKey maps all seed roles", ["Lawyer", "Paralegal", "Law Clerk"].every((r) => roleLabelKey(r)));

// ---- 9. Connected apps links (Settings/Manage view, §15) ----
check("DocketCA link present with exact href + target=_blank",
  appJs.includes('href="https://docketca.vercel.app" target="_blank"'));
check("Legal Help link present with exact href + target=_blank",
  appJs.includes('href="https://legal-help-app.vercel.app" target="_blank"'));
check("links are labelled with destination + what it does (not bare URLs)",
  appJs.includes("docketca.vercel.app") && appJs.includes("legal-help-app.vercel.app")
  && i18nJs.includes("docketcaDesc") && i18nJs.includes("legalHelpDesc"));

// ---- 10. i18n coverage (shell keys, EN + FR) ----
{
  const enKeys = Object.keys(STRINGS.en).sort();
  const frKeys = Object.keys(STRINGS.fr).sort();
  check("EN and FR have identical key sets", JSON.stringify(enKeys) === JSON.stringify(frKeys),
    `en-only: ${enKeys.filter((k) => !frKeys.includes(k))} fr-only: ${frKeys.filter((k) => !enKeys.includes(k))}`);
  check("no empty translations", Object.values(STRINGS.en).every((v) => typeof v === "string" && v.trim().length > 0)
    && Object.values(STRINGS.fr).every((v) => typeof v === "string" && v.trim().length > 0));
  check("FR differs from EN on the keys that must differ (greeting, banner, connected-apps copy)",
    ["greetingMorning", "greetingEvening", "demoBanner", "connectedAppsIntro", "docketcaDesc", "legalHelpDesc", "todaysAgenda", "navToday"].every((k) => STRINGS.en[k] !== STRINGS.fr[k]));
  for (const k of ["navToday", "navMatters", "navContacts", "navManage", "today", "greetingMorning", "greetingAfternoon", "greetingEvening", "priorities", "yourTasks", "notifications", "todaysAgenda", "demoBanner", "connectedApps", "docketcaDesc", "legalHelpDesc"]) {
    check(`i18n key present: ${k}`, k in STRINGS.en && k in STRINGS.fr);
  }
}

// ---- 11. Clio map alignment (names + deliberate exclusions) ----
check("shell uses Today, not Dashboard, as the module name",
  !("navDashboard" in STRINGS.en) && "navToday" in STRINGS.en && appJs.includes('id: "today"'));
check("shell uses Manage, not Settings, as the nav name",
  !("navSettings" in STRINGS.en) && "navManage" in STRINGS.en);
check("no Grow / Work upsell in the shell (code, comments stripped)", (() => {
  const strip = (s) => s.replace(/\/\/.*$/gm, "");
  return !/Grow|Online payments/.test(strip(appJs)) && !/Grow|Online payments/.test(strip(i18nJs));
})());
check("nav order is Clio order (Today, Calendar, Inbox, Matters, Contacts, Documents, Manage — all built)",
  (() => {
    const ids = [...appJs.matchAll(/\{ id: "(\w+)", key: "nav\w+", href: "#\/\w+", built: (true|false) \}/g)].map((m) => [m[1], m[2] === "true"]);
    const built = ids.filter(([, b]) => b).map(([id]) => id);
    return JSON.stringify(built) === JSON.stringify(["today", "calendar", "inbox", "matters", "contacts", "documents", "manage"])
      && JSON.stringify(ids.map(([id]) => id)) === JSON.stringify(["today", "calendar", "inbox", "matters", "contacts", "documents", "manage"]);
  })());
check("unbuilt nav items exist for Agent 2 (Calendar, Inbox, Documents)",
  appJs.includes('id: "calendar"') && appJs.includes('id: "inbox"') && appJs.includes('id: "documents"'));
{
  const qb = fs.readFileSync(new URL("../QUALITY-BAR.md", import.meta.url), "utf-8");
  check("QUALITY-BAR records Clio alignment (adopted + not adopted)", qb.includes("Clio map alignment") && qb.includes("Deliberately not adopted"));
  check("QUALITY-BAR carries the Clio open item", qb.includes("Clio trial flows"));
}

// ---- 12. Rate options (EasyLaw engine change) ----
check("seed matters carry hourlyRate (M-0147 350, M-0155 300, fixed/contingency null)",
  seed.matters.find((m) => m.id === "m-0147").hourlyRate === 350
  && seed.matters.find((m) => m.id === "m-0155").hourlyRate === 300
  && seed.matters.find((m) => m.id === "m-0151").hourlyRate === null
  && seed.matters.find((m) => m.id === "m-0160").hourlyRate === null);
check("seed entries carry no stored rate (activity-rate fallback governs)",
  seed.timeEntries.every((e) => e.rate === undefined && e.rateSource === undefined));
check("entryDollars prefers an explicit stored rate",
  entryDollars({ status: "Billable", category: "Research", hours: 2, rate: 350, rateSource: "Matter" }) === 700);
check("entryDollars falls back to the activity rate table without a stored rate",
  entryDollars({ status: "Billable", category: "Research", hours: 2 }) === 600);
check("entryDollars ignores a stored rate on Non-billable entries",
  entryDollars({ status: "Non-billable", category: "Research", hours: 2, rate: 350 }) === 0);
{
  const m147 = seed.matters.find((m) => m.id === "m-0147");
  const today = iso(new Date());
  const base = { matter: m147, category: "Research", item: "Test research", date: today, durationMin: 120, owner: "u-tremblay", today };
  const act = buildTimeEntry({ ...base });
  check("rate option Activity (default): rate 300, source Activity", act.ok && act.entry.rate === 300 && act.entry.rateSource === "Activity", JSON.stringify(act.entry || act));
  const mat = buildTimeEntry({ ...base, rateOption: "matter" });
  check("rate option Matter: rate 350 (matter hourlyRate), source Matter", mat.ok && mat.entry.rate === 350 && mat.entry.rateSource === "Matter");
  check("rate option Matter: amount is hours x matter rate", mat.ok && entryDollars(mat.entry) === 700);
  const cus = buildTimeEntry({ ...base, rateOption: "custom", customRate: 275 });
  check("rate option Custom: rate 275, source Custom, amount 550", cus.ok && cus.entry.rate === 275 && cus.entry.rateSource === "Custom" && entryDollars(cus.entry) === 550);
  check("rate option Custom 0 rejected", buildTimeEntry({ ...base, rateOption: "custom", customRate: 0 }).error === "twErrRate");
  check("rate option Custom negative rejected", buildTimeEntry({ ...base, rateOption: "custom", customRate: -50 }).error === "twErrRate");
  const m151 = seed.matters.find((m) => m.id === "m-0151");
  check("rate option Matter on a fixed-fee matter rejected (no matter rate)",
    buildTimeEntry({ matter: m151, category: "Research", item: "x", date: today, durationMin: 60, owner: "u-patel", today, rateOption: "matter" }).error === "twErrNoMatterRate");
  const ff = buildTimeEntry({ matter: m151, category: "Research", item: "Title review", date: today, durationMin: 120, owner: "u-patel", today, rateOption: "custom", customRate: 400 });
  check("fixed-fee matter: new time is Non-billable by arrangement, $0, regardless of rate choice",
    ff.ok && ff.entry.status === "Non-billable" && ff.entry.byArrangement === "Fixed fee" && entryDollars(ff.entry) === 0);
  const m160 = seed.matters.find((m) => m.id === "m-0160");
  const cc = buildTimeEntry({ matter: m160, category: "Drafting", item: "x", date: today, durationMin: 60, owner: "u-nair", today });
  check("contingency matter: new time Non-billable by arrangement, $0",
    cc.ok && cc.entry.status === "Non-billable" && cc.entry.byArrangement === "Contingency" && entryDollars(cc.entry) === 0);
  const bill = buildTimeEntry({ ...base, status: "Billable" });
  check("Billable entry lands in the Unbilled bucket (Invoiced only when a bill is generated)", bill.ok && bill.entry.billing === "Unbilled");
  const unb = buildTimeEntry({ ...base, status: "Unbilled" });
  check("Unbilled entry lands in the Unbilled bucket", unb.ok && unb.entry.billing === "Unbilled");
}
check("seed reconciliation unchanged after the engine change (firm billed still 14,500)",
  firmTotals(seed).billed === 14500 && firmTotals(seed).unbilled === 3600 && firmTotals(seed).trust.balance === 7000);

// ---- 13. Wizard entry points (shell) ----
check("Create menu is in Clio order with New time entry first",
  appJs.indexOf('"newTimeEntry"') < appJs.indexOf('"newEvent"')
  && appJs.indexOf('"newEvent"') < appJs.indexOf('"newTask"')
  && appJs.indexOf('"newTask"') < appJs.indexOf('"newMatter"')
  && appJs.indexOf('"newNote"') < appJs.indexOf('"newBill"'));
check("Create menu: all eleven items built (no placeholders)", (() => {
  const start = appJs.indexOf("const CREATE_ITEMS");
  const block = appJs.slice(start, appJs.indexOf("];", start));
  return (block.match(/built: true/g) || []).length === 11 && (block.match(/built: false/g) || []).length === 0;
})());
check("Today has a prominent Log time action opening the same wizard",
  appJs.includes('class="primary-btn" data-action="open-time-wizard"'));
check("wizard is openable from Time & expenses with no changes (window.openTimeWizard)",
  appJs.includes("window.openTimeWizard = openTimeWizard"));
check("wizard confirm stores rate + rateSource and lands the entry in the ledger",
  appJs.includes("state.timeEntries.push({ ...res.entry, matterId: c.matter.id })"));
check("clerk can log time: no role gate on the wizard",
  appJs.includes("The clerk CAN log time") && !/canDo\([^)]*logTime/.test(appJs));
check("wizard i18n keys present EN+FR",
  ["newTimeEntry", "logTime", "todaysLoggedTime", "stepMatter", "stepActivity", "stepTime", "stepReview", "activityRate", "matterRate", "customRate", "startTimer", "stopTimer", "nonBillableByArrangement"].every((k) => k in STRINGS.en && k in STRINGS.fr));

// ---- 14. Phase 2 modules (fin.js) ----
const finJs = fs.readFileSync(new URL("../fin.js", import.meta.url), "utf-8");
check("bill generation: Singh (c-singh) has 2 billable lines (1,000 time + 250 expense) = 1,250",
  (() => {
    const lines = billableActivities(seed, "c-singh");
    return lines.length === 2 && billTotalForLines(lines) === 1250;
  })(), JSON.stringify(billableActivities(seed, "c-singh")));
check("bill generation: Rossi has 2 billable lines (600 research + 45 courier) = 645",
  billableActivities(seed, "c-rossi").length === 2 && billTotalForLines(billableActivities(seed, "c-rossi")) === 645);
check("bill generation: Adeyemi (fixed fee) has no billable lines — time is $0 by arrangement",
  billableActivities(seed, "c-adeyemi").length === 0);
check("bill generation: Nguyen (contingency) has 2 billable lines (1,200 + 800) = 2,000",
  billTotalForLines(billableActivities(seed, "c-nguyen")) === 2000);
check("bill generation: firm-wide billable lines total 3,895 (1,250 + 645 + 2,000)",
  ["c-singh", "c-adeyemi", "c-rossi", "c-nguyen"].reduce((a, c) => a + billTotalForLines(billableActivities(seed, c)), 0) === 3895);
check("trust alerts: M-0147 40% used -> ok; M-0155 37.5% -> ok; M-0151 25% -> ok",
  trustAlert(seed, "m-0147").level === "ok" && trustAlert(seed, "m-0155").level === "ok" && trustAlert(seed, "m-0151").level === "ok");
check("trust alert: 75% used -> watch, 90% used -> urgent (synthetic)",
  (() => {
    const s = structuredClone(seed);
    s.trustTx = [
      { id: "x1", matterId: "m-0147", client: "c-singh", date: "2026-01-01", type: "Received", amount: 4000, note: "" },
      { id: "x2", matterId: "m-0147", client: "c-singh", date: "2026-01-02", type: "Used", amount: 3000, note: "" },
    ];
    const w = trustAlert(s, "m-0147");
    s.trustTx[1].amount = 3600;
    const u = trustAlert(s, "m-0147");
    return w.level === "watch" && w.usedPct === 75 && u.level === "urgent" && u.usedPct === 90;
  })());
check("trust alert: no trust -> none, never revenue",
  trustAlert(seed, "m-0160").level === "none" && trustAlert(seed, "m-0160").balance === 0);
check("conflict search: 'Singh' finds the contact and the matter",
  (() => {
    const r = conflictSearch(seed, "Singh");
    return r.contacts.some((c) => c.name === "Harpreet Singh") && r.matters.some((m) => m.id === "m-0147");
  })());
check("conflict search: 'Maple' finds the company and the matter",
  conflictSearch(seed, "Maple").contacts.some((c) => c.name === "Maple Developments Ltd.")
  && conflictSearch(seed, "Maple").matters.some((m) => m.id === "m-0147"));
check("conflict search: short query returns nothing", conflictSearch(seed, "S").contacts.length === 0);
check("conflict search: no match returns empty", conflictSearch(seed, "Zzznope").contacts.length === 0 && conflictSearch(seed, "Zzznope").matters.length === 0);
check("allTransactions: 3 payments + 6 trust + 2 expenses = 11 movements",
  allTransactions(seed).length === 11);
check("allTransactions: trust movements never counted as revenue (payments total 7,500 = collected)",
  allTransactions(seed).filter((x) => x.kind === "payment").reduce((a, x) => a + x.amount, 0) === 7500);
check("reports: Clio's 12 report types present", REPORT_TYPES.length === 12
  && ["receivable", "billingHistory", "client", "creditNotes", "matterProductivity", "payment", "paymentsCollected", "productivity", "revenue", "tax", "timeEntries", "trust"].every((r) => REPORT_TYPES.includes(r)));
check("fin.js renders all 15 module views (Reports lives in reports.js, re-exported)", ["renderCalendar", "renderInbox", "renderDocuments", "renderTasks", "renderTime", "renderInvoices", "renderAccounts", "renderDocketing", "renderUpdates"].every((f) => finJs.includes(`export function ${f}`)) && finJs.includes("renderReports") && fs.readFileSync(new URL("../reports.js", import.meta.url), "utf-8").includes("export function renderReports"));
check("fin.js has the DocketCA + Legal Help links with exact hrefs + target=_blank",
  finJs.includes('DOCKETCA_URL = "https://docketca.vercel.app"') && finJs.includes('LEGALHELP_URL = "https://legal-help-app.vercel.app"')
  && finJs.includes('target="_blank"'));
check("fin.js carries the DEMO notice on rule sets and dates",
  finJs.includes("DEMO_NOTICE") && finJs.includes("demoRuleSets"));
check("fin.js enforces the lawyer gates (approveReplenishment, verifyCritical, acceptRuleChange, approveSuggestion, writeOff)",
  ["approveReplenishment", "verifyCritical", "acceptRuleChange", "approveSuggestion", "writeOff"].every((a) => finJs.includes(`gate(C, "${a}")`)));
check("fin.js enforces owner-or-lawyer on entry edit/delete",
  finJs.includes("canEditEntry(C.me().role, e.owner, C.state.currentUserId)"));
check("fin.js trust copy states the hard rule (never revenue, never budget)",
  finJs.includes("trustNeverRevenue") && i18nJs.includes("Trust is never revenue and never budget"));
check("routes exist for every Phase 2 module in app.js",
  ["calendar", "inbox", "documents", "tasks", "time", "invoices", "accounts", "docketing", "updates", "reports"].every((v) => appJs.includes(`parts[0] === "${v}"`)));
check("header Start timer exists and stops into the wizard",
  appJs.includes("header-timer-btn") && appJs.includes("stopHeaderTimer") && appJs.includes("openTimeWizard({ hours:"));
check("Phase 2 i18n keys present EN+FR",
  ["calMonth", "inboxPortals", "noClientPortals", "docRecents", "allTasks", "timeExpenses", "generateBills", "tabTrustRequests", "accountsExplainer", "trustNeverRevenue", "docketing", "clientUpdates", "reportCreditNotes", "noCreditNotes", "needsLawyer", "conflictChecks", "manageTags", "startTimerHeader"].every((k) => k in STRINGS.en && k in STRINGS.fr));
check("cascade preview: moving M-0147's trigger +7 days moves its chart deadlines",
  (() => {
    const m = seed.matters.find((x) => x.id === "m-0147");
    // cascadeRows reads deadline.dateISO (DocketCA shape); EasyLaw stores
    // `date` — the UI normalizes at the call site, so the suite does too.
    const dls = seed.deadlines.map((x) => ({ ...x, dateISO: x.dateISO || x.date }));
    const { rows } = cascadeRows(dls, m.id, m.trigger, { date: "2026-12-20", time: m.trigger.time, event: m.trigger.event }, "ON", "en");
    return rows.length === 4 && rows.every((r) => r.newDateISO > r.oldDateISO);
  })());
check("seed reconciliation still holds after Phase 2 (billed 14,500 / collected 7,500 / outstanding 7,000 / trust 7,000)",
  firmTotals(seed).billed === 14500 && firmTotals(seed).collected === 7500 && firmTotals(seed).outstanding === 7000 && firmTotals(seed).trust.balance === 7000);
check("fin.js stays under the 90KB single-file upload cap (Reports split out in Phase 3)",
  finJs.length < 90 * 1024, `${finJs.length} bytes`);

// ---- 15. Phase 3: sliced Report KPIs, step art + samples, repeatable contacts ----
{
  const mockC = { state: seed, t: (k) => STRINGS.en[k] ?? k, esc: (s) => String(s ?? ""), lang: "en" };
  // Default slice: KPIs equal the firm figures (spec seed table).
  setReportSlice({ lawyer: "All", area: "All", matter: "All", period: 365 });
  let rd = reportData(mockC);
  check("reports KPI default slice: collected 7,500 / outstanding 7,000",
    rd.bi.collected === 7500 && rd.bi.outstanding === 7000, `got ${rd.bi.collected}/${rd.bi.outstanding}`);
  check("reports KPI default slice: unbilled 3,600 / trust 7,000 / billed 14,500 (fixed fee included)",
    rd.bi.unbilled === 3600 && rd.bi.trust === 7000 && rd.bi.rows.reduce((a, r) => a + r.billed, 0) === 14500,
    `got ${rd.bi.unbilled}/${rd.bi.trust}/${rd.bi.rows.reduce((a, r) => a + r.billed, 0)}`);
  check("reports KPI default slice: utilization 87% = 45 recorded / 52 total hours",
    rd.bi.utilization === 87 && rd.bi.recordedHours === 45 && rd.bi.totalHours === 52, `got ${rd.bi.utilization}% ${rd.bi.recordedHours}/${rd.bi.totalHours}`);
  check("reports KPI default slice: M-0151 row billed 3,500 (fixed fee) / remaining 0 / 100%",
    rd.bi.rows.find((r) => r.matter.id === "m-0151").billed === 3500
    && rd.bi.rows.find((r) => r.matter.id === "m-0151").remaining === 0
    && rd.bi.rows.find((r) => r.matter.id === "m-0151").pct === 100);
  // Matter slice: KPIs equal that matter's figures (the pinned regression).
  setReportSlice({ matter: "m-0147" });
  rd = reportData(mockC);
  check("reports KPI matter slice m-0147: one row, collected 2,000 / outstanding 4,600",
    rd.bi.rows.length === 1 && rd.bi.collected === 2000 && rd.bi.outstanding === 4600, `got ${rd.bi.collected}/${rd.bi.outstanding}`);
  check("reports KPI matter slice m-0147: unbilled 1,000 / trust 3,000 / billed 6,600",
    rd.bi.unbilled === 1000 && rd.bi.trust === 3000 && rd.bi.rows[0].billed === 6600, `got ${rd.bi.unbilled}/${rd.bi.trust}/${rd.bi.rows[0].billed}`);
  check("reports KPI matter slice m-0147: utilization 92% = 23 recorded / 25 total hours",
    rd.bi.utilization === 92 && rd.bi.recordedHours === 23 && rd.bi.totalHours === 25, `got ${rd.bi.utilization}%`);
  setReportSlice({ matter: "m-0151" });
  rd = reportData(mockC);
  check("reports KPI matter slice m-0151 (fixed fee): collected 3,500 / outstanding 0 / unbilled 0 / trust 1,500",
    rd.bi.collected === 3500 && rd.bi.outstanding === 0 && rd.bi.unbilled === 0 && rd.bi.trust === 1500,
    `got ${rd.bi.collected}/${rd.bi.outstanding}/${rd.bi.unbilled}/${rd.bi.trust}`);
  // Area slice: Litigation is only m-0147, so it matches that matter.
  setReportSlice({ matter: "All", area: "Litigation" });
  rd = reportData(mockC);
  check("reports KPI area slice Litigation matches m-0147 (collected 2,000 / outstanding 4,600 / trust 3,000)",
    rd.bi.collected === 2000 && rd.bi.outstanding === 4600 && rd.bi.trust === 3000);
  // Period slice: all seed dates are within 30 days, so figures are unchanged.
  setReportSlice({ area: "All", period: 30 });
  rd = reportData(mockC);
  check("reports KPI period 30d: seed figures unchanged (collected 7,500 / unbilled 3,600 / trust 7,000)",
    rd.bi.collected === 7500 && rd.bi.unbilled === 3600 && rd.bi.trust === 7000);
  // Reset the shared slice state for anything that runs after this suite.
  setReportSlice({ lawyer: "All", area: "All", matter: "All", period: 365 });
  check("report slice state resets to All / 365", reportState.slice.matter === "All" && reportState.slice.period === 365);
}
{
  // Step art + sample strips (Gap 1): every step of the four core flows
  // renders its own background + the sample strip, with computed values.
  const artC = { state: seed, t: (k) => STRINGS.en[k] ?? k, esc: (s) => String(s ?? ""), lang: "en" };
  for (const [kind, steps] of [["time", 4], ["matter", 3], ["bill", 3], ["task", 3]]) {
    for (let s = 1; s <= steps; s++) {
      const html = stepArtHtml(artC, kind, s);
      check(`step art: ${kind} step ${s} renders its background + sample strip`,
        html.includes('class="step-art ') && html.includes('class="sample-strip"') && html.includes("sample-chip"));
    }
  }
  check("step art: time steps each have their own gradient class",
    (() => {
      const classes = [1, 2, 3, 4].map((s) => (stepArtHtml(artC, "time", s).match(/step-art (art-\w)/) || [])[1]);
      return new Set(classes).size === 4;
    })());
  check("step art: time sample shows the computed sample (M-2026-0147, Research, 2 h, $600)",
    stepArtHtml(artC, "time", 1).includes("M-2026-0147") && stepArtHtml(artC, "time", 3).includes("$600") && stepArtHtml(artC, "time", 2).includes("Research"));
  check("step art: bill sample shows Singh, 2 billable lines, $1,250",
    stepArtHtml(artC, "bill", 1).includes("Harpreet Singh") && stepArtHtml(artC, "bill", 1).includes("2 billable lines") && stepArtHtml(artC, "bill", 1).includes("$1,250"));
  check("step art: matter sample shows the client + Hourly $350/h",
    stepArtHtml(artC, "matter", 1).includes("Harpreet Singh") && stepArtHtml(artC, "matter", 2).includes("$350/h"));
  check("step art: task sample shows the first task + its matter",
    stepArtHtml(artC, "task", 1).includes("Draft affidavit of documents") && stepArtHtml(artC, "task", 1).includes("M-2026-0147"));
  check("step art: flows without step art render nothing (event)",
    stepArtHtml(artC, "event", 1) === "" && stepArtHtml(artC, "contact", 1) === "");
  check("time wizard calls stepArtHtml per step (no sample strip on Review, strip follows the selected activity)",
    appJs.includes('stepArtHtml({ state, t, esc, lang }, "time", wizard.step, { category: wizard.category, noSample: wizard.step === 4 })'));
  check("fin.js flows call stepArtHtml per step (bill passes the selected client + no strip on Review)",
    finJs.includes("stepArtHtml(C, flow.kind, flow.step,") && finJs.includes('{ clientId: d.clientId, noSample: flow.step === 3 }'));
  const css = fs.readFileSync(new URL("../styles.css", import.meta.url), "utf-8");
  check("step-art CSS exists (gradients, floaty animation, sample strip, repeat rows)",
    css.includes(".step-art") && css.includes("@keyframes floaty") && css.includes(".sample-strip")
    && css.includes(".art-a") && css.includes(".art-d") && css.includes(".repeat-row"));
}
{
  // Repeatable contact fields (Gap 3): Add email / Add phone / Add address.
  check("contact form has repeatable email/phone/address rows",
    finJs.includes('data-f-list=') && finJs.includes('data-add-field=') && finJs.includes('data-del-row='));
  check("contact repeat i18n keys present EN+FR",
    ["addEmail", "addPhone", "addAddress", "address", "sampleLabel"].every((k) => k in STRINGS.en && k in STRINGS.fr));
  const cState = structuredClone(seed);
  const mockFlowC = {
    state: cState, save() {}, setFlash() {}, render() {},
    t: (k) => STRINGS.en[k] ?? k, todayISO: () => iso(new Date()),
    matterById: (id) => cState.matters.find((m) => m.id === id),
    contactById: (id) => cState.contacts.find((c) => c.id === id),
    userById: (id) => cState.users.find((u) => u.id === id),
    me: () => cState.users[0],
  };
  openFlow("contact", { kind: "Person", firstName: "Test", lastName: "Person", role: "Client",
    emails: ["a@example.ca", "b@example.ca"], phones: ["416-555-0001", "416-555-0002"],
    addresses: ["1 Main St", "2 Second St"] });
  confirmFlow(mockFlowC);
  const nc = cState.contacts.find((c) => c.name === "Test Person");
  check("contact create stores 2 emails / 2 phones / 2 addresses as arrays",
    !!nc && nc.emails.length === 2 && nc.phones.length === 2 && nc.addresses.length === 2,
    nc ? JSON.stringify(nc) : "not created");
  check("contact create keeps scalar email/phone as the first values (seed-shaped views keep working)",
    !!nc && nc.email === "a@example.ca" && nc.phone === "416-555-0001");
  check("seed reconciliation unchanged after the contact create",
    firmTotals(cState).billed === 14500 && firmTotals(cState).collected === 7500);
}

// ---- 16. Fix round (Dec 5, 2026 UAT): billing honesty, trust "All",
// modal footer, contact-email wrap, DocketCA Why link ----
{
  const today = iso(new Date());
  const m147 = seed.matters.find((m) => m.id === "m-0147");
  const mockC = (s) => ({
    state: s, save() {}, setFlash() {}, render() {},
    t: (k) => STRINGS.en[k] ?? k, todayISO: () => today,
    matterById: (id) => s.matters.find((m) => m.id === id),
    contactById: (id) => s.contacts.find((c) => c.id === id),
    userById: (id) => s.users.find((u) => u.id === id),
    me: () => s.users[0],
  });
  // 3a. A newly logged billable entry is Unbilled, never Invoiced.
  const logged = buildTimeEntry({ matter: m147, category: "Research", item: "UAT $600 probe", date: today, durationMin: 120, owner: "u-tremblay", today, status: "Billable" });
  check("fix: newly logged Billable entry reads Unbilled (not Invoiced)",
    logged.ok && logged.entry.billing === "Unbilled" && entryDollars(logged.entry) === 600);
  const s2 = structuredClone(seed);
  s2.timeEntries.push({ ...logged.entry, matterId: "m-0147" });
  check("fix: after logging $600, firm Billed stays $14,500 and Unbilled is $4,200",
    firmTotals(s2).billed === 14500 && firmTotals(s2).unbilled === 4200,
    `got billed ${firmTotals(s2).billed} unbilled ${firmTotals(s2).unbilled}`);
  check("fix: Reports Billed (summarizeBI, entry level) stays $11,000 after logging $600 — agrees with Invoices Invoiced once the $3,500 fixed fee is added by reportData",
    (() => {
      const fin = {};
      for (const m of s2.matters) fin[m.id] = { entries: s2.timeEntries.filter((e) => e.matterId === m.id), budget: m.budget, trust: 0 };
      const bi = summarizeBI(s2.matters, fin, {}, s2.users);
      return bi.rows.reduce((a, r) => a + r.billed, 0) === 11000 && bi.unbilled === 4200;
    })());
  check("fix: Billed + Unbilled = total work value after logging $600",
    firmTotals(s2).billed + firmTotals(s2).unbilled === firmTotals(s2).totalWorkValue);
  // 3b. The $600 line now appears in bill generation for Singh.
  check("fix: bill generation for Singh now includes the freshly logged $600 line (3 lines, $1,850)",
    (() => {
      const lines = billableActivities(s2, "c-singh");
      return lines.length === 3 && billTotalForLines(lines) === 1850 && lines.some((l) => l.amount === 600);
    })(), JSON.stringify(billableActivities(s2, "c-singh")));
  // Generating the bill is what flips entries to Invoiced.
  openFlow("bill", { clientId: "c-singh", theme: "Standard" });
  confirmFlow(mockC(s2));
  check("fix: generating the bill flips the logged entry to Invoiced and creates the $1,850 draft invoice",
    s2.timeEntries.find((e) => e.item === "UAT $600 probe").billing === "Invoiced"
    && s2.invoices.some((i) => i.total === 1850 && i.status === "Draft"));
  check("fix: after the bill, firm Billed is $16,100 (14,500 + 1,000 time + 600 time) and Unbilled is $2,600",
    firmTotals(s2).billed === 16100 && firmTotals(s2).unbilled === 2600,
    `got billed ${firmTotals(s2).billed} unbilled ${firmTotals(s2).unbilled}`);
  // Editing never invoices work and never un-invoices it.
  const s3 = structuredClone(seed);
  openFlow("editEntry", { entryId: "te-0147-1", item: "Legal research — edited", hours: 10, status: "Billable" });
  confirmFlow(mockC(s3));
  check("fix: editing a Billable entry keeps its Invoiced billing",
    s3.timeEntries.find((e) => e.id === "te-0147-1").billing === "Invoiced");
  openFlow("editEntry", { entryId: "te-0147-4", item: "Client call — edited", hours: 4, status: "Billable" });
  confirmFlow(mockC(s3));
  check("fix: editing an Unbilled entry to Billable leaves it Unbilled",
    s3.timeEntries.find((e) => e.id === "te-0147-4").billing === "Unbilled");
  // Approving a suggestion as billable does not invoice it.
  const s4 = structuredClone(seed);
  handleInline(mockC(s4), { dataset: { entryApprove: "te-0147-4" } });
  check("fix: approving a suggestion as billable lands it Unbilled (not Invoiced)",
    (() => { const e = s4.timeEntries.find((x) => x.id === "te-0147-4"); return e.status === "Billable" && e.billing === "Unbilled"; })());
  // 2. Trust "All" is the firm aggregate.
  check("fix: trust 'All' aggregates the whole firm (Received 11,000 / Used 4,000 / Balance 7,000)",
    (() => { const r = retainerSummary(seed.trustTx); return r.received === 11000 && r.used === 4000 && r.balance === 7000; })());
  check("fix: trust ledger renders the firm aggregate when the filter is All (no first-matter fall-back)",
    finJs.includes('mod.accMatter === "All"') && finJs.includes("retainerSummary(C.state.trustTx)"));
  // 6. Forecast value is weeks only; the depletion date rides in the sub line.
  check("fix: forecast stat value is weeks only; the depletion date rides in the sub line",
    finJs.includes('fc.expected.weeks === 1 ? C.t("week") : C.t("weeks")') && finJs.includes('C.t("depletes")'));
  check("fix: 'depletes' i18n key present EN+FR",
    "depletes" in STRINGS.en && "depletes" in STRINGS.fr);
  // 1. Modal footer always visible; textarea is a full-width block field.
  const css = fs.readFileSync(new URL("../styles.css", import.meta.url), "utf-8");
  check("fix: modal is a flex column capped to the viewport with a scrolling body (footer always visible)",
    css.includes("max-height: calc(100vh - 4rem)") && css.includes("overflow-y: auto; overflow-x: hidden; min-height: 0;"));
  check("fix: textareas are full-width block fields like inputs (matter description no longer inline)",
    css.includes(".field > textarea") && css.includes(".field textarea { resize: vertical; }"));
  // 5. Contact emails wrap instead of clipping.
  check("fix: .facts dd wraps long unbroken tokens (contact emails no longer clip at the card edge)",
    css.includes("overflow-wrap: anywhere"));
  // 7. Why-panel DocketCA link no longer promises a specific deadline
  // (DocketCA has no deep-link route — no hash/query routing in its app).
  check("fix: Why-panel DocketCA link is honest about landing on the home page",
    STRINGS.en.openInDocketcaWhy === "Open DocketCA — deadline, rule and financial views"
    && !STRINGS.en.openInDocketcaWhy.includes("this deadline")
    && STRINGS.fr.openInDocketcaWhy === "Ouvrir DocketCA — vues des échéances, des règles et des finances");
  // 3 (labels). Reports shows the reconciliation line.
  check("fix: Reports shows the Billed + Unbilled = total work value line",
    fs.readFileSync(new URL("../reports.js", import.meta.url), "utf-8").includes('} = ${C.esc(C.t("totalWorkValue"))}'));
}

// ---- 17. Fix round 2 (Dec 5, 2026 UAT): dialog horizontal overflow,
// entry status after billing, trust forecast drift, $0 trust rows ----
{
  const today = iso(new Date());
  const m147 = seed.matters.find((m) => m.id === "m-0147");
  const mockC = (s) => ({
    state: s, save() {}, setFlash() {}, render() {},
    t: (k) => STRINGS.en[k] ?? k, esc: (v) => String(v ?? ""), lang: "en", todayISO: () => today,
    matterById: (id) => s.matters.find((m) => m.id === id),
    contactById: (id) => s.contacts.find((c) => c.id === id),
    userById: (id) => s.users.find((u) => u.id === id),
    me: () => s.users[0],
    statCard: (label, value, sub) => `<div class="stat"><span>${label}</span><strong>${value}</strong><span>${sub}</span></div>`,
  });
  // 2. One display vocabulary for entry status: billing state, not the
  // status field. Log -> Unbilled; generate -> Invoiced; collected -> Paid.
  check("fix2: entryStatusKey maps Billable/Unbilled -> unbilled, Billable/Invoiced -> invoiced, Billable/Paid -> paid",
    entryStatusKey({ status: "Billable", billing: "Unbilled" }) === "unbilled"
    && entryStatusKey({ status: "Billable", billing: "Invoiced" }) === "invoiced"
    && entryStatusKey({ status: "Billable", billing: "Paid" }) === "paid"
    && entryStatusKey({ status: "Unbilled", billing: "Unbilled" }) === "unbilled"
    && entryStatusKey({ status: "Non-billable", billing: "—" }) === "nonBillable");
  check("fix2: entryStatusKey i18n keys exist EN+FR",
    ["unbilled", "invoiced", "paid", "nonBillable"].every((k) => k in STRINGS.en && k in STRINGS.fr));
  // End-to-end at the render level: log -> Unbilled in Time & expenses;
  // generate -> Invoiced in the same view; Singh has nothing left to bill.
  const s2 = structuredClone(seed);
  const logged = buildTimeEntry({ matter: m147, category: "Research", item: "Fix2 $600 probe", date: today, durationMin: 120, owner: "u-tremblay", today, status: "Billable" });
  s2.timeEntries.push({ ...logged.entry, matterId: "m-0147" });
  mod.timeMatter = "All"; mod.timeFilter = "All";
  const rowFor = (html, item) => {
    const i = html.indexOf(item);
    return i < 0 ? "" : html.slice(Math.max(0, html.lastIndexOf("<tr>", i)), html.indexOf("</tr>", i));
  };
  check("fix2: freshly logged entry reads Unbilled in Time & expenses",
    rowFor(renderTime(mockC(s2)), "Fix2 $600 probe").includes("Unbilled"),
    rowFor(renderTime(mockC(s2)), "Fix2 $600 probe"));
  openFlow("bill", { clientId: "c-singh", theme: "Standard" });
  confirmFlow(mockC(s2));
  check("fix2: after generating the bill the entry reads Invoiced in Time & expenses",
    rowFor(renderTime(mockC(s2)), "Fix2 $600 probe").includes("Invoiced"),
    rowFor(renderTime(mockC(s2)), "Fix2 $600 probe"));
  check("fix2: after generating the bill Singh has no billable activities left (fresh bill finds nothing)",
    billableActivities(s2, "c-singh").length === 0);
  // The matter Time entries table uses the same helper (same label in both views).
  const appJs = fs.readFileSync(new URL("../app.js", import.meta.url), "utf-8");
  check("fix2: matter Time entries table renders entryStatusKey (same label as Time & expenses)",
    appJs.includes("entryStatusKey(e)") && appJs.includes("entryStatusKey"));
  check("fix2: Time & expenses renders entryStatusKey (not the raw status field)",
    fs.readFileSync(new URL("../fin.js", import.meta.url), "utf-8").includes("C.t(entryStatusKey(e))"));
  // 3. Forecast is day-granular: same inputs at 00:30 and 23:30 on the same
  // day give identical weeks + depletion date; the date is a local date.
  check("fix2: forecastRunway is stable within a day (00:30 vs 23:30 give identical weeks + depletion)",
    (() => {
      const a = forecastRunway(1000, 1000, new Date(2026, 11, 5, 0, 30));
      const b = forecastRunway(1000, 1000, new Date(2026, 11, 5, 23, 30));
      return a.expected.weeks === b.expected.weeks && a.expected.depletion === b.expected.depletion
        && a.expected.weeks === 1 && a.expected.depletion === "2026-12-12";
    })());
  check("fix2: forecastRunway depletion is a local date (5.0 weeks from Dec 5, 2026 -> Jan 9, 2027, not the UTC-shifted Jan 10)",
    forecastRunway(500, 100, new Date(2026, 11, 5, 23, 30)).expected.depletion === "2027-01-09",
    forecastRunway(500, 100, new Date(2026, 11, 5, 23, 30)).expected.depletion);
  check("fix2: forecastRunway anchors on the local date, not the live clock",
    fs.readFileSync(new URL("../finance.js", import.meta.url), "utf-8").includes("today.getFullYear(), today.getMonth(), today.getDate()")
    && !fs.readFileSync(new URL("../finance.js", import.meta.url), "utf-8").includes("depletion.toISOString()"));
  // 4. $0 trust rows are not rendered (per-matter ledger and the All aggregate).
  const s3 = structuredClone(seed);
  s3.trustTx.push({ id: "tt-zero", matterId: "m-0155", client: "c-rossi", date: "2026-12-01", type: "Used", amount: 0, note: "Trust transfer for fees" });
  mod.accTab = "trust"; mod.accMatter = "m-0155";
  const trustHtml = renderAccounts(mockC(s3));
  check("fix2: $0 trust row is not rendered in the per-matter trust ledger (real rows still show, totals unchanged)",
    !trustHtml.includes("Trust transfer for fees")
    && trustHtml.includes("Retainer on account") && trustHtml.includes("Applied to fees")
    && trustHtml.includes("$2,500"),
    trustHtml.slice(0, 400));
  mod.accMatter = "All";
  const trustAllHtml = renderAccounts(mockC(s3));
  check("fix2: $0 trust row is not rendered under All either (aggregate still $11,000 / $4,000 / $7,000)",
    !trustAllHtml.includes("Trust transfer for fees")
    && trustAllHtml.includes("$11,000") && trustAllHtml.includes("$4,000") && trustAllHtml.includes("$7,000"));
  check("fix2: matter trust table also suppresses $0 rows",
    appJs.includes("x.matterId === m.id && x.amount !== 0"));
  mod.accTab = "accounts"; mod.accMatter = "m-0147"; mod.timeMatter = "All"; mod.timeFilter = "All";
  // 1. Dialog horizontal overflow: the modal can never be forced wider than
  // the viewport, the footer wraps, the body never scrolls sideways, and
  // checkboxes are inline beside their label (not 100%-wide blocks).
  const css = fs.readFileSync(new URL("../styles.css", import.meta.url), "utf-8");
  check("fix2: modal has min-width 0 + viewport cap (wide content cannot force it past the viewport)",
    css.includes("min-width: 0; max-width: min(560px, calc(100vw - 1.6rem))"));
  check("fix2: modal footer wraps instead of pushing Next off-screen right",
    css.includes(".modal-foot { display: flex; flex-wrap: wrap;"));
  check("fix2: overlay and wizard body never scroll horizontally",
    css.includes("overflow-x: hidden;") && css.includes(".wizard-body { margin: 0.6rem 0; overflow-y: auto; overflow-x: hidden;"));
  check("fix2: checkboxes/radios are inline beside their label, not 100%-wide blocks",
    css.includes('.field > input:not([type="checkbox"]):not([type="radio"])')
    && css.includes('.field > input[type="checkbox"], .field > input[type="radio"] { display: inline-block; width: auto;'));
}

// ---- 18. Fix round 3 (Dec 5, 2026 UAT): invisible dialog button + Review
// cleanups + forecast grammar ----
// ROOT CAUSE of the invisible button (found by measuring computed styles, not
// geometry): `.modal-foot button` (0,1,1) beats `.primary-btn` (0,1,0) on
// background, so the footer's Next/Confirm got a WHITE background while
// keeping `.primary-btn`'s WHITE text — white on white, painted but
// invisible in place. Geometry was always fine, which is why two rounds of
// bounding-box checks passed while the live browser still failed. The guard
// is now the PAINTED colours, asserted in the DOM smoke at every viewport.
{
  const today = iso(new Date());
  const css = fs.readFileSync(new URL("../styles.css", import.meta.url), "utf-8");
  check("fix3: footer primary re-asserts the accent background + on-accent text (beats .modal-foot button on background)",
    css.includes(".modal-foot button.primary-btn { border: 0; background: var(--accent); color: var(--on-accent); }"));
  const mockC = (s) => ({
    state: s, save() {}, setFlash() {}, render() {},
    t: (k) => STRINGS.en[k] ?? k, esc: (v) => String(v ?? ""), lang: "en", todayISO: () => today,
    matterById: (id) => s.matters.find((m) => m.id === id),
    contactById: (id) => s.contacts.find((c) => c.id === id),
    userById: (id) => s.users.find((u) => u.id === id),
    me: () => s.users[0],
    statCard: (label, value, sub) => `<div class="stat"><span>${label}</span><strong>${value}</strong><span>${sub}</span></div>`,
  });
  // Forecast grammar, rendered: exactly 1.0 week reads "1 week", never
  // "1 weeks" (EN + FR), while 0.5 stays plural.
  check("fix3: 'week' i18n key exists EN + FR",
    STRINGS.en.week === "week" && STRINGS.fr.week === "semaine");
  const s4 = structuredClone(seed);
  s4.trustTx = [{ id: "tt-1wk", matterId: "m-0147", client: "c-singh", date: "2026-12-01", type: "Received", amount: 1000, note: "Retainer" }];
  s4.timeEntries = s4.timeEntries.filter((e) => e.matterId !== "m-0147");
  s4.timeEntries.push({ id: "te-1wk", matterId: "m-0147", category: "Research", item: "1-week probe", date: today, hours: 2, rate: 500, rateSource: "Custom", status: "Billable", billing: "Unbilled", owner: "u-tremblay" });
  mod.accTab = "trust"; mod.accMatter = "m-0147";
  const oneWeekHtml = renderAccounts(mockC(s4));
  check("fix3: a 1.0-week forecast renders '1 week' (singular)",
    oneWeekHtml.includes("1 week") && !oneWeekHtml.includes("1 weeks"), oneWeekHtml.slice(0, 300));
  const seedTrustHtml = renderAccounts(mockC(seed));
  check("fix3: the seed's 0.5-week forecast still renders plural '0.5 weeks'",
    seedTrustHtml.includes("0.5 weeks"), seedTrustHtml.slice(0, 300));
  mod.accTab = "accounts"; mod.accMatter = "m-0147";
  // Review-step sample strip: the time wizard's Review no longer renders it
  // (the fixed "2 h / $600" sample sat above the real "1 h / $300" entry);
  // steps 1–3 keep the strip.
  const fakeC = { state: seed, t: (k) => STRINGS.en[k] ?? k, esc: (s) => String(s ?? ""), lang: "en" };
  check("fix3: stepArtHtml with noSample renders the art banner but no sample strip (Review)",
    stepArtHtml(fakeC, "time", 4, { noSample: true }).includes("step-art")
    && !stepArtHtml(fakeC, "time", 4, { noSample: true }).includes("sample-strip"));
  check("fix3: stepArtHtml without noSample still renders the sample strip (steps 1–3)",
    stepArtHtml(fakeC, "time", 1).includes("sample-strip")
    && stepArtHtml(fakeC, "time", 2).includes("sample-strip")
    && stepArtHtml(fakeC, "time", 3).includes("sample-strip"));
  // New matter Review is a summary only: the four detail fields live on
  // step 2 now, and Review shows their values as rows — no form fields.
  openFlow("matter", { client: "c-singh", name: "Probe v. Test", location: "Toronto", court: "Ontario Superior Court", customField: "Ref A1", relatedContact: "c-singh" });
  flow.step = 2;
  const step2Html = flowHtml(mockC(seed));
  check("fix3: New matter step 2 carries the detail fields (Related contacts, Location, Court, Custom field)",
    step2Html.includes('data-f="relatedContact"') && step2Html.includes('data-f="location"')
    && step2Html.includes('data-f="court"') && step2Html.includes('data-f="customField"'));
  flow.step = 3;
  const reviewHtml = flowHtml(mockC(seed));
  check("fix3: New matter Review has no form fields (summary only — no inputs, selects or textareas)",
    !/<input|<select|<textarea/.test(reviewHtml), reviewHtml.slice(0, 400));
  check("fix3: New matter Review summary shows the entered Location, Court, Custom field and related contact",
    reviewHtml.includes("Toronto") && reviewHtml.includes("Ontario Superior Court")
    && reviewHtml.includes("Ref A1") && reviewHtml.includes("Harpreet Singh"));
  closeFlow();
}

// ---- 19. Fix round 4 (Dec 5, 2026 UAT): time-wizard step label cut at
// 390px + bill sample strip stuck on the first client ----
// The UAT saw "3 (no label)" on the time wizard's Review step bar at
// 1920x1000. That does NOT reproduce: in headless Chromium the "Time" label
// is in the DOM, has width and paints at 1920/1366/1280/1024, under DejaVu
// Sans, and under a 20px root font — the desktop bar has ~160px of slack.
// The reproducible instance of the same defect is at 390px: the bar
// overflowed by ~30px and the active "Review" label was half-cut ("Revi"),
// and the 390 sweep's clipped() helper skips the bar because its overflow-x
// is auto. Fix: tighten the bar below 480px so all four labels fit without
// scrolling; the guard is an explicit all-labels-visible check in both
// browser suites, not the generic clipped() helper.
{
  const css = fs.readFileSync(new URL("../styles.css", import.meta.url), "utf-8");
  check("fix4: step bar tightens below 480px so all four labels fit without scrolling",
    css.includes("@media (max-width: 480px)") && css.includes(".wizard-steps { gap: 0.25rem; font-size: 0.85rem; }")
    && css.includes(".wizard-steps li { padding: 0.2rem 0.3rem 0.2rem 0.2rem; gap: 0.25rem; }")
    && css.includes(".step-n { width: 1.2rem; height: 1.2rem; font-size: 0.75rem; }"));
  const fakeC = { state: seed, t: (k) => STRINGS.en[k] ?? k, esc: (s) => String(s ?? ""), lang: "en" };
  // Bill strip follows the selected client (was: always the first client).
  const rossiStrip = stepArtHtml(fakeC, "bill", 1, { clientId: "c-rossi" });
  check("fix4: bill sample strip follows the selected client (Rossi: 2 billable lines, $645)",
    rossiStrip.includes("Maria Rossi") && rossiStrip.includes("2 billable lines") && rossiStrip.includes("$645")
    && !rossiStrip.includes("Harpreet Singh"));
  const defaultStrip = stepArtHtml(fakeC, "bill", 1);
  check("fix4: bill sample strip with no selection still falls back to the first client (Singh)",
    defaultStrip.includes("Harpreet Singh") && defaultStrip.includes("2 billable lines") && defaultStrip.includes("$1,250"));
  // Bill Review shows no strip (same reason as the time wizard's round-3
  // Review: a sample above the real summary reads as the bill's own values).
  check("fix4: bill Review renders the art banner but no sample strip",
    stepArtHtml(fakeC, "bill", 3, { clientId: "c-rossi", noSample: true }).includes("step-art")
    && !stepArtHtml(fakeC, "bill", 3, { clientId: "c-rossi", noSample: true }).includes("sample-strip"));
  check("fix4: bill steps 1–2 keep the (now selection-following) sample strip",
    stepArtHtml(fakeC, "bill", 1, { clientId: "c-rossi" }).includes("sample-strip")
    && stepArtHtml(fakeC, "bill", 2, { clientId: "c-rossi" }).includes("sample-strip"));
  // Flow level: the strip in the rendered dialog follows d.clientId, and
  // Review has no strip while the real summary names Rossi.
  const today = iso(new Date());
  const mockC = (s) => ({
    state: s, save() {}, setFlash() {}, render() {},
    t: (k) => STRINGS.en[k] ?? k, esc: (v) => String(v ?? ""), lang: "en", todayISO: () => today,
    matterById: (id) => s.matters.find((m) => m.id === id),
    contactById: (id) => s.contacts.find((c) => c.id === id),
    userById: (id) => s.users.find((u) => u.id === id),
    me: () => s.users[0],
    statCard: (label, value, sub) => `<div class="stat"><span>${label}</span><strong>${value}</strong><span>${sub}</span></div>`,
  });
  openFlow("bill", { clientId: "c-rossi" });
  flow.step = 2;
  const billStep2 = flowHtml(mockC(seed));
  check("fix4: bill step 2 dialog strip names the selected client (Rossi), not the first client",
    billStep2.includes("Maria Rossi") && !billStep2.includes("Harpreet Singh"));
  flow.step = 3;
  const billReview = flowHtml(mockC(seed));
  check("fix4: bill Review dialog has no sample strip and its summary names Rossi ($645)",
    !billReview.includes("sample-strip") && billReview.includes("Maria Rossi") && billReview.includes("$645"));
  closeFlow();
}

// ---- 20. Fix round 5 (Dec 5, 2026 UAT): matter sample strip stuck on the
// first client/matter ----
// Same defect class as the bill strip in round 4: the New matter strip
// always described the FIRST matter (Harpreet Singh / Litigation /
// Hourly · $350/h), so creating a matter for Maria Rossi still showed
// Singh's sample — including on Review, above the real summary. Fix:
// thread the flow's entered client, practice area, fee arrangement and
// rate through (same pattern as the bill's clientId), and show no strip
// on Review. The strip follows the selection live because wireFlow
// re-renders on SELECT change (client, practice area, fee arrangement);
// the rate is a number input, so it lands on the next render.
{
  const finJs5 = fs.readFileSync(new URL("../fin.js", import.meta.url), "utf-8");
  check("fix5: fin.js passes the matter flow's entered client/area/fee/rate to stepArtHtml (no strip on Review)",
    finJs5.includes('flow.kind === "matter" ? { clientId: d.client, practiceArea: d.customArea || d.practiceArea, feeArrangement: d.feeArrangement, hourlyRate: d.hourlyRate, noSample: flow.step === 3 }'));
  const fakeC5 = { state: seed, t: (k) => STRINGS.en[k] ?? k, esc: (s) => String(s ?? ""), lang: "en" };
  // Matter strip follows the selected client (area/fee still the first
  // matter's sample until entered on step 2).
  const rossiStrip5 = stepArtHtml(fakeC5, "matter", 1, { clientId: "c-rossi" });
  check("fix5: matter sample strip follows the selected client (Rossi, not Singh)",
    rossiStrip5.includes("Maria Rossi") && !rossiStrip5.includes("Harpreet Singh")
    && rossiStrip5.includes("Litigation") && rossiStrip5.includes("Hourly · $350/h"));
  // Entered area/fee/rate follow too.
  const rossiEntered = stepArtHtml(fakeC5, "matter", 2, { clientId: "c-rossi", practiceArea: "Family", feeArrangement: "Hourly", hourlyRate: "300" });
  check("fix5: matter sample strip follows the entered area/fee/rate (Family, Hourly · $300/h)",
    rossiEntered.includes("Maria Rossi") && rossiEntered.includes("Family")
    && rossiEntered.includes("Hourly · $300/h") && !rossiEntered.includes("$350/h"));
  // An entered arrangement never borrows the first matter's rate.
  const rossiFixed = stepArtHtml(fakeC5, "matter", 2, { clientId: "c-rossi", practiceArea: "Real estate", feeArrangement: "Fixed fee" });
  check("fix5: entered Fixed fee shows no borrowed rate (no $ figure in the strip)",
    rossiFixed.includes("Maria Rossi") && rossiFixed.includes("Real estate")
    && rossiFixed.includes("Fixed fee") && !rossiFixed.includes("$"));
  // No selection yet → first client/matter, as before.
  const defaultStrip5 = stepArtHtml(fakeC5, "matter", 1);
  check("fix5: matter sample strip with no selection still falls back to the first client/matter (Singh)",
    defaultStrip5.includes("Harpreet Singh") && defaultStrip5.includes("Litigation") && defaultStrip5.includes("Hourly · $350/h"));
  // Review shows no strip; steps 1–2 keep it.
  check("fix5: matter Review renders the art banner but no sample strip",
    stepArtHtml(fakeC5, "matter", 3, { clientId: "c-rossi", noSample: true }).includes("step-art")
    && !stepArtHtml(fakeC5, "matter", 3, { clientId: "c-rossi", noSample: true }).includes("sample-strip"));
  check("fix5: matter steps 1–2 keep the (now entry-following) sample strip",
    stepArtHtml(fakeC5, "matter", 1, { clientId: "c-rossi" }).includes("sample-strip")
    && stepArtHtml(fakeC5, "matter", 2, { clientId: "c-rossi" }).includes("sample-strip"));
  // Flow level: the strip in the rendered dialog follows d.client, and
  // Review has no strip while the real summary names Rossi. The step-2
  // body also lists every contact in the related-contact select, so the
  // "not Singh" assertion is scoped to the strip itself.
  const today5 = iso(new Date());
  const mockC5 = (s) => ({
    state: s, save() {}, setFlash() {}, render() {},
    t: (k) => STRINGS.en[k] ?? k, esc: (v) => String(v ?? ""), lang: "en", todayISO: () => today5,
    matterById: (id) => s.matters.find((m) => m.id === id),
    contactById: (id) => s.contacts.find((c) => c.id === id),
    userById: (id) => s.users.find((u) => u.id === id),
    me: () => s.users[0],
    statCard: (label, value, sub) => `<div class="stat"><span>${label}</span><strong>${value}</strong><span>${sub}</span></div>`,
  });
  const stripOf = (html) => { const i = html.indexOf("sample-strip"); return i < 0 ? "" : html.slice(i, html.indexOf("</div>", i)); };
  openFlow("matter", { client: "c-rossi", name: "Rossi v. Test", practiceArea: "Family", feeArrangement: "Hourly", hourlyRate: "300" });
  flow.step = 2;
  const matterStep2 = flowHtml(mockC5(seed));
  const matterStrip2 = stripOf(matterStep2);
  check("fix5: matter step 2 dialog strip names the entered client/area/rate (Rossi, Family, $300/h)",
    matterStrip2.includes("Maria Rossi") && matterStrip2.includes("Family") && matterStrip2.includes("$300/h")
    && !matterStrip2.includes("Harpreet Singh"), matterStrip2);
  flow.step = 3;
  const matterReview = flowHtml(mockC5(seed));
  check("fix5: matter Review dialog has no sample strip and its summary names Rossi (Family, Hourly)",
    !matterReview.includes("sample-strip") && matterReview.includes("Maria Rossi")
    && matterReview.includes("Family") && matterReview.includes("Hourly"), matterReview.slice(0, 300));
  closeFlow();
}

// ---- 21. Fix round 6 (Dec 5, 2026, user-reported): the wizard's activity
// list was disconnected from Manage categories ----
// A category added via Manage categories was saved (toast "Saved.", Time
// page line listed it) but never appeared in Step 2 of the New time entry
// wizard — the dropdown read only the hardcoded CATEGORIES, while Manage
// categories writes state.customCategories. Root cause confirmed in code
// (app.js:504 vs fin.js:788), plus two latent blockers the fix had to
// clear: buildTimeEntry rejected any category outside CATEGORIES, and
// summarizeFinance crashed on a custom-category entry (no byCat bucket).
// The same round makes the Step 2 sample follow the selected activity
// (it sat on "Research 2 h $600" for every activity) and guards delete:
// a category with time entries or expenses can't be deleted.
{
  const s21 = buildSeed();
  // One list everywhere: built-ins first with their rates, then customs.
  check("fix6: allCategories(seed) is the 5 built-ins with their rates",
    JSON.stringify(allCategories(s21).map((c) => c.name)) === JSON.stringify(["Research", "Court prep", "Client comm", "Drafting", "Admin"])
    && allCategories(s21).find((c) => c.name === "Research").rate === 300
    && allCategories(s21).find((c) => c.name === "Admin").rate === 200);
  s21.customCategories = [{ name: "Mediation", rate: 275 }, "Legacy note"];
  check("fix6: allCategories appends customs (objects and legacy strings) after the built-ins",
    allCategories(s21).map((c) => c.name).join("|") === "Research|Court prep|Client comm|Drafting|Admin|Mediation|Legacy note"
    && allCategories(s21).find((c) => c.name === "Mediation").rate === 275
    && allCategories(s21).find((c) => c.name === "Legacy note").rate === 0);
  check("fix6: customCategoryObjects normalises legacy strings to {name, rate: 0}",
    JSON.stringify(customCategoryObjects(s21)) === JSON.stringify([{ name: "Mediation", rate: 275 }, { name: "Legacy note", rate: 0 }]));
  check("fix6: categoryRate resolves built-ins, customs and unknown names",
    categoryRate(s21, "Court prep") === 400 && categoryRate(s21, "Mediation") === 275 && categoryRate(s21, "Nope") === 0);
  // buildTimeEntry accepts a custom category only when the caller passes
  // the wizard's list — the old default (hardcoded CATEGORIES) still
  // rejects it, which is what pins the wizard to pass the list.
  const m21 = s21.matters[0];
  const okCustom = buildTimeEntry({ matter: m21, category: "Mediation", item: "Mediation session", date: "2026-12-05", durationMin: 60, owner: "u-tremblay", today: "2026-12-05", allowedCategories: allCategories(s21).map((c) => c.name), activityRate: categoryRate(s21, "Mediation") });
  check("fix6: buildTimeEntry accepts a custom category with its rate ($275/h, Activity)",
    okCustom.ok && okCustom.entry.rate === 275 && okCustom.entry.rateSource === "Activity" && okCustom.entry.category === "Mediation", JSON.stringify(okCustom.entry || okCustom));
  const noList = buildTimeEntry({ matter: m21, category: "Mediation", item: "Mediation session", date: "2026-12-05", durationMin: 60, owner: "u-tremblay", today: "2026-12-05" });
  check("fix6: buildTimeEntry without the wizard's list still rejects a custom category (twErrCategory)",
    !noList.ok && noList.error === "twErrCategory");
  const unknown = buildTimeEntry({ matter: m21, category: "Nope", item: "x", date: "2026-12-05", durationMin: 60, owner: "u-tremblay", today: "2026-12-05", allowedCategories: allCategories(s21).map((c) => c.name), activityRate: 0 });
  check("fix6: buildTimeEntry rejects a category in neither list", !unknown.ok && unknown.error === "twErrCategory");
  // summarizeFinance must not crash on a custom-category entry.
  const s21b = buildSeed();
  s21b.customCategories = [{ name: "Mediation", rate: 275 }];
  const medEntry = buildTimeEntry({ matter: s21b.matters[0], category: "Mediation", item: "Mediation session", date: "2026-12-05", durationMin: 120, owner: "u-tremblay", today: "2026-12-05", allowedCategories: allCategories(s21b).map((c) => c.name), activityRate: 275 }).entry;
  const sum21 = summarizeFinance([medEntry], 10000, 0);
  check("fix6: summarizeFinance buckets a custom-category entry (2 h, $550) instead of crashing",
    sum21.byCat.Mediation && sum21.byCat.Mediation.hours === 2 && sum21.byCat.Mediation.dollars === 550 && sum21.total === 550, JSON.stringify(sum21.byCat.Mediation));
  // Time sample follows the selected activity.
  const fakeC21 = { state: s21b, t: (k) => STRINGS.en[k] ?? k, esc: (s) => String(s ?? ""), lang: "en" };
  const courtStrip = stepArtHtml(fakeC21, "time", 2, { category: "Court prep" });
  check("fix6: time sample strip follows Court prep (2 h × $400 = $800)",
    courtStrip.includes("Court prep") && courtStrip.includes("2 h") && courtStrip.includes("$800") && !courtStrip.includes("Research"));
  const medStrip = stepArtHtml(fakeC21, "time", 2, { category: "Mediation" });
  check("fix6: time sample strip follows a custom activity (Mediation 2 h × $275 = $550)",
    medStrip.includes("Mediation") && medStrip.includes("$550"));
  const defaultStrip21 = stepArtHtml(fakeC21, "time", 2);
  check("fix6: time sample strip with no selection still shows Research $600",
    defaultStrip21.includes("Research") && defaultStrip21.includes("$600"));
  // Flow level: Manage categories saves {name, rate} and the dialog lists
  // the rate with a delete button; the wizard's Step 2 list is the same
  // list (pinned at source level — the dropdown renders in app.js).
  const today21 = iso(new Date());
  const mockC21 = (s) => ({
    state: s, save() {}, setFlash() {}, render() {},
    t: (k) => STRINGS.en[k] ?? k, esc: (v) => String(v ?? ""), lang: "en", todayISO: () => today21,
    matterById: (id) => s.matters.find((m) => m.id === id),
    contactById: (id) => s.contacts.find((c) => c.id === id),
    userById: (id) => s.users.find((u) => u.id === id),
    me: () => s.users[0],
    statCard: (label, value, sub) => `<div class="stat"><span>${label}</span><strong>${value}</strong><span>${sub}</span></div>`,
  });
  const s21c = buildSeed();
  openFlow("categories", { newCategory: "Mediation", newCategoryRate: "275" });
  confirmFlow(mockC21(s21c));
  check("fix6: Manage categories saves the new category with its rate ({name, rate})",
    JSON.stringify(s21c.customCategories) === JSON.stringify([{ name: "Mediation", rate: 275 }]), JSON.stringify(s21c.customCategories));
  openFlow("categories", {});
  const catHtml = flowHtml(mockC21(s21c));
  check("fix6: Manage categories dialog lists the custom category with its rate and a delete button",
    catHtml.includes("Mediation — $275/h") && catHtml.includes('data-del-category="Mediation"'), catHtml.slice(0, 400));
  closeFlow();
  const appJs6 = fs.readFileSync(new URL("../app.js", import.meta.url), "utf-8");
  check("fix6: wizard Step 2 dropdown renders allCategories(state), not the hardcoded CATEGORIES",
    appJs6.includes("allCategories(state)") && appJs6.includes('id="wiz-category"'));
  check("fix6: wizard confirm passes the shared list + activity rate into buildTimeEntry",
    appJs6.includes("allowedCategories: allCategories(state).map((x) => x.name)")
    && appJs6.includes("activityRate: categoryRate(state, wizard.category)"));
  check("fix6: wizard Step 2 sample gets the selected category (stepArtHtml opts)",
    appJs6.includes('{ category: wizard.category, noSample: wizard.step === 4 }'));
  const finJs6 = fs.readFileSync(new URL("../fin.js", import.meta.url), "utf-8");
  check("fix6: delete handler blocks a category used by time entries or expenses with a plain-words reason",
    finJs6.includes('C.t("categoryInUseEntries")') && finJs6.includes('C.t("categoryInUseExpenses")')
    && finJs6.includes("timeEntries.some((e) => e.category === name)"));
  check("fix6: new-category validation requires a rate above $0 and rejects a duplicate name",
    finJs6.includes('if (!(num(d.newCategoryRate) > 0)) return "errRate"')
    && finJs6.includes('return "errCategoryExists"'));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
