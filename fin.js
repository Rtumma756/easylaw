// EasyLaw Phase 2 modules — fin.js (companion to app.js).
// Every view here renders from the one shared ledger (seed.js matterFinance
// / firmTotals over finance.js). Trust is NEVER revenue and NEVER budget.
// Nothing here sends, spends, or stores files: drafts only, metadata only.
import { fmtCAD, fmtHours, entryDollars, entryBilling, entryStatusKey, allCategories, customCategoryObjects, forecastRunway, avgWeeklyFees, retainerSummary } from "./finance.js";
import { buildChart, cascadeRows, RULE_SETS, DEMO_NOTICE, iso, parseISO, addCalDays, fmtDateShort, plainDue } from "./rules.js";
import { matterFinance, firmTotals } from "./seed.js";
import { canDo, canEditEntry } from "./permissions.js";
import { stepArtHtml } from "./stepart.js";
import { setReportType } from "./reports.js";

export const DOCKETCA_URL = "https://docketca.vercel.app";
export const LEGALHELP_URL = "https://legal-help-app.vercel.app";
export const docketcaLink = (C, labelKey = "openInDocketca") => `<p><a href="${DOCKETCA_URL}" target="_blank" rel="noopener">${C.esc(C.t(labelKey))}</a></p>`;
export const legalHelpLink = (C, labelKey = "openInLegalHelp") => `<p><a href="${LEGALHELP_URL}" target="_blank" rel="noopener">${C.esc(C.t(labelKey))}</a></p>`;

// ---- module UI state (view-local, not persisted) ----
export const mod = {
  calView: "month", calCursor: null, calFilter: "All",
  inboxTab: "internal",
  docSide: "recents", docMatter: "All", docQuery: "",
  taskTab: "outstanding", taskScope: "mine",
  timeMatter: "All", timeFilter: "All",
  invTab: "invoices", billClient: "", billMode: "matters", billFrom: "", billTo: "", billOnlyBillable: true, billSelected: [],
  accTab: "accounts", accMatter: "m-0147",
  dockMatter: "m-0147", dockJur: "ON", dockTriggerDate: "", dockWhy: null, dockCascade: null,
  updMatter: "m-0147",
  contactsTab: "contacts", conflictQ: "",
  matterTab: "matters", matterStatus: "All",
  timer: null,
};
export let flow = null;
export function openFlow(kind, preset = {}) {
  flow = { kind, step: 1, data: { ...preset }, error: "" };
}
export function closeFlow() { flow = null; }

const uid = (p) => `${p}-${Date.now().toString(36)}${Math.floor(Math.random() * 999)}`;
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

// ---- Pure helpers (exported for the regression suite) ----
// Billable activities for a client: unbilled time + unbilled expenses on
// that client's matters. Fixed-fee/contingency time is Non-billable by
// arrangement and never appears here.
export function billableActivities(state, clientId) {
  const matters = state.matters.filter((m) => m.client === clientId);
  const lines = [];
  for (const m of matters) {
    for (const e of state.timeEntries.filter((x) => x.matterId === m.id)) {
      if ((e.status === "Unbilled" || (e.status === "Billable" && entryBilling(e) === "Unbilled")) && !e.byArrangement) {
        lines.push({ kind: "time", id: e.id, matterId: m.id, date: e.date, label: e.item, amount: entryDollars(e) });
      }
    }
    for (const x of state.expenses.filter((x) => x.matterId === m.id && x.status === "Unbilled")) {
      lines.push({ kind: "expense", id: x.id, matterId: m.id, date: x.date, label: x.item, amount: x.amount });
    }
  }
  return lines;
}
export function billTotalForLines(lines) { return lines.reduce((a, l) => a + l.amount, 0); }
// Trust alert level for a matter: used share of received. 75% -> watch,
// 90% -> urgent. Balance itself is never revenue/budget.
export function trustAlert(state, matterId) {
  const r = retainerSummary(state.trustTx.filter((x) => x.matterId === matterId));
  if (r.received <= 0) return { level: "none", usedPct: 0, ...r };
  const usedPct = Math.round((r.used / r.received) * 100);
  return { level: usedPct >= 90 ? "urgent" : usedPct >= 75 ? "watch" : "ok", usedPct, ...r };
}
export function conflictSearch(state, q) {
  const query = String(q || "").trim().toLowerCase();
  if (query.length < 2) return { contacts: [], matters: [] };
  return {
    contacts: state.contacts.filter((c) => c.name.toLowerCase().includes(query)),
    matters: state.matters.filter((m) => m.name.toLowerCase().includes(query) || (state.contacts.find((c) => c.id === m.client) || { name: "" }).name.toLowerCase().includes(query)),
  };
}
// All money movements, one list, for Accounts > Transactions.
export function allTransactions(state) {
  const out = [];
  for (const p of state.payments) out.push({ id: p.id, date: p.date, label: `Payment — ${(state.invoices.find((i) => i.id === p.invoiceId) || {}).number || ""}`, amount: p.amount, kind: "payment", matterId: p.matterId });
  for (const t of state.trustTx) out.push({ id: t.id, date: t.date, label: `Trust ${t.type} — ${t.note}`, amount: t.amount, kind: "trust", matterId: t.matterId });
  for (const x of state.expenses) out.push({ id: x.id, date: x.date, label: `Expense — ${x.item}`, amount: -x.amount, kind: "expense", matterId: x.matterId });
  return out.sort((a, b) => (a.date < b.date ? 1 : -1));
}

// ---- shared bits ----
function tabs(C, items, active, attr) {
  return `<div class="today-tabs" role="tablist">${items.map(([id, key]) =>
    `<button data-${attr}="${id}" class="${active === id ? "active" : ""}">${C.esc(C.t(key))}</button>`).join("")}</div>`;
}
function emptyState(C, key) { return `<p class="muted">${C.esc(C.t(key))}</p>`; }
function audit(C, action, detail) {
  C.state.audit.unshift({ at: new Date().toISOString().slice(0, 16).replace("T", " "), user: C.me().name, action, detail });
  if (C.state.audit.length > 60) C.state.audit.length = 60;
}
// Lawyer-only gate: returns true when allowed; otherwise shows the
// "Needs a lawyer" block, logs the audit entry, and returns false.
export function gate(C, action) {
  const me = C.me();
  if (canDo(me.role, action)) return true;
  audit(C, "blocked:" + action, `${me.name} (${me.role}) attempted ${action} — needs a lawyer`);
  C.save();
  openFlow("needsLawyer", { action });
  C.render();
  return false;
}
function needsLawyerHtml(C) {
  return `<p class="wizard-error">${C.esc(C.t("needsLawyer"))}</p><p class="muted">${C.esc(C.t("needsLawyerHint"))}</p>`;
}
const reminderBadge = (C, dateISO) => {
  const days = Math.round((new Date(dateISO + "T12:00:00") - new Date(C.todayISO() + "T12:00:00")) / 86400000);
  if (days < 0) return `<span class="badge warn">${C.esc(C.t("overdue"))}</span>`;
  if (days === 0) return `<span class="badge">${C.esc(C.t("reminderToday"))}</span>`;
  if (days === 1) return `<span class="badge">${C.esc(C.t("reminder1d"))}</span>`;
  if (days === 3) return `<span class="badge">${C.esc(C.t("reminder3d"))}</span>`;
  if (days === 7) return `<span class="badge">${C.esc(C.t("reminder7d"))}</span>`;
  return "";
};

// ================= CALENDAR =================
function calItems(C) {
  const items = [];
  for (const e of C.state.events) items.push({ ...e, kind2: "event", dateISO: e.date, cal: e.cal || (e.kind === "Court date" ? "Firm" : "My") });
  for (const tk of C.state.tasks.filter((x) => x.status === "Open")) items.push({ id: tk.id, matterId: tk.matterId, title: tk.title, dateISO: tk.dueDate, kind2: "task", kind: "Task", cal: "Tasks" });
  for (const dl of C.state.deadlines.filter((x) => x.status === "Open")) items.push({ id: dl.id, matterId: dl.matterId, title: C.lang === "fr" && dl.titleFr ? dl.titleFr : dl.title, dateISO: dl.date, kind2: "deadline", kind: "Deadline", critical: dl.critical, deadline: dl, cal: "Statute of Limitations" });
  return items;
}
export function renderCalendar(C) {
  const cursor = mod.calCursor ? parseISO(mod.calCursor) : new Date();
  const y = cursor.getFullYear(), mo = cursor.getMonth();
  const first = new Date(y, mo, 1);
  const startPad = (first.getDay() + 6) % 7; // Monday-first
  const daysInMonth = new Date(y, mo + 1, 0).getDate();
  const items = calItems(C).filter((i) => mod.calFilter === "All" || i.cal === mod.calFilter);
  const byDate = {};
  for (const i of items) (byDate[i.dateISO] = byDate[i.dateISO] || []).push(i);
  const monthName = first.toLocaleDateString(C.lang === "fr" ? "fr-CA" : "en-CA", { month: "long", year: "numeric" });
  let body = "";
  if (mod.calView === "month") {
    const cells = [];
    for (let p = 0; p < startPad; p++) cells.push(`<td class="cal-pad"></td>`);
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = iso(new Date(y, mo, d));
      const dayItems = byDate[ds] || [];
      cells.push(`<td class="${ds === C.todayISO() ? "cal-today" : ""}"><div class="cal-day">${d}</div>${dayItems.slice(0, 3).map((i) =>
        `<div class="cal-item ${i.kind2 === "deadline" ? "cal-deadline" : ""}">${C.esc(i.title.slice(0, 28))}${i.critical ? " ★" : ""}</div>`).join("")}${dayItems.length > 3 ? `<div class="muted">+${dayItems.length - 3}</div>` : ""}</td>`);
    }
    const rows = [];
    for (let i = 0; i < cells.length; i += 7) rows.push(`<tr>${cells.slice(i, i + 7).join("")}</tr>`);
    body = `<div class="table-wrap"><table class="data-table cal-table"><thead><tr>${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((dow) => `<th>${dow}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
  } else if (mod.calView === "list") {
    const sorted = [...items].sort((a, b) => a.dateISO.localeCompare(b.dateISO));
    body = sorted.length ? `<ul class="clean-list">${sorted.map((i) => calRow(C, i)).join("")}</ul>` : emptyState(C, "noItems");
  } else {
    // week / day: simple agenda list for the cursor week or day
    const dayStart = mod.calView === "day" ? iso(cursor) : iso(addCalDays(cursor, -((cursor.getDay() + 6) % 7)));
    const dayEnd = mod.calView === "day" ? dayStart : iso(addCalDays(parseISO(dayStart), 6));
    const inRange = items.filter((i) => i.dateISO >= dayStart && i.dateISO <= dayEnd).sort((a, b) => a.dateISO.localeCompare(b.dateISO));
    body = `<p class="muted">${fmtDateShort(parseISO(dayStart), C.lang)} — ${fmtDateShort(parseISO(dayEnd), C.lang)}</p>` +
      (inRange.length ? `<ul class="clean-list">${inRange.map((i) => calRow(C, i)).join("")}</ul>` : emptyState(C, "noItems"));
  }
  const viewBtn = (id, key) => `<button data-cal-view="${id}" class="${mod.calView === id ? "active" : ""}">${C.esc(C.t(key))}</button>`;
  const calBtn = (id) => `<button data-cal-filter="${id}" class="${mod.calFilter === id ? "active" : ""}">${C.esc(id === "All" ? C.t("all") : id)}</button>`;
  return `<section class="view" id="view-calendar"><div class="view-head"><h1>${C.esc(C.t("navCalendar"))}</h1>
    <button class="primary-btn" data-action="open-flow" data-flow="event">${C.esc(C.t("newEvent"))}</button></div>
    <p class="muted">${C.esc(monthName)} · ${C.esc(C.t("calendars"))}: ${["My", "Firm", "Tasks", "Statute of Limitations"].map((c) => `${c} (${c === "Statute of Limitations" ? C.state.deadlines.filter((x) => x.status === "Open").length : c === "Tasks" ? C.state.tasks.filter((x) => x.status === "Open").length : C.state.events.filter((e) => e.kind !== "Court date").length})`).join(" · ")}</p>
    <div class="today-tabs">${viewBtn("month", "calMonth")}${viewBtn("week", "calWeek")}${viewBtn("day", "calDay")}${viewBtn("list", "calList")}
      <button data-cal-prev="1">‹</button><button data-cal-next="1">›</button><button data-cal-today="1">${C.esc(C.t("today"))}</button></div>
    <div class="today-tabs">${calBtn("All")}${calBtn("My")}${calBtn("Firm")}${calBtn("Tasks")}${calBtn("Statute of Limitations")}</div>
    ${body}
    <div class="card"><h2>${C.esc(C.t("deadlines"))}</h2>${docketcaLink(C)}
    <ul class="clean-list">${C.state.deadlines.filter((x) => x.status === "Open").slice(0, 6).map((x) => `<li>${C.esc(C.lang === "fr" && x.titleFr ? x.titleFr : x.title)} ${reminderBadge(C, x.date)}<span class="muted"> · ${plainDue(new Date(x.date + "T12:00:00"), new Date(), C.lang)} · ${C.esc((C.matterById(x.matterId) || {}).name || "")}</span></li>`).join("")}</ul></div>
  </section>`;
}
function calRow(C, i) {
  const m = C.matterById(i.matterId);
  const courtLink = i.kind === "Court date" ? ` <a href="${LEGALHELP_URL}" target="_blank" rel="noopener">${C.esc(C.t("openInLegalHelp"))}</a>` : "";
  const dlLink = i.kind2 === "deadline" ? ` <a href="${DOCKETCA_URL}" target="_blank" rel="noopener">${C.esc(C.t("openInDocketca"))}</a>` : "";
  return `<li><strong>${fmtDateShort(new Date(i.dateISO + "T12:00:00"), C.lang)}</strong> ${i.startMin != null ? `${C.fmtTime(i.startMin)}–${C.fmtTime(i.endMin)} ` : ""}${C.esc(i.title)} ${reminderBadge(C, i.dateISO)}<span class="muted"> · ${m ? C.esc(m.name) : ""} · ${C.esc(i.kind || "")}</span>${courtLink}${dlLink}</li>`;
}

