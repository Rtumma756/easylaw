// EasyLaw step art + sample strips — shared by the time-entry wizard
// (app.js) and the fin.js flows (matter, bill, task). Standing rule (spec
// + QUALITY-BAR): each step of a core flow has its own background image +
// interactive animation, plus a sample showing how it works. CSS gradients
// + inline SVG scenes only — no external assets, $0 (same approach as
// DocketCA's .step-art). Sample values are computed from the shared ledger
// (seed matters, activity rates, billable lines) — never hardcoded showcase
// figures.
import { categoryRate, entryDollars, entryBilling, fmtCAD, fmtHours } from "./finance.js";
import { fmtDateShort } from "./rules.js";

// Compact stroke SVGs (currentColor), one scene per step.
const svg = (inner) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const SCENES = {
  briefcase: svg(`<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 12h18"/>`),
  list: svg(`<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>`),
  clock: svg(`<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>`),
  checkDoc: svg(`<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M9 14l2 2 4-4"/>`),
  person: svg(`<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>`),
  coins: svg(`<circle cx="9" cy="9" r="6"/><path d="M14.5 5.5a6 6 0 1 1-9 9"/><path d="M9 6.5v5M7 8h4"/>`),
  people: svg(`<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.7c2.8.3 5 2 5 4.8"/>`),
  sliders: svg(`<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>`),
  invoice: svg(`<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h5"/>`),
  clipboard: svg(`<rect x="5" y="4" width="14" height="17" rx="2"/><rect x="9" y="2" width="6" height="4" rx="1"/><path d="M9 11h6M9 15h4"/>`),
  personCal: svg(`<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><circle cx="12" cy="15" r="2.5"/>`),
};
// Per flow: one [gradient class, scene, step-label key] per step.
const ART = {
  time: [
    ["art-a", SCENES.briefcase, "stepMatter"],
    ["art-b", SCENES.list, "stepActivity"],
    ["art-c", SCENES.clock, "stepTime"],
    ["art-d", SCENES.checkDoc, "stepReview"],
  ],
  matter: [
    ["art-a", SCENES.person, "stepClient"],
    ["art-b", SCENES.coins, "stepFee"],
    ["art-d", SCENES.checkDoc, "stepReview"],
  ],
  bill: [
    ["art-a", SCENES.people, "stepClients"],
    ["art-c", SCENES.sliders, "stepSettings"],
    ["art-d", SCENES.invoice, "stepReview"],
  ],
  task: [
    ["art-a", SCENES.clipboard, "stepWhat"],
    ["art-b", SCENES.personCal, "stepAssign"],
    ["art-d", SCENES.checkDoc, "stepReview"],
  ],
};

// Sample chips per flow, computed from the ledger. The chip matching the
// current step is highlighted so the strip also orients the user.
// Round 4: the bill strip follows opts.clientId (the flow's selected
// client). It used to always show the FIRST client (Harpreet Singh) — after
// his entries were billed that read "Harpreet Singh / 0 billable lines /
// $0" on steps 2–3 even when Maria Rossi was selected and the real summary
// showed "Maria Rossi · 2 billable lines · $645". No selection yet → first
// client, as before.
// Round 5: the matter strip follows the flow's entered client, practice
// area, fee arrangement and rate (opts), same pattern. It used to always
// describe the FIRST matter (Harpreet Singh / Litigation / Hourly ·
// $350/h) — creating a matter for Maria Rossi still showed Singh's sample,
// including on Review above the real summary. Nothing entered yet → first
// client/matter, as before.
function sampleChips(C, kind, opts = {}) {
  const st = C.state;
  const firstMatter = st.matters[0];
  const firstClient = st.contacts.find((c) => c.role === "Client") || st.contacts[0];
  if (kind === "time") {
    if (!firstMatter) return [];
    // Round 6: the strip follows the wizard's selected activity — it used
    // to sit on "Research 2 h $600" whatever was picked. No selection yet
    // → Research, as before.
    const catName = opts.category || "Research";
    return [firstMatter.number, catName, fmtHours(2), fmtCAD(2 * categoryRate(st, catName))];
  }
  if (kind === "matter") {
    const client = (opts.clientId && st.contacts.find((c) => c.id === opts.clientId)) || firstClient;
    if (!client) return [];
    if (!firstMatter && !opts.practiceArea) return [];
    const area = opts.practiceArea || (firstMatter && firstMatter.practiceArea) || "";
    const arrangement = opts.feeArrangement || (firstMatter && firstMatter.feeArrangement) || "Hourly";
    // Rate: an entered rate wins; the first matter's rate is only the
    // untouched sample — once the user picks an arrangement, a borrowed
    // rate would read as their own.
    const enteredRate = Number(opts.hourlyRate);
    const rate = Number.isFinite(enteredRate) && enteredRate > 0 ? enteredRate
      : opts.feeArrangement ? 0 : (firstMatter && firstMatter.hourlyRate) || 0;
    const feeKey = arrangement === "Hourly" ? "hourly" : arrangement === "Fixed fee" ? "fixedFee" : "contingency";
    return [client.name, area,
      `${C.t(feeKey)}${rate ? ` · ${fmtCAD(rate)}${C.t("perHour")}` : ""}`];
  }
  if (kind === "bill") {
    const client = (opts.clientId && st.contacts.find((c) => c.id === opts.clientId)) || firstClient;
    if (!client) return [];
    let n = 0, total = 0;
    for (const m of st.matters.filter((x) => x.client === client.id)) {
      for (const e of st.timeEntries.filter((x) => x.matterId === m.id)) {
        if ((e.status === "Unbilled" || (e.status === "Billable" && entryBilling(e) === "Unbilled")) && !e.byArrangement) { n++; total += entryDollars(e); }
      }
      for (const x of st.expenses.filter((x) => x.matterId === m.id && x.status === "Unbilled")) { n++; total += x.amount; }
    }
    return [client.name, `${n} ${C.t("billableLines")}`, fmtCAD(total)];
  }
  if (kind === "task") {
    const tk = st.tasks[0];
    if (!tk) return [];
    const m = st.matters.find((x) => x.id === tk.matterId) || firstMatter;
    return [tk.title, m ? m.number : "", C.t(tk.priority.toLowerCase()), fmtDateShort(new Date(tk.dueDate + "T12:00:00"), C.lang)];
  }
  return [];
}

export function sampleStripHtml(C, kind, step, opts = {}) {
  const chips = sampleChips(C, kind, opts);
  if (!chips.length) return "";
  return `<div class="sample-strip"><span class="sample-label">${C.esc(C.t("sampleLabel"))}</span>${chips.map((c, i) =>
    `<span class="sample-chip${i === step - 1 ? " current" : ""}">${C.esc(c)}</span>`).join("")}</div>`;
}

// The per-step background banner + sample strip for a core flow.
// Returns "" for flows without step art (they keep the step bar + fade).
// opts.noSample skips the strip: on a Review step the real entry is shown
// directly below, and the fixed sample chips ("2 h" / "$600") sat above the
// actual "Duration: 1 h" / "Amount: $300" and read as the entry's own values.
export function stepArtHtml(C, kind, step, opts = {}) {
  const def = ART[kind];
  if (!def || step < 1 || step > def.length) return "";
  const [cls, scene, labelKey] = def[step - 1];
  return `<div class="step-art ${cls}"><span class="art-glyph">${scene}</span><span class="art-chip">${C.esc(C.t(labelKey))}</span></div>${opts.noSample ? "" : sampleStripHtml(C, kind, step, opts)}`;
}
