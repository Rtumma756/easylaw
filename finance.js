// EasyLaw — adapted from DocketCA's finance engine (ONE ledger is the source
// of truth). Copied from DocketCA with one EasyLaw change: per-entry rate
// options (Activity | Matter | Custom). entryDollars prefers an explicit
// entry.rate and falls back to the activity rate table, so entries without
// a stored rate (all seed entries) price exactly as before. buildTimeEntry
// accepts the rate option and stores rate + rateSource on the entry.
// Trust balance is tracked SEPARATELY and is never counted toward the fee
// budget. All demo figures in CAD.
export const RATES = {
  Research: 300, "Court prep": 400, "Client comm": 250, Drafting: 400, Admin: 200,
};
export const CATEGORIES = ["Research", "Court prep", "Client comm", "Drafting", "Admin"];
export const SHORT_LABELS = { Research: "Research", "Court prep": "Court", "Client comm": "Client", Drafting: "Drafting", Admin: "Admin" };

// Custom categories live on state as {name, rate} objects (older stored
// state may hold plain strings — readers accept both, and loadState
// migrates them). Round 6: the wizard used to read only the hardcoded
// CATEGORIES, so a category added via Manage categories never appeared in
// Step 2 even though the Time page listed it. Every category list now
// goes through allCategories(state) — one source of truth.
export function customCategoryObjects(state) {
  return (state.customCategories || []).map((c) =>
    typeof c === "object" && c ? { name: String(c.name || ""), rate: Number(c.rate) || 0 } : { name: String(c), rate: 0 })
    .filter((c) => c.name);
}
export function allCategories(state) {
  return [...CATEGORIES.map((name) => ({ name, rate: RATES[name] })), ...customCategoryObjects(state)];
}
export function categoryRate(state, name) {
  if (name in RATES) return RATES[name];
  return customCategoryObjects(state).find((c) => c.name === name)?.rate || 0;
}

// An entry may carry an explicit rate + rateSource (Activity | Matter |
// Custom) — the wizard stores both. entryDollars prefers the stored rate
// and falls back to the activity rate table, so entries without a stored
// rate (every seed entry) price exactly as before.
export function entryDollars(e) {
  if (e.status === "Non-billable") return 0;
  const rate = typeof e.rate === "number" && e.rate > 0 ? e.rate : (RATES[e.category] || 0);
  return rate * e.hours;
}

// entries: [{date, item, category, hours, status}] — status is one of
// "Billable" | "Unbilled" | "Non-billable".
export function summarizeFinance(entries, budget, trust) {
  const byCat = {};
  // byCat.hours counts billable work only (billed + unbilled). Non-billable
  // hours are tracked separately per category (nonBillHours) so the
  // category breakdown always sums to the recorded-hours stat: the stat
  // excludes non-billable time, so the breakdown must too.
  for (const c of CATEGORIES) byCat[c] = { hours: 0, dollars: 0, billed: 0, unbilled: 0, nonBillHours: 0 };
  // A custom-category entry has no pre-built bucket — lazy-init it, or the
  // first such entry would crash on byCat[e.category].hours (round 6).
  const bucket = (c) => (byCat[c] ||= { hours: 0, dollars: 0, billed: 0, unbilled: 0, nonBillHours: 0 });
  let billed = 0, billedHours = 0, unbilled = 0, unbilledHours = 0, nonBillHours = 0;
  for (const e of entries) {
    const d = entryDollars(e);
    if (e.status !== "Non-billable") bucket(e.category).hours += e.hours;
    else bucket(e.category).nonBillHours += e.hours;
    bucket(e.category).dollars += d;
    const b = entryBilling(e);
    if (e.status === "Billable" && (b === "Paid" || b === "Invoiced")) { billed += d; billedHours += e.hours; bucket(e.category).billed += d; }
    else if (e.status === "Unbilled" || (e.status === "Billable" && b === "Unbilled")) { unbilled += d; unbilledHours += e.hours; bucket(e.category).unbilled += d; }
    else { nonBillHours += e.hours; }
  }
  const total = billed + unbilled;
  const hours = billedHours + unbilledHours;
  const remaining = budget - billed;
  const pct = budget > 0 ? Math.round((billed / budget) * 100) : 0;
  return { byCat, billed, billedHours, unbilled, unbilledHours, nonBillHours, total, hours, remaining, pct, budget, trust };
}