// ================= INBOX =================
export function renderInbox(C) {
  const tabsList = [["portals", "inboxPortals"], ["emails", "inboxEmails"], ["texts", "inboxTexts"], ["meetings", "inboxMeetings"], ["internal", "inboxInternal"], ["logs", "inboxLogs"]];
  let body = "";
  if (mod.inboxTab === "portals") body = `<div class="card"><h2>${C.esc(C.t("inboxPortals"))}</h2>${emptyState(C, "noClientPortals")}</div>`;
  else if (mod.inboxTab === "emails") body = `<div class="card"><h2>${C.esc(C.t("inboxEmails"))}</h2>${emptyState(C, "emailsEmpty")}</div>`;
  else if (mod.inboxTab === "texts") body = `<div class="card"><h2>${C.esc(C.t("inboxTexts"))}</h2>${emptyState(C, "textsEmpty")}</div>`;
  else if (mod.inboxTab === "meetings") body = `<div class="card"><h2>${C.esc(C.t("inboxMeetings"))}</h2><ul class="clean-list">${C.state.events.filter((e) => e.kind === "Meeting" || e.kind === "Court date").map((e) => `<li><strong>${fmtDateShort(new Date(e.date + "T12:00:00"), C.lang)} ${C.fmtTime(e.startMin)}</strong> ${C.esc(e.title)}<span class="muted"> · ${C.esc((C.matterById(e.matterId) || {}).name || "")}</span></li>`).join("")}</ul></div>`;
  else if (mod.inboxTab === "internal") body = `<div class="card"><h2>${C.esc(C.t("inboxInternal"))}</h2>${C.state.audit.length ? `<ul class="clean-list">${C.state.audit.map((a) => `<li>${C.esc(a.detail)}<span class="muted"> · ${C.esc(a.at)} · ${C.esc(a.user)}</span></li>`).join("")}</ul>` : emptyState(C, "noInternalMessages")}</div>`;
  else body = `<div class="card"><h2>${C.esc(C.t("inboxLogs"))}</h2>${C.state.audit.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("date"))}</th><th>${C.esc(C.t("user"))}</th><th>${C.esc(C.t("action"))}</th><th>${C.esc(C.t("description"))}</th></tr></thead><tbody>${C.state.audit.map((a) => `<tr><td>${C.esc(a.at)}</td><td>${C.esc(a.user)}</td><td>${C.esc(a.action)}</td><td>${C.esc(a.detail)}</td></tr>`).join("")}</tbody></table></div>` : emptyState(C, "noLogs")}</div>`;
  return `<section class="view" id="view-inbox"><h1>${C.esc(C.t("navInbox"))}</h1>${tabs(C, tabsList, mod.inboxTab, "inbox-tab")}${body}</section>`;
}

// ================= DOCUMENTS =================
export function renderDocuments(C) {
  const sides = [["recents", "docRecents"], ["starred", "docStarred"], ["private", "docPrivate"], ["firm", "docFirm"], ["contacts", "docContacts"], ["matters", "docMatters"], ["trash", "docTrash"], ["settings", "docSettings"]];
  let docs = C.state.documents.filter((x) => !x.trashed);
  if (mod.docSide === "starred") docs = docs.filter((x) => x.starred);
  if (mod.docSide === "trash") docs = C.state.documents.filter((x) => x.trashed);
  if (mod.docSide === "private") docs = docs.filter((x) => x.scope === "private");
  if (mod.docSide === "firm") docs = docs.filter((x) => x.scope !== "private");
  if (mod.docMatter !== "All") docs = docs.filter((x) => x.matterId === mod.docMatter);
  if (mod.docQuery.trim()) docs = docs.filter((x) => x.name.toLowerCase().includes(mod.docQuery.trim().toLowerCase()));
  const sideBody = mod.docSide === "settings"
    ? `<div class="card"><h2>${C.esc(C.t("docSettings"))}</h2><p class="muted">${C.esc(C.t("documentsNote"))}</p><p class="muted">${C.esc(C.t("docSettingsNote"))}</p></div>`
    : `<div class="card table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("name"))}</th><th>${C.esc(C.t("type"))}</th><th>${C.esc(C.t("date"))}</th><th>${C.esc(C.t("matter"))}</th><th>${C.esc(C.t("notes"))}</th><th></th></tr></thead>
      <tbody>${docs.map((x) => `<tr><td>${x.starred ? "★ " : ""}${C.esc(x.name)}</td><td>${C.esc(x.type)}</td><td>${fmtDateShort(new Date(x.date + "T12:00:00"), C.lang)}</td><td>${C.esc((C.matterById(x.matterId) || {}).name || "")}</td><td>${C.esc(x.note || "")}</td><td><button data-doc-star="${x.id}">${x.starred ? "☆" : "★"}</button> <button data-doc-trash="${x.id}">${x.trashed ? C.esc(C.t("restore")) : C.esc(C.t("trash"))}</button></td></tr>`).join("") || `<tr><td colspan="6" class="muted">${C.esc(C.t("noItems"))}</td></tr>`}</tbody></table></div>`;
  return `<section class="view" id="view-documents"><div class="view-head"><h1>${C.esc(C.t("navDocuments"))}</h1>
    <span><button class="primary-btn" data-action="open-flow" data-flow="document">${C.esc(C.t("newDocument"))}</button> <button data-action="open-flow" data-flow="document">${C.esc(C.t("upload"))}</button></span></div>
    <p class="muted">${C.esc(C.t("documentsNote"))}</p>
    <div class="two-col"><div class="card"><h2>${C.esc(C.t("folders"))}</h2>
      <ul class="clean-list">${sides.map(([id, key]) => `<li><a href="javascript:void(0)" data-doc-side="${id}" class="${mod.docSide === id ? "active" : ""}">${C.esc(C.t(key))}</a> (${id === "trash" ? C.state.documents.filter((x) => x.trashed).length : id === "starred" ? C.state.documents.filter((x) => x.starred && !x.trashed).length : id === "recents" ? C.state.documents.filter((x) => !x.trashed).length : C.state.documents.filter((x) => !x.trashed).length})</li>`).join("")}</ul>
      <label class="field">${C.esc(C.t("matter"))}<select id="doc-matter-filter"><option value="All">${C.esc(C.t("all"))}</option>${C.state.matters.map((m) => `<option value="${m.id}" ${mod.docMatter === m.id ? "selected" : ""}>${C.esc(m.number)} — ${C.esc(m.name)}</option>`).join("")}</select></label>
      <label class="field">${C.esc(C.t("searchPlaceholder"))}<input id="doc-query" type="search" value="${C.esc(mod.docQuery)}"></label>
    </div><div>${sideBody}</div></div></section>`;
}

// ================= ALL TASKS =================
export function renderTasks(C) {
  const list = C.state.tasks.filter((x) => (mod.taskTab === "outstanding" ? x.status === "Open" : x.status === "Done"))
    .filter((x) => mod.taskScope === "all" || x.assignee === C.state.currentUserId);
  const rows = list.map((x) => {
    const m = C.matterById(x.matterId);
    const overdue = x.status === "Open" && x.dueDate < C.todayISO();
    return `<tr><td>${fmtDateShort(new Date(x.dueDate + "T12:00:00"), C.lang)}${overdue ? ` <span class="badge warn">${C.esc(C.t("overdue"))}</span>` : ""}</td>
      <td>${C.esc(x.title)}${x.description ? `<div class="muted">${C.esc(x.description)}</div>` : ""}</td>
      <td>${C.esc(C.t(x.priority.toLowerCase()))}</td><td>${m ? C.esc(m.name) : ""}</td>
      <td>${C.state.documents.filter((d) => d.matterId === x.matterId).length}</td>
      <td>${C.esc(C.userById(x.assignedBy || x.assignee).name)}</td><td>${C.esc(C.userById(x.assignee).name)}</td>
      <td>${C.esc(x.recordedTime || "")}</td><td>${C.esc(C.t(x.status === "Done" ? "done" : "open"))}</td>
      <td>${C.esc(x.timeEstimate || "")}</td><td>${C.esc(x.taskType || "Other")}</td>
      <td>${x.status === "Open" ? `<button data-task-done="${x.id}">${C.esc(C.t("complete"))}</button>` : `<button data-task-reopen="${x.id}">${C.esc(C.t("reopen"))}</button>`}</td></tr>`;
  }).join("");
  return `<section class="view" id="view-tasks"><div class="view-head"><h1>${C.esc(C.t("allTasks"))}</h1>
    <button class="primary-btn" data-action="open-flow" data-flow="task">${C.esc(C.t("newTask"))}</button></div>
    ${tabs(C, [["outstanding", "outstanding"], ["completed", "completed"]], mod.taskTab, "task-tab")}
    <div class="today-tabs"><button data-task-scope="mine" class="${mod.taskScope === "mine" ? "active" : ""}">${C.esc(C.t("myTasks"))}</button><button data-task-scope="all" class="${mod.taskScope === "all" ? "active" : ""}">${C.esc(C.t("allTasks"))}</button></div>
    <div class="card table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("dueDate"))}</th><th>${C.esc(C.t("name"))}</th><th>${C.esc(C.t("priority"))}</th><th>${C.esc(C.t("matter"))}</th><th>${C.esc(C.t("documents"))}</th><th>${C.esc(C.t("assignedBy"))}</th><th>${C.esc(C.t("assignedTo"))}</th><th>${C.esc(C.t("recordedTime"))}</th><th>${C.esc(C.t("status"))}</th><th>${C.esc(C.t("timeEstimate"))}</th><th>${C.esc(C.t("taskType"))}</th><th></th></tr></thead>
    <tbody>${rows || `<tr><td colspan="12" class="muted">${C.esc(C.t("noItems"))}</td></tr>`}</tbody></table></div></section>`;
}

// ================= TIME & EXPENSES =================
export function renderTime(C) {
  const cats = allCategories(C.state).map((c) => c.name);
  const entries = C.state.timeEntries.filter((e) => mod.timeMatter === "All" || e.matterId === mod.timeMatter);
  const expenses = C.state.expenses.filter((x) => mod.timeMatter === "All" || x.matterId === mod.timeMatter);
  const showTime = mod.timeFilter === "All" || mod.timeFilter === "Time";
  const showExp = mod.timeFilter === "All" || mod.timeFilter === "Expense";
  const showFixed = mod.timeFilter === "Fixed fee";
  const me = C.me();
  const entryRows = showTime ? entries.map((e) => {
    const m = C.matterById(e.matterId);
    const canEdit = canEditEntry(me.role, e.owner, C.state.currentUserId);
    return `<tr><td>${fmtDateShort(new Date(e.date + "T12:00:00"), C.lang)}</td><td>${C.esc(e.item)}</td><td>${C.esc(e.category)}</td><td>${fmtHours(e.hours)}</td><td>${C.esc(C.t(entryStatusKey(e)))}</td><td>${fmtCAD(entryDollars(e))}</td><td>${C.esc(e.rateSource || "")} ${e.rate ? fmtCAD(e.rate) + C.t("perHour") : ""}</td><td>${m ? C.esc(m.name) : ""}</td><td>${C.esc(C.userById(e.owner).name)}</td>
      <td><button data-entry-edit="${e.id}" ${canEdit ? "" : 'data-gated="1"'}>${C.esc(C.t("edit"))}</button> <button data-entry-delete="${e.id}" ${canEdit ? "" : 'data-gated="1"'}>${C.esc(C.t("delete"))}</button>${e.status === "Unbilled" ? ` <button data-entry-approve="${e.id}">${C.esc(C.t("approveBillable"))}</button>` : ""}</td></tr>`;
  }).join("") : "";
  const expRows = showExp ? expenses.map((x) => {
    const m = C.matterById(x.matterId);
    return `<tr><td>${fmtDateShort(new Date(x.date + "T12:00:00"), C.lang)}</td><td>${C.esc(x.item)}</td><td>${C.esc(C.t("expense"))}</td><td>—</td><td>${C.esc(x.status)}</td><td>${fmtCAD(x.amount)}</td><td>—</td><td>${m ? C.esc(m.name) : ""}</td><td>—</td><td><button data-expense-delete="${x.id}">${C.esc(C.t("delete"))}</button></td></tr>`;
  }).join("") : "";
  const fixedRows = showFixed ? C.state.matters.filter((m) => m.feeArrangement === "Fixed fee" || m.feeArrangement === "Contingency").map((m) => {
    const mf = matterFinance(C.state, m);
    return `<tr><td>${C.esc(m.number)}</td><td>${C.esc(m.name)}</td><td>${C.esc(C.t(C.feeKey(m.feeArrangement)))}</td><td>${fmtCAD(m.fixedFee || 0)}</td><td>${fmtCAD(mf.billed)}</td><td>${fmtHours(mf.hours)}</td></tr>`;
  }).join("") : "";
  const tot = entries.reduce((a, e) => a + entryDollars(e), 0);
  const totExp = expenses.reduce((a, x) => a + x.amount, 0);
  const fBtn = (id, key) => `<button data-time-filter="${id}" class="${mod.timeFilter === id ? "active" : ""}">${C.esc(C.t(key))}</button>`;
  return `<section class="view" id="view-time"><div class="view-head"><h1>${C.esc(C.t("timeExpenses"))}</h1>
    <span><button class="primary-btn" data-action="open-time-wizard">${C.esc(C.t("logTime"))}</button> <button data-action="open-flow" data-flow="expense">${C.esc(C.t("addExpense"))}</button> <button data-action="open-flow" data-flow="categories">${C.esc(C.t("manageCategories"))}</button></span></div>
    <div class="card"><label class="field">${C.esc(C.t("matter"))}<select id="time-matter-filter"><option value="All">${C.esc(C.t("all"))}</option>${C.state.matters.map((m) => `<option value="${m.id}" ${mod.timeMatter === m.id ? "selected" : ""}>${C.esc(m.number)} — ${C.esc(m.name)}</option>`).join("")}</select></label>
    <div class="today-tabs">${fBtn("All", "all")}${fBtn("Time", "time")}${fBtn("Expense", "expense")}${fBtn("Fixed fee", "fixedFee")}</div>
    <p class="muted">${C.esc(C.t("ledgerTotals"))}: ${C.esc(C.t("time"))} ${fmtCAD(tot)} · ${C.esc(C.t("expense"))} ${fmtCAD(totExp)} · ${C.esc(C.t("recordedHours"))} ${fmtHours(entries.reduce((a, e) => a + e.hours, 0))}</p>
    <p class="muted">${C.esc(C.t("categories"))}: ${cats.join(" · ")}</p></div>
    ${showFixed ? `<div class="card table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("matterNumber"))}</th><th>${C.esc(C.t("matter"))}</th><th>${C.esc(C.t("feeArrangement"))}</th><th>${C.esc(C.t("fixedFee"))}</th><th>${C.esc(C.t("billed"))}</th><th>${C.esc(C.t("hours"))}</th></tr></thead><tbody>${fixedRows}</tbody></table></div>`
    : `<div class="card table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("date"))}</th><th>${C.esc(C.t("item"))}</th><th>${C.esc(C.t("category"))}</th><th>${C.esc(C.t("hours"))}</th><th>${C.esc(C.t("status"))}</th><th>${C.esc(C.t("amount"))}</th><th>${C.esc(C.t("rate"))}</th><th>${C.esc(C.t("matter"))}</th><th>${C.esc(C.t("owner"))}</th><th></th></tr></thead><tbody>${entryRows}${expRows || `<tr><td colspan="10" class="muted">${C.esc(C.t("noItems"))}</td></tr>`}</tbody></table></div>`}
    <div class="card"><h2>${C.esc(C.t("perMatterTotals"))}</h2><div class="table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("matter"))}</th><th>${C.esc(C.t("billed"))}</th><th>${C.esc(C.t("unbilled"))}</th><th>${C.esc(C.t("recordedHours"))}</th></tr></thead><tbody>${C.state.matters.map((m) => { const mf = matterFinance(C.state, m); return `<tr><td>${C.esc(m.name)}</td><td>${fmtCAD(mf.billed)}</td><td>${fmtCAD(mf.unbilled)}</td><td>${fmtHours(mf.hours)}</td></tr>`; }).join("")}</tbody></table></div></div>
  </section>`;
}

// ================= INVOICES (bill generation) =================
export function renderInvoices(C) {
  const f = firmTotals(C.state);
  const tabsList = [["invoices", "tabInvoices"], ["trust", "tabTrustRequests"], ["balances", "tabBalances"], ["jobs", "tabJobStatus"]];
  let body = "";
  if (mod.invTab === "invoices") {
    const clientsWithBillable = C.state.contacts.filter((c) => c.role === "Client" && billableActivities(C.state, c.id).length > 0);
    const rows = C.state.invoices.map((inv) => {
      const m = C.matterById(inv.matterId);
      const paidSoFar = C.state.payments.filter((p) => p.invoiceId === inv.id).reduce((a, p) => a + p.amount, 0);
      return `<tr><td>${C.esc(inv.number)}</td><td>${m ? C.esc(m.name) : ""}</td><td>${fmtDateShort(new Date(inv.date + "T12:00:00"), C.lang)}</td><td>${fmtCAD(inv.total)}</td><td>${C.esc(C.t(C.statusKey(inv.status)))}</td><td>${fmtCAD(paidSoFar)}</td>
      <td>${inv.status === "Sent" ? `<button data-pay-invoice="${inv.id}">${C.esc(C.t("recordPayment"))}</button> <button data-writeoff-invoice="${inv.id}">${C.esc(C.t("writeOff"))}</button>` : ""}</td></tr>`;
    }).join("");
    body = `<div class="card"><h2>${C.esc(C.t("generateBills"))}</h2><p>${C.esc(C.t("generateBillsIntro"))}</p>
      ${clientsWithBillable.length ? `<p class="muted">${C.esc(C.t("clientsWithBillable"))}: ${clientsWithBillable.map((c) => C.esc(c.name)).join(", ")}</p><button class="primary-btn" data-action="open-flow" data-flow="bill">${C.esc(C.t("generateBills"))}</button>`
      : `<p class="muted">${C.esc(C.t("noBillableActivities"))}</p><button class="primary-btn" data-action="open-flow" data-flow="bill" disabled>${C.esc(C.t("generateBills"))}</button>`}</div>
    <div class="card table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("invoice"))}</th><th>${C.esc(C.t("matter"))}</th><th>${C.esc(C.t("date"))}</th><th>${C.esc(C.t("total"))}</th><th>${C.esc(C.t("status"))}</th><th>${C.esc(C.t("paid"))}</th><th></th></tr></thead><tbody>${rows}</tbody></table>
    <p class="muted">${C.esc(C.t("collected"))} ${fmtCAD(f.collected)} · ${C.esc(C.t("outstanding"))} ${fmtCAD(f.outstanding)} · ${C.esc(C.t("invoiced"))} ${fmtCAD(f.invoiced)}</p>
    <p class="muted">${C.esc(C.t("draftsOnly"))}</p></div>`;
  } else if (mod.invTab === "trust") {
    const reqs = C.state.replenishments || [];
    body = `<div class="card"><h2>${C.esc(C.t("tabTrustRequests"))}</h2>
    ${reqs.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("matter"))}</th><th>${C.esc(C.t("amount"))}</th><th>${C.esc(C.t("status"))}</th><th></th></tr></thead><tbody>${reqs.map((r) => `<tr><td>${C.esc((C.matterById(r.matterId) || {}).name || "")}</td><td>${fmtCAD(r.amount)}</td><td>${C.esc(C.t(r.status === "Approved" ? "approved" : r.status === "Draft" ? "draft" : "pending"))}</td><td>${r.status === "Draft" ? `<button data-approve-replenish="${r.id}">${C.esc(C.t("approve"))}</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : emptyState(C, "noTrustRequests")}
    <p class="muted">${C.esc(C.t("draftsOnly"))}</p></div>`;
  } else if (mod.invTab === "balances") {
    body = `<div class="card"><h2>${C.esc(C.t("tabBalances"))}</h2><div class="table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("client"))}</th><th>${C.esc(C.t("invoiced"))}</th><th>${C.esc(C.t("collected"))}</th><th>${C.esc(C.t("outstanding"))}</th></tr></thead><tbody>${C.state.contacts.filter((c) => c.role === "Client").map((c) => {
      const ms = C.state.matters.filter((m) => m.client === c.id);
      const inv = ms.reduce((a, m) => a + matterFinance(C.state, m).outstanding + matterFinance(C.state, m).collected, 0);
      const col = ms.reduce((a, m) => a + matterFinance(C.state, m).collected, 0);
      const out = ms.reduce((a, m) => a + matterFinance(C.state, m).outstanding, 0);
      return `<tr><td>${C.esc(c.name)}</td><td>${fmtCAD(inv)}</td><td>${fmtCAD(col)}</td><td><strong>${fmtCAD(out)}</strong></td></tr>`;
    }).join("")}</tbody></table></div><p class="muted">${C.esc(C.t("collected"))} ${fmtCAD(f.collected)} + ${C.esc(C.t("outstanding"))} ${fmtCAD(f.outstanding)} = ${C.esc(C.t("invoiced"))} ${fmtCAD(f.invoiced)}</p></div>`;
  } else {
    const run = C.state.lastBillRun;
    body = `<div class="card"><h2>${C.esc(C.t("tabJobStatus"))}</h2>${run ? `<dl class="facts"><dt>${C.esc(C.t("date"))}</dt><dd>${C.esc(run.at)}</dd><dt>${C.esc(C.t("client"))}</dt><dd>${C.esc(run.clientName)}</dd><dt>${C.esc(C.t("invoices"))}</dt><dd>${run.count}</dd><dt>${C.esc(C.t("total"))}</dt><dd>${fmtCAD(run.total)}</dd></dl>` : emptyState(C, "noBillRun")}<p class="muted">${C.esc(C.t("billRunInstant"))}</p></div>`;
  }
  return `<section class="view" id="view-invoices"><div class="view-head"><h1>${C.esc(C.t("invoices"))}</h1>
    <button class="primary-btn" data-action="open-flow" data-flow="bill">${C.esc(C.t("newInvoice"))}</button></div>
    ${tabs(C, tabsList, mod.invTab, "inv-tab")}${body}</section>`;
}

// ================= ACCOUNTS =================
export function renderAccounts(C) {
  const f = firmTotals(C.state);
  const tabsList = [["accounts", "tabAccounts"], ["transactions", "tabTransactions"], ["reconciliation", "tabReconciliation"], ["trust", "tabTrustLedger"]];
  let body = "";
  if (mod.accTab === "accounts") {
    body = `<div class="card"><p class="muted">${C.esc(C.t("accountsExplainer"))}</p>
    <div class="stats-grid">
      ${C.statCard(C.t("operatingAccount"), fmtCAD(f.paymentsTotal), C.t("operatingSub"))}
      ${C.statCard(C.t("trustAccount"), fmtCAD(f.trust.balance), `${C.t("received")} ${fmtCAD(f.trust.received)} − ${C.t("used")} ${fmtCAD(f.trust.used)}`)}
    </div><p class="muted">${C.esc(C.t("trustNeverRevenue"))}</p></div>`;
  } else if (mod.accTab === "transactions") {
    const txs = allTransactions(C.state);
    body = `<div class="card table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("date"))}</th><th>${C.esc(C.t("description"))}</th><th>${C.esc(C.t("amount"))}</th><th>${C.esc(C.t("kind"))}</th></tr></thead><tbody>${txs.map((x) => `<tr><td>${fmtDateShort(new Date(x.date + "T12:00:00"), C.lang)}</td><td>${C.esc(x.label)}</td><td>${fmtCAD(x.amount)}</td><td>${C.esc(x.kind)}</td></tr>`).join("")}</tbody></table></div>`;
  } else if (mod.accTab === "reconciliation") {
    const txs = allTransactions(C.state);
    const rec = C.state.reconciled || {};
    const done = txs.filter((x) => rec[x.id]).length;
    body = `<div class="card"><p class="muted">${C.esc(C.t("reconciliationNote"))} — ${done} / ${txs.length} ${C.esc(C.t("reconciled"))}</p>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("date"))}</th><th>${C.esc(C.t("description"))}</th><th>${C.esc(C.t("amount"))}</th><th>${C.esc(C.t("reconciled"))}</th></tr></thead><tbody>${txs.map((x) => `<tr><td>${fmtDateShort(new Date(x.date + "T12:00:00"), C.lang)}</td><td>${C.esc(x.label)}</td><td>${fmtCAD(x.amount)}</td><td><button data-reconcile="${x.id}">${rec[x.id] ? "✓ " + C.t("reconciled") : C.t("markReconciled")}</button></td></tr>`).join("")}</tbody></table></div></div>`;
  } else {
    // "All" is the firm aggregate, not a silent fall-back to the first
    // matter: matterById("All") is undefined, and the old `|| matters[0]`
    // made "All" show M-2026-0147's figures and rows only.
    const isAll = mod.accMatter === "All";
    const m = isAll ? null : (C.matterById(mod.accMatter) || C.state.matters[0]);
    const trust = isAll ? retainerSummary(C.state.trustTx) : matterFinance(C.state, m).trust;
    const entries = isAll ? C.state.timeEntries : C.state.timeEntries.filter((e) => e.matterId === m.id);
    const fc = forecastRunway(trust.balance, avgWeeklyFees(entries));
    const alert = isAll ? { level: "none", usedPct: 0 } : trustAlert(C.state, m.id);
    // Zero-amount trust rows carry no information (they add $0 to received,
    // used and balance) — a $0 "transfer" row in the ledger is noise, so it
    // is not rendered. The seed has no $0 rows; they arrive from
    // empty-amount submissions held in a stored browser state. Totals are
    // unaffected (0 contributes nothing), so the seed figures are unchanged.
    const txs = (isAll ? C.state.trustTx : C.state.trustTx.filter((x) => x.matterId === m.id)).filter((x) => x.amount !== 0);
    // The trust-record buttons need a matter; under "All" they open on the
    // first matter (the dialog itself lets the user pick any matter).
    const btnMatter = m ? m.id : C.state.matters[0].id;
    // Forecast: the value is weeks only; the depletion date rides in the
    // sub line (after the alert, when there is one). The old single string
    // "0.8 weeks · 2026-12-11" split across lines in the narrow stat card.
    const fcSub = !fc.expected ? "" : (alert.level === "urgent" || alert.level === "watch"
      ? `${alert.level === "urgent" ? C.t("trustAlert90") : C.t("trustAlert75")} — ${C.t("depletes")} ${fc.expected.depletion}`
      : `${C.t("depletes")} ${fc.expected.depletion}`);
    body = `<div class="card"><label class="field">${C.esc(C.t("matter"))}<select id="acc-matter"><option value="All" ${isAll ? "selected" : ""}>${C.esc(C.t("all"))}</option>${C.state.matters.map((x) => `<option value="${x.id}" ${mod.accMatter === x.id ? "selected" : ""}>${C.esc(x.number)} — ${C.esc(x.name)}</option>`).join("")}</select></label>
    <div class="stats-grid">
      ${C.statCard(C.t("received"), fmtCAD(trust.received), "")}
      ${C.statCard(C.t("used"), fmtCAD(trust.used), "")}
      ${C.statCard(C.t("balance"), fmtCAD(trust.balance), "")}
      ${C.statCard(C.t("forecast"), fc.expected ? `${fc.expected.weeks} ${fc.expected.weeks === 1 ? C.t("week") : C.t("weeks")}` : C.t("noForecast"), fcSub)}
    </div>
    ${alert.level !== "ok" && alert.level !== "none" ? `<p class="warn">${C.esc(alert.level === "urgent" ? C.t("trustAlert90") : C.t("trustAlert75"))} — ${alert.usedPct}% ${C.esc(C.t("trustUsedPct"))}</p>` : ""}
    <p><button data-action="open-flow" data-flow="trustReceipt" data-matter="${btnMatter}">${C.esc(C.t("recordTrustReceipt"))}</button> <button data-action="open-flow" data-flow="trustUse" data-matter="${btnMatter}">${C.esc(C.t("recordTrustUse"))}</button> <button data-action="open-flow" data-flow="replenish" data-matter="${btnMatter}">${C.esc(C.t("draftReplenishment"))}</button></p>
    <p class="muted">${C.esc(C.t("trustNeverRevenue"))}</p></div>
    <div class="card table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("date"))}</th><th>${C.esc(C.t("type"))}</th><th>${C.esc(C.t("notes"))}</th>${isAll ? `<th>${C.esc(C.t("matter"))}</th>` : ""}<th>${C.esc(C.t("amount"))}</th></tr></thead><tbody>${txs.map((x) => `<tr><td>${fmtDateShort(new Date(x.date + "T12:00:00"), C.lang)}</td><td>${C.esc(C.t(x.type === "Received" ? "received" : x.type === "Used" ? "used" : "replenished"))}</td><td>${C.esc(x.note)}</td>${isAll ? `<td>${C.esc((C.matterById(x.matterId) || {}).number || "")}</td>` : ""}<td>${fmtCAD(x.amount)}</td></tr>`).join("") || `<tr><td colspan="${isAll ? 5 : 4}" class="muted">${C.esc(C.t("noItems"))}</td></tr>`}</tbody></table></div>`;
  }
  return `<section class="view" id="view-accounts"><h1>${C.esc(C.t("accounts"))}</h1>${tabs(C, tabsList, mod.accTab, "acc-tab")}${body}</section>`;
}

