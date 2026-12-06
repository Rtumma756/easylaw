// EasyLaw seed data — small Canadian firm, all demo, all reconciled.
// Dates are relative to "today" (d(offset)) so the dashboard never goes
// stale. All figures in CAD. Every figure in the spec's seed tables is
// asserted by tests/regression.mjs — do not change a number here without
// updating the suite. Trust is NEVER revenue and NEVER budget.
import { buildChart, iso, addCalDays } from "./rules.js";
import { summarizeFinance, retainerSummary } from "./finance.js";

export const SEED_VERSION = 1;

export const USERS = [
  { id: "u-tremblay", name: "A. Tremblay", role: "Lawyer", initials: "AT", costRate: 150 },
  { id: "u-patel", name: "J. Patel", role: "Paralegal", initials: "JP", costRate: 90 },
  { id: "u-nair", name: "P. Nair", role: "Law Clerk", initials: "PN", costRate: 90 },
];

export const CURRENT_USER_ID = "u-tremblay";

function d(offset) { return iso(addCalDays(new Date(), offset)); }

export function buildSeed() {
  const contacts = [
    { id: "c-singh", kind: "Person", name: "Harpreet Singh", email: "harpreet.singh@example.ca", phone: "416-555-0147", role: "Client", matterIds: ["m-0147"] },
    { id: "c-adeyemi", kind: "Person", name: "Tolu Adeyemi", email: "tolu.adeyemi@example.ca", phone: "647-555-0151", role: "Client", matterIds: ["m-0151"] },
    { id: "c-rossi", kind: "Person", name: "Maria Rossi", email: "maria.rossi@example.ca", phone: "416-555-0155", role: "Client", matterIds: ["m-0155"] },
    { id: "c-nguyen", kind: "Person", name: "Linh Nguyen", email: "linh.nguyen@example.ca", phone: "905-555-0160", role: "Client", matterIds: ["m-0160"] },
    { id: "c-oconnor", kind: "Person", name: "Dana O'Connor", email: "dana.oconnor@example.ca", phone: "416-555-0180", role: "Opposing counsel", matterIds: ["m-0147"] },
    { id: "c-maple", kind: "Company", name: "Maple Developments Ltd.", email: "info@mapledev.example.ca", phone: "416-555-0190", role: "Other", matterIds: ["m-0147"] },
  ];

  const matters = [
    {
      id: "m-0147", number: "M-2026-0147", name: "Singh v. Maple Developments",
      client: "c-singh", practiceArea: "Litigation", status: "Open",
      responsible: "u-tremblay", openDate: d(-90), feeArrangement: "Hourly",
      budget: 20000, fixedFee: 0, hourlyRate: 350, court: "Ontario Superior Court of Justice", jur: "ON",
      trigger: { event: "Service of statement of claim", date: d(-18), time: "15:30" },
      notes: "Slip-and-fall claim against the developer. Opposing counsel: Dana O'Connor.",
    },
    {
      id: "m-0151", number: "M-2026-0151", name: "Adeyemi — Real Estate Purchase",
      client: "c-adeyemi", practiceArea: "Real Estate", status: "Open",
      responsible: "u-tremblay", openDate: d(-40), feeArrangement: "Fixed fee",
      budget: 3500, fixedFee: 3500, hourlyRate: null, court: "—", jur: "ON",
      trigger: { event: "Agreement of purchase and sale signed", date: d(-12), time: "11:00" },
      notes: "Residential purchase, closing in two weeks. Fixed fee $3,500.",
    },
    {
      id: "m-0155", number: "M-2026-0155", name: "Rossi — Separation Agreement",
      client: "c-rossi", practiceArea: "Family", status: "Open",
      responsible: "u-tremblay", openDate: d(-60), feeArrangement: "Hourly",
      budget: 8000, fixedFee: 0, hourlyRate: 300, court: "Ontario Superior Court of Justice", jur: "ON",
      trigger: { event: "Initial client consultation", date: d(-9), time: "10:00" },
      notes: "Separation agreement; support figures under discussion.",
    },
    {
      id: "m-0160", number: "M-2026-0160", name: "Nguyen — Incorporation",
      client: "c-nguyen", practiceArea: "Corporate", status: "Open",
      responsible: "u-patel", openDate: d(-20), feeArrangement: "Contingency",
      budget: 0, fixedFee: 0, hourlyRate: null, court: "—", jur: "ON",
      trigger: { event: "Engagement letter signed", date: d(-5), time: "09:00" },
      notes: "New corporation; fee payable on completion. No fee budget.",
    },
  ];

  // Time entries — priced by activity rate (finance.js RATES), never by a
  // matter-wide rate. Status Billable/Unbilled/Non-billable; billing
  // Paid/Invoiced/Unbilled/—. Fixed-fee and Contingency time is recorded
  // Non-billable by arrangement ($0) — never silently billed.
  const timeEntries = [
    // M-0147: billed 6,600 (3,000 + 2,000 + 1,600), unbilled 1,000, hours 23
    { id: "te-0147-1", matterId: "m-0147", date: d(-14), item: "Legal research — occupiers' liability and limitation issues", category: "Research", hours: 10, status: "Billable", billing: "Invoiced", owner: "u-tremblay" },
    { id: "te-0147-2", matterId: "m-0147", date: d(-11), item: "Court prep — case conference brief", category: "Court prep", hours: 5, status: "Billable", billing: "Paid", owner: "u-tremblay" },
    { id: "te-0147-3", matterId: "m-0147", date: d(-8), item: "Drafting — affidavit of documents", category: "Drafting", hours: 4, status: "Billable", billing: "Invoiced", owner: "u-patel" },
    { id: "te-0147-4", matterId: "m-0147", date: d(-3), item: "Client call — settlement authority", category: "Client comm", hours: 4, status: "Unbilled", billing: "Unbilled", owner: "u-tremblay" },
    { id: "te-0147-5", matterId: "m-0147", date: d(-2), item: "File admin — organize disclosure", category: "Admin", hours: 2, status: "Non-billable", billing: "—", owner: "u-nair" },
    // M-0151: fixed fee — time Non-billable by arrangement, $0
    { id: "te-0151-1", matterId: "m-0151", date: d(-10), item: "Research — title and off-title searches", category: "Research", hours: 3, status: "Non-billable", billing: "—", owner: "u-patel", byArrangement: "Fixed fee" },
    { id: "te-0151-2", matterId: "m-0151", date: d(-7), item: "Drafting — requisitions and closing documents", category: "Drafting", hours: 2, status: "Non-billable", billing: "—", owner: "u-patel", byArrangement: "Fixed fee" },
    // M-0155: billed 4,400 (2,400 + 2,000), unbilled 600, hours 16
    { id: "te-0155-1", matterId: "m-0155", date: d(-12), item: "Drafting — separation agreement, first draft", category: "Drafting", hours: 6, status: "Billable", billing: "Invoiced", owner: "u-tremblay" },
    { id: "te-0155-2", matterId: "m-0155", date: d(-6), item: "Client meeting — support and property figures", category: "Client comm", hours: 8, status: "Billable", billing: "Paid", owner: "u-tremblay" },
    { id: "te-0155-3", matterId: "m-0155", date: d(-1), item: "Research — spousal support guidelines", category: "Research", hours: 2, status: "Unbilled", billing: "Unbilled", owner: "u-patel" },
    // M-0160: unbilled 2,000, hours 6
    { id: "te-0160-1", matterId: "m-0160", date: d(-4), item: "Research — incorporation and share structure", category: "Research", hours: 4, status: "Unbilled", billing: "Unbilled", owner: "u-patel" },
    { id: "te-0160-2", matterId: "m-0160", date: d(-2), item: "Drafting — articles of incorporation", category: "Drafting", hours: 2, status: "Unbilled", billing: "Unbilled", owner: "u-nair" },
  ];

  const expenses = [
    { id: "ex-0147-1", matterId: "m-0147", date: d(-10), item: "Court filing fee", amount: 250, status: "Unbilled" },
    { id: "ex-0155-1", matterId: "m-0155", date: d(-5), item: "Courier — documents to opposing counsel", amount: 45, status: "Unbilled" },
  ];

  const invoices = [
    { id: "inv-001", number: "INV-2026-001", matterId: "m-0147", date: d(-6), lines: ["te-0147-1", "te-0147-3"], total: 4600, status: "Sent" },
    { id: "inv-002", number: "INV-2026-002", matterId: "m-0147", date: d(-10), lines: ["te-0147-2"], total: 2000, status: "Paid" },
    { id: "inv-003", number: "INV-2026-003", matterId: "m-0151", date: d(-5), lines: [], fixedFee: 3500, total: 3500, status: "Paid" },
    { id: "inv-004", number: "INV-2026-004", matterId: "m-0155", date: d(-4), lines: ["te-0155-1"], total: 2400, status: "Sent" },
    { id: "inv-005", number: "INV-2026-005", matterId: "m-0155", date: d(-3), lines: ["te-0155-2"], total: 2000, status: "Paid" },
  ];

  const payments = [
    { id: "pay-001", invoiceId: "inv-002", matterId: "m-0147", date: d(-9), amount: 2000, method: "E-transfer" },
    { id: "pay-002", invoiceId: "inv-003", matterId: "m-0151", date: d(-4), amount: 3500, method: "Cheque" },
    { id: "pay-003", invoiceId: "inv-005", matterId: "m-0155", date: d(-2), amount: 2000, method: "E-transfer" },
  ];

  const trustTx = [
    { id: "tt-0147-1", matterId: "m-0147", client: "c-singh", date: d(-20), type: "Received", amount: 5000, note: "Retainer on account" },
    { id: "tt-0147-2", matterId: "m-0147", client: "c-singh", date: d(-10), type: "Used", amount: 2000, note: "Applied to INV-2026-002" },
    { id: "tt-0151-1", matterId: "m-0151", client: "c-adeyemi", date: d(-11), type: "Received", amount: 2000, note: "Retainer on account" },
    { id: "tt-0151-2", matterId: "m-0151", client: "c-adeyemi", date: d(-6), type: "Used", amount: 500, note: "Disbursements" },
    { id: "tt-0155-1", matterId: "m-0155", client: "c-rossi", date: d(-13), type: "Received", amount: 4000, note: "Retainer on account" },
    { id: "tt-0155-2", matterId: "m-0155", client: "c-rossi", date: d(-7), type: "Used", amount: 1500, note: "Applied to fees" },
  ];

  // Deadlines: one full rule-computed ON chart per matter (from its trigger)
  // + one manual/court date per matter. Chart dates come from the engine's
  // own math — never typed.
  const deadlines = [];
  let n = 0;
  for (const m of matters) {
    const chart = buildChart(m.jur, m.trigger, new Set(), "en");
    for (const item of chart) {
      n++;
      deadlines.push({
        id: `dl-${n}`, matterId: m.id, lineId: item.lineId,
        title: item.name, titleFr: item.nameFr, date: item.dateISO,
        source: "chart", rule: item.citation,
        status: "Open", critical: !!item.critical, verifiedBy: null,
        steps: item.steps,
      });
    }
  }
  const manual = [
    { matterId: "m-0147", title: "Case conference — court date", titleFr: "Conférence préparatoire — date d'audience", date: d(12), critical: true },
    { matterId: "m-0151", title: "Closing date — purchase", titleFr: "Date de clôture — achat", date: d(9), critical: true },
    { matterId: "m-0155", title: "Mediation session", titleFr: "Séance de médiation", date: d(15), critical: false },
    { matterId: "m-0160", title: "Articles filing deadline", titleFr: "Date limite de dépôt des statuts", date: d(7), critical: false },
  ];
  for (const mm of manual) {
    n++;
    deadlines.push({
      id: `dl-${n}`, matterId: mm.matterId, lineId: null,
      title: mm.title, titleFr: mm.titleFr, date: mm.date,
      source: "manual", rule: "Manual / court date", status: "Open",
      critical: mm.critical, verifiedBy: "u-tremblay", steps: [],
    });
  }

  const events = [
    { id: "ev-1", matterId: "m-0147", title: "Case conference — Singh v. Maple Developments", date: d(0), startMin: 600, endMin: 660, kind: "Court date", note: "Ontario Superior Court of Justice, Toronto." },
    { id: "ev-2", matterId: "m-0155", title: "Client meeting — Rossi separation terms", date: d(0), startMin: 840, endMin: 900, kind: "Meeting", note: "Review support figures with the client." },
    { id: "ev-3", matterId: "m-0147", title: "Motion filing — Maple Developments", date: d(3), startMin: 540, endMin: 570, kind: "Filing", note: "File the motion record before noon." },
    { id: "ev-4", matterId: "m-0155", title: "Case conference — Rossi", date: d(6), startMin: 570, endMin: 630, kind: "Court date", note: "Ontario Superior Court of Justice, Toronto." },
  ];

  const tasks = [
    { id: "t-1", matterId: "m-0147", title: "Draft affidavit of documents", assignee: "u-patel", dueDate: d(1), priority: "High", status: "Open" },
    { id: "t-2", matterId: "m-0155", title: "Call client re: support figures", assignee: "u-tremblay", dueDate: d(0), priority: "Medium", status: "Open" },
    { id: "t-3", matterId: "m-0151", title: "Order title search", assignee: "u-nair", dueDate: d(-2), priority: "Medium", status: "Open" },
    { id: "t-4", matterId: "m-0160", title: "Prepare articles of incorporation", assignee: "u-patel", dueDate: d(4), priority: "Low", status: "Open" },
    { id: "t-5", matterId: "m-0147", title: "File motion record", assignee: "u-nair", dueDate: d(-3), priority: "High", status: "Done" },
  ];

  const documents = [
    { id: "doc-0147-1", matterId: "m-0147", name: "Statement of claim — as served", type: "Pleading", date: d(-18), note: "Served on Maple Developments Ltd." },
    { id: "doc-0147-2", matterId: "m-0147", name: "Medical report — Dr. A. Lee", type: "Expert report", date: d(-12), note: "Injury assessment." },
    { id: "doc-0151-1", matterId: "m-0151", name: "Agreement of purchase and sale", type: "Agreement", date: d(-12), note: "Signed by both parties." },
    { id: "doc-0151-2", matterId: "m-0151", name: "Title search results", type: "Search", date: d(-9), note: "No encumbrances found." },
    { id: "doc-0155-1", matterId: "m-0155", name: "Separation agreement — draft 1", type: "Agreement", date: d(-8), note: "Awaiting client review." },
    { id: "doc-0155-2", matterId: "m-0155", name: "Financial disclosure — client", type: "Disclosure", date: d(-11), note: "Income and asset statements." },
    { id: "doc-0160-1", matterId: "m-0160", name: "Engagement letter — signed", type: "Letter", date: d(-5), note: "Contingency terms confirmed." },
    { id: "doc-0160-2", matterId: "m-0160", name: "Articles of incorporation — draft", type: "Filing", date: d(-2), note: "Draft for client approval." },
  ];

  const clientUpdates = [
    { id: "cu-0147", matterId: "m-0147", date: d(-1), status: "Draft", bodyEN: "Your case conference is scheduled. We will confirm the time once the court sets it.", bodyFR: "Votre conférence préparatoire est prévue. Nous confirmerons l'heure une fois que le tribunal l'aura fixée." },
    { id: "cu-0151", matterId: "m-0151", date: d(-1), status: "Draft", bodyEN: "Your closing date is set. Please bring two pieces of ID and a certified cheque for the balance.", bodyFR: "Votre date de clôture est fixée. Veuillez apporter deux pièces d'identité et un chèque certifié pour le solde." },
    { id: "cu-0155", matterId: "m-0155", date: d(-1), status: "Draft", bodyEN: "The first draft of your separation agreement is ready for your review. We can discuss it at our next meeting.", bodyFR: "La première ébauche de votre accord de séparation est prête pour votre examen. Nous pourrons en discuter à notre prochaine rencontre." },
    { id: "cu-0160", matterId: "m-0160", date: d(-1), status: "Draft", bodyEN: "Your articles of incorporation are drafted and ready for your approval before filing.", bodyFR: "Vos statuts constitutifs sont rédigés et prêts pour votre approbation avant le dépôt." },
  ];

  return {
    version: SEED_VERSION,
    users: USERS, currentUserId: CURRENT_USER_ID,
    contacts, matters, deadlines, events, tasks, timeEntries, expenses,
    invoices, payments, trustTx, documents, clientUpdates, audit: [],
  };
}