export function fmtCAD(n) {
  return "$" + Math.round(n).toLocaleString("en-CA");
}
export function fmtHours(h) {
  return (Math.round(h * 10) / 10).toString().replace(/\.0$/, "") + " h";
}

// ---- Shared analytics engine (Releases 1-4) ----
// One ledger per matter feeds every view: financials, ledger, analytics,
// retainer tracking and firm-wide BI. Trust is NEVER revenue or budget.

// Billing state of a billable entry: "Paid" (collected) | "Invoiced" (outstanding) | "Unbilled".
// A billable entry is Unbilled until a bill is actually generated for it —
// the bill-generation flow is the ONLY place that sets "Invoiced" (fin.js
// case "bill"). An entry must never read "Invoiced" merely because it was
// logged as billable: that overstated Billed and hid the work from the
// billable-lines list. Entries without a stored billing field default to
// "Unbilled" for the same reason (seed entries all carry explicit billing,
// so the seed figures are unchanged).
export function entryBilling(e) {
  if (e.status === "Non-billable") return "—";
  return e.billing || "Unbilled";
}

// Display status of a time entry — ONE vocabulary in every view (Time &
// expenses AND the matter Time entries table). A billable entry reads its
// BILLING state, not its status field: freshly logged work is "Unbilled",
// it becomes "Invoiced" only when a bill is actually generated for it, and
// collected work reads "Paid". The status field alone ("Billable") never
// appears as a displayed status — it hid billed work behind the word
// "Billable" in both views. Returns an i18n key.
export function entryStatusKey(e) {
  if (e.status === "Non-billable") return "nonBillable";
  if (e.status === "Unbilled") return "unbilled";
  const b = entryBilling(e);
  if (b === "Invoiced") return "invoiced";
  if (b === "Paid") return "paid";
  return "unbilled";
}