// ================= DOCKETING =================
export function renderDocketing(C) {
  const m = C.matterById(mod.dockMatter) || C.state.matters[0];
  const jur = mod.dockJur;
  const rs = RULE_SETS[jur];
  const triggerDate = mod.dockTriggerDate || (m ? m.trigger.date : C.todayISO());
  const chart = buildChart(jur, { date: triggerDate, time: "12:00", event: m ? m.trigger.event : "" }, new Set(), C.lang);
  const dls = C.state.deadlines.filter((x) => x.matterId === m.id);
  const why = (C.state._whyChart && mod.dockWhy === C.state._whyChart.id) ? C.state._whyChart : (mod.dockWhy ? C.state.deadlines.find((x) => x.id === mod.dockWhy) : null);
  const whyChart = why && why.lineId ? chart.find((c) => c.lineId === why.lineId) : null;
  return `<section class="view" id="view-docketing"><h1>${C.esc(C.t("docketing"))}</h1>
    <p class="muted"><span class="badge">${C.esc(DEMO_NOTICE)}</span> ${C.esc(C.t("demoRuleSets"))}</p>
    ${docketcaLink(C)}
    <div class="card"><label class="field">${C.esc(C.t("matter"))}<select id="dock-matter">${C.state.matters.map((x) => `<option value="${x.id}" ${mod.dockMatter === x.id ? "selected" : ""}>${C.esc(x.number)} — ${C.esc(x.name)}</option>`).join("")}</select></label>
    <label class="field">${C.esc(C.t("jurisdiction"))}<select id="dock-jur">${Object.keys(RULE_SETS).map((j) => `<option ${jur === j ? "selected" : ""}>${j} — ${C.esc(RULE_SETS[j].jurisdiction)}</option>`).join("")}</select></label>
    <label class="field">${C.esc(C.t("triggerDate"))}<input id="dock-trigger" type="date" value="${C.esc(triggerDate)}"></label>
    <p class="muted">${C.esc(rs.citation)} · v${C.esc(rs.version)} · ${C.esc(C.t("lastVerified"))} ${C.esc(rs.lastVerified)} · <span class="badge">${C.esc(DEMO_NOTICE)}</span></p>
    <p><button class="primary-btn" data-action="open-flow" data-flow="deadline" data-matter="${m.id}">${C.esc(C.t("addDeadline"))}</button> <button data-dock-cascade="1">${C.esc(C.t("cascadePreview"))}</button></p></div>
    ${mod.dockCascade ? cascadeHtml(C, m, triggerDate, jur) : ""}
    <div class="card"><h2>${C.esc(C.t("ruleChart"))}</h2>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("deadline"))}</th><th>${C.esc(C.t("rule"))}</th><th>${C.esc(C.t("date"))}</th><th></th></tr></thead><tbody>${chart.map((c) => `<tr><td>${C.esc(C.lang === "fr" ? c.nameFr : c.name)}</td><td>${C.esc(c.citation)}</td><td>${fmtDateShort(new Date(c.dateISO + "T12:00:00"), C.lang)}</td><td><button data-dock-why-chart="${c.lineId}">${C.esc(C.t("why"))}</button></td></tr>`).join("")}</tbody></table></div></div>
    <div class="card"><h2>${C.esc(C.t("deadlines"))} — ${C.esc(m.name)}</h2>
    <ul class="clean-list">${dls.map((x) => `<li>${C.esc(C.lang === "fr" && x.titleFr ? x.titleFr : x.title)} ${x.critical ? `<span class="badge warn">${C.esc(C.t("critical"))}</span>` : ""}<span class="muted"> · ${plainDue(new Date(x.date + "T12:00:00"), new Date(), C.lang)} · ${C.esc(x.source)} · ${C.esc(x.rule || "")}</span> <button data-dock-why="${x.id}">${C.esc(C.t("why"))}</button> ${x.status === "Open" ? `<button data-deadline-verify="${x.id}">${C.esc(C.t("verify"))}</button>` : `<span class="muted">${C.esc(C.t("verified"))} ${x.verifiedBy ? C.esc(C.userById(x.verifiedBy).name) : ""}</span>`}</li>`).join("") || `<li class="muted">${C.esc(C.t("noItems"))}</li>`}</ul>
    ${docketcaLink(C, "openInDocketcaMatter")}</div>
    ${why ? whyHtml(C, why, whyChart) : ""}
  </section>`;
}
function cascadeHtml(C, m, newTriggerDate, jur) {
  // cascadeRows (from DocketCA) reads deadline.dateISO; EasyLaw stores
  // the date as `date` — normalize at the call site, never in the engine.
  const dls = C.state.deadlines.map((x) => ({ ...x, dateISO: x.dateISO || x.date }));
  const { rows, superseded } = cascadeRows(dls, m.id, m.trigger, { date: newTriggerDate, time: m.trigger.time, event: m.trigger.event }, jur, C.lang);
  return `<div class="card"><h2>${C.esc(C.t("cascadePreview"))}</h2>
  ${rows.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>${C.esc(C.t("deadline"))}</th><th>${C.esc(C.t("current"))}</th><th>${C.esc(C.t("newDate"))}</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${C.esc(C.lang === "fr" && r.nameFr ? r.nameFr : r.name)}</td><td>${fmtDateShort(new Date(r.oldDateISO + "T12:00:00"), C.lang)}</td><td>${fmtDateShort(new Date(r.newDateISO + "T12:00:00"), C.lang)}</td></tr>`).join("")}</tbody></table></div>
  <p><button class="primary-btn" data-dock-accept-cascade="1">${C.esc(C.t("acceptRuleChange"))}</button> <button data-dock-cancel-cascade="1">${C.esc(C.t("cancel"))}</button></p>
  <p class="muted">${C.esc(C.t("acceptRuleChangeNote"))}</p>` : `<p class="muted">${C.esc(C.t("noCascadeChanges"))}</p>`}
  ${superseded.length ? `<p class="muted">${superseded.length} ${C.esc(C.t("superseded"))}</p>` : ""}</div>`;
}
function whyHtml(C, dl, chartItem) {
  const steps = dl.steps && dl.steps.length ? dl.steps : (chartItem ? chartItem.steps : []);
  return `<div class="card" id="why-panel"><h2>${C.esc(C.t("whyPanel"))} — ${C.esc(C.lang === "fr" && dl.titleFr ? dl.titleFr : dl.title)}</h2>
  <p><span class="badge">${C.esc(DEMO_NOTICE)}</span></p>
  <p><strong>${C.esc(C.t("rule"))}:</strong> ${C.esc(dl.rule || (chartItem ? chartItem.citation : ""))}</p>
  ${steps.length ? `<ol>${steps.map((s) => `<li>${C.esc(s)}</li>`).join("")}</ol>` : `<p class="muted">${C.esc(C.t("manualDateNote"))}</p>`}
  <p class="muted">${C.esc(C.t("verificationHistory"))}: ${dl.verifiedBy ? `${C.esc(C.t("verified"))} — ${C.esc(C.userById(dl.verifiedBy).name)}` : C.esc(C.t("notVerified"))}</p>
  ${docketcaLink(C, "openInDocketcaWhy")}</div>`;
}