// ---- Shared finance helpers (used by app.js and the suite) ----
// Per-matter billed = billable time dollars (hourly) + fixedFeeInvoiced
// (fixed-fee matters only; their time is Non-billable by arrangement, $0).
// Trust is computed from trustTx only — it never enters billed, collected,
// outstanding or budget figures.
export function matterFinance(state, matter) {
  const entries = state.timeEntries.filter((e) => e.matterId === matter.id);
  const fin = summarizeFinance(entries, matter.budget, 0);
  const invs = state.invoices.filter((i) => i.matterId === matter.id);
  const invoiced = invs.filter((i) => i.status === "Sent" || i.status === "Paid");
  const fixedFeeInvoiced = matter.feeArrangement === "Fixed fee"
    ? invoiced.reduce((a, i) => a + i.total, 0) : 0;
  const billed = fin.billed + fixedFeeInvoiced;
  const remaining = matter.budget - billed;
  const pct = matter.budget > 0 ? Math.round((billed / matter.budget) * 100) : 0;
  const collected = invs.filter((i) => i.status === "Paid").reduce((a, i) => a + i.total, 0);
  const outstanding = invs.filter((i) => i.status === "Sent").reduce((a, i) => a + i.total, 0);
  const trust = retainerSummary(state.trustTx.filter((t) => t.matterId === matter.id));
  return { ...fin, billed, remaining, pct, fixedFeeInvoiced, collected, outstanding, trust, invoices: invs, entries };
}

export function firmTotals(state) {
  let billed = 0, unbilled = 0, recordedHours = 0, nonBillHours = 0;
  for (const m of state.matters) {
    const f = matterFinance(state, m);
    billed += f.billed; unbilled += f.unbilled;
    recordedHours += f.hours; nonBillHours += f.nonBillHours;
  }
  const collected = state.invoices.filter((i) => i.status === "Paid").reduce((a, i) => a + i.total, 0);
  const outstanding = state.invoices.filter((i) => i.status === "Sent").reduce((a, i) => a + i.total, 0);
  const paymentsTotal = state.payments.reduce((a, p) => a + p.amount, 0);
  const trust = retainerSummary(state.trustTx);
  const totalHours = recordedHours + nonBillHours;
  const utilization = totalHours > 0 ? Math.round((recordedHours / totalHours) * 100) : 0;
  return {
    billed, unbilled, totalWorkValue: billed + unbilled,
    recordedHours, nonBillHours, totalHours, utilization,
    collected, outstanding, invoiced: collected + outstanding,
    paymentsTotal, trust,
  };
}
