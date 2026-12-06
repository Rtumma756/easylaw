// EasyLaw shell — Phase 1 scaffold. Today, Matters (list + read-only
// detail), Contacts (read-only), Manage (settings incl. Connected apps).
// Names follow the Clio map (spec § "Clio map alignment", Dec 5, 2026):
// Today replaces Dashboard; Manage is Clio's settings area. Every figure
// is computed from the shared ledger (seed.js matterFinance / firmTotals
// over finance.js) — no figure is typed into a view.
// The remaining modules (Calendar, Inbox, Documents, and the Manage
// submenu: All tasks, Time & expenses, Invoices, Accounts, Reports) are
// Agent 2's job; the nav lists only the views that exist, so nothing here
// is a placeholder.
import { loadState, saveState } from "./store.js";
import { matterFinance, firmTotals } from "./seed.js";
import { fmtCAD, fmtHours, entryDollars, entryStatusKey, buildTimeEntry, findOverlap, allCategories, categoryRate } from "./finance.js";
import { fmtDateShort, iso, plainDue } from "./rules.js";
import { STRINGS, tr } from "./i18n.js";
import { renderCalendar, renderInbox, renderDocuments, renderTasks, renderTime, renderInvoices, renderAccounts, renderDocketing, renderUpdates, renderReports, flowHtml, wireFlow, openFlow, handleInline, conflictSearch, mod, DOCKETCA_URL, LEGALHELP_URL } from "./fin.js";
import { stepArtHtml } from "./stepart.js";
import { reportState } from "./reports.js";