// ================= CLIENT UPDATES =================
export function renderUpdates(C) {
  const m = C.matterById(mod.updMatter) || C.state.matters[0];
  const ups = C.state.clientUpdates.filter((u) => u.matterId === m.id);
  return `<section class="view" id="view-updates"><div class="view-head"><h1>${C.esc(C.t("clientUpdates"))}</h1>
    <button class="primary-btn" data-action="open-flow" data-flow="clientUpdate" data-matter="${m.id}">${C.esc(C.t("newClientUpdate"))}</button></div>
    <p class="muted">${C.esc(C.t("draftsOnly"))}</p>
    <div class="card"><label class="field">${C.esc(C.t("matter"))}<select id="upd-matter">${C.state.matters.map((x) => `<option value="${x.id}" ${mod.updMatter === x.id ? "selected" : ""}>${C.esc(x.number)} — ${C.esc(x.name)}</option>`).join("")}</select></label></div>
    ${ups.map((u) => `<div class="card"><h2>${C.esc(C.t("draft"))} · ${fmtDateShort(new Date(u.date + "T12:00:00"), C.lang)}</h2>
      <p><strong>EN:</strong> ${C.esc(u.bodyEN)}</p><p><strong>FR:</strong> ${C.esc(u.bodyFR)}</p>
      <p><button data-update-edit="${u.id}">${C.esc(C.t("edit"))}</button></p></div>`).join("") || emptyState(C, "noItems")}
  </section>`;
}

