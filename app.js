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
import { fmtCAD, fmtHours, entryDollars } from "./finance.js";
import { fmtDateShort, iso, plainDue } from "./rules.js";
import { STRINGS, tr } from "./i18n.js";

const state = loadState();
let lang = "en";
let todayTab = "priorities"; // Today tabs: priorities | tasks | notifications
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

// Nav in Clio's order (spec § "Clio map alignment"). Only built views are
// rendered — Agent 2 flips `built` to true as it ships Calendar, Inbox,
// Documents, and the Manage submenu (All tasks, Time & expenses, Invoices,
// Accounts, Reports). Grow / Work / Online payments are deliberately
// excluded (locked paid upsells in Clio) and must never appear here.
const NAV_ITEMS = [
  { id: "today", key: "navToday", href: "#/today", built: true },
  { id: "calendar", key: "navCalendar", href: "#/calendar", built: false },
  { id: "inbox", key: "navInbox", href: "#/inbox", built: false },
  { id: "matters", key: "navMatters", href: "#/matters", built: true },
  { id: "contacts", key: "navContacts", href: "#/contacts", built: true },
  { id: "documents", key: "navDocuments", href: "#/documents", built: false },
  { id: "manage", key: "navManage", href: "#/manage", built: true },
];
function renderNav(active) {
  return `<nav class="module-nav">${NAV_ITEMS.filter((i) => i.built).map((i) =>
    `<a href="${i.href}" data-nav="${i.id}" class="${active === i.id ? "active" : ""}">${esc(t(i.key))}</a>`).join("")}</nav>`;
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
    <h1>${esc(t(greetingKey()))}, ${esc(me.name)}</h1>
    <div class="today-tabs" role="tablist">
      ${tabBtn("priorities", "priorities")}${tabBtn("tasks", "yourTasks")}${tabBtn("notifications", "notifications")}
    </div>
    <div class="card" id="today-tab-panel">${tabBody}</div>
    <div class="stats-grid">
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
  const rows = state.matters.map((m) => {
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
    <h1>${esc(t("matters"))}</h1>
    <div class="card table-wrap"><table class="data-table"><thead><tr>
      <th>${esc(t("matterNumber"))}</th><th>${esc(t("matter"))}</th><th>${esc(t("client"))}</th>
      <th>${esc(t("practiceArea"))}</th><th>${esc(t("status"))}</th><th>${esc(t("budget"))}</th>
      <th>${esc(t("billed"))}</th><th>${esc(t("remaining"))}</th>
    </tr></thead><tbody>${rows}</tbody></table></div>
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
      <tbody>${mf.entries.map((e) => `<tr><td>${fmtDateShort(new Date(e.date + "T12:00:00"), lang)}</td><td>${esc(e.item)}</td><td>${esc(e.category)}</td><td>${fmtHours(e.hours)}</td><td>${esc(e.status)}</td><td>${fmtCAD(entryDollars(e))}</td></tr>`).join("")}</tbody></table></div>
      <p class="muted">${esc(t("total"))}: ${fmtCAD(mf.billed + mf.unbilled)} · ${fmtHours(mf.hours)} ${t("recordedHours").toLowerCase()}</p>
    </div>
    <div class="card"><h2>${esc(t("trustLedger"))}</h2>
      <div class="table-wrap"><table class="data-table"><thead><tr><th>${esc(t("date"))}</th><th>${esc(t("item"))}</th><th>${esc(t("status"))}</th><th>${esc(t("amount"))}</th></tr></thead>
      <tbody>${state.trustTx.filter((x) => x.matterId === m.id).map((x) => `<tr><td>${fmtDateShort(new Date(x.date + "T12:00:00"), lang)}</td><td>${esc(x.note)}</td><td>${esc(t(x.type === "Received" ? "received" : x.type === "Used" ? "used" : "replenished"))}</td><td>${fmtCAD(x.amount)}</td></tr>`).join("")}</tbody></table></div>
      <p class="muted">${esc(t("balance"))}: ${fmtCAD(mf.trust.balance)} (${esc(t("received"))} ${fmtCAD(mf.trust.received)} − ${esc(t("used"))} ${fmtCAD(mf.trust.used)})</p>
    </div>
    <div class="two-col">
      <div class="card"><h2>${esc(t("deadlines"))}</h2>
        <ul class="clean-list">${dl.map((x) => `<li>${esc(lang === "fr" && x.titleFr ? x.titleFr : x.title)}<span class="muted"> · ${plainDue(new Date(x.date + "T12:00:00"), new Date(), lang)}</span></li>`).join("") || `<li class="muted">${esc(t("noItems"))}</li>`}</ul>
      </div>
      <div class="card"><h2>${esc(t("tasks"))}</h2>
        <ul class="clean-list">${tk.map((x) => `<li>${esc(x.title)}<span class="muted"> · ${esc(t(statusKey(x.status)))} · ${esc(t("due"))} ${fmtDateShort(new Date(x.dueDate + "T12:00:00"), lang)}</span></li>`).join("") || `<li class="muted">${esc(t("noItems"))}</li>`}</ul>
      </div>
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
  const cards = state.contacts.map((c) => {
    const linked = c.matterIds.map((id) => matterById(id)).filter(Boolean);
    return `<div class="card contact-card">
      <h2>${esc(c.name)}</h2>
      <p class="muted">${esc(t(c.kind === "Company" ? "company" : "person"))} · ${esc(t(c.role === "Client" ? "client" : c.role === "Opposing counsel" ? "opposingCounsel" : "other"))}</p>
      <dl class="facts">
        <dt>${esc(t("email"))}</dt><dd>${esc(c.email)}</dd>
        <dt>${esc(t("phone"))}</dt><dd>${esc(c.phone)}</dd>
        <dt>${esc(t("linkedMatters"))}</dt><dd>${linked.map((m) => `<a href="#/matter/${m.id}">${esc(m.number)}</a>`).join(", ") || esc(t("noItems"))}</dd>
      </dl>
    </div>`;
  }).join("");
  return `<section class="view" id="view-contacts"><h1>${esc(t("contacts"))}</h1><div class="cards-grid">${cards}</div></section>`;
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
  if (parts[0] === "matters") return { view: "matters" };
  if (parts[0] === "matter" && parts[1]) return { view: "matter", id: parts[1] };
  if (parts[0] === "contacts") return { view: "contacts" };
  if (parts[0] === "manage") return { view: "manage" };
  if (parts[0] === "search") return { view: "search", q: decodeURIComponent(parts[1] || "") };
  return { view: "today" };
}

function render() {
  const r = route();
  const active = r.view === "matter" ? "matters" : r.view === "search" ? "today" : r.view;
  let body = "";
  if (r.view === "today") body = renderToday();
  else if (r.view === "matters") body = renderMatters();
  else if (r.view === "matter") body = renderMatterDetail(r.id);
  else if (r.view === "contacts") body = renderContacts();
  else if (r.view === "manage") body = renderManage();
  else if (r.view === "search") body = renderSearch(r.q);
  $("#app").innerHTML = renderHeader() + renderNav(active) + `<main>${body}</main>`;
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
}

window.addEventListener("hashchange", render);
render();