const state = loadState();
let lang = "en";
let todayTab = "priorities"; // Today tabs: priorities | tasks | notifications
let flash = ""; // one-shot confirmation message shown after a save
let createMenuOpen = false;
let headerTimerStart = null;
let headerTimerInterval = null;
function headerTimerElapsed() {
  if (!headerTimerStart) return "";
  const s = Math.floor((Date.now() - headerTimerStart) / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
function stopHeaderTimer() {
  if (!headerTimerStart) return;
  const mins = Math.max(1, Math.round((Date.now() - headerTimerStart) / 60000));
  headerTimerStart = null;
  if (headerTimerInterval) { clearInterval(headerTimerInterval); headerTimerInterval = null; }
  openTimeWizard({ hours: Math.floor(mins / 60), minutes: mins % 60 });
}

// ---- Time entry wizard (the core flow) ----
// Matter → Activity → Time → Review. State lives module-side so the modal
// survives re-renders. Agent 2 opens the same wizard from Time & expenses
// via window.openTimeWizard (no changes needed there).
let wizardOpen = false;
let wizard = null;
let timerInterval = null;
function newWizard() {
  return {
    step: 1, matterId: "", category: "Research", item: "", date: todayISO(),
    startMin: "", endMin: "", hours: "", minutes: "",
    rateOption: "activity", customRate: "", status: "Billable",
    error: "", timerStart: null,
  };
}
function openTimeWizard(preset = null) {
  wizard = newWizard();
  if (preset) {
    if (preset.hours != null) wizard.hours = String(preset.hours);
    if (preset.minutes != null) wizard.minutes = String(preset.minutes);
  }
  wizardOpen = true;
  createMenuOpen = false;
  render();
}
window.openTimeWizard = openTimeWizard;
try { lang = localStorage.getItem("easylaw-lang") === "fr" ? "fr" : "en"; } catch {}
const t = (k) => tr(lang, k);
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const todayISO = () => iso(new Date());
const userById = (id) => state.users.find((u) => u.id === id) || { name: "—", role: "—" };
const contactById = (id) => state.contacts.find((c) => c.id === id) || { name: "—" };
const matterById = (id) => state.matters.find((m) => m.id === id);
const areaKey = (a) => ({ Litigation: "litigation", "Real Estate": "realEstate", Family: "family", Corporate: "corporate" }[a] || "other");
const roleKey = (r) => ({ Lawyer: "lawyer", Associate: "roleAssociate", Paralegal: "paralegal", Admin: "admin", "Law Clerk": "roleLawClerk" }[r] || "other");
const statusKey = (s) => s === "Open" ? "open" : s === "Closed" ? "closed" : s === "Done" ? "done" : s === "Sent" ? "sent" : s === "Paid" ? "paid" : s === "Draft" ? "draft" : "other";
const feeKey = (f) => f === "Hourly" ? "hourly" : f === "Fixed fee" ? "fixedFee" : "contingency";
const fmtTime = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

function setLang(l) {
  lang = l === "fr" ? "fr" : "en";
  try { localStorage.setItem("easylaw-lang", lang); } catch {}
  render();
}

function setProfile(id) {
  if (!state.users.some((u) => u.id === id)) return;
  state.currentUserId = id;
  saveState(state);
  render();
}

function statCard(label, value, sub) {
  return `<div class="stat"><div class="stat-label">${esc(label)}</div><div class="stat-value">${esc(value)}</div>${sub ? `<div class="stat-sub">${esc(sub)}</div>` : ""}</div>`;
}

function renderHeader() {
  const me = userById(state.currentUserId);
  return `
  <header class="app-header">
    <div class="brand"><span class="brand-mark">EL</span><span class="brand-name">${esc(t("appName"))}</span><span class="demo-badge">${esc(t("demoBadge"))}</span></div>
    <div class="header-search"><input id="search-box" type="search" placeholder="${esc(t("searchPlaceholder"))}" aria-label="${esc(t("searchPlaceholder"))}"></div>
    <div class="header-controls">
      <button id="header-timer-btn" title="${esc(t("timerToEntry"))}">${headerTimerStart ? `${esc(t("stopTimerHeader"))} ${headerTimerElapsed()}` : esc(t("startTimerHeader"))}</button>
      <div class="create-menu">
        <button id="create-btn" aria-haspopup="true">+ ${esc(t("create"))}</button>
        ${createMenuOpen ? `<div class="create-dropdown">${CREATE_ITEMS.filter((i) => i.built).map((i) =>
          `<button data-create="${i.id}" data-action="${i.action}" data-flow="${i.flow || ""}">${esc(t(i.key))}</button>`).join("")}</div>` : ""}
      </div>
      <label class="profile-switch"><span>${esc(t("profile"))}</span>
        <select id="profile-select" aria-label="${esc(t("switchProfile"))}">
          ${state.users.map((u) => `<option value="${u.id}" ${u.id === state.currentUserId ? "selected" : ""}>${esc(u.name)} — ${esc(t(roleKey(u.role)))}</option>`).join("")}
        </select>
      </label>
      <div class="lang-toggle" role="group" aria-label="${esc(t("language"))}">
        <button id="lang-en" class="${lang === "en" ? "active" : ""}">EN</button>
        <button id="lang-fr" class="${lang === "fr" ? "active" : ""}">FR</button>
      </div>
    </div>
  </header>
  <div class="demo-banner">${esc(t("demoBanner"))}</div>`;
}

// Nav in Clio's order (spec § "Clio map alignment"). All Phase 2 modules
// are built: Calendar, Inbox, Documents and the Manage submenu views are
// live. Grow / Work / Online payments are deliberately excluded (locked
// paid upsells in Clio) and must never appear here.
const NAV_ITEMS = [
  { id: "today", key: "navToday", href: "#/today", built: true },
  { id: "calendar", key: "navCalendar", href: "#/calendar", built: true },
  { id: "inbox", key: "navInbox", href: "#/inbox", built: true },
  { id: "matters", key: "navMatters", href: "#/matters", built: true },
  { id: "contacts", key: "navContacts", href: "#/contacts", built: true },
  { id: "documents", key: "navDocuments", href: "#/documents", built: true },
  { id: "manage", key: "navManage", href: "#/manage", built: true },
];
function renderNav(active) {
  return `<nav class="module-nav">${NAV_ITEMS.filter((i) => i.built).map((i) =>
    `<a href="${i.href}" data-nav="${i.id}" class="${active === i.id ? "active" : ""}">${esc(t(i.key))}</a>`).join("")}</nav>`;
}

// Create (+) menu in Clio's order. Only "New time entry" is built in the
// scaffold — Agent 2 flips `built` to true as it ships each create flow.
// (The menu never lists an unbuilt item: no placeholders.)
const CREATE_ITEMS = [
  { id: "newTimeEntry", key: "newTimeEntry", built: true, action: "open-time-wizard" },
  { id: "newEvent", key: "newEvent", built: true, action: "open-flow", flow: "event" },
  { id: "newTask", key: "newTask", built: true, action: "open-flow", flow: "task" },
  { id: "newMatter", key: "newMatter", built: true, action: "open-flow", flow: "matter" },
  { id: "newExpense", key: "newExpense", built: true, action: "open-flow", flow: "expense" },
  { id: "newContact", key: "newContact", built: true, action: "open-flow", flow: "contact" },
  { id: "recordPayment", key: "recordPayment", built: true, action: "open-flow", flow: "payment" },
  { id: "newInvoice", key: "newInvoice", built: true, action: "open-flow", flow: "bill" },
  { id: "newDocument", key: "newDocument", built: true, action: "open-flow", flow: "document" },
  { id: "newNote", key: "newNote", built: true, action: "open-flow", flow: "note" },
  { id: "newBill", key: "newBill", built: true, action: "open-flow", flow: "bill" },
];

// ---- Wizard computation (single source of truth for live amount, review
// and confirm — all three must agree) ----
function toMin(hhmm) {
  const [h, m] = String(hhmm || "").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}
function wizardMinutes() {
  if (wizard.startMin && wizard.endMin) return toMin(wizard.endMin) - toMin(wizard.startMin);
  return (Number(wizard.hours || 0) * 60) + Number(wizard.minutes || 0);
}
function wizardComputed() {
  const m = matterById(wizard.matterId);
  if (!m) return { error: "errChooseMatter" };
  const minutes = wizardMinutes();
  if (!(minutes > 0)) return { error: wizard.startMin && wizard.endMin ? "errEndAfterStart" : "errDuration" };
  const hours = Math.round((minutes / 60) * 100) / 100;
  const byArrangement = m.feeArrangement && m.feeArrangement !== "Hourly" ? m.feeArrangement : null;
  let rate, rateSource;
  if (wizard.rateOption === "matter") {
    if (!m.hourlyRate) return { error: "errNoMatterRate" };
    rate = m.hourlyRate; rateSource = "Matter";
  } else if (wizard.rateOption === "custom") {
    const cr = Number(wizard.customRate);
    if (!(cr > 0)) return { error: "errRate" };
    rate = cr; rateSource = "Custom";
  } else {
    rate = categoryRate(state, wizard.category); rateSource = "Activity";
  }
  const status = byArrangement ? "Non-billable" : wizard.status;
  const amount = status === "Non-billable" ? 0 : hours * rate;
  // Billable work shows Unbilled until a bill is generated for it — never
  // "Invoiced" at log time (see finance.js entryBilling).
  const billing = status === "Billable" ? "Unbilled" : status === "Unbilled" ? "Unbilled" : "—";
  return { matter: m, hours, minutes, rate, rateSource, amount, byArrangement, status, billing };
}
function wizardOverlap() {
  if (!wizard.startMin || !wizard.endMin) return null;
  return findOverlap(state.timeEntries, {
    owner: state.currentUserId, date: wizard.date,
    startMin: toMin(wizard.startMin), endMin: toMin(wizard.endMin),
  });
}
function closeWizard() {
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  wizardOpen = false;
  wizard = null;
  render();
}

function greetingKey() {
  const h = new Date().getHours();
  return h < 12 ? "greetingMorning" : h < 18 ? "greetingAfternoon" : "greetingEvening";
}

function renderToday() {
  const f = firmTotals(state);
  const today = todayISO();
  const me = userById(state.currentUserId);
  const eventsToday = state.events.filter((e) => e.date === today);
  const tasksToday = state.tasks.filter((x) => x.dueDate === today && x.status === "Open");
  const overdueDl = state.deadlines.filter((x) => x.status === "Open" && x.date < today);
  const criticalDl = state.deadlines.filter((x) => x.status === "Open" && x.critical);
  const highTasks = state.tasks.filter((x) => x.status === "Open" && x.priority === "High");
  const overdueTasks = state.tasks.filter((x) => x.status === "Open" && x.dueDate < today);
  const myTasks = state.tasks.filter((x) => x.assignee === state.currentUserId);
  const todayEntries = state.timeEntries.filter((e) => e.date === today);
  const todayHours = todayEntries.reduce((a, e) => a + e.hours, 0);
  const todayAmount = todayEntries.reduce((a, e) => a + entryDollars(e), 0);
  const trustRows = state.matters.map((m) => {
    const mf = matterFinance(state, m);
    return `<tr><td>${esc(m.name)}</td><td>${fmtCAD(mf.trust.received)}</td><td>${fmtCAD(mf.trust.used)}</td><td><strong>${fmtCAD(mf.trust.balance)}</strong></td></tr>`;
  }).join("");
  const tabBtn = (id, key) => `<button data-today-tab="${id}" class="${todayTab === id ? "active" : ""}">${esc(t(key))}</button>`;
  let tabBody = "";
  if (todayTab === "priorities") {
    const rows = [
      ...overdueDl.map((x) => ({ label: `${esc(lang === "fr" && x.titleFr ? x.titleFr : x.title)}`, sub: `${esc(t("overdue"))} · ${plainDue(new Date(x.date + "T12:00:00"), new Date(), lang)} · ${esc((matterById(x.matterId) || {}).name || "")}` })),
      ...criticalDl.filter((x) => !overdueDl.includes(x)).map((x) => ({ label: `${esc(lang === "fr" && x.titleFr ? x.titleFr : x.title)}`, sub: `${esc(t("critical"))} · ${plainDue(new Date(x.date + "T12:00:00"), new Date(), lang)} · ${esc((matterById(x.matterId) || {}).name || "")}` })),
      ...overdueTasks.map((x) => ({ label: esc(x.title), sub: `${esc(t("overdue"))} · ${esc(t("due"))} ${fmtDateShort(new Date(x.dueDate + "T12:00:00"), lang)} · ${esc((matterById(x.matterId) || {}).name || "")}` })),
      ...highTasks.filter((x) => !overdueTasks.includes(x)).map((x) => ({ label: esc(x.title), sub: `${esc(t("priority"))}: ${esc(t("high"))} · ${esc(t("due"))} ${fmtDateShort(new Date(x.dueDate + "T12:00:00"), lang)} · ${esc((matterById(x.matterId) || {}).name || "")}` })),
    ];
    tabBody = rows.length
      ? `<ul class="clean-list">${rows.map((r) => `<li>${r.label}<span class="muted"> · ${r.sub}</span></li>`).join("")}</ul>`
      : `<p class="muted">${esc(t("noItems"))}</p>`;
  } else if (todayTab === "tasks") {
    tabBody = myTasks.length
      ? `<ul class="clean-list">${myTasks.map((x) => `<li>${esc(x.title)}<span class="muted"> · ${esc(t(statusKey(x.status)))} · ${esc(t("due"))} ${fmtDateShort(new Date(x.dueDate + "T12:00:00"), lang)} · ${esc((matterById(x.matterId) || {}).name || "")}</span></li>`).join("")}</ul>`
      : `<p class="muted">${esc(t("noItems"))}</p>`;
  } else {
    tabBody = state.audit.length
      ? `<ul class="clean-list">${state.audit.map((a) => `<li>${esc(a.detail)}<span class="muted"> · ${esc(a.at)} · ${esc(a.user)}</span></li>`).join("")}</ul>`
      : `<p class="muted">${esc(t("noNotifications"))}</p>`;
  }
  return `
  <section class="view" id="view-today">
    <div class="view-head"><h1>${esc(t(greetingKey()))}, ${esc(me.name)}</h1>
      <button class="primary-btn" data-action="open-time-wizard">${esc(t("logTime"))}</button></div>
    <div class="today-tabs" role="tablist">
      ${tabBtn("priorities", "priorities")}${tabBtn("tasks", "yourTasks")}${tabBtn("notifications", "notifications")}
    </div>
    <div class="card" id="today-tab-panel">${tabBody}</div>
    <div class="stats-grid">
      ${statCard(t("todaysLoggedTime"), `${fmtHours(todayHours)} · ${fmtCAD(todayAmount)}`, "")}
      ${statCard(t("unbilledTime"), fmtCAD(f.unbilled), `${t("recordedHours")}: ${fmtHours(f.recordedHours)}`)}
      ${statCard(t("outstanding"), fmtCAD(f.outstanding), `${t("invoiced")} ${fmtCAD(f.invoiced)}`)}
      ${statCard(t("collected"), fmtCAD(f.collected), `${t("totalWorkValue")} ${fmtCAD(f.totalWorkValue)}`)}
      ${statCard(t("firmTrust"), fmtCAD(f.trust.balance), `${t("received")} ${fmtCAD(f.trust.received)} · ${t("used")} ${fmtCAD(f.trust.used)}`)}
      ${statCard(t("recordedHours"), fmtHours(f.recordedHours), `${t("utilization")} ${f.utilization}%`)}
      ${statCard(t("billed"), fmtCAD(f.billed), `${t("budget")} ${fmtCAD(state.matters.reduce((a, m) => a + m.budget, 0))}`)}
    </div>
    <div class="card">
      <h2>${esc(t("todaysAgenda"))}</h2>
      ${eventsToday.length ? `<ul class="clean-list">${eventsToday.map((e) => {
        const m = matterById(e.matterId);
        return `<li><strong>${fmtTime(e.startMin)}–${fmtTime(e.endMin)}</strong> ${esc(e.title)}<span class="muted"> · ${m ? esc(m.name) : ""}</span></li>`;
      }).join("")}</ul>` : `<p class="muted">${esc(t("todaysEventsEmpty"))}</p>`}
      ${tasksToday.length ? `<ul class="clean-list">${tasksToday.map((x) => {
        const m = matterById(x.matterId);
        return `<li><strong>${esc(t("priority"))}: ${esc(t(x.priority.toLowerCase()))}</strong> — ${esc(x.title)}<span class="muted"> · ${m ? esc(m.name) : ""} · ${esc(userById(x.assignee).name)}</span></li>`;
      }).join("")}</ul>` : `<p class="muted">${esc(t("todaysTasksEmpty"))}</p>`}
    </div>
    <div class="card">
      <h2>${esc(t("trustBalances"))}</h2>
      <table class="data-table"><thead><tr><th>${esc(t("matter"))}</th><th>${esc(t("received"))}</th><th>${esc(t("used"))}</th><th>${esc(t("balance"))}</th></tr></thead>
      <tbody>${trustRows}</tbody></table>
    </div>
    <div class="card">
      <h2>${esc(t("recentMatters"))}</h2>
      <ul class="clean-list">${state.matters.map((m) => {
        const mf = matterFinance(state, m);
        return `<li><a href="#/matter/${m.id}">${esc(m.number)} — ${esc(m.name)}</a><span class="muted"> · ${esc(t("billed"))} ${fmtCAD(mf.billed)} · ${esc(t("remaining"))} ${mf.budget > 0 ? fmtCAD(mf.remaining) : esc(t("noFeeBudget"))}</span></li>`;
      }).join("")}</ul>
    </div>
  </section>`;
}

function renderMatters() {
  const tab = mod.matterTab;
  let list = state.matters;
  if (tab === "leads" || tab === "pending") list = state.matters.filter((m) => m.status === "Pending");
  if (tab === "clients") {
    const clients = state.contacts.filter((c) => c.role === "Client");
    return `<section class="view" id="view-matters"><div class="view-head"><h1>${esc(t("matters"))}</h1>
      <button class="primary-btn" data-action="open-flow" data-flow="matter">${esc(t("newMatter"))}</button></div>
      <div class="today-tabs">${[["matters", "matters"], ["clients", "clientsTab"], ["leads", "leads"], ["pending", "pendingTab"]].map(([id, key]) => `<button data-matter-tab="${id}" class="${tab === id ? "active" : ""}">${esc(t(key))}</button>`).join("")}</div>
      <div class="cards-grid">${clients.map((c) => `<div class="card contact-card"><h2>${esc(c.name)}</h2><p class="muted">${esc(c.email)} · ${esc(c.phone)}</p><p>${c.matterIds.map((id) => { const m = matterById(id); return m ? `<a href="#/matter/${m.id}">${esc(m.number)}</a>` : ""; }).join(", ")}</p></div>`).join("")}</div></section>`;
  }
  const rows = list.map((m) => {
    const mf = matterFinance(state, m);
    const pct = mf.budget > 0 ? `${mf.pct}%` : "—";
    return `<tr>
      <td><a href="#/matter/${m.id}">${esc(m.number)}</a></td>
      <td><a href="#/matter/${m.id}">${esc(m.name)}</a></td>
      <td>${esc(contactById(m.client).name)}</td>
      <td>${esc(t(areaKey(m.practiceArea)))}</td>
      <td>${esc(t(statusKey(m.status)))}</td>
      <td>${mf.budget > 0 ? fmtCAD(m.budget) : esc(t("noFeeBudget"))}</td>
      <td>${fmtCAD(mf.billed)} (${pct})</td>
      <td>${mf.budget > 0 ? fmtCAD(mf.remaining) : "—"}</td>
    </tr>`;
  }).join("");
  return `
  <section class="view" id="view-matters">
    <div class="view-head"><h1>${esc(t("matters"))}</h1>
      <button class="primary-btn" data-action="open-flow" data-flow="matter">${esc(t("newMatter"))}</button></div>
    <div class="today-tabs">${[["matters", "matters"], ["clients", "clientsTab"], ["leads", "leads"], ["pending", "pendingTab"]].map(([id, key]) => `<button data-matter-tab="${id}" class="${tab === id ? "active" : ""}">${esc(t(key))}</button>`).join("")}</div>
    ${list.length ? `<div class="card table-wrap"><table class="data-table"><thead><tr>
      <th>${esc(t("matterNumber"))}</th><th>${esc(t("matter"))}</th><th>${esc(t("client"))}</th>
      <th>${esc(t("practiceArea"))}</th><th>${esc(t("status"))}</th><th>${esc(t("budget"))}</th>
      <th>${esc(t("billed"))}</th><th>${esc(t("remaining"))}</th>
    </tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="muted">${esc(t("noItems"))}</p>`}
  </section>`;
}

function renderMatterDetail(id) {
  const m = matterById(id);
  if (!m) return `<section class="view"><h1>${esc(t("matter"))}</h1><p class="muted">${esc(t("noItems"))}</p><p><a href="#/matters">${esc(t("backToMatters"))}</a></p></section>`;
  const mf = matterFinance(state, m);
  const c = contactById(m.client);
  const dl = state.deadlines.filter((x) => x.matterId === m.id);
  const tk = state.tasks.filter((x) => x.matterId === m.id);
  const docs = state.documents.filter((x) => x.matterId === m.id);
  const barPct = mf.budget > 0 ? Math.min(100, mf.pct) : 0;
  return `
  <section class="view" id="view-matter-detail">
    <p><a href="#/matters">← ${esc(t("backToMatters"))}</a></p>
    <h1>${esc(m.name)}</h1>
    <p class="muted">${esc(m.number)} · ${esc(t(statusKey(m.status)))} · ${esc(t(areaKey(m.practiceArea)))}</p>
    <p><button data-matter-close="${m.id}">${esc(t(m.status === "Closed" ? "reopenMatter" : "closeMatter"))}</button></p>
    <div class="card"><h2>${esc(t("courtHearing"))}</h2>
      <p class="muted">${esc(m.court)} · ${esc(m.trigger.event)} — ${fmtDateShort(new Date(m.trigger.date + "T12:00:00"), lang)}</p>
      <p><a href="https://legal-help-app.vercel.app" target="_blank" rel="noopener">${esc(t("openInLegalHelp"))}</a></p>
    </div>
    <div class="card"><dl class="facts">
      <dt>${esc(t("client"))}</dt><dd>${esc(c.name)}</dd>
      <dt>${esc(t("responsible"))}</dt><dd>${esc(userById(m.responsible).name)}</dd>
      <dt>${esc(t("openDate"))}</dt><dd>${fmtDateShort(new Date(m.openDate + "T12:00:00"), lang)}</dd>
      <dt>${esc(t("feeArrangement"))}</dt><dd>${esc(t(feeKey(m.feeArrangement)))}</dd>
      <dt>${esc(t("court"))}</dt><dd>${esc(m.court)}</dd>
      <dt>${esc(t("trigger"))}</dt><dd>${esc(m.trigger.event)} — ${fmtDateShort(new Date(m.trigger.date + "T12:00:00"), lang)}</dd>
      <dt>${esc(t("notes"))}</dt><dd>${esc(m.notes)}</dd>
    </dl></div>
    <div class="stats-grid">
      ${statCard(t("budget"), mf.budget > 0 ? fmtCAD(mf.budget) : t("noFeeBudget"), mf.budget > 0 ? `${mf.pct}% ${t("billed").toLowerCase()}` : "")}
      ${statCard(t("budgetRemaining"), mf.budget > 0 ? fmtCAD(mf.remaining) : "—", "")}
      ${statCard(t("unbilled"), fmtCAD(mf.unbilled), `${fmtHours(mf.unbilledHours)}`)}
      ${statCard(t("recordedHours"), fmtHours(mf.hours), `${t("billed")} ${fmtCAD(mf.billed)}`)}
    </div>
    <div class="card"><h2>${esc(t("budget"))}</h2>
      <div class="budget-bar" role="img" aria-label="${esc(t("budget"))} ${barPct}%"><div class="budget-fill" style="width:${barPct}%"></div></div>
      <p class="muted">${fmtCAD(mf.billed)} ${t("billed").toLowerCase()} / ${mf.budget > 0 ? fmtCAD(mf.budget) : esc(t("noFeeBudget"))} · ${esc(t("collected"))} ${fmtCAD(mf.collected)} · ${esc(t("outstanding"))} ${fmtCAD(mf.outstanding)}</p>
    </div>
    <div class="card"><h2>${esc(t("timeEntries"))}</h2>
      <div class="table-wrap"><table class="data-table"><thead><tr><th>${esc(t("date"))}</th><th>${esc(t("item"))}</th><th>${esc(t("category"))}</th><th>${esc(t("hours"))}</th><th>${esc(t("status"))}</th><th>${esc(t("amount"))}</th></tr></thead>
      <tbody>${mf.entries.map((e) => `<tr><td>${fmtDateShort(new Date(e.date + "T12:00:00"), lang)}</td><td>${esc(e.item)}</td><td>${esc(e.category)}</td><td>${fmtHours(e.hours)}</td><td>${esc(t(entryStatusKey(e)))}</td><td>${fmtCAD(entryDollars(e))}</td></tr>`).join("")}</tbody></table></div>
      <p class="muted">${esc(t("total"))}: ${fmtCAD(mf.billed + mf.unbilled)} · ${fmtHours(mf.hours)} ${t("recordedHours").toLowerCase()}</p>
    </div>
    <div class="card"><h2>${esc(t("trustLedger"))}</h2>
      <div class="table-wrap"><table class="data-table"><thead><tr><th>${esc(t("date"))}</th><th>${esc(t("item"))}</th><th>${esc(t("status"))}</th><th>${esc(t("amount"))}</th></tr></thead>
      <tbody>${state.trustTx.filter((x) => x.matterId === m.id && x.amount !== 0).map((x) => `<tr><td>${fmtDateShort(new Date(x.date + "T12:00:00"), lang)}</td><td>${esc(x.note)}</td><td>${esc(t(x.type === "Received" ? "received" : x.type === "Used" ? "used" : "replenished"))}</td><td>${fmtCAD(x.amount)}</td></tr>`).join("")}</tbody></table></div>
      <p class="muted">${esc(t("balance"))}: ${fmtCAD(mf.trust.balance)} (${esc(t("received"))} ${fmtCAD(mf.trust.received)} − ${esc(t("used"))} ${fmtCAD(mf.trust.used)})</p>
    </div>
    <div class="two-col">
      <div class="card"><h2>${esc(t("deadlines"))}</h2>
        <ul class="clean-list">${dl.map((x) => `<li>${esc(lang === "fr" && x.titleFr ? x.titleFr : x.title)}<span class="muted"> · ${plainDue(new Date(x.date + "T12:00:00"), new Date(), lang)}</span></li>`).join("") || `<li class="muted">${esc(t("noItems"))}</li>`}</ul>
        <p><a href="https://docketca.vercel.app" target="_blank" rel="noopener">${esc(t("openInDocketcaMatter"))}</a></p>
      </div>
      <div class="card"><h2>${esc(t("tasks"))}</h2>
        <ul class="clean-list">${tk.map((x) => `<li>${esc(x.title)}<span class="muted"> · ${esc(t(statusKey(x.status)))} · ${esc(t("due"))} ${fmtDateShort(new Date(x.dueDate + "T12:00:00"), lang)}</span></li>`).join("") || `<li class="muted">${esc(t("noItems"))}</li>`}</ul>
      </div>
    </div>
    <div class="card"><h2>${esc(t("matterNotes"))}</h2>
      <p><button data-action="open-flow" data-flow="note" data-matter="${m.id}">${esc(t("newNote"))}</button></p>
      <ul class="clean-list">${(state.notes || []).filter((n) => n.matterId === m.id).map((n) => `<li>${esc(n.text)}<span class="muted"> · ${esc(n.date)} · ${esc(userById(n.by).name)}</span></li>`).join("") || `<li class="muted">${esc(t("noItems"))}</li>`}</ul>
    </div>
    <div class="two-col">
      <div class="card"><h2>${esc(t("documents"))}</h2>
        <p class="muted">${esc(t("documentsNote"))}</p>
        <ul class="clean-list">${docs.map((x) => `<li>${esc(x.name)}<span class="muted"> · ${esc(x.type)} · ${fmtDateShort(new Date(x.date + "T12:00:00"), lang)}</span></li>`).join("") || `<li class="muted">${esc(t("noItems"))}</li>`}</ul>
      </div>
      <div class="card"><h2>${esc(t("invoices"))}</h2>
        <ul class="clean-list">${mf.invoices.map((x) => `<li>${esc(x.number)} — ${fmtCAD(x.total)}<span class="muted"> · ${esc(t(statusKey(x.status)))} · ${fmtDateShort(new Date(x.date + "T12:00:00"), lang)}</span></li>`).join("") || `<li class="muted">${esc(t("noItems"))}</li>`}</ul>
      </div>
    </div>
  </section>`;
}

function renderContacts() {
  const tab = mod.contactsTab;
  const tabBar = `<div class="today-tabs"><button data-contacts-tab="contacts" class="${tab === "contacts" ? "active" : ""}">${esc(t("contacts"))}</button><button data-contacts-tab="conflicts" class="${tab === "conflicts" ? "active" : ""}">${esc(t("conflictChecks"))}</button></div>`;
  if (tab === "conflicts") {
    const q = mod.conflictQ || "";
    const res = q.trim().length >= 2 ? conflictSearch(state, q) : { contacts: [], matters: [] };
    return `<section class="view" id="view-contacts"><div class="view-head"><h1>${esc(t("contacts"))}</h1></div>${tabBar}
    <div class="card"><h2>${esc(t("conflictChecks"))}</h2><p class="muted">${esc(t("conflictSearch"))}</p>
      <label class="field">${esc(t("name"))}<input id="conflict-query" type="search" value="${esc(q)}" placeholder="${esc(t("conflictSearch"))}"></label>
      ${q.trim().length >= 2 ? (res.contacts.length || res.matters.length
        ? `<h3>${esc(t("conflictResults"))}</h3><ul class="clean-list">${res.contacts.map((c) => `<li>${esc(c.name)}<span class="muted"> · ${esc(c.email)}</span></li>`).join("")}${res.matters.map((m) => `<li><a href="#/matter/${m.id}">${esc(m.number)} — ${esc(m.name)}</a></li>`).join("")}</ul>`
        : `<p class="muted">${esc(t("noConflicts"))}</p>`) : ""}</div></section>`;
  }
  const cards = state.contacts.map((c) => {
    const linked = c.matterIds.map((id) => matterById(id)).filter(Boolean);
    const emails = (c.emails && c.emails.length ? c.emails : (c.email ? [c.email] : []));
    const phones = (c.phones && c.phones.length ? c.phones : (c.phone ? [c.phone] : []));
    const addresses = (c.addresses && c.addresses.length ? c.addresses : []);
    return `<div class="card contact-card">
      <h2>${esc(c.name)}</h2>
      <p class="muted">${esc(t(c.kind === "Company" ? "company" : "person"))} · ${esc(t(c.role === "Client" ? "client" : c.role === "Opposing counsel" ? "opposingCounsel" : "other"))}${c.tags && c.tags.length ? ` · ${esc(c.tags.join(", "))}` : ""}</p>
      <dl class="facts">
        <dt>${esc(t("email"))}</dt><dd>${emails.map((e) => esc(e)).join("<br>") || "—"}</dd>
        <dt>${esc(t("phone"))}</dt><dd>${phones.map((p) => esc(p)).join("<br>") || "—"}</dd>
        ${addresses.length ? `<dt>${esc(t("address"))}</dt><dd>${addresses.map((a) => esc(a)).join("<br>")}</dd>` : ""}
        <dt>${esc(t("linkedMatters"))}</dt><dd>${linked.map((m) => `<a href="#/matter/${m.id}">${esc(m.number)}</a>`).join(", ") || esc(t("noItems"))}</dd>
      </dl>
    </div>`;
  }).join("");
  return `<section class="view" id="view-contacts"><div class="view-head"><h1>${esc(t("contacts"))}</h1>
    <span><button data-action="open-flow" data-flow="contact">${esc(t("newContact"))}</button> <button data-action="open-flow" data-flow="tags">${esc(t("manageTags"))}</button></span></div>${tabBar}
    <div class="cards-grid">${cards}</div></section>`;
}

function renderManage() {
  const me = userById(state.currentUserId);
  return `
  <section class="view" id="view-manage">
    <h1>${esc(t("manage"))}</h1>
    <div class="card"><h2>${esc(t("profile"))}</h2>
      <p>${esc(me.name)} — ${esc(t(roleKey(me.role)))}</p>
      <p class="muted">${esc(t("profileSwitcherInHeader"))}</p>
    </div>
    <div class="card"><h2>${esc(t("language"))}</h2>
      <p><button id="set-lang-en" class="${lang === "en" ? "active" : ""}">English</button>
      <button id="set-lang-fr" class="${lang === "fr" ? "active" : ""}">Français</button></p>
    </div>
    <div class="card"><h2>${esc(t("manageLinks"))}</h2>
      <ul class="clean-list">
        <li><a href="#/tasks">${esc(t("allTasks"))}</a></li>
        <li><a href="#/time">${esc(t("timeExpenses"))}</a></li>
        <li><a href="#/invoices">${esc(t("invoices"))}</a></li>
        <li><a href="#/accounts">${esc(t("accounts"))}</a></li>
        <li><a href="#/docketing">${esc(t("docketing"))}</a></li>
        <li><a href="#/updates">${esc(t("clientUpdates"))}</a></li>
        <li><a href="#/reports">${esc(t("reports"))}</a></li>
      </ul>
    </div>
    <div class="card" id="connected-apps"><h2>${esc(t("connectedApps"))}</h2>
      <p class="muted">${esc(t("connectedAppsIntro"))}</p>
      <div class="cards-grid">
        <div class="card app-card">
          <h3>DocketCA</h3>
          <p>${esc(t("docketcaDesc"))}</p>
          <p><a href="https://docketca.vercel.app" target="_blank" rel="noopener">docketca.vercel.app — ${esc(t("openInNewTab"))}</a></p>
        </div>
        <div class="card app-card">
          <h3>Legal Help</h3>
          <p>${esc(t("legalHelpDesc"))}</p>
          <p><a href="https://legal-help-app.vercel.app" target="_blank" rel="noopener">legal-help-app.vercel.app — ${esc(t("openInNewTab"))}</a></p>
        </div>
      </div>
    </div>
    <p class="muted">${esc(t("demoNotice"))}</p>
  </section>`;
}

function renderWizard() {
  const m = wizard.matterId ? matterById(wizard.matterId) : null;
  const byArr = m && m.feeArrangement && m.feeArrangement !== "Hourly" ? m.feeArrangement : null;
  const steps = [["stepMatter", 1], ["stepActivity", 2], ["stepTime", 3], ["stepReview", 4]];
  const stepBar = `<ol class="wizard-steps">${steps.map(([key, n]) =>
    `<li class="${wizard.step === n ? "active" : wizard.step > n ? "done" : ""}"><span class="step-n">${n}</span> ${esc(t(key))}</li>`).join("")}</ol>`;
  let body = "";
  if (wizard.step === 1) {
    body = `
      <label class="field">${esc(t("matter"))}
        <select id="wiz-matter">
          <option value="">${esc(t("errChooseMatter"))}</option>
          ${state.matters.map((x) => `<option value="${x.id}" ${wizard.matterId === x.id ? "selected" : ""}>${esc(x.number)} — ${esc(x.name)}</option>`).join("")}
        </select>
      </label>
      ${m ? `<p class="muted">${esc(t(feeKey(m.feeArrangement)))} · ${esc(t("budget"))}: ${m.budget > 0 ? fmtCAD(m.budget) : esc(t("noFeeBudget"))} · ${esc(t("matterRate"))}: ${m.hourlyRate ? fmtCAD(m.hourlyRate) + esc(t("perHour")) : "—"}</p>` : ""}
      ${byArr ? `<p class="muted">${esc(t("nonBillableByArrangement"))}</p>` : ""}`;
  } else if (wizard.step === 2) {
    // Round 6: the dropdown reads the SAME list Manage categories edits
    // (built-ins + customs) — it used to read only the hardcoded
    // CATEGORIES, so a newly added activity could never be chosen. If the
    // wizard's category was deleted meanwhile, fall back to the first.
    const cats = allCategories(state);
    if (!cats.some((c) => c.name === wizard.category)) wizard.category = cats[0].name;
    const actRate = categoryRate(state, wizard.category);
    body = `
      <label class="field">${esc(t("category"))}
        <select id="wiz-category">${cats.map((c) => `<option ${wizard.category === c.name ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
      </label>
      <label class="field">${esc(t("description"))}
        <input id="wiz-item" type="text" value="${esc(wizard.item)}">
      </label>
      <fieldset class="field"><legend>${esc(t("billing"))}</legend>
        <label><input type="radio" name="wiz-status" value="Billable" ${wizard.status === "Billable" ? "checked" : ""} ${byArr ? "disabled" : ""}> ${esc(t("billable"))}</label>
        <label><input type="radio" name="wiz-status" value="Non-billable" ${wizard.status === "Non-billable" ? "checked" : ""}> ${esc(t("nonBillable"))}</label>
      </fieldset>
      ${byArr ? `<p class="muted">${esc(t("nonBillableByArrangement"))}</p>` : ""}
      <fieldset class="field"><legend>${esc(t("rate"))}</legend>
        <label><input type="radio" name="wiz-rate" value="activity" ${wizard.rateOption === "activity" ? "checked" : ""}> ${esc(t("activityRate"))} — ${fmtCAD(actRate)}${esc(t("perHour"))}</label>
        <label><input type="radio" name="wiz-rate" value="matter" ${wizard.rateOption === "matter" ? "checked" : ""} ${m && m.hourlyRate ? "" : "disabled"}> ${esc(t("matterRate"))} — ${m && m.hourlyRate ? fmtCAD(m.hourlyRate) + esc(t("perHour")) : esc(t("noMatterRate"))}</label>
        <label><input type="radio" name="wiz-rate" value="custom" ${wizard.rateOption === "custom" ? "checked" : ""}> ${esc(t("customRate"))}
          <input id="wiz-custom-rate" type="number" min="1" step="1" value="${esc(wizard.customRate)}" placeholder="${esc(t("customRatePlaceholder"))}" ${wizard.rateOption === "custom" ? "" : "disabled"}></label>
      </fieldset>`;
  } else if (wizard.step === 3) {
    const c = wizardComputed();
    const amountLine = c && !c.error
      ? `${esc(t("amount"))}: ${fmtCAD(c.amount)} (${fmtHours(c.hours)} × ${fmtCAD(c.rate)}${esc(t("perHour"))} · ${esc(c.rateSource)})` : "";
    const overlap = wizardOverlap();
    body = `
      <label class="field">${esc(t("date"))}
        <input id="wiz-date" type="date" value="${esc(wizard.date)}">
      </label>
      <div class="two-col">
        <label class="field">${esc(t("hours"))}
          <input id="wiz-hours" type="number" min="0" step="0.25" value="${esc(wizard.hours)}">
        </label>
        <label class="field">${esc(t("minutes"))}
          <input id="wiz-minutes" type="number" min="0" max="59" step="1" value="${esc(wizard.minutes)}">
        </label>
      </div>
      <p class="muted">${esc(t("orUseStartEnd"))}</p>
      <div class="two-col">
        <label class="field">${esc(t("start"))}
          <input id="wiz-start" type="time" value="${esc(wizard.startMin)}">
        </label>
        <label class="field">${esc(t("end"))}
          <input id="wiz-end" type="time" value="${esc(wizard.endMin)}">
        </label>
      </div>
      <p><button id="wiz-timer-btn" type="button">${wizard.timerStart ? esc(t("stopTimer")) : esc(t("startTimer"))}</button>
      <span id="wiz-timer">${wizard.timerStart ? esc(t("timerRunning")) : ""}</span></p>
      <p id="wiz-amount" class="amount-line">${amountLine}</p>
      ${overlap ? `<p class="warn">${esc(t("overlapWarning"))}</p>` : ""}`;
  } else {
    const r = wizardComputed();
    if (r.error) {
      body = `<p class="wizard-error">${esc(t(r.error))}</p>`;
    } else {
      const overlap = wizardOverlap();
      body = `
      <dl class="facts">
        <dt>${esc(t("matter"))}</dt><dd>${esc(r.matter.number)} — ${esc(r.matter.name)}</dd>
        <dt>${esc(t("category"))}</dt><dd>${esc(wizard.category)}</dd>
        <dt>${esc(t("description"))}</dt><dd>${esc(wizard.item)}</dd>
        <dt>${esc(t("date"))}</dt><dd>${fmtDateShort(new Date(wizard.date + "T12:00:00"), lang)}</dd>
        <dt>${esc(t("duration"))}</dt><dd>${fmtHours(r.hours)}</dd>
        <dt>${esc(t("rate"))}</dt><dd>${fmtCAD(r.rate)}${esc(t("perHour"))} · ${esc(r.rateSource)}</dd>
        <dt>${esc(t("amount"))}</dt><dd><strong>${fmtCAD(r.amount)}</strong></dd>
        <dt>${esc(t("billing"))}</dt><dd>${esc(r.status)} · ${esc(r.billing)}</dd>
      </dl>
      ${r.byArrangement ? `<p class="muted">${esc(t("nonBillableByArrangement"))}</p>` : ""}
      ${overlap ? `<p class="warn">${esc(t("overlapWarning"))}</p>` : ""}`;
    }
  }
  // Review (step 4) shows the real entry below; the fixed sample chips
  // ("2 h" / "$600") sat above the actual "Duration: 1 h" / "Amount: $300"
  // and read as the entry's own values. No sample strip on Review.
  // Round 6: the time sample follows the wizard's selected activity
  // (opts.category) — it used to sit on "Research 2 h $600" whatever was
  // picked. Review (step 4) shows the real entry below; no sample strip.
  const art = stepArtHtml({ state, t, esc, lang }, "time", wizard.step, { category: wizard.category, noSample: wizard.step === 4 });
  return `<div class="modal-overlay" id="wiz-overlay"><div class="modal" role="dialog" aria-label="${esc(t("newTimeEntry"))}">
    <div class="modal-head"><h2>${esc(t("newTimeEntry"))}</h2><button id="wiz-x" aria-label="${esc(t("close"))}">×</button></div>
    ${stepBar}
    <div class="wizard-body">${art}${body}</div>
    ${wizard.error ? `<p class="wizard-error">${esc(t(wizard.error))}</p>` : ""}
    <div class="modal-foot">
      ${wizard.step > 1 ? `<button id="wiz-back" type="button">${esc(t("back"))}</button>` : ""}
      <button id="wiz-cancel" type="button">${esc(t("cancel"))}</button>
      ${wizard.step < 4
        ? `<button id="wiz-next" type="button" class="primary-btn">${esc(t("next"))}</button>`
        : `<button id="wiz-confirm" type="button" class="primary-btn">${esc(t("confirm"))}</button>`}
    </div>
  </div></div>`;
}

function wireWizard() {
  const q = (s) => document.querySelector(s);
  ["#wiz-cancel", "#wiz-x"].forEach((s) => { const el = q(s); if (el) el.addEventListener("click", closeWizard); });
  const back = q("#wiz-back");
  if (back) back.addEventListener("click", () => { wizard.step--; wizard.error = ""; render(); });
  const next = q("#wiz-next");
  if (next) next.addEventListener("click", () => {
    if (wizard.step === 1) {
      if (!wizard.matterId) { wizard.error = "errChooseMatter"; render(); return; }
      wizard.error = ""; wizard.step = 2;
    } else if (wizard.step === 2) {
      if (!String(wizard.item || "").trim()) { wizard.error = "errDescription"; render(); return; }
      if (wizard.rateOption === "custom" && !(Number(wizard.customRate) > 0)) { wizard.error = "errRate"; render(); return; }
      if (wizard.rateOption === "matter" && !(matterById(wizard.matterId) || {}).hourlyRate) { wizard.error = "errNoMatterRate"; render(); return; }
      wizard.error = ""; wizard.step = 3;
    } else if (wizard.step === 3) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(wizard.date || "")) { wizard.error = "errDate"; render(); return; }
      if (wizard.date > todayISO()) { wizard.error = "errFutureDate"; render(); return; }
      if (wizard.startMin && wizard.endMin && toMin(wizard.endMin) <= toMin(wizard.startMin)) { wizard.error = "errEndAfterStart"; render(); return; }
      if (!(wizardMinutes() > 0)) { wizard.error = "errDuration"; render(); return; }
      wizard.error = ""; wizard.step = 4;
    }
    render();
  });
  const confirm = q("#wiz-confirm");
  if (confirm) confirm.addEventListener("click", () => {
    const c = wizardComputed();
    if (c.error) { wizard.error = c.error; render(); return; }
    const useRange = !!(wizard.startMin && wizard.endMin);
    const res = buildTimeEntry({
      matter: c.matter, category: wizard.category, item: wizard.item, date: wizard.date,
      startMin: useRange ? toMin(wizard.startMin) : null,
      endMin: useRange ? toMin(wizard.endMin) : null,
      durationMin: useRange ? null : wizardMinutes(),
      owner: state.currentUserId, status: wizard.status, today: todayISO(),
      rateOption: wizard.rateOption, customRate: Number(wizard.customRate) || null,
      allowedCategories: allCategories(state).map((x) => x.name),
      activityRate: categoryRate(state, wizard.category),
    });
    if (!res.ok) {
      wizard.error = { twErrMatter: "errChooseMatter", twErrCategory: "errChooseCategory", twErrItem: "errDescription", twErrDate: "errDate", twErrFutureDate: "errFutureDate", twErrEndAfterStart: "errEndAfterStart", twErrDuration: "errDuration", twErrNoMatterRate: "errNoMatterRate", twErrRate: "errRate" }[res.error] || "errDuration";
      render(); return;
    }
    // The entry lands as a first-class record in the shared ledger, in the
    // right billing bucket (Billable → Unbilled until a bill is generated
    // for it). Edit/delete stays owner-or-lawyer (canEditEntry + the
    // Needs-a-lawyer block) and is enforced by Agent 2's Time & expenses
    // module, which owns entry edit/delete. The clerk CAN log time — no
    // gate on this wizard.
    state.timeEntries.push({ ...res.entry, matterId: c.matter.id });
    saveState(state);
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
    wizardOpen = false; wizard = null;
    flash = tr(lang, "timeEntrySaved");
    render();
    setTimeout(() => { flash = ""; render(); }, 3000);
  });
  const ms = q("#wiz-matter");
  if (ms) ms.addEventListener("change", () => {
    wizard.matterId = ms.value;
    const m = matterById(wizard.matterId);
    if (m && m.feeArrangement && m.feeArrangement !== "Hourly") wizard.status = "Non-billable";
    wizard.error = "";
    render();
  });
  const cat = q("#wiz-category");
  if (cat) cat.addEventListener("change", () => { wizard.category = cat.value; render(); });
  const item = q("#wiz-item");
  if (item) item.addEventListener("input", () => { wizard.item = item.value; });
  document.querySelectorAll('input[name="wiz-status"]').forEach((r) => r.addEventListener("change", () => { wizard.status = r.value; }));
  document.querySelectorAll('input[name="wiz-rate"]').forEach((r) => r.addEventListener("change", () => { wizard.rateOption = r.value; render(); }));
  const cr = q("#wiz-custom-rate");
  if (cr) cr.addEventListener("input", () => { wizard.customRate = cr.value; });
  const updateAmount = () => {
    const el = q("#wiz-amount");
    if (!el) return;
    const c = wizardComputed();
    el.textContent = c.error ? "" : `${tr(lang, "amount")}: ${fmtCAD(c.amount)} (${fmtHours(c.hours)} × ${fmtCAD(c.rate)}${tr(lang, "perHour")} · ${c.rateSource})`;
  };
  const dt = q("#wiz-date");
  if (dt) dt.addEventListener("change", () => { wizard.date = dt.value; });
  const wh = q("#wiz-hours");
  if (wh) wh.addEventListener("input", () => { wizard.hours = wh.value; updateAmount(); });
  const wm = q("#wiz-minutes");
  if (wm) wm.addEventListener("input", () => { wizard.minutes = wm.value; updateAmount(); });
  const ws = q("#wiz-start");
  if (ws) ws.addEventListener("change", () => { wizard.startMin = ws.value; updateAmount(); });
  const we = q("#wiz-end");
  if (we) we.addEventListener("change", () => { wizard.endMin = we.value; updateAmount(); });
  const tb = q("#wiz-timer-btn");
  if (tb) tb.addEventListener("click", () => {
    if (wizard.timerStart) {
      const mins = Math.max(1, Math.round((Date.now() - wizard.timerStart) / 60000));
      wizard.minutes = String(mins); wizard.hours = "0"; wizard.startMin = ""; wizard.endMin = "";
      wizard.timerStart = null;
      if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
      render();
    } else {
      wizard.timerStart = Date.now();
      render();
      timerInterval = setInterval(() => {
        const el = document.getElementById("wiz-timer");
        if (!el || !wizard || !wizard.timerStart) { clearInterval(timerInterval); timerInterval = null; return; }
        const s = Math.floor((Date.now() - wizard.timerStart) / 1000);
        el.textContent = `${tr(lang, "timerRunning")} ${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
      }, 1000);
    }
  });
}