// ================= REPORTS =================
// Moved to reports.js in Phase 3 (fin.js was 88.2KB against the 90KB
// single-file upload cap). Re-exported so existing import sites
// (app.js, tests/regression.mjs) keep working unchanged.
export { REPORT_TYPES, reportData, renderReports, reportState, setReportType, setReportSlice } from "./reports.js";

// ================= FLOWS (modals) =================
// One modal shell; each flow is 1–3 steps with a step bar. All writes go
// through C.save() and an audit entry where it matters. Nothing sends.
function stepBar(C, labels, step) {
  return `<ol class="wizard-steps">${labels.map((key, i) => `<li class="${step === i + 1 ? "active" : step > i + 1 ? "done" : ""}"><span class="step-n">${i + 1}</span> ${C.esc(C.t(key))}</li>`).join("")}</ol>`;
}
function fField(C, labelKey, inner, id) {
  return `<label class="field">${C.esc(C.t(labelKey))}${inner}</label>`;
}
const fInput = (name, type = "text", val = "", extra = "") => `<input data-f="${name}" type="${type}" value="${String(val ?? "").replace(/"/g, "&quot;")}" ${extra}>`;
const fSelect = (name, options, val = "") => `<select data-f="${name}">${options.map(([v, l]) => `<option value="${v}" ${String(v) === String(val) ? "selected" : ""}>${l}</option>`).join("")}</select>`;
const fText = (name, val = "") => `<textarea data-f="${name}" rows="3">${String(val ?? "").replace(/</g, "&lt;")}</textarea>`;
const matterOpts = (C) => C.state.matters.map((m) => [m.id, `${m.number} — ${m.name}`]);
const clientOpts = (C) => C.state.contacts.filter((c) => c.role === "Client").map((c) => [c.id, c.name]);