// ---- Matter-wise time docketing: build a real docket entry ----
// Amounts use the activity rates (RATES) — the same rates every seeded
// entry uses. A matter's hourlyRate is its standard/reference rate, not
// the amount engine: the seed prices work by activity, so a single
// matter-wide rate would make new entries inconsistent with the seeded
// entries of the same activity. Verified from the seed: Chen has no
// single $300/h rate — $300/h is the Research rate (Chen's largest
// activity block, 12.5 h / $3,750); Court prep and Drafting are $400/h,
// Client comm $250/h, Admin $200/h.
export function buildTimeEntry({ matter, category, item, date, startMin, endMin, durationMin, owner, status, today, rateOption = "activity", customRate = null, allowedCategories = null, activityRate = null }) {
  if (!matter) return { ok: false, error: "twErrMatter" };
  // Round 6: the allowed set is the wizard's list (built-ins + customs),
  // not the hardcoded CATEGORIES — a custom category must validate.
  if (!(allowedCategories || CATEGORIES).includes(category)) return { ok: false, error: "twErrCategory" };
  if (!String(item || "").trim()) return { ok: false, error: "twErrItem" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return { ok: false, error: "twErrDate" };
  if (today && date > today) return { ok: false, error: "twErrFutureDate" };
  let minutes = null;
  if (startMin != null && endMin != null) {
    if (!(endMin > startMin)) return { ok: false, error: "twErrEndAfterStart" };
    minutes = endMin - startMin;
  } else if (durationMin != null) {
    minutes = durationMin;
  } else {
    return { ok: false, error: "twErrDuration" };
  }
  if (!(minutes > 0)) return { ok: false, error: "twErrDuration" };
  const hours = Math.round((minutes / 60) * 100) / 100;
  // Rate option (EasyLaw): Activity (default, the activity rate table) |
  // Matter (the matter's hourlyRate) | Custom (user-entered $/h > 0).
  // The chosen rate and its source are stored on the entry.
  let rate, rateSource;
  const opt = rateOption || "activity";
  if (opt === "matter") {
    if (!matter.hourlyRate || !(matter.hourlyRate > 0)) return { ok: false, error: "twErrNoMatterRate" };
    rate = matter.hourlyRate; rateSource = "Matter";
  } else if (opt === "custom") {
    if (!(customRate > 0)) return { ok: false, error: "twErrRate" };
    rate = customRate; rateSource = "Custom";
  } else {
    // Round 6: a custom category's rate comes from the caller (it reads
    // state, this engine doesn't) — without it a custom activity priced $0.
    rate = activityRate != null ? activityRate : (RATES[category] || 0); rateSource = "Activity";
  }
  // Fixed-fee / Contingency matters never bill time: it is recorded as
  // non-billable by arrangement, amount $0 — never silently billed.
  const byArrangement = matter.feeArrangement && matter.feeArrangement !== "Hourly" ? matter.feeArrangement : null;
  const finalStatus = byArrangement ? "Non-billable" : (status || "Billable");
  const entry = {
    id: `te-${Date.now()}`,
    date, item: String(item).trim(), category, hours,
    status: finalStatus, owner,
    // Billable work starts Unbilled — it becomes "Invoiced" only when a
    // bill is generated for it (fin.js case "bill"), never at log time.
    billing: finalStatus === "Billable" ? "Unbilled" : finalStatus === "Unbilled" ? "Unbilled" : "—",
    rate, rateSource,
  };
  if (startMin != null && endMin != null) { entry.startMin = startMin; entry.endMin = endMin; }
  if (byArrangement) entry.byArrangement = byArrangement;
  return { ok: true, entry };
}

// Overlap check: same person, same day, overlapping time ranges. A warning,
// never a block — the caller shows it and lets the user confirm anyway.
// Duration-only entries carry no range, so they never overlap.
export function findOverlap(entries, { owner, date, startMin, endMin }) {
  if (startMin == null || endMin == null) return null;
  return entries.find((e) => e.owner === owner && e.date === date && e.startMin != null && e.endMin != null && startMin < e.endMin && endMin > e.startMin) || null;
}

// Time Ledger entries across matters, each tagged with its matter — the
// ledger's matter filter (All matters + each matter) reads this.
export function ledgerEntries(matters, finance, matterId) {
  const out = [];
  for (const m of matters) {
    if (matterId !== "All" && m.id !== matterId) continue;
    for (const e of (finance[m.id] || { entries: [] }).entries) out.push({ ...e, matterId: m.id, matterName: m.name });
  }
  return out;
}

// Possible-duplicate check for an AI-suggested entry against the ledger.
// Exact same date + description is a duplicate; so is the same work
// category with at least two shared content words (e.g. a suggestion
// "Client email review — disclosure documents" against a logged "Client
// email — disclosure"). It is a warning, never a block — the lawyer still
// approves. Stopwords are excluded so generic words alone never match.
const DUP_STOPWORDS = new Set(["the", "a", "an", "and", "or", "of", "to", "for", "with", "on", "re", "le", "la", "les", "de", "des", "du", "et"]);
function contentWords(s) {
  return String(s || "").toLowerCase().replace(/[^a-zàâäéèêëîïôöùûüç\s-]/g, " ").split(/[\s-]+/).filter((w) => w.length > 2 && !DUP_STOPWORDS.has(w));
}
export function isPossibleDuplicate(entries, sg) {
  const sgWords = contentWords(sg.item);
  return entries.some((e) => {
    if (e.date === sg.date && e.item.toLowerCase() === String(sg.item).toLowerCase()) return true;
    if (e.category !== sg.category) return false;
    const shared = contentWords(e.item).filter((w) => sgWords.includes(w));
    return new Set(shared).size >= 2;
  });
}

export function summarizeFinanceFull(entries, budget, trust, users = []) {
  const base = summarizeFinance(entries, budget, trust);
  const costByOwner = {};
  let collected = 0, invoiced = 0, internalCost = 0;
  for (const e of entries) {
    const b = entryBilling(e);
    if (b === "Paid") collected += entryDollars(e);
    if (b === "Invoiced") invoiced += entryDollars(e);
    const costRate = (users.find((u) => u.id === e.owner) || {}).costRate || 0;
    internalCost += e.hours * costRate;
    if (e.owner) costByOwner[e.owner] = (costByOwner[e.owner] || 0) + e.hours * costRate;
  }
  const profit = collected - internalCost;
  const margin = collected > 0 ? Math.round((profit / collected) * 100) : 0;
  return { ...base, collected, invoiced, outstanding: invoiced, internalCost, profit, margin, costByOwner };
}

// Average weekly fees over the matter's life (billed $ / span in weeks, min 1 week).
export function avgWeeklyFees(entries, today = new Date()) {
  const billed = entries.filter((e) => e.status === "Billable");
  if (!billed.length) return 0;
  const dates = billed.map((e) => e.date).sort();
  const spanDays = Math.max(7, (new Date(dates[dates.length - 1]) - new Date(dates[0])) / 86400000);
  const total = billed.reduce((a, e) => a + entryDollars(e), 0);
  return total / (spanDays / 7);
}

// Retainer depletion forecast. burn = avg weekly fees; Conservative burns 25%
// faster, Optimistic 25% slower. Runway in weeks + projected depletion date.
// Day granularity: the anchor is today's DATE (local midnight), not the live
// clock — anchoring on `new Date()` made the depletion date jitter (and the
// rounded weeks flip near a boundary) minute-to-minute, so the displayed
// forecast changed within a day with no new entries. The depletion date is
// formatted from local parts, never toISOString (UTC would shift the day for
// evening hours in the Americas).
export function forecastRunway(remaining, avgWeekly, today = new Date()) {
  if (!avgWeekly || avgWeekly <= 0 || remaining <= 0) return { expected: null, conservative: null, optimistic: null, depletionDate: null };
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const mk = (burn) => {
    const weeks = remaining / burn;
    const depletion = new Date(day.getTime() + weeks * 7 * 86400000);
    return { weeks: Math.round(weeks * 10) / 10, depletion: isoLocal(depletion) };
  };
  const expected = mk(avgWeekly);
  return { expected, conservative: mk(avgWeekly * 1.25), optimistic: mk(avgWeekly * 0.75), depletionDate: expected.depletion };
}

export function retainerSummary(transactions) {
  let received = 0, used = 0;
  for (const t of transactions) {
    if (t.type === "Received" || t.type === "Replenished") received += t.amount;
    if (t.type === "Used") used += t.amount;
  }
  return { received, used, balance: received - used };
}

// Firm-wide BI: slice entries across all matters and aggregate.
// slice: { lawyer, practiceArea, category, periodDays, status, billing, matterId }
// Row-level remaining/pct always use the matter's FULL billed figure, never
// the sliced figure — a slice must never change what the budget says.
export function summarizeBI(matters, finance, slice = {}, users = []) {
  const days = slice.periodDays || 365;
  const cutoff = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const rows = [];
  let collected = 0, invoiced = 0, unbilled = 0, billableHours = 0, recordedHours = 0, totalHours = 0, internalCost = 0;
  const byClient = {}, byLawyer = {}, byArea = {}, byCat = {};
  const bump = (map, key, dollars, hours) => {
    if (!map[key]) map[key] = { dollars: 0, hours: 0 };
    map[key].dollars += dollars; map[key].hours += hours;
  };
  for (const m of matters) {
    const fin = finance[m.id] || { entries: [], budget: 0, trust: 0 };
    if (slice.matterId && slice.matterId !== "All" && m.id !== slice.matterId) continue;
    if (slice.practiceArea && slice.practiceArea !== "All" && m.practiceArea !== slice.practiceArea) continue;
    const fullBilled = fin.entries.reduce((a, e) => a + ((e.status === "Billable" && (entryBilling(e) === "Paid" || entryBilling(e) === "Invoiced")) ? entryDollars(e) : 0), 0);
    let mBilled = 0, mCollected = 0, mUnbilled = 0, mHours = 0, mCost = 0;
    for (const e of fin.entries) {
      if (e.date < cutoff) continue;
      if (slice.lawyer && slice.lawyer !== "All" && e.owner !== slice.lawyer) continue;
      if (slice.category && slice.category !== "All" && e.category !== slice.category) continue;
      if (slice.status && slice.status !== "All" && e.status !== slice.status) continue;
      if (slice.billing && slice.billing !== "All" && entryBilling(e) !== slice.billing) continue;
      const d = entryDollars(e);
      const costRate = (users.find((u) => u.id === e.owner) || {}).costRate || 0;
      const cost = e.hours * costRate;
      // "Billed" means actually billed: billable work whose billing state
      // is Paid or Invoiced. Billable-but-Unbilled work is NOT billed —
      // it belongs in Unbilled, so Billed + Unbilled = total work value and
      // Reports' Billed agrees with Invoices' Invoiced (both $14,500 on
      // the seed). The old line counted every Billable-status entry, so a
      // freshly logged entry inflated Billed before any bill existed.
      mBilled += (e.status === "Billable" && (entryBilling(e) === "Paid" || entryBilling(e) === "Invoiced")) ? d : 0;
      mCollected += entryBilling(e) === "Paid" ? d : 0;
      mUnbilled += (e.status === "Unbilled" || (e.status === "Billable" && entryBilling(e) === "Unbilled")) ? d : 0;
      mHours += e.hours;
      mCost += cost;
      if (e.status === "Billable") billableHours += e.hours;
      // Recorded hours = billed + unbilled hours; non-billable excluded
      // (spec: "Hours recorded = billed hours + unbilled hours").
      if (e.status !== "Non-billable") recordedHours += e.hours;
      totalHours += e.hours;
      internalCost += cost;
      collected += entryBilling(e) === "Paid" ? d : 0;
      invoiced += entryBilling(e) === "Invoiced" ? d : 0;
      unbilled += (e.status === "Unbilled" || (e.status === "Billable" && entryBilling(e) === "Unbilled")) ? d : 0;
      bump(byClient, m.client, d, e.hours);
      bump(byLawyer, e.owner || "—", d, e.hours);
      bump(byArea, m.practiceArea || "—", d, e.hours);
      bump(byCat, e.category, d, e.hours);
    }
    rows.push({ matter: m, billed: mBilled, collected: mCollected, unbilled: mUnbilled, hours: mHours, cost: mCost, remaining: fin.budget - fullBilled, pct: fin.budget > 0 ? Math.round((fullBilled / fin.budget) * 100) : 0, budget: fin.budget, trust: fin.trust });
  }
  // Utilization = recorded hours / total hours (spec seed table: 45/52 =
  // 87%). Billable-only over total would give 33/52 = 63% and disagree
  // with Today and the spec — the old definition, fixed here.
  const utilization = totalHours > 0 ? Math.round((recordedHours / totalHours) * 100) : 0;
  return { rows, collected, invoiced, outstanding: invoiced, unbilled, utilization, billableHours, recordedHours, totalHours, internalCost, profit: collected - internalCost, byClient, byLawyer, byArea, byCat };
}