function doSearch(q) {
  const query = q.trim().toLowerCase();
  if (query.length < 2) return null;
  const matters = state.matters.filter((m) => `${m.name} ${m.number} ${contactById(m.client).name}`.toLowerCase().includes(query));
  const contacts = state.contacts.filter((c) => `${c.name} ${c.email} ${c.role}`.toLowerCase().includes(query));
  const deadlines = state.deadlines.filter((x) => `${x.title} ${x.titleFr || ""}`.toLowerCase().includes(query));
  return { matters, contacts, deadlines };
}

function renderSearch(q) {
  const r = doSearch(q);
  if (!r) return `<section class="view"><h1>${esc(t("searchResults"))}</h1><p class="muted">${esc(t("searchHint"))}</p></section>`;
  const total = r.matters.length + r.contacts.length + r.deadlines.length;
  return `<section class="view" id="view-search"><h1>${esc(t("searchResults"))}</h1>
    ${total === 0 ? `<p class="muted">${esc(t("noResults"))}</p>` : `
    ${r.matters.length ? `<div class="card"><h2>${esc(t("matters"))}</h2><ul class="clean-list">${r.matters.map((m) => `<li><a href="#/matter/${m.id}">${esc(m.number)} — ${esc(m.name)}</a></li>`).join("")}</ul></div>` : ""}
    ${r.contacts.length ? `<div class="card"><h2>${esc(t("contacts"))}</h2><ul class="clean-list">${r.contacts.map((c) => `<li>${esc(c.name)}<span class="muted"> · ${esc(c.email)}</span></li>`).join("")}</ul></div>` : ""}
    ${r.deadlines.length ? `<div class="card"><h2>${esc(t("deadlines"))}</h2><ul class="clean-list">${r.deadlines.map((x) => { const m = matterById(x.matterId); return `<li>${esc(lang === "fr" && x.titleFr ? x.titleFr : x.title)}<span class="muted"> · ${m ? esc(m.name) : ""} · ${plainDue(new Date(x.date + "T12:00:00"), new Date(), lang)}</span></li>`; }).join("")}</ul></div>` : ""}
    `}
  </section>`;
}