export function flowHtml(C) {
  if (!flow) return "";
  const d = flow.data;
  let titleKey = "newItem", labels = ["stepReview"], body = "";
  const err = flow.error ? `<p class="wizard-error">${C.esc(C.t(flow.error))}</p>` : "";
  switch (flow.kind) {
    case "needsLawyer": titleKey = "needsLawyerTitle"; body = needsLawyerHtml(C); break;
    case "event": {
      titleKey = "newEvent"; labels = ["stepDetails"];
      body = fField(C, "title", fInput("title")) +
        `<label class="field"><input type="checkbox" data-f="allDay" ${d.allDay ? "checked" : ""}> ${C.esc(C.t("allDay"))}</label>` +
        `<div class="two-col">${fField(C, "start", fInput("start", "time", d.start || "09:00"))}${fField(C, "end", fInput("end", "time", d.end || "10:00"))}</div>` +
        fField(C, "date", fInput("date", "date", d.date || C.todayISO())) +
        fField(C, "eventType", fSelect("kind", [["Meeting", "Meeting"], ["Court date", "Court date"], ["Filing", "Filing"], ["Other", "Other"]], d.kind || "Meeting")) +
        fField(C, "matter", fSelect("matterId", [["", "—"], ...matterOpts(C)], d.matterId || "")) +
        fField(C, "calendar", fSelect("cal", [["My", "My"], ["Firm", "Firm"], ["Tasks", "Tasks"], ["Statute of Limitations", "Statute of Limitations"]], d.cal || "Firm")) +
        fField(C, "location", fInput("location", "text", d.location || "")) +
        fField(C, "attendees", fInput("attendees", "text", d.attendees || "")) +
        fField(C, "description", fText("note", d.note || ""));
      break;
    }
    case "task": {
      titleKey = "newTask"; labels = ["stepWhat", "stepAssign", "stepReview"];
      if (flow.step === 1) body = fField(C, "name", fInput("title", "text", d.title || "")) + fField(C, "description", fText("description", d.description || "")) + fField(C, "matter", fSelect("matterId", matterOpts(C), d.matterId || C.state.matters[0].id)) + fField(C, "taskType", fSelect("taskType", [["Call", "Call"], ["Email", "Email"], ["Filing", "Filing"], ["Meeting", "Meeting"], ["Review", "Review"], ["Other", "Other"]], d.taskType || "Review"));
      else if (flow.step === 2) body = fField(C, "dueDate", fInput("dueDate", "date", d.dueDate || C.todayISO())) + fField(C, "priority", fSelect("priority", [["Low", C.t("low")], ["Medium", C.t("medium")], ["High", C.t("high")]], d.priority || "Medium")) + fField(C, "timeEstimate", fInput("timeEstimate", "text", d.timeEstimate || "")) + fField(C, "assignedTo", fSelect("assignee", C.state.users.map((u) => [u.id, u.name]), d.assignee || C.state.currentUserId));
      else body = `<dl class="facts"><dt>${C.esc(C.t("name"))}</dt><dd>${C.esc(d.title || "")}</dd><dt>${C.esc(C.t("matter"))}</dt><dd>${C.esc((C.matterById(d.matterId) || {}).name || "")}</dd><dt>${C.esc(C.t("dueDate"))}</dt><dd>${C.esc(d.dueDate || "")}</dd><dt>${C.esc(C.t("priority"))}</dt><dd>${C.esc(d.priority || "")}</dd><dt>${C.esc(C.t("assignedTo"))}</dt><dd>${C.esc(C.userById(d.assignee).name)}</dd></dl>`;
      break;
    }
    case "matter": {
      titleKey = "newMatter"; labels = ["stepClient", "stepFee", "stepReview"];
      const areas = ["Civil litigation", "Commercial litigation", "Corporate", "Criminal", "Employment", "Family", "Immigration", "Insurance defense", "Personal injury", "Real estate", "Tax", "Wills & estates"];
      if (flow.step === 1) body = fField(C, "client", fSelect("client", [["", C.t("errChooseClient")], ...clientOpts(C)], d.client || "")) + fField(C, "description", fText("name", d.name || "")) + `<label class="field"><input type="checkbox" data-f="grouped" ${d.grouped ? "checked" : ""}> ${C.esc(C.t("groupMatters"))}</label>`;
      else if (flow.step === 2) body = fField(C, "status", fSelect("status", [["Open", C.t("open")], ["Pending", C.t("pending")], ["Closed", C.t("closed")]], d.status || "Open")) +
        `<div class="two-col">${fField(C, "openDate", fInput("openDate", "date", d.openDate || C.todayISO()))}${fField(C, "displayNumber", fInput("displayNumber", "text", d.displayNumber || "", 'placeholder="Automatic"'))}</div>` +
        fField(C, "practiceArea", fSelect("practiceArea", areas.map((a) => [a, a]), d.practiceArea || "Civil litigation")) +
        `<label class="field">${C.esc(C.t("customPracticeArea"))}<input data-f="customArea" type="text" value="${C.esc(d.customArea || "")}"></label>` +
        fField(C, "feeArrangement", fSelect("feeArrangement", [["Hourly", C.t("hourly")], ["Fixed fee", C.t("fixedFee")], ["Contingency", C.t("contingency")]], d.feeArrangement || "Hourly")) +
        `<div class="two-col">${fField(C, "budget", fInput("budget", "number", d.budget ?? ""))}${fField(C, "matterRate", fInput("hourlyRate", "number", d.hourlyRate ?? ""))}</div>` +
        fField(C, "responsible", fSelect("responsible", C.state.users.map((u) => [u.id, u.name]), d.responsible || C.state.currentUserId)) +
        fField(C, "relatedContacts", fSelect("relatedContact", [["", "—"], ...C.state.contacts.map((c) => [c.id, c.name])], d.relatedContact || "")) +
        fField(C, "location", fInput("location", "text", d.location || "")) + fField(C, "court", fInput("court", "text", d.court || "")) +
        fField(C, "customField", fInput("customField", "text", d.customField || ""));
      // Review is a summary only: the four detail fields above used to be
      // rendered here as editable inputs above the summary, which read as
      // the form re-displayed. Their entered values appear as summary rows.
      else body = `<dl class="facts"><dt>${C.esc(C.t("client"))}</dt><dd>${C.esc((C.contactById(d.client) || {}).name || "")}</dd><dt>${C.esc(C.t("description"))}</dt><dd>${C.esc(d.name || "")}</dd><dt>${C.esc(C.t("practiceArea"))}</dt><dd>${C.esc(d.customArea || d.practiceArea || "")}</dd><dt>${C.esc(C.t("feeArrangement"))}</dt><dd>${C.esc(d.feeArrangement || "")}</dd><dt>${C.esc(C.t("relatedContacts"))}</dt><dd>${C.esc((C.contactById(d.relatedContact) || {}).name || "—")}</dd><dt>${C.esc(C.t("location"))}</dt><dd>${C.esc(d.location || "—")}</dd><dt>${C.esc(C.t("court"))}</dt><dd>${C.esc(d.court || "—")}</dd><dt>${C.esc(C.t("customField"))}</dt><dd>${C.esc(d.customField || "—")}</dd></dl>`;
      break;
    }
    case "expense": {
      titleKey = "newExpense"; labels = ["stepDetails"];
      body = fField(C, "matter", fSelect("matterId", matterOpts(C), d.matterId || C.state.matters[0].id)) + fField(C, "date", fInput("date", "date", d.date || C.todayISO())) + fField(C, "item", fInput("item")) + fField(C, "amount", fInput("amount", "number", d.amount ?? "")) + fField(C, "category", fSelect("category", allCategories(C.state).map((c) => [c.name, c.name]), d.category || "Admin"));
      break;
    }
    case "contact": {
      titleKey = "newContact"; labels = ["stepDetails"];
      const repRows = (key, type, labelKey) => {
        const vals = (d[key] && d[key].length ? d[key] : [""]).slice(0, 5);
        // "addresses" does not singularise by dropping one letter
        // ("addAddresse" — no such i18n key, so the raw key leaked into the
        // button label). Map the plural key to its i18n key explicitly.
        const addKey = { emails: "addEmail", phones: "addPhone", addresses: "addAddress" }[key];
        return `<div class="field"><span>${C.esc(C.t(labelKey))}</span>${vals.map((v, i) =>
          `<div class="repeat-row"><input data-f-list="${key}" type="${type}" value="${C.esc(v)}">${vals.length > 1 ? `<button type="button" data-del-row="${key}" data-row="${i}" aria-label="${C.esc(C.t("delete"))}">×</button>` : ""}</div>`).join("")}
          <button type="button" class="add-field-btn" data-add-field="${key}">+ ${C.esc(C.t(addKey))}</button></div>`;
      };
      body = fField(C, "kind", fSelect("kind", [["Person", C.t("person")], ["Company", C.t("company")]], d.kind || "Person")) +
        `<div class="two-col">${fField(C, "firstName", fInput("firstName", "text", d.firstName || ""))}${fField(C, "lastName", fInput("lastName", "text", d.lastName || ""))}</div>` +
        fField(C, "title", fInput("title", "text", d.title || "")) + fField(C, "company", fInput("company", "text", d.company || "")) +
        fField(C, "type", fSelect("role", [["Client", C.t("client")], ["Opposing counsel", C.t("opposingCounsel")], ["Expert", "Expert"], ["Other", C.t("other")]], d.role || "Client")) +
        repRows("emails", "email", "email") + repRows("phones", "tel", "phone") + repRows("addresses", "text", "address") +
        fField(C, "tags", fInput("tags", "text", d.tags || "")) + fField(C, "customField", fInput("customField", "text", d.customField || ""));
      break;
    }
    case "payment": {
      titleKey = "recordPayment"; labels = ["stepInvoice", "stepAmount", "stepReview"];
      const sent = C.state.invoices.filter((i) => i.status === "Sent");
      const inv = sent.find((i) => i.id === (d.invoiceId || sent[0]?.id));
      if (flow.step === 1) body = fField(C, "invoice", fSelect("invoiceId", sent.map((i) => [i.id, `${i.number} — ${fmtCAD(i.total)} — ${(C.matterById(i.matterId) || {}).name || ""}`]), d.invoiceId || sent[0]?.id || ""));
      else if (flow.step === 2) body = fField(C, "date", fInput("date", "date", d.date || C.todayISO())) + fField(C, "amount", fInput("amount", "number", d.amount ?? (inv ? inv.total : ""))) + fField(C, "method", fSelect("method", [["E-transfer", "E-transfer"], ["Cheque", "Cheque"], ["Cash", "Cash"], ["Credit card", "Credit card"]], d.method || "E-transfer"));
      else body = `<dl class="facts"><dt>${C.esc(C.t("invoice"))}</dt><dd>${inv ? C.esc(inv.number) : ""}</dd><dt>${C.esc(C.t("amount"))}</dt><dd>${fmtCAD(num(d.amount))}</dd><dt>${C.esc(C.t("method"))}</dt><dd>${C.esc(d.method || "")}</dd><dt>${C.esc(C.t("date"))}</dt><dd>${C.esc(d.date || "")}</dd></dl><p class="muted">${C.esc(C.t("paymentUpdates"))}</p>`;
      break;
    }
    case "bill": {
      titleKey = "newBill"; labels = ["stepClients", "stepSettings", "stepReview"];
      const clients = C.state.contacts.filter((c) => c.role === "Client");
      if (flow.step === 1) {
        const sel = d.clientId || "";
        const lines = sel ? billableActivities(C.state, sel) : [];
        body = fField(C, "client", fSelect("clientId", [["", C.t("errChooseClient")], ...clients.map((c) => [c.id, `${c.name}${billableActivities(C.state, c.id).length ? "" : " — " + C.t("noBillableActivities")}`])], sel)) +
          `<label class="field"><input type="checkbox" data-f="onlyBillable" ${d.onlyBillable !== false ? "checked" : ""}> ${C.esc(C.t("onlyBillable"))}</label>` +
          (sel ? `<p class="muted">${lines.length} ${C.esc(C.t("billableLines"))} · ${fmtCAD(billTotalForLines(lines))}</p>` : "");
      } else if (flow.step === 2) {
        body = fField(C, "billFor", fSelect("billMode", [["matters", C.t("billForMatters")], ["clients", C.t("billForClients")]], d.billMode || "matters")) +
          `<div class="two-col">${fField(C, "dateFrom", fInput("billFrom", "date", d.billFrom || ""))}${fField(C, "dateTo", fInput("billTo", "date", d.billTo || ""))}</div>` +
          fField(C, "theme", fSelect("theme", [["Standard", "Standard"], ["Simple", "Simple"]], d.theme || "Standard"));
      } else {
        const lines = billableActivities(C.state, d.clientId || "");
        const total = billTotalForLines(lines);
        body = `<dl class="facts"><dt>${C.esc(C.t("client"))}</dt><dd>${C.esc((C.contactById(d.clientId) || {}).name || "")}</dd><dt>${C.esc(C.t("billableLines"))}</dt><dd>${lines.length}</dd><dt>${C.esc(C.t("total"))}</dt><dd><strong>${fmtCAD(total)}</strong></dd></dl>
        <ul class="clean-list">${lines.map((l) => `<li>${C.esc(l.label)}<span class="muted"> · ${fmtCAD(l.amount)} · ${C.esc((C.matterById(l.matterId) || {}).number || "")}</span></li>`).join("")}</ul>
        <p class="muted">${C.esc(C.t("draftsOnly"))}</p>`;
      }
      break;
    }
    case "document": {
      titleKey = "newDocument"; labels = ["stepDetails"];
      body = fField(C, "name", fInput("name")) + fField(C, "type", fSelect("type", [["Pleading", "Pleading"], ["Agreement", "Agreement"], ["Letter", "Letter"], ["Filing", "Filing"], ["Search", "Search"], ["Disclosure", "Disclosure"], ["Expert report", "Expert report"], ["Other", C.t("other")]], d.type || "Other")) +
        fField(C, "matter", fSelect("matterId", matterOpts(C), d.matterId || C.state.matters[0].id)) + fField(C, "date", fInput("date", "date", d.date || C.todayISO())) + fField(C, "notes", fText("note", d.note || "")) +
        `<p class="muted">${C.esc(C.t("documentsNote"))}</p>`;
      break;
    }
    case "note": {
      titleKey = "newNote"; labels = ["stepDetails"];
      body = fField(C, "matter", fSelect("matterId", matterOpts(C), d.matterId || C.state.matters[0].id)) + fField(C, "notes", fText("text", d.text || ""));
      break;
    }
    case "deadline": {
      titleKey = "addDeadline"; labels = ["stepTrigger", "stepRule", "stepReview"];
      const m = C.matterById(d.matterId || mod.dockMatter) || C.state.matters[0];
      const jur = d.jur || mod.dockJur;
      if (flow.step === 1) body = fField(C, "matter", fSelect("matterId", matterOpts(C), d.matterId || m.id)) + fField(C, "trigger", fInput("triggerEvent", "text", d.triggerEvent || m.trigger.event)) + fField(C, "triggerDate", fInput("triggerDate", "date", d.triggerDate || m.trigger.date));
      else if (flow.step === 2) body = fField(C, "jurisdiction", fSelect("jur", Object.keys(RULE_SETS).map((j) => [j, `${j} — ${RULE_SETS[j].jurisdiction}`]), jur)) + `<p class="muted"><span class="badge">${C.esc(DEMO_NOTICE)}</span> ${C.esc(RULE_SETS[jur].citation)}</p>` +
        (() => { const chart = buildChart(jur, { date: d.triggerDate || m.trigger.date, time: "12:00", event: d.triggerEvent || m.trigger.event }, new Set(), C.lang); return `<ul class="clean-list">${chart.map((c) => `<li>${C.esc(C.lang === "fr" ? c.nameFr : c.name)}<span class="muted"> · ${fmtDateShort(new Date(c.dateISO + "T12:00:00"), C.lang)} · ${C.esc(c.citation)}</span></li>`).join("")}</ul>`; })();
      else {
        const chart = buildChart(jur, { date: d.triggerDate || m.trigger.date, time: "12:00", event: d.triggerEvent || m.trigger.event }, new Set(), C.lang);
        body = `<dl class="facts"><dt>${C.esc(C.t("matter"))}</dt><dd>${C.esc(m.name)}</dd><dt>${C.esc(C.t("jurisdiction"))}</dt><dd>${C.esc(jur)}</dd><dt>${C.esc(C.t("deadlines"))}</dt><dd>${chart.length}</dd></dl><p class="muted"><span class="badge">${C.esc(DEMO_NOTICE)}</span></p>${docketcaLink(C)}`;
      }
      break;
    }
    case "clientUpdate": {
      titleKey = "newClientUpdate"; labels = ["stepEnglish", "stepFrench", "stepReview"];
      const m = C.matterById(d.matterId || mod.updMatter) || C.state.matters[0];
      const existing = d.updateId ? C.state.clientUpdates.find((u) => u.id === d.updateId) : C.state.clientUpdates.find((u) => u.matterId === m.id);
      if (flow.step === 1) body = fField(C, "matter", fSelect("matterId", matterOpts(C), d.matterId || m.id)) + fField(C, "englishText", fText("bodyEN", d.bodyEN ?? (existing ? existing.bodyEN : "")));
      else if (flow.step === 2) body = fField(C, "frenchText", fText("bodyFR", d.bodyFR ?? (existing ? existing.bodyFR : "")));
      else body = `<p><strong>EN:</strong> ${C.esc(d.bodyEN || "")}</p><p><strong>FR:</strong> ${C.esc(d.bodyFR || "")}</p><p class="muted">${C.esc(C.t("draftsOnly"))}</p>`;
      break;
    }
    case "trustReceipt": case "trustUse": {
      titleKey = flow.kind === "trustReceipt" ? "recordTrustReceipt" : "recordTrustUse"; labels = ["stepDetails"];
      const m = C.matterById(d.matterId || mod.accMatter) || C.state.matters[0];
      body = fField(C, "matter", fSelect("matterId", matterOpts(C), d.matterId || m.id)) + fField(C, "date", fInput("date", "date", d.date || C.todayISO())) + fField(C, "amount", fInput("amount", "number", d.amount ?? "")) + fField(C, "notes", fInput("note", "text", d.note || "")) + `<p class="muted">${C.esc(C.t("trustNeverRevenue"))}</p>`;
      break;
    }
    case "replenish": {
      titleKey = "draftReplenishment"; labels = ["stepDetails"];
      const m = C.matterById(d.matterId || mod.accMatter) || C.state.matters[0];
      const mf = matterFinance(C.state, m);
      body = fField(C, "matter", fSelect("matterId", matterOpts(C), d.matterId || m.id)) + `<p class="muted">${C.esc(C.t("balance"))}: ${fmtCAD(mf.trust.balance)} · ${C.esc(C.t("received"))} ${fmtCAD(mf.trust.received)} − ${C.esc(C.t("used"))} ${fmtCAD(mf.trust.used)}</p>` + fField(C, "amount", fInput("amount", "number", d.amount ?? "")) + fField(C, "notes", fInput("note", "text", d.note || "")) + `<p class="muted">${C.esc(C.t("replenishNeedsLawyer"))} · ${C.esc(C.t("draftsOnly"))}</p>`;
      break;
    }
    case "editEntry": {
      titleKey = "editTimeEntry"; labels = ["stepDetails"];
      const e = C.state.timeEntries.find((x) => x.id === d.entryId);
      if (!e) { body = emptyState(C, "noItems"); break; }
      body = `<p class="muted">${C.esc(e.item)} · ${fmtHours(e.hours)} · ${fmtCAD(entryDollars(e))}</p>` +
        fField(C, "item", fInput("item", "text", d.item ?? e.item)) + fField(C, "hours", fInput("hours", "number", d.hours ?? e.hours)) +
        fField(C, "status", fSelect("status", [["Billable", C.t("billable")], ["Unbilled", C.t("unbilled")], ["Non-billable", C.t("nonBillable")]], d.status ?? e.status));
      break;
    }
    case "deleteEntry": {
      titleKey = "deleteTimeEntry"; labels = ["stepReview"];
      const e = C.state.timeEntries.find((x) => x.id === d.entryId);
      body = e ? `<p>${C.esc(e.item)} · ${fmtHours(e.hours)} · ${fmtCAD(entryDollars(e))}</p><p class="muted">${C.esc(C.t("deleteConfirm"))}</p>` : emptyState(C, "noItems");
      break;
    }
    case "categories": {
      titleKey = "manageCategories"; labels = ["stepDetails"];
      // Round 6: a new category needs a rate — without one the wizard
      // would price its time at $0/h. The list shows each custom
      // category's rate, and marks the ones in use (those can't be
      // deleted — see the delete handler in wireFlow).
      const customs = customCategoryObjects(C.state);
      const usedCats = new Set([...C.state.timeEntries.map((e) => e.category), ...C.state.expenses.map((x) => x.category)]);
      body = `<p class="muted">${allCategories(C.state).map((c) => c.name).join(" · ")}</p>` + fField(C, "newCategory", fInput("newCategory")) +
        fField(C, "newCategoryRate", fInput("newCategoryRate", "number", "", 'min="1" step="1"')) +
        customs.map((c) => `<p>${C.esc(c.name)} — ${fmtCAD(c.rate)}${C.esc(C.t("perHour"))} <button data-del-category="${C.esc(c.name)}">${C.esc(C.t("delete"))}</button>${usedCats.has(c.name) ? ` <span class="muted">${C.esc(C.t("categoryInUse"))}</span>` : ""}</p>`).join("");
      break;
    }
    case "tags": {
      titleKey = "manageTags"; labels = ["stepDetails"];
      body = `<p class="muted">${(C.state.tags || ["urgent", "follow-up"]).join(" · ")}</p>` + fField(C, "newTag", fInput("newTag"));
      break;
    }
  }
  const maxStep = labels.length;
  const isLast = flow.step >= maxStep;
  // Round 4: the bill strip follows the flow's selected client (d.clientId),
  // and Review (step 3) shows no strip — the real client/lines/total summary
  // is directly below, so a sample above it would read as the bill's own
  // figures (same reason as the time wizard's round-3 Review).
  // Round 5: the matter strip follows the flow's entered client, practice
  // area, fee arrangement and rate the same way (d.client / d.customArea /
  // d.practiceArea / d.feeArrangement / d.hourlyRate); Review shows no strip.
  const art = stepArtHtml(C, flow.kind, flow.step,
    flow.kind === "bill" ? { clientId: d.clientId, noSample: flow.step === 3 }
    : flow.kind === "matter" ? { clientId: d.client, practiceArea: d.customArea || d.practiceArea, feeArrangement: d.feeArrangement, hourlyRate: d.hourlyRate, noSample: flow.step === 3 }
    : {});
  return `<div class="modal-overlay" id="flow-overlay"><div class="modal" role="dialog" aria-label="${C.esc(C.t(titleKey))}">
    <div class="modal-head"><h2>${C.esc(C.t(titleKey))}</h2><button id="flow-x" aria-label="${C.esc(C.t("close"))}">×</button></div>
    ${stepBar(C, labels, flow.step)}
    <div class="wizard-body">${art}${body}</div>${err}
    <div class="modal-foot">
      ${flow.step > 1 ? `<button id="flow-back" type="button">${C.esc(C.t("back"))}</button>` : ""}
      <button id="flow-cancel" type="button">${C.esc(C.t("cancel"))}</button>
      ${flow.kind === "needsLawyer" ? "" : isLast
        ? `<button id="flow-confirm" type="button" class="primary-btn">${C.esc(C.t("confirm"))}</button>`
        : `<button id="flow-next" type="button" class="primary-btn">${C.esc(C.t("next"))}</button>`}
    </div></div></div>`;
}

