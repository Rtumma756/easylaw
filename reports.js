// EasyLaw Reports — moved out of fin.js in Phase 3 (fin.js was 88.2KB
// against the 90KB single-file upload cap). One slice state (lawyer /
// practice area / matter / period) updating every KPI, chart and table
// together: the KPI cards are derived from the same sliced aggregation
// (summarizeBI) as the charts and tables — never firm-wide. Collected /
// outstanding are invoice-based (fixed-fee invoices have no time entries,
// so entry-level Paid sums would miss them) and filtered by the same
// slice: matter, practice area, responsible lawyer, period.
import { fmtCAD, fmtHours, summarizeBI } from "./finance.js";
import { matterFinance, firmTotals } from "./seed.js";

// Report UI state (view-local, not persisted). Owned here so fin.js and
// app.js both read it without a fin.js <-> reports.js import cycle.
export const reportState = { report: "revenue", slice: { lawyer: "All", area: "All", matter: "All", period: 365 } };
export function setReportType(type) { reportState.report = type; }
export function setReportSlice(patch) { Object.assign(reportState.slice, patch); }

export const REPORT_TYPES = ["receivable", "billingHistory", "client", "creditNotes", "matterProductivity", "payment", "paymentsCollected", "productivity", "revenue", "tax", "timeEntries", "trust"];

export function reportData(C) {
  const f = firmTotals(C.state);
  const fin = {};
  for (const m of C.state.matters) fin[m.id] = matterFinance(C.state, m);
  const s = reportState.slice;
  const bi = summarizeBI(C.state.matters, fin, { lawyer: s.lawyer, practiceArea: s.area, matterId: s.matter, periodDays: s.period }, C.state.users);
  // Sliced collected / outstanding: invoice-based, same slice as the
  // entries (matter, practice area, responsible lawyer, period). The old
  // code overwrote these with the firm-wide totals — the KPI cards then
  // never followed the slice.
  const cutoff = new Date(Date.now() - s.period * 86400000).toISOString().slice(0, 10);
  const inSlice = (m) => (s.matter === "All" || m.id === s.matter)
    && (s.area === "All" || m.practiceArea === s.area)
    && (s.lawyer === "All" || m.responsible === s.lawyer);
  let collected = 0, outstanding = 0;
  for (const inv of C.state.invoices) {
    const m = C.state.matters.find((x) => x.id === inv.matterId);
    if (!m || !inSlice(m) || inv.date < cutoff) continue;
    if (inv.status === "Paid") collected += inv.total;
    else if (inv.status === "Sent") outstanding += inv.total;
  }
  bi.collected = collected;
  bi.outstanding = outstanding;
  // Per-row collected / outstanding: the same invoice-based figures, by
  // matter + period (the row is already one matter).
  for (const r of bi.rows) {
    const mf = fin[r.matter.id];
    r.collected = 0; r.outstanding = 0;
    for (const inv of C.state.invoices.filter((i) => i.matterId === r.matter.id && i.date >= cutoff)) {
      if (inv.status === "Paid") r.collected += inv.total;
      else if (inv.status === "Sent") r.outstanding += inv.total;
    }
    // Fixed-fee billed is matter-level (its time entries are $0 by
    // arrangement): add the fixed fee invoiced in-period to the
    // entry-level billed, so the row and the Billed KPI match
    // matterFinance (M-0151: $3,500, not $0).
    if (r.matter.feeArrangement === "Fixed fee") {
      r.billed += C.state.invoices.filter((i) => i.matterId === r.matter.id && (i.status === "Sent" || i.status === "Paid") && i.date >= cutoff).reduce((a, i) => a + i.total, 0);
    }
    // Remaining / pct are lifetime matter figures (budget - lifetime
    // billed), not slice figures — take them from matterFinance so they
    // agree with the matter page (M-0151: remaining $0, 100%).
    r.remaining = mf.remaining;
    r.pct = mf.pct;
  }
  // Sliced trust = trust balances of the matters in the slice (rows are
  // already matter/area filtered; trust never enters revenue or budget).
  bi.trust = bi.rows.reduce((a, r) => a + ((r.trust && r.trust.balance) || 0), 0);
  return { f, fin, bi };
}

function barChart(C, title, rows, unit) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return `<div class="card"><h2>${C.esc(title)}</h2><p class="muted">${C.esc(C.t("axisUnits"))}: ${C.esc(unit)}</p>
  ${rows.map((r) => `<div class="bar-row"><span class="bar-label">${C.esc(r.label)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.round((r.value / max) * 100)}%"></div></div><span class="bar-value">${fmtCAD(r.value)}</span></div>`).join("")}</div>`;
}