function route() {
  const hash = location.hash || "#/today";
  const parts = hash.replace(/^#\//, "").split("/");
  if (parts[0] === "today") return { view: "today" };
  if (parts[0] === "calendar") return { view: "calendar" };
  if (parts[0] === "inbox") return { view: "inbox" };
  if (parts[0] === "matters") return { view: "matters" };
  if (parts[0] === "matter" && parts[1]) return { view: "matter", id: parts[1] };
  if (parts[0] === "contacts") return { view: "contacts" };
  if (parts[0] === "documents") return { view: "documents" };
  if (parts[0] === "tasks") return { view: "tasks" };
  if (parts[0] === "time") return { view: "time" };
  if (parts[0] === "invoices") return { view: "invoices" };
  if (parts[0] === "accounts") return { view: "accounts" };
  if (parts[0] === "docketing") return { view: "docketing" };
  if (parts[0] === "updates") return { view: "updates" };
  if (parts[0] === "reports") return { view: "reports" };
  if (parts[0] === "manage") return { view: "manage" };
  if (parts[0] === "search") return { view: "search", q: decodeURIComponent(parts[1] || "") };
  return { view: "today" };
}

// Context handed to the Phase 2 modules (fin.js): everything they need,
// nothing they shouldn't touch directly.
function buildCtx() {
  return {
    state, lang, t, esc, matterById, contactById, userById,
    save: () => saveState(state),
    render, setFlash: (msg) => { flash = msg; setTimeout(() => { flash = ""; render(); }, 3000); },
    openTimeWizard, todayISO, fmtTime, areaKey, roleKey, statusKey, feeKey,
    fmtDateShort: (d, l) => fmtDateShort(d, l || lang),
    me: () => userById(state.currentUserId),
    statCard,
  };
}

function render() {
  const r = route();
  const manageViews = ["tasks", "time", "invoices", "accounts", "docketing", "updates", "reports"];
  const active = r.view === "matter" ? "matters" : r.view === "search" ? "today" : manageViews.includes(r.view) ? "manage" : r.view;
  const C = buildCtx();
  let body = "";
  if (r.view === "today") body = renderToday();
  else if (r.view === "matters") body = renderMatters();
  else if (r.view === "matter") body = renderMatterDetail(r.id);
  else if (r.view === "contacts") body = renderContacts();
  else if (r.view === "manage") body = renderManage();
  else if (r.view === "search") body = renderSearch(r.q);
  else if (r.view === "calendar") body = renderCalendar(C);
  else if (r.view === "inbox") body = renderInbox(C);
  else if (r.view === "documents") body = renderDocuments(C);
  else if (r.view === "tasks") body = renderTasks(C);
  else if (r.view === "time") body = renderTime(C);
  else if (r.view === "invoices") body = renderInvoices(C);
  else if (r.view === "accounts") body = renderAccounts(C);
  else if (r.view === "docketing") body = renderDocketing(C);
  else if (r.view === "updates") body = renderUpdates(C);
  else if (r.view === "reports") body = renderReports(C);
  $("#app").innerHTML = renderHeader() + renderNav(active) + `<main>${body}</main>`
    + (wizardOpen ? renderWizard() : "")
    + flowHtml(C)
    + (flash ? `<div class="flash" role="status">${esc(flash)}</div>` : "");
  document.documentElement.lang = lang;
  const box = $("#search-box");
  if (r.view === "search") box.value = r.q;
  box.addEventListener("input", () => {
    const q = box.value.trim();
    if (q.length >= 2) location.hash = `#/search/${encodeURIComponent(q)}`;
    else if (r.view === "search") location.hash = "#/today";
  });
  document.querySelectorAll("[data-today-tab]").forEach((b) =>
    b.addEventListener("click", () => { todayTab = b.dataset.todayTab; render(); }));
  box.addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); });
  $("#profile-select").addEventListener("change", (e) => setProfile(e.target.value));
  $("#lang-en").addEventListener("click", () => setLang("en"));
  $("#lang-fr").addEventListener("click", () => setLang("fr"));
  const sle = $("#set-lang-en"); if (sle) sle.addEventListener("click", () => setLang("en"));
  const slf = $("#set-lang-fr"); if (slf) slf.addEventListener("click", () => setLang("fr"));
  const htb = $("#header-timer-btn");
  if (htb) htb.addEventListener("click", () => {
    if (headerTimerStart) { stopHeaderTimer(); return; }
    headerTimerStart = Date.now();
    render();
    headerTimerInterval = setInterval(() => {
      const el = document.getElementById("header-timer-btn");
      if (!el || !headerTimerStart) { clearInterval(headerTimerInterval); headerTimerInterval = null; return; }
      el.textContent = `${tr(lang, "stopTimerHeader")} ${headerTimerElapsed()}`;
    }, 1000);
  });
  const cb = $("#create-btn");
  if (cb) cb.addEventListener("click", () => { createMenuOpen = !createMenuOpen; render(); });
  document.querySelectorAll('[data-action="open-time-wizard"]').forEach((b) =>
    b.addEventListener("click", () => openTimeWizard()));
  document.querySelectorAll('[data-action="open-flow"]').forEach((b) =>
    b.addEventListener("click", () => {
      createMenuOpen = false;
      openFlow(b.dataset.flow, b.dataset.matter ? { matterId: b.dataset.matter } : {});
      render();
    }));
  // Inline module actions (tabs, toggles, gates, verify, reconcile…).
  document.querySelectorAll("[data-cal-view], [data-cal-prev], [data-cal-next], [data-cal-today], [data-cal-filter], [data-inbox-tab], [data-doc-side], [data-doc-star], [data-doc-trash], [data-task-tab], [data-task-scope], [data-task-done], [data-task-reopen], [data-time-filter], [data-inv-tab], [data-acc-tab], [data-report-type], [data-reconcile], [data-pay-invoice], [data-writeoff-invoice], [data-approve-replenish], [data-entry-approve], [data-entry-edit], [data-entry-delete], [data-expense-delete], [data-deadline-verify], [data-dock-why], [data-dock-why-chart], [data-dock-cascade], [data-dock-cancel-cascade], [data-dock-accept-cascade], [data-update-edit]").forEach((el) =>
    el.addEventListener("click", (e) => { e.preventDefault(); handleInline(C, el); }));
  document.querySelectorAll("[data-matter-tab]").forEach((b) =>
    b.addEventListener("click", () => { mod.matterTab = b.dataset.matterTab; render(); }));
  document.querySelectorAll("[data-contacts-tab]").forEach((b) =>
    b.addEventListener("click", () => { mod.contactsTab = b.dataset.contactsTab; render(); }));
  document.querySelectorAll("[data-matter-close]").forEach((b) =>
    b.addEventListener("click", () => { handleInline(C, b); }));
  const bindSelect = (id, fn) => { const el = $(id); if (el) el.addEventListener("change", (e) => fn(e.target.value)); };
  bindSelect("#doc-matter-filter", (v) => { mod.docMatter = v; render(); });
  bindSelect("#time-matter-filter", (v) => { mod.timeMatter = v; render(); });
  bindSelect("#acc-matter", (v) => { mod.accMatter = v; render(); });
  bindSelect("#dock-matter", (v) => { mod.dockMatter = v; mod.dockWhy = null; render(); });
  bindSelect("#dock-jur", (v) => { mod.dockJur = v; render(); });
  bindSelect("#upd-matter", (v) => { mod.updMatter = v; render(); });
  bindSelect("#slice-lawyer", (v) => { reportState.slice.lawyer = v; render(); });
  bindSelect("#slice-area", (v) => { reportState.slice.area = v; render(); });
  bindSelect("#slice-matter", (v) => { reportState.slice.matter = v; render(); });
  bindSelect("#slice-period", (v) => { reportState.slice.period = Number(v); render(); });
  const dq = $("#doc-query");
  if (dq) dq.addEventListener("input", () => { mod.docQuery = dq.value; });
  const cq = $("#conflict-query");
  if (cq) cq.addEventListener("input", () => { mod.conflictQ = cq.value; render(); });
  const dt = $("#dock-trigger");
  if (dt) dt.addEventListener("change", () => { mod.dockTriggerDate = dt.value; render(); });
  if (wizardOpen) wireWizard();
  wireFlow(C);
}

window.addEventListener("hashchange", render);
render();