function collectFlow() {
  document.querySelectorAll("[data-f]").forEach((el) => {
    flow.data[el.dataset.f] = el.type === "checkbox" ? el.checked : el.value;
  });
  // Repeatable rows keep their values as typed, INCLUDING empty rows:
  // an added-but-unfilled row must survive the next re-render (the next
  // Add click). Empty values are filtered out at save time (confirmFlow).
  for (const key of ["emails", "phones", "addresses"]) {
    if (!document.querySelector(`[data-f-list="${key}"]`)) continue;
    flow.data[key] = [...document.querySelectorAll(`[data-f-list="${key}"]`)].map((el) => el.value.trim());
  }
}
function validateFlow(C) {
  const d = flow.data;
  switch (flow.kind) {
    case "task": if (flow.step === 1 && !String(d.title || "").trim()) return "errDescription"; break;
    case "matter":
      if (flow.step === 1 && !d.client) return "errChooseClient";
      if (flow.step === 1 && !String(d.name || "").trim()) return "errDescription";
      break;
    case "expense": if (!(num(d.amount) > 0)) return "errAmount"; if (!String(d.item || "").trim()) return "errDescription"; break;
    case "categories": {
      // Round 6: a name with no usable rate would price its time at $0/h,
      // and a duplicate name would make delete-by-name remove both rows.
      // Both fields empty is still a no-op save, as before.
      const name = String(d.newCategory || "").trim();
      if (name) {
        if (!(num(d.newCategoryRate) > 0)) return "errRate";
        if (allCategories(C.state).some((c) => c.name.toLowerCase() === name.toLowerCase())) return "errCategoryExists";
      }
      break;
    }
    case "contact": if (!String(d.firstName || d.lastName || d.company || "").trim()) return "errContactName"; break;
    case "payment": if (flow.step === 2 && !(num(d.amount) > 0)) return "errAmount"; if (flow.step === 1 && !d.invoiceId) return "errChooseInvoice"; break;
    case "bill": if (flow.step === 1 && !d.clientId) return "errChooseClient"; if (flow.step === 3 && billableActivities(C.state, d.clientId).length === 0) return "noBillableActivities"; break;
    case "event": if (!String(d.title || "").trim()) return "errDescription"; break;
    case "document": if (!String(d.name || "").trim()) return "errDescription"; break;
    case "note": if (!String(d.text || "").trim()) return "errDescription"; break;
    case "deadline": if (flow.step === 1 && !/^\d{4}-\d{2}-\d{2}$/.test(d.triggerDate || "")) return "errDate"; break;
    case "clientUpdate": if (flow.step === 1 && !String(d.bodyEN || "").trim()) return "errDescription"; if (flow.step === 2 && !String(d.bodyFR || "").trim()) return "errDescription"; break;
    case "trustReceipt": case "trustUse": case "replenish": if (!(num(d.amount) > 0)) return "errAmount"; break;
    case "editEntry": if (!(num(d.hours) > 0)) return "errDuration"; break;
  }
  return "";
}

export function confirmFlow(C) {
  const d = flow.data;
  const save = () => { C.save(); audit(C, "save:" + flow.kind, flow.kind); C.save(); };
  switch (flow.kind) {
    case "event": {
      C.state.events.push({ id: uid("ev"), matterId: d.matterId || null, title: d.title, date: d.date || C.todayISO(), startMin: d.allDay ? 0 : (d.start || "09:00").split(":").reduce((a, b) => a * 60 + Number(b), 0), endMin: d.allDay ? 1439 : (d.end || "10:00").split(":").reduce((a, b) => a * 60 + Number(b), 0), kind: d.kind || "Meeting", note: d.note || "", cal: d.cal || "Firm", location: d.location || "", attendees: d.attendees || "" });
      break;
    }
    case "task": {
      C.state.tasks.push({ id: uid("t"), matterId: d.matterId, title: d.title, description: d.description || "", assignee: d.assignee || C.state.currentUserId, assignedBy: C.state.currentUserId, dueDate: d.dueDate || C.todayISO(), priority: d.priority || "Medium", status: "Open", timeEstimate: d.timeEstimate || "", taskType: d.taskType || "Other", recordedTime: "" });
      break;
    }
    case "matter": {
      const n = C.state.matters.length + 1;
      const number = d.displayNumber || `M-2026-${String(140 + n * 7).padStart(4, "0")}`;
      const area = d.customArea || d.practiceArea || "Civil litigation";
      const areaKey = { "Civil litigation": "Litigation", "Commercial litigation": "Litigation", Corporate: "Corporate", Criminal: "Litigation", Employment: "Litigation", Family: "Family", Immigration: "Litigation", "Insurance defense": "Litigation", "Personal injury": "Litigation", "Real estate": "Real Estate", Tax: "Corporate", "Wills & estates": "Family" }[area] || "Litigation";
      C.state.matters.push({ id: uid("m"), number, name: d.name, client: d.client, practiceArea: areaKey, status: d.status || "Open", responsible: d.responsible || C.state.currentUserId, openDate: d.openDate || C.todayISO(), feeArrangement: d.feeArrangement || "Hourly", budget: num(d.budget), fixedFee: d.feeArrangement === "Fixed fee" ? num(d.budget) : 0, hourlyRate: num(d.hourlyRate) || null, court: d.court || "—", jur: "ON", trigger: { event: d.name, date: d.openDate || C.todayISO(), time: "09:00" }, notes: d.customField || "", location: d.location || "" });
      break;
    }
    case "expense": C.state.expenses.push({ id: uid("ex"), matterId: d.matterId, date: d.date || C.todayISO(), item: d.item, amount: num(d.amount), status: "Unbilled", category: d.category || "Admin" }); break;
    case "contact": {
      const name = d.kind === "Company" ? (d.company || d.lastName || "") : `${d.firstName || ""} ${d.lastName || ""}`.trim();
      const emails = (d.emails || (d.email ? [d.email] : [])).map((s) => String(s).trim()).filter(Boolean);
      const phones = (d.phones || (d.phone ? [d.phone] : [])).map((s) => String(s).trim()).filter(Boolean);
      const addresses = (d.addresses || []).map((s) => String(s).trim()).filter(Boolean);
      C.state.contacts.push({ id: uid("c"), kind: d.kind || "Person", name, emails, phones, addresses, email: emails[0] || "", phone: phones[0] || "", role: d.role || "Client", matterIds: [], title: d.title || "", company: d.company || "", tags: (d.tags || "").split(",").map((s) => s.trim()).filter(Boolean) });
      break;
    }
    case "payment": {
      const inv = C.state.invoices.find((i) => i.id === d.invoiceId);
      if (!inv) break;
      C.state.payments.push({ id: uid("pay"), invoiceId: inv.id, matterId: inv.matterId, date: d.date || C.todayISO(), amount: num(d.amount), method: d.method || "E-transfer" });
      const paidSoFar = C.state.payments.filter((p) => p.invoiceId === inv.id).reduce((a, p) => a + p.amount, 0);
      if (paidSoFar >= inv.total) inv.status = "Paid";
      break;
    }
    case "bill": {
      const lines = billableActivities(C.state, d.clientId);
      const total = billTotalForLines(lines);
      const num2 = 100 + C.state.invoices.length + 1;
      const invId = uid("inv");
      C.state.invoices.push({ id: invId, number: `INV-2026-${String(num2).padStart(3, "0")}`, matterId: lines[0]?.matterId || C.state.matters.find((m) => m.client === d.clientId)?.id, date: C.todayISO(), lines: lines.filter((l) => l.kind === "time").map((l) => l.id), total, status: "Draft", clientId: d.clientId, theme: d.theme || "Standard" });
      for (const l of lines) {
        if (l.kind === "time") { const e = C.state.timeEntries.find((x) => x.id === l.id); if (e) { e.status = "Billable"; e.billing = "Invoiced"; } }
        else { const x = C.state.expenses.find((y) => y.id === l.id); if (x) x.status = "Billed"; }
      }
      C.state.lastBillRun = { at: new Date().toISOString().slice(0, 16).replace("T", " "), clientName: (C.contactById(d.clientId) || {}).name || "", count: 1, total };
      break;
    }
    case "document": C.state.documents.push({ id: uid("doc"), matterId: d.matterId, name: d.name, type: d.type || "Other", date: d.date || C.todayISO(), note: d.note || "" }); break;
    case "note": {
      C.state.notes = C.state.notes || [];
      C.state.notes.push({ id: uid("note"), matterId: d.matterId, text: d.text, date: C.todayISO(), by: C.state.currentUserId });
      break;
    }
    case "deadline": {
      const m = C.matterById(d.matterId) || C.state.matters[0];
      const chart = buildChart(d.jur || mod.dockJur, { date: d.triggerDate || m.trigger.date, time: "12:00", event: d.triggerEvent || m.trigger.event }, new Set(), C.lang);
      for (const c of chart) C.state.deadlines.push({ id: uid("dl"), matterId: m.id, lineId: c.lineId, title: c.name, titleFr: c.nameFr, date: c.dateISO, source: "chart", rule: c.citation, status: "Open", critical: !!c.critical, verifiedBy: null, steps: c.steps });
      break;
    }
    case "clientUpdate": {
      if (d.updateId) { const u = C.state.clientUpdates.find((x) => x.id === d.updateId); if (u) { u.bodyEN = d.bodyEN; u.bodyFR = d.bodyFR; } }
      else C.state.clientUpdates.push({ id: uid("cu"), matterId: d.matterId, date: C.todayISO(), status: "Draft", bodyEN: d.bodyEN, bodyFR: d.bodyFR });
      break;
    }
    case "trustReceipt": C.state.trustTx.push({ id: uid("tt"), matterId: d.matterId, client: (C.matterById(d.matterId) || {}).client, date: d.date || C.todayISO(), type: "Received", amount: num(d.amount), note: d.note || "Retainer on account" }); break;
    case "trustUse": C.state.trustTx.push({ id: uid("tt"), matterId: d.matterId, client: (C.matterById(d.matterId) || {}).client, date: d.date || C.todayISO(), type: "Used", amount: num(d.amount), note: d.note || "Applied to fees" }); break;
    case "replenish": {
      C.state.replenishments = C.state.replenishments || [];
      C.state.replenishments.push({ id: uid("rep"), matterId: d.matterId, amount: num(d.amount), note: d.note || "", status: "Draft", date: C.todayISO() });
      break;
    }
    case "editEntry": {
      const e = C.state.timeEntries.find((x) => x.id === d.entryId);
      // Editing never invoices work: a Billable entry keeps the billing it
      // already had (Paid/Invoiced stay), a never-billed one stays
      // Unbilled. Only a status change away from Billable resets the bucket.
      if (e) { e.item = d.item; e.hours = num(d.hours); e.status = d.status; e.billing = d.status === "Billable" ? (e.billing === "Paid" || e.billing === "Invoiced" ? e.billing : "Unbilled") : d.status === "Unbilled" ? "Unbilled" : "—"; }
      break;
    }
    case "deleteEntry": C.state.timeEntries = C.state.timeEntries.filter((x) => x.id !== d.entryId); break;
    case "categories": {
      const name = String(d.newCategory || "").trim();
      if (name) {
        // Round 6: customs are {name, rate} now — the rate is what lets
        // the wizard price the new activity. Normalise legacy strings here
        // too, so the stored list has one shape after any write.
        C.state.customCategories = customCategoryObjects(C.state);
        C.state.customCategories.push({ name, rate: num(d.newCategoryRate) || 0 });
      }
      break;
    }
    case "tags": {
      if (String(d.newTag || "").trim()) { C.state.tags = C.state.tags || ["urgent", "follow-up"]; C.state.tags.push(d.newTag.trim()); }
      break;
    }
  }
  save();
  C.setFlash(C.t("saved"));
  closeFlow();
  C.render();
}