export function renderReports(C) {
  const { bi } = reportData(C);
  const type = reportState.report;
  const s = reportState.slice;
  const sliceBar = `<div class="card"><h2>${C.esc(C.t("slice"))}</h2><div class="two-col">
    <label class="field">${C.esc(C.t("lawyer"))}<select id="slice-lawyer"><option value="All">${C.esc(C.t("all"))}</option>${C.state.users.map((u) => `<option value="${u.id}" ${s.lawyer === u.id ? "selected" : ""}>${C.esc(u.name)}</option>`).join("")}</select></label>
    <label class="field">${C.esc(C.t("practiceArea"))}<select id="slice-area"><option value="All">${C.esc(C.t("all"))}</option>${["Litigation", "Real Estate", "Family", "Corporate"].map((a) => `<option ${s.area === a ? "selected" : ""}>${C.esc(C.t(C.areaKey(a)))}</option>`).join("")}</select></label>
    <label class="field">${C.esc(C.t("matter"))}<select id="slice-matter"><option value="All">${C.esc(C.t("all"))}</option>${C.state.matters.map((m) => `<option value="${m.id}" ${s.matter === m.id ? "selected" : ""}>${C.esc(m.number)}</option>`).join("")}</select></label>
    <label class="field">${C.esc(C.t("period"))}<select id="slice-period"><option value="30" ${s.period === 30 ? "selected" : ""}>30 ${C.esc(C.t("days"))}</option><option value="90" ${s.period === 90 ? "selected" : ""}>90 ${C.esc(C.t("days"))}</option><option value="365" ${s.period === 365 ? "selected" : ""}>365 ${C.esc(C.t("days"))}</option></select></label>
  </div></div>`;
  // KPI cards from the SAME sliced aggregation as the charts and tables
  // below (bi) — collected, outstanding, unbilled, utilization and trust
  // all follow the slice.
  const billedTotal = bi.rows.reduce((a, r) => a + r.billed, 0);
  const kpis = `<div class="stats-grid">
    ${C.statCard(C.t("collected"), fmtCAD(bi.collected), C.t("sliceApplied"))}
    ${C.statCard(C.t("outstanding"), fmtCAD(bi.outstanding), "")}
    ${C.statCard(C.t("unbilled"), fmtCAD(bi.unbilled), "")}
    ${C.statCard(C.t("utilization"), bi.utilization + "%", `${fmtHours(bi.recordedHours)} / ${fmtHours(bi.totalHours)}`)}
    ${C.statCard(C.t("firmTrust"), fmtCAD(bi.trust), C.t("trustNeverRevenue"))}
    ${C.statCard(C.t("billed"), fmtCAD(billedTotal), "")}
  </div><p class="muted">${fmtCAD(billedTotal)} ${C.esc(C.t("billed"))} + ${fmtCAD(bi.unbilled)} ${C.esc(C.t("unbilled"))} = ${C.esc(C.t("totalWorkValue"))} ${fmtCAD(billedTotal + bi.unbilled)}</p>`;
  let body = "";
  const areaRows = Object.entries(bi.byArea).map(([k, v]) => ({ label: C.t(C.areaKey(k)), value: v.dollars }));
  const lawyerRows = Object.entries(bi.byLawyer).map(([k, v]) => ({ label: C.userById(k).name, value: v.dollars }));
  const catRows = Object.entries(bi.byCat).map(([k, v]) => ({ label: k, value: v.dollars }));
  if (type === "creditNotes") {
    const notes = C.state.creditNotes || [];
    body = notes.length ? `<div class="card table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("date"))}</th><th>${C.esc(C.t("invoice"))}</th><th>${C.esc(C.t("amount"))}</th></tr></thead><tbody>${notes.map((n) => `<tr><td>${C.esc(n.date)}</td><td>${C.esc(n.invoiceNumber)}</td><td>${fmtCAD(n.amount)}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="card">${`<p class="muted">${C.esc(C.t("noCreditNotes"))}</p>`}</div>`;
  } else if (type === "trust") {
    body = barChart(C, C.t("reportTrust"), bi.rows.map((r) => ({ label: r.matter.number, value: (r.trust && r.trust.balance) || 0 })), "CAD ($)") +
      `<div class="card table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("matter"))}</th><th>${C.esc(C.t("received"))}</th><th>${C.esc(C.t("used"))}</th><th>${C.esc(C.t("balance"))}</th></tr></thead><tbody>${bi.rows.map((r) => { const tr = r.trust || { received: 0, used: 0, balance: 0 }; return `<tr><td>${C.esc(r.matter.number)}</td><td>${fmtCAD(tr.received)}</td><td>${fmtCAD(tr.used)}</td><td>${fmtCAD(tr.balance)}</td></tr>`; }).join("")}</tbody></table><p class="muted">${C.esc(C.t("trustNeverRevenue"))}</p></div>`;
  } else if (type === "timeEntries") {
    body = barChart(C, C.t("reportTimeEntries"), catRows, "CAD ($)") +
      `<div class="card table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("matter"))}</th><th>${C.esc(C.t("hours"))}</th><th>${C.esc(C.t("billed"))}</th><th>${C.esc(C.t("unbilled"))}</th></tr></thead><tbody>${bi.rows.map((r) => `<tr><td>${C.esc(r.matter.number)}</td><td>${fmtHours(r.hours)}</td><td>${fmtCAD(r.billed)}</td><td>${fmtCAD(r.unbilled)}</td></tr>`).join("")}</tbody></table></div>`;
  } else if (type === "matterProductivity" || type === "productivity") {
    body = barChart(C, C.t("reportProductivity"), lawyerRows, "CAD ($)") +
      `<div class="card table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("lawyer"))}</th><th>${C.esc(C.t("billed"))}</th><th>${C.esc(C.t("hours"))}</th></tr></thead><tbody>${Object.entries(bi.byLawyer).map(([k, v]) => `<tr><td>${C.esc(C.userById(k).name)}</td><td>${fmtCAD(v.dollars)}</td><td>${fmtHours(v.hours)}</td></tr>`).join("")}</tbody></table></div>`;
  } else if (type === "client") {
    const slicedClients = C.state.contacts.filter((c) => c.role === "Client" && bi.rows.some((r) => r.matter.client === c.id));
    body = barChart(C, C.t("reportClient"), slicedClients.map((c) => ({ label: c.name, value: C.state.matters.filter((m) => m.client === c.id).reduce((a, m) => a + matterFinance(C.state, m).billed, 0) })), "CAD ($)") +
      `<div class="card table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("client"))}</th><th>${C.esc(C.t("billed"))}</th><th>${C.esc(C.t("outstanding"))}</th></tr></thead><tbody>${slicedClients.map((c) => { const ms = C.state.matters.filter((m) => m.client === c.id); return `<tr><td>${C.esc(c.name)}</td><td>${fmtCAD(ms.reduce((a, m) => a + matterFinance(C.state, m).billed, 0))}</td><td>${fmtCAD(ms.reduce((a, m) => a + matterFinance(C.state, m).outstanding, 0))}</td></tr>`; }).join("")}</tbody></table></div>`;
  } else if (type === "tax") {
    const tax = Math.round(bi.collected * 0.13);
    body = `<div class="card"><h2>${C.esc(C.t("reportTax"))}</h2><p>${C.esc(C.t("taxNote"))}</p><dl class="facts"><dt>${C.esc(C.t("collected"))}</dt><dd>${fmtCAD(bi.collected)}</dd><dt>HST 13%</dt><dd>${fmtCAD(tax)}</dd></dl></div>`;
  } else {
    // revenue / receivable / billingHistory / payment / paymentsCollected default: area + lawyer charts + matter table
    body = barChart(C, C.t("reportRevenue"), areaRows, "CAD ($)") + barChart(C, C.t("reportProductivity"), lawyerRows, "CAD ($)") +
      `<div class="card table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("matter"))}</th><th>${C.esc(C.t("billed"))}</th><th>${C.esc(C.t("collected"))}</th><th>${C.esc(C.t("unbilled"))}</th><th>${C.esc(C.t("remaining"))}</th></tr></thead><tbody>${bi.rows.map((r) => `<tr><td>${C.esc(r.matter.number)}</td><td>${fmtCAD(r.billed)}</td><td>${fmtCAD(r.collected)}</td><td>${fmtCAD(r.unbilled)}</td><td>${fmtCAD(r.remaining)}</td></tr>`).join("")}</tbody></table></div>`;
  }
  return `<section class="view" id="view-reports"><h1>${C.esc(C.t("reports"))}</h1>
    <div class="today-tabs" style="flex-wrap:wrap">${REPORT_TYPES.map((r) => `<button data-report-type="${r}" class="${type === r ? "active" : ""}">${C.esc(C.t("report" + r[0].toUpperCase() + r.slice(1)))}</button>`).join("")}</div>
    ${sliceBar}${kpis}${body}</section>`;
}