export function wireFlow(C) {
  const q = (s) => document.querySelector(s);
  const cancel = () => { closeFlow(); C.render(); };
  ["#flow-x", "#flow-cancel"].forEach((s) => { const el = q(s); if (el) el.addEventListener("click", cancel); });
  const next = q("#flow-next");
  if (next) next.addEventListener("click", () => { collectFlow(); const e = validateFlow(C); if (e) { flow.error = e; C.render(); return; } flow.error = ""; flow.step++; C.render(); });
  const back = q("#flow-back");
  if (back) back.addEventListener("click", () => { collectFlow(); flow.error = ""; flow.step--; C.render(); });
  const confirm = q("#flow-confirm");
  if (confirm) confirm.addEventListener("click", () => { collectFlow(); const e = validateFlow(C); if (e) { flow.error = e; C.render(); return; } confirmFlow(C); });
  // Live re-render for selects that change the body (bill client, deadline matter/jur).
  document.querySelectorAll("[data-f]").forEach((el) => {
    if (el.tagName === "SELECT") el.addEventListener("change", () => { collectFlow(); C.render(); });
  });
  document.querySelectorAll("[data-add-field]").forEach((b) => b.addEventListener("click", () => {
    collectFlow();
    const key = b.dataset.addField;
    const cur = flow.data[key] && flow.data[key].length ? [...flow.data[key]] : [""];
    if (cur.length >= 5) return;
    cur.push("");
    flow.data[key] = cur;
    C.render();
  }));
  document.querySelectorAll("[data-del-row]").forEach((b) => b.addEventListener("click", () => {
    collectFlow();
    const key = b.dataset.delRow;
    const cur = [...(flow.data[key] || [])];
    cur.splice(Number(b.dataset.row), 1);
    flow.data[key] = cur.length ? cur : [""];
    C.render();
  }));
  document.querySelectorAll("[data-del-category]").forEach((b) => b.addEventListener("click", () => {
    const name = b.dataset.delCategory;
    // Round 6: the delete button already existed and worked — what it
    // lacked was a guard. A category with time entries or expenses must
    // not be deletable (deleting it would orphan those records); the
    // block states the reason in plain words instead of silently doing
    // nothing. Only an unused category can be deleted.
    if (C.state.timeEntries.some((e) => e.category === name)) { C.setFlash(C.t("categoryInUseEntries")); C.render(); return; }
    if (C.state.expenses.some((x) => x.category === name)) { C.setFlash(C.t("categoryInUseExpenses")); C.render(); return; }
    C.state.customCategories = customCategoryObjects(C.state).filter((c) => c.name !== name);
    C.save(); C.render();
  }));
}

// ---- Inline (non-modal) actions, dispatched from app.js delegation ----
export function handleInline(C, el) {
  const ds = el.dataset;
  const rerender = () => { C.save(); C.render(); };
  if (ds.calView) { mod.calView = ds.calView; C.render(); return true; }
  if (ds.calPrev) { const c = mod.calCursor ? parseISO(mod.calCursor) : new Date(); const n = mod.calView === "day" ? addCalDays(c, 1) : mod.calView === "week" ? addCalDays(c, 7) : new Date(c.getFullYear(), c.getMonth() - 1, 1); mod.calCursor = iso(n); C.render(); return true; }
  if (ds.calNext) { const c = mod.calCursor ? parseISO(mod.calCursor) : new Date(); const n = mod.calView === "day" ? addCalDays(c, 1) : mod.calView === "week" ? addCalDays(c, 7) : new Date(c.getFullYear(), c.getMonth() + 1, 1); mod.calCursor = iso(n); C.render(); return true; }
  if (ds.calToday) { mod.calCursor = C.todayISO(); C.render(); return true; }
  if (ds.calFilter) { mod.calFilter = ds.calFilter; C.render(); return true; }
  if (ds.inboxTab) { mod.inboxTab = ds.inboxTab; C.render(); return true; }
  if (ds.docSide) { mod.docSide = ds.docSide; C.render(); return true; }
  if (ds.docStar) { const d = C.state.documents.find((x) => x.id === ds.docStar); if (d) d.starred = !d.starred; rerender(); return true; }
  if (ds.docTrash) { const d = C.state.documents.find((x) => x.id === ds.docTrash); if (d) d.trashed = !d.trashed; rerender(); return true; }
  if (ds.taskTab) { mod.taskTab = ds.taskTab; C.render(); return true; }
  if (ds.taskScope) { mod.taskScope = ds.taskScope; C.render(); return true; }
  if (ds.taskDone) { const t = C.state.tasks.find((x) => x.id === ds.taskDone); if (t) { t.status = "Done"; audit(C, "task:done", t.title); } rerender(); return true; }
  if (ds.taskReopen) { const t = C.state.tasks.find((x) => x.id === ds.taskReopen); if (t) t.status = "Open"; rerender(); return true; }
  if (ds.timeFilter) { mod.timeFilter = ds.timeFilter; C.render(); return true; }
  if (ds.invTab) { mod.invTab = ds.invTab; C.render(); return true; }
  if (ds.accTab) { mod.accTab = ds.accTab; C.render(); return true; }
  if (ds.reportType) { setReportType(ds.reportType); C.render(); return true; }
  if (ds.reconcile) { C.state.reconciled = C.state.reconciled || {}; C.state.reconciled[ds.reconcile] = !C.state.reconciled[ds.reconcile]; rerender(); return true; }
  if (ds.payInvoice) { openFlow("payment", { invoiceId: ds.payInvoice }); C.render(); return true; }
  if (ds.writeoffInvoice) {
    if (!gate(C, "writeOff")) return true;
    const inv = C.state.invoices.find((i) => i.id === ds.writeoffInvoice);
    if (inv) { inv.status = "Written off"; C.state.creditNotes = C.state.creditNotes || []; C.state.creditNotes.push({ id: uid("cn"), invoiceNumber: inv.number, amount: inv.total, date: C.todayISO() }); audit(C, "invoice:writeoff", `${inv.number} ${fmtCAD(inv.total)}`); }
    rerender(); return true;
  }
  if (ds.approveReplenish) {
    if (!gate(C, "approveReplenishment")) return true;
    const r = (C.state.replenishments || []).find((x) => x.id === ds.approveReplenish);
    if (r) { r.status = "Approved"; C.state.trustTx.push({ id: uid("tt"), matterId: r.matterId, client: (C.matterById(r.matterId) || {}).client, date: C.todayISO(), type: "Replenished", amount: r.amount, note: r.note || "Replenishment approved" }); audit(C, "trust:approveReplenishment", `${fmtCAD(r.amount)} for ${(C.matterById(r.matterId) || {}).name || ""}`); }
    rerender(); return true;
  }
  if (ds.entryApprove) {
    if (!gate(C, "approveSuggestion")) return true;
    const e = C.state.timeEntries.find((x) => x.id === ds.entryApprove);
    // Approving a suggestion as billable does not invoice it — it lands
    // Unbilled until a bill is generated for it (same rule as a fresh log).
    if (e) { e.status = "Billable"; e.billing = "Unbilled"; audit(C, "time:approveBillable", e.item); }
    rerender(); return true;
  }
  if (ds.entryEdit) {
    const e = C.state.timeEntries.find((x) => x.id === ds.entryEdit);
    if (e && !canEditEntry(C.me().role, e.owner, C.state.currentUserId)) {
      audit(C, "blocked:editEntry", `${C.me().name} tried to edit ${e.item} owned by ${C.userById(e.owner).name}`);
      C.save(); openFlow("needsLawyer", { action: "editEntry" }); C.render(); return true;
    }
    openFlow("editEntry", { entryId: ds.entryEdit }); C.render(); return true;
  }
  if (ds.entryDelete) {
    const e = C.state.timeEntries.find((x) => x.id === ds.entryDelete);
    if (e && !canEditEntry(C.me().role, e.owner, C.state.currentUserId)) {
      audit(C, "blocked:deleteEntry", `${C.me().name} tried to delete ${e.item} owned by ${C.userById(e.owner).name}`);
      C.save(); openFlow("needsLawyer", { action: "deleteEntry" }); C.render(); return true;
    }
    openFlow("deleteEntry", { entryId: ds.entryDelete }); C.render(); return true;
  }
  if (ds.expenseDelete) { C.state.expenses = C.state.expenses.filter((x) => x.id !== ds.expenseDelete); rerender(); return true; }
  if (ds.deadlineVerify) {
    const dl = C.state.deadlines.find((x) => x.id === ds.deadlineVerify);
    if (dl) {
      if (dl.critical && !gate(C, "verifyCritical")) return true;
      dl.verifiedBy = C.state.currentUserId; audit(C, "deadline:verify", dl.title);
    }
    rerender(); return true;
  }
  if (ds.dockWhy) { mod.dockWhy = ds.dockWhy; C.render(); setTimeout(() => { const p = document.getElementById("why-panel"); if (p) p.scrollIntoView({ behavior: "smooth" }); }, 50); return true; }
  if (ds.dockWhyChart) {
    const chart = buildChart(mod.dockJur, { date: mod.dockTriggerDate || (C.matterById(mod.dockMatter) || {}).trigger?.date || C.todayISO(), time: "12:00", event: "" }, new Set(), C.lang);
    const item = chart.find((c) => c.lineId === ds.dockWhyChart);
    if (item) { const fake = { id: "chart-" + item.lineId, title: item.name, titleFr: item.nameFr, rule: item.citation, steps: item.steps, verifiedBy: null }; mod.dockWhy = fake.id; C.state._whyChart = fake; C.render(); }
    return true;
  }
  if (ds.dockCascade) { mod.dockCascade = true; C.render(); return true; }
  if (ds.dockCancelCascade) { mod.dockCascade = false; C.render(); return true; }
  if (ds.dockAcceptCascade) {
    if (!gate(C, "acceptRuleChange")) return true;
    const m = C.matterById(mod.dockMatter);
    const newDate = mod.dockTriggerDate || (m ? m.trigger.date : C.todayISO());
    if (m && newDate !== m.trigger.date) {
      const dls = C.state.deadlines.map((x) => ({ ...x, dateISO: x.dateISO || x.date }));
      const { rows } = cascadeRows(dls, m.id, m.trigger, { date: newDate, time: m.trigger.time, event: m.trigger.event }, mod.dockJur, C.lang);
      // Apply: move the trigger, drop the old chart deadlines, rebuild
      // from the engine — every date still comes from the rule math.
      m.trigger.date = newDate;
      C.state.deadlines = C.state.deadlines.filter((x) => !(x.matterId === m.id && (x.source === "chart" || x.source === "trigger")));
      const chart = buildChart(mod.dockJur, m.trigger, new Set(), C.lang);
      for (const c of chart) C.state.deadlines.push({ id: uid("dl"), matterId: m.id, lineId: c.lineId, title: c.name, titleFr: c.nameFr, date: c.dateISO, source: "chart", rule: c.citation, status: "Open", critical: !!c.critical, verifiedBy: null, steps: c.steps });
      audit(C, "docketing:acceptRuleChange", `Trigger moved to ${newDate}; ${rows.length} deadline(s) recalculated for ${m.name}`);
    }
    mod.dockCascade = false; mod.dockTriggerDate = ""; mod.dockWhy = null;
    rerender(); return true;
  }
  if (ds.updateEdit) { const u = C.state.clientUpdates.find((x) => x.id === ds.updateEdit); if (u) { openFlow("clientUpdate", { updateId: u.id, matterId: u.matterId, bodyEN: u.bodyEN, bodyFR: u.bodyFR }); C.render(); } return true; }
  if (ds.matterClose) { const m = C.matterById(ds.matterClose); if (m) { m.status = m.status === "Closed" ? "Open" : "Closed"; audit(C, "matter:" + m.status.toLowerCase(), m.name); } rerender(); return true; }
  return false;
}
