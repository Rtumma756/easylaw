# EASYLAW-SPEC — Legal Practice Management System (LPMS), Phase 1 prototype

Product: **EasyLaw**. Repo: `Rtumma756/easylaw`. Local clone: `~/workspace/easylaw`.
Live: https://easylaw.vercel.app (fall back to the `easylaw-rtumma756.vercel.app` alias
if the bare name is taken). Vercel project `easylaw`, **NOT Git-linked** — deploy via
`scripts/deploy-vercel.mjs` (same pattern as DocketCA).

## Why this exists, and the Clio caveat

The user signed up for a Clio trial on Dec 5, 2026 (email 7:13 p.m. EST, "Welcome to
Clio! Activate Your Account"). The trial activation link redirects straight to Clio
sign-in, so Clio's in-app flows could NOT be inspected. The user chose: **build now
from Clio's standard flows**. Clio's standard LPMS flow set is: Dashboard, Matters,
Contacts, Calendar, Tasks, Time entries, Billing, Trust accounting, Documents, Client
portal/updates, Reports — those are the Phase 1 modules below. **If the user later
signs into Clio and finds a flow missing, it gets added** — record that as an open
item in QUALITY-BAR.md, not as a defect.

## Clio map alignment — from inside the signed-in trial (Dec 5, 7:21–7:25 p.m. EST)

Account tumma.rakesh@gmail.com, firm "Law Office of Rakesh Tumma", trial 6 days
left as of Dec 5. Nothing was created, saved, sent, invited or paid; every create
form was cancelled. EasyLaw adopts Clio's navigation names, module names, field
orders and the bill-generation flow wherever it has the same module. Differences
are deliberate and noted below.

- **Nav (Clio order):** Today, Calendar, Inbox, Matters, Contacts, Documents,
  Manage (expands: All tasks, Time & expenses, Invoices, Online payments,
  Accounts, Reports, App integrations). EasyLaw adopts these names and this
  order. "Today" replaces "Dashboard" as the module name: greeting
  ("Good evening, Rakesh" shape, with the current user's name), tabs
  Priorities / Your tasks / Notifications, "Today's agenda" panel.
- **Top bar:** Search, Start timer, today's time entries, today's agenda, tasks,
  Create (+) menu, Notifications, user menu. Create (+) order (adopted): New time
  entry, New event, New task, New matter, New expense, New contact, Record
  payment, New invoice, New document, New note, New bill. Start timer starts a
  running timer that becomes a time entry on stop.
- **New matter field order (Clio, adopted):** Client (REQUIRED — Save disabled
  until selected), Description, Group matters together, Status (Open/Pending/
  Closed + Open/Pending/Close dates), Display number (Automatic, optional),
  Practice area (Civil litigation, Commercial litigation, Corporate, Criminal,
  Employment, Family, Immigration, Insurance defense, Personal injury, Real
  estate, Tax, Wills & estates + Create custom), Responsible attorney, Related
  contacts, Location, Court (Select a court, Add court), Custom fields.
  "Group matters together" links matters; "Custom fields" is one free-text custom
  field per matter in Phase 1 (honest scope). Practice areas: adopt Clio's list
  (the spec's four areas expand to it).
- **New time entry field order (Clio, adopted):** Date, Duration, Matter,
  Description, Activity category, Rate (disabled until a matter is selected),
  Billable/Non-billable radio, Add timer toggle. A matter must exist first
  before a rate/entry can complete. (Matches the spec's matter-wise docketing;
  Rate comes from the activity rate table once a matter is picked.)
- **New task field order (Clio, adopted):** Name, Description, Due date, Matter,
  Task type, Priority (Low/Medium/High), Time estimate, Assignee. Task type is a
  small fixed list (Call, Email, Filing, Meeting, Review, Other).
- **New event field order (Clio, adopted):** Title, All day, Start/End, Event
  type, Matter, Calendar, Location, Attendees, Description. Calendars: My, Firm,
  Tasks, Statute of Limitations. Views: Month/Week/Day/List.
- **Invoices = GENERATION flow, not a blank form (Clio, adopted):** "Generate
  bills from your firm's billable activities" — select clients to include, Bill
  for Matters/Clients toggle, Bill settings (date range, theme), "Show only
  clients with billable activities". No invoice can be generated until a
  matter/client has billable time or expenses — enforce with a plain-words empty
  state. Keep it 3-step shaped: 1 select clients → 2 settings → 3 review +
  generate drafts. Invoice tabs (adopted): Invoices / Trust requests /
  Outstanding Balances / Job Status. (Trust requests = replenishment requests;
  Job Status = the last generation run; generation is instant in EasyLaw.)
- **Accounts tabs (Clio, adopted):** Accounts / Transactions / Reconciliation /
  Trust ledger. Accounts = demo bank accounts (Operating + Trust); Transactions
  = money movements; Reconciliation = transactions with a "reconciled" flag the
  user can toggle (honest Phase 1 scope); Trust ledger = trust transactions per
  matter. Accounts explainer (Clio's words, adopted as copy): accounts mirror
  real-life bank accounts and act as a record of firm funds — used for
  collecting invoice payments and retaining trust funds.
- **Reports (Clio's 12, adopted as the list):** Accounts receivable, Billing
  history, Client, Credit notes, Matter productivity by user, Payment, Payments
  collected, Productivity, Revenue, Tax, Time entries, Trust. Categories:
  Accounts receivable, Billing, Client, Payment, Productivity, Trust. Each is a
  computed view from the shared ledger. Credit notes: honest empty state in
  Phase 1 ("No credit notes yet — write-offs create credit notes"); do not fake
  one.
- **Documents sidebar (Clio, adopted):** Recents, Starred, Private, Firm,
  Contacts, Matters, Trash, Settings; New + Upload buttons. Upload is
  metadata-only (honest label — no file bytes).
- **Contacts tabs (Clio, adopted):** Contacts / Conflict checks. Conflict checks
  = search a name across matters/contacts and report matches (honest scope).
  New person fields in Clio's order (First name, Last name, Title, Company,
  Type, Email, Phone, Add email, Add phone, Add address, Tags, Add custom
  field); New company; Manage tags.
- **Matters tabs (Clio, adopted):** Matters / Clients / Leads / Pending; Status
  Open/Closed/Pending. Leads tab shows matters with status Pending (honest
  Phase 1 mapping — no separate leads pipeline). Columns (adopted): Matter,
  Client, Responsible attorney, Practice area, Open date, Status, Pending date,
  Billable, Unpaid balance, Matter description, Contact email, Contact phone,
  Client reference number, Custom fields.
- **Inbox (new module, Clio's tabs adopted):** Client portals, Emails, Text
  messages, Meetings, Internal messages, Logs. Browser-only reality: Internal
  messages + Logs are real (from the audit trail / activity); Client portals
  shows Clio's own empty state ("No client portals yet"); Emails / Text
  messages show honest empty states explaining browser-only (no mail/SMS
  connection in this demo).
- **Settings sections (Clio's structure, slimmed):** System — Firm, Custom
  fields, Firm calendar, Activities, Contacts, Billing, Documents, Matters,
  Tasks, Calendar, Communications, Practice management, Users and groups.
  Personal — Personal information, Notification settings, Calendar, Practice
  management, Account security. (No Billing/Plan/Add-ons/Integrations sections
  — paid/online concepts, excluded below.)

**Deliberately NOT adopted (with reason):**
- Grow + Work — locked paid upsells in Clio ("Contact your administrator…",
  "Contact sales"). Excluded entirely; no upsell UI in EasyLaw, ever (free rule).
- Online payments — locked/subscribers only in Clio (credit cards 2.95%).
  EasyLaw records payments manually; no online payment processing (free rule).
  The Manage submenu still lists "Online payments" as a Clio name ONLY if it
  can be shown honestly as unavailable — default: do NOT list it; record the
  omission here instead.
- Trial/subscribe banner ("6 days left in trial. Subscribe.") — EasyLaw is
  free; no trial, no subscribe UI.
- "Set up firm name / Invite user" wizard — no wizard; firm name lives in the
  seed/settings; inviting users is meaningless browser-only.
- Clio's empty-everything trial state — EasyLaw ships the demo seed so flows
  are testable (deliberate difference, marked DEMO).
- App integrations, Referral rewards, Tour — not applicable browser-only.

## Time entry — the core flow (user direction, Dec 5, 2026)

Docket time entry is the core of EasyLaw, not a side module. It is first-class
and prominent:
- THREE entry points, all opening the same wizard: (1) the + Create menu
  ("New time entry", first item); (2) the Today dashboard (a "Log time"
  action); (3) the Time & expenses module. Reachable in one tap from the
  main screen.
- The flow: Clio's field set (Date, Duration, Matter, Description, Activity
  category, Rate, Billable/Non-billable, Add timer) in the matter-wise wizard
  shape (Matter → Activity → Time → Review) with the amount shown live
  (hours × rate) and the review showing duration, rate, amount and billing
  before confirming. A matter must exist before a rate/entry can complete
  (same as Clio). Entries land as first-class records in the shared ledger
  in the right billing bucket (Billable → Invoiced, Non-billable tracked
  separately); the Time ledger gets a matter filter; fixed-fee / contingency
  matters record new time as Non-billable by arrangement ($0), never silently
  billed.
- Rates: activity rates govern by default (same rates as DocketCA: Research
  $300, Court prep $400, Client comm $250, Drafting $400, Admin $200), with
  per-entry rate options (Activity rate / Matter rate / Custom rate) — same
  shape as DocketCA, so the two apps agree. Default is Activity rate. Matter
  rate uses the matter's hourlyRate (M-0147 $350/h, M-0155 $300/h; n/a for
  Fixed fee / Contingency). Custom rate is a user-entered $/h (> 0). The
  chosen rate and its source are stored on the entry; the amount is
  hours × chosen rate, shown live.
- Permissions: same model as DocketCA — the clerk CAN log time; edit/delete
  is owner-or-lawyer with the "Needs a lawyer" block + audit entry.
- Today's logged time (hours + amount) is visible on the Today dashboard.
- Testing: regression + DOM smoke for the three entry points, the full wizard
  (including the rate options and the fixed-fee $0 path), the matter filter,
  and the clerk edit/delete block; suites green local + live; QUALITY-BAR
  updated (time entry as the core flow).

## Standing rules (no exceptions)

- **ALWAYS FREE** — $0, no keys, no server, browser localStorage only. No Supabase,
  no Stripe, no paid APIs. Demo banner on every screen.
- **3-step UI** for the core flows (new matter, log time, draft invoice, add deadline,
  add task, record payment): each step with its own background image + interactive
  animation, plus a sample showing how it works.
- **Mobile-fit at 390px**, swipe navigation, less clutter, short crisp screens, few
  words, visuals over paragraphs.
- **Dashboard quality benchmark** (the ChatGPT "Matter financial intelligence"
  dashboard): clean hierarchy, legible labels at 390px, computed figures, nothing
  truncated or clipped, smooth transitions, **axes with units on every chart**.
- **Full EN/FR UI** — every user-facing string translated; no hardcoded English
  outside the i18n map.
- **QUALITY-BAR.md + regression suite** covering every item; no update ships unless
  green. Suites: regression (node, no deps) + DOM smoke (headless Chromium) +
  390px sweep + live probe against the production deployment.
- **No placeholders, no hardcoded showcase figures.** Every number is computed from
  the one shared ledger (below). If a module cannot be built to this bar in Phase 1,
  say so plainly per module instead of faking it.
- **Demo data only** — synthetic firm, synthetic clients, marked DEMO on every
  screen. Docketing rule sets and every computed date are marked
  **DEMO — not lawyer-verified**. This app gives direction and organisation only,
  never legal advice.

## Reference: reuse DocketCA's proven patterns (copy, do NOT import, do NOT touch that repo)

DocketCA lives at `~/workspace/docketca` (live commit ae3a095). Copy and adapt:
- `rules.js` — deadline engine. API: `computeDeadline(triggerDate, days, jur,
  serviceTime, lang)`, `computeDaysBefore`, `computeLimitation`, `buildChart(jurId,
  trigger, excludedLineIds, lang)`, `buildLimitation`, `cascadeRows`,
  `previewDragMove`, `isHoliday`, `nextNonHoliday`, `RULE_SETS` (ON/BC/AB/FC demo
  sets), `HOLIDAYS`, `HOLIDAY_NAMES_FR`, `DEMO_NOTICE`, `iso/parseISO/addCalDays/
  fmtDate/fmtDateShort/plainDue`. Ontario Rule 3.01 is the worked example (exclude
  first day, include last; ≤7-day periods skip holidays; holiday roll-forward;
  after-4 p.m. deemed service).
- `finance.js` — ONE ledger. API: `RATES` (Research 300, Court prep 400,
  Client comm 250, Drafting 400, Admin 200), `CATEGORIES`, `entryDollars`,
  `entryBilling` (Paid | Invoiced | Unbilled), `summarizeFinance`,
  `summarizeFinanceFull` (collected/invoiced/profit/margin), `avgWeeklyFees`,
  `forecastRunway`, `retainerSummary`, `summarizeBI`, `buildTimeEntry` (matter →
  category → date/start/end/duration validation; fixed-fee/contingency matters
  never bill time — recorded Non-billable by arrangement), `findOverlap` (warn,
  never block), `ledgerEntries`, `isPossibleDuplicate`, `fmtCAD`, `fmtHours`.
  **Keep the DocketCA lesson: activity rates price the work, not a single
  matter-wide rate** (Chen's $300/h was the Research rate, not a matter rate).
- `permissions.js` — `LAWYER_ONLY_ACTIONS` = approveReplenishment, verifyCritical,
  acceptRuleChange, approveSuggestion; `canDo(role, action)`; `canEditEntry(role,
  entryOwnerId, currentUserId)` (lawyer edits any entry; others only their own);
  `roleLabelKey`.
- `scripts/deploy-vercel.mjs` — Vercel `create_deployment` API, team
  `team_RioNrdga3Q1JDQxnbYBPW1HM`, INLINE_LIMIT 8KB, UPLOAD_LIMIT 90KB (split any
  file over the cap), state file `scripts/.vercel-project.json`, projectSettings
  `{framework: null}` on first run.
- `tests/` — `regression.mjs` (node, no deps), `dom-smoke.mjs` (Playwright from
  `~/workspace/ad-maker/node_modules/playwright`), `viewport-390.mjs`,
  `live-probe.mjs`.
- `QUALITY-BAR.md` structure: standing rules, design priorities, proven-good list
  (regression gate), UAT checklist.

**DocketCA stays the docketing specialist; EasyLaw is the LPMS that contains
docketing as one module.** Do not rebuild DocketCA's full rule-engine views inside
EasyLaw — EasyLaw's docketing module is deadlines + rule math + links out (see
§15).

## Stack

Vanilla static, zero dependencies at runtime: `index.html` + `styles.css` +
`app.js` (split into `app.js` + `fin.js` if either approaches the 90KB upload
cap) + `rules.js` + `finance.js` + `seed.js` + `i18n.js` + `permissions.js` +
`store.js` (localStorage read/write, one storage key, versioned seed).
Storage key: `easylaw-v1`. No build step, no server, no keys.

## Data model (all in localStorage, one store)

- `users`: {id, name, role (Lawyer | Associate | Paralegal | Law Clerk | Admin),
  initials, costRate}. Current profile switchable (see §13).
- `contacts`: {id, kind (Person | Company), name, email, phone, role (Client |
  Opposing counsel | Expert | Other), matterIds[]}.
- `matters`: {id, name, number, client (contact id), practiceArea (Litigation |
  Real Estate | Family | Corporate), status (Open | Closed), responsible (user id),
  openDate, feeArrangement (Hourly | Fixed fee | Contingency), budget, fixedFee,
  court/jurisdiction, trigger {event, date, time}, notes}.
- `deadlines`: {id, matterId, lineId, title, date, source (chart | manual | court),
  rule (rule id + days), status (Open | Done | Snoozed), critical (bool),
  verifiedBy, steps[] (the Why: rule sentence + math)}.
- `events`: {id, matterId, title, date, startMin, endMin, kind (Court date |
  Meeting | Filing | Other), note}.
- `tasks`: {id, matterId, title, assignee (user id), dueDate, priority
  (Low | Medium | High), status (Open | Done)}.
- `timeEntries`: {id, matterId, date, item, category, hours, startMin, endMin,
  status (Billable | Unbilled | Non-billable), billing (Paid | Invoiced |
  Unbilled | —), owner, byArrangement?}.
- `expenses`: {id, matterId, date, item, amount, status (Unbilled | Billed)} —
  disbursements, tracked separately from time.
- `invoices`: {id, number, matterId, date, lines[] (entry ids + expense ids),
  total, status (Draft | Sent | Paid | Written off)}.
- `payments`: {id, invoiceId, matterId, date, amount, method}.
- `trustTx`: {id, matterId, client, date, type (Received | Used | Replenished),
  amount, note}. Trust balance per matter = received − used.
- `documents`: {id, matterId, name, type, date, note} — **metadata + notes only,
  no real file bytes; label that honestly in the UI** ("Document records only —
  files are not stored in this demo").
- `clientUpdates`: {id, matterId, date, bodyEN, bodyFR, status (Draft | Sent)} —
  drafts only, nothing ever sends.
- `audit`: {at, user, action, detail} — every blocked attempt, approval, payment,
  trust move and verification is logged here.
- `suggestions`: AI time-capture suggestions are OUT of scope for Phase 1
  (detection is a later release). Do not fake them.

## The one shared ledger (reconciliation rules — prove all of these in the suite)

All money figures derive from `timeEntries` + `expenses` + `invoices` +
`payments` + `trustTx` via `finance.js`. No figure is typed into a view.
- Billed + Unbilled = total work value (time only; expenses are disbursements).
- Budget − Billed = budget remaining; pct used = Billed / Budget (budget 0 →
  pct 0, "no fee budget" for Contingency).
- Hours recorded = billed hours + unbilled hours (non-billable excluded —
  category breakdowns must sum to this stat).
- Collected + Outstanding = Invoiced, where Invoiced = sum of Sent + Paid
  invoice totals, Collected = sum of Paid, Outstanding = sum of Sent.
- Per matter: Billed = sum of Billable time dollars (hourly) + fixedFeeInvoiced
  (fixed-fee matters only; their time is Non-billable by arrangement, $0).
- Entry amounts: an entry's dollars = hours × its stored rate; the stored rate
  is the chosen rate (Activity | Matter | Custom), recorded as rateSource on the
  entry; entries without a stored rate fall back to the activity rate table.
  The default for new entries is the Activity rate.
- Trust received − Trust used = Trust balance, per matter and firm-wide.
- **TRUST IS NEVER REVENUE AND NEVER BUDGET** — hard rule in code, UI copy,
  and tests. Trust never appears in a billed/collected/budget figure.
- One weekly-fee average (`avgWeeklyFees`) shared by every forecast view.
- One collected figure everywhere (dashboard, matter page, reports).

## Phase 1 modules (every module present with its core flow working)

1. **Today** — calendar events + tasks due, recent matters, unbilled
   time, outstanding balances, trust balances. Each figure computed from the
   ledger. Nothing hardcoded.
2. **Matters** — list (status, client, practice area, budget state); create
   (3-step: client + basics → fee arrangement + budget → review + create);
   open/close; matter detail: client, practice area, status, responsible lawyer,
   open date, fee arrangement, budget, court; matter financials (four stat
   cards: fee budget / budget remaining / unbilled work / hours recorded + fee
   -budget bar, from the shared ledger); per-matter time list with totals;
   per-matter trust ledger; per-matter deadlines, tasks, documents, invoices.
3. **Contacts** — people + companies; clients vs related contacts; matter-linked
   (each contact shows its matters); create/edit.
4. **Calendar** — month/week views; events, court dates, deadlines; matter-linked;
   reminders (7/3/1-day + morning-of, shown as badges — no push, browser-only).
   Court-date entries link to Legal Help (see §15).
5. **All tasks** — create (3-step: what + matter → assignee + due + priority →
   review), assign, complete, matter-linked, due dates, priorities, overdue
   highlighting.
6. **Time & expenses** — pick matter → activity → time
   (date, start/end, duration auto-computed, or duration in h + m) → amount live
   at the chosen rate → real ledger entry in the right billing bucket.
   (Core flow — see §Time entry: three entry points, all opening the same wizard.) Matter
   filter on the ledger (All + each matter). Per-matter totals on the matter
   page. Validation: end after start, duration > 0, no future dates (plain-words
   messages); overlap warns, never blocks. Fixed-fee/Contingency time is recorded
   Non-billable by arrangement, never silently billed.
7. **Invoices (bill generation)** — draft invoices from unbilled time + unbilled expenses (3-step:
   pick matter → pick lines → review + create draft); record payments against
   Sent invoices (updates Collected/Outstanding everywhere); outstanding balances;
   write-offs (lawyer-only). **Drafts only — nothing ever sends.**
8. **Accounts — Trust ledger** — trust ledger per matter/client (Received / Used /
   Replenished); record a trust receipt or use; retainer depletion forecast
   (shared `forecastRunway`); 75%/90% alerts; draft replenishment request
   (lawyer approval, nothing sends). Trust never revenue, never budget.
9. **Documents** — matter document records (name, type, date, matter, note);
   metadata only, labelled honestly. Filter by matter.
10. **Docketing** — deadlines with the rule and the math (reuse the DocketCA
    engine: Ontario Rule 3.01 worked example + BC/AB/FC demo sets; build a
    deadline chart from a trigger; cascade preview; Why panel with rule sentence
    + steps + verification history). Every rule set and every date marked
    DEMO — not lawyer-verified. Links out to DocketCA (see §15).
11. **Client updates** — draft client updates per matter (EN/FR), preview with
    real text (never "—"); drafts only, nothing sends.
12. **Reports** — firm-wide BI (revenue collected, outstanding, unbilled,
    utilization, trust balances, practice-area split) from the same shared
    ledger, one slice state (lawyer / practice area / matter / period) updating
    every KPI/chart/table together. Axes with units on every chart.
13. **Users/roles** — Lawyer + Law Clerk (+ Associate, Paralegal) profiles with
    a header switcher; reuse the DocketCA permission model: the clerk can do the
    working flows (add matters/deadlines/tasks/time, log time, draft invoices,
    draft updates); lawyer-only actions — approve replenishment, verify critical
    dates, accept rule changes, approve time as billable — are blocked for the
    clerk with "Needs a lawyer — switch to the lawyer profile" + audit entry.
    Editing/deleting a logged time entry: lawyer any entry, others only their own.
14. **Search** — find matters, contacts, deadlines by text, from the header;
    results link into the right module.

15. **Inbox** — tabs Client portals, Emails, Text messages, Meetings, Internal
messages, Logs. Internal messages + Logs are real (audit trail / activity);
Client portals shows "No client portals yet"; Emails / Text messages show honest
browser-only empty states.

## Connected apps (DocketCA + Legal Help) — DocketCA + Legal Help (link, never duplicate)

The user already has two live legal apps. EasyLaw LINKS to them in the right
areas; it does not rebuild them.
- **DocketCA** (docketing specialist): https://docketca.vercel.app — deadlines
  with rule + math, matter financials, time ledger, Law Clerk profile.
  - EasyLaw's Docketing module, and anywhere a deadline or rule computation is
    shown (deadline Why panel, matter deadline list, calendar deadline entries),
    must carry a clear link: e.g. "Open this docket in DocketCA — full deadline,
    rule and financial views". Wording must say what it opens.
  - EasyLaw keeps its own docketing module (deadlines + rule math, per §10);
    the link takes the user to the full app.
- **Legal Help** (legal case manager: direction and organisation only, never
  legal advice; Court Forms guided picker, Hearing Prep checklist, What's
  Changed page): https://legal-help-app.vercel.app
  - Matter detail (court/hearing section) and any hearing/court-date area must
    link to it for its case-manager features, e.g. "Court forms & hearing prep
    — open Legal Help". Calendar court-date entries link there too.
- **Connected apps section** in Settings (pick the spot that fits the layout if
  Settings does not fit — dashboard footer is the fallback) listing both apps
  with a one-line description each and the same links, so the suite is
  discoverable without hunting through modules.
- All links are real links opening in a new tab (`target="_blank"`), present in
  EN and FR where the UI is translated, labelled with the destination + what it
  does — never a bare URL, never a dead "coming soon" link.
- Tests: regression asserts the links exist in the right modules with the exact
  hrefs (`https://docketca.vercel.app`, `https://legal-help-app.vercel.app`)
  and `target="_blank"`; live probe verifies both target URLs return 200.

## Seed — small Canadian firm, reconciled (all CAD; prove in the suite)

Users: `u-tremblay` A. Tremblay, Lawyer, costRate 150 (default profile);
`u-patel` J. Patel, Paralegal, costRate 90; `u-nair` P. Nair, Law Clerk,
costRate 90.

Activity rates (shared engine): Research 300, Court prep 400, Client comm 250,
Drafting 400, Admin 200.

| Matter | Client | Area | Arrangement | Budget | Billed | Unbilled | Hours | Remaining | Collected | Outstanding | Trust bal. |
|---|---|---|---|---|---|---|---|---|---|---|---|
| M-2026-0147 Singh v. Maple Developments | Harpreet Singh | Litigation | Hourly | 20,000 | 6,600 | 1,000 | 23 | 13,400 (33%) | 2,000 | 4,600 | 3,000 |
| M-2026-0151 Adeyemi — Real Estate Purchase | Tolu Adeyemi | Real Estate | Fixed fee 3,500 | 3,500 | 3,500 | 0 | 0 | 0 (100%) | 3,500 | 0 | 1,500 |
| M-2026-0155 Rossi — Separation Agreement | Maria Rossi | Family | Hourly | 8,000 | 4,400 | 600 | 16 | 3,600 (55%) | 2,000 | 2,400 | 2,500 |
| M-2026-0160 Nguyen — Incorporation | Linh Nguyen | Corporate | Contingency | 0 | 0 | 2,000 | 6 | — | 0 | 0 | 0 |

Seed detail (the suite must assert every line):
- M-0147 entries: Research 10h Billable/Invoiced $3,000; Court prep 5h
  Billable/Paid $2,000; Drafting 4h Billable/Invoiced $1,600; Client comm 4h
  Unbilled $1,000; Admin 2h Non-billable $0. Trust: Received $5,000, Used
  $2,000 → $3,000.
- M-0151 entries: Research 3h + Drafting 2h, Non-billable by arrangement $0.
  Fixed fee $3,500 invoiced + paid. Trust: Received $2,000, Used $500 → $1,500.
- M-0155 entries: Drafting 6h Billable/Invoiced $2,400; Client comm 8h
  Billable/Paid $2,000; Research 2h Unbilled $600. Trust: Received $4,000,
  Used $1,500 → $2,500.
- M-0160 entries: Research 4h Unbilled $1,200; Drafting 2h Unbilled $800.
  Trust: none.
- Hourly rates per matter (for the Matter-rate option): M-0147 $350/h; M-0155
  $300/h; M-0151 and M-0160 n/a (Fixed fee / Contingency).
- Invoices: INV-2026-001 M-0147 $4,600 Sent; INV-2026-002 M-0147 $2,000 Paid;
  INV-2026-003 M-0151 $3,500 Paid; INV-2026-004 M-0155 $2,400 Sent;
  INV-2026-005 M-0155 $2,000 Paid.
- Expenses (disbursements, unbilled): M-0147 filing fee $250; M-0155 courier $45.
- Firm totals: Billed $14,500; Unbilled time $3,600; Total work value $18,100;
  Billable hours 45; Total hours 52 (incl. 7 non-billable); Collected $7,500;
  Outstanding $7,000; Invoiced $14,500 (= 7,500 + 7,000); Trust received
  $11,000, used $4,000, balance $7,000; Utilization 45/52 = 87% (rounded).
- Deadlines: each matter gets one rule-computed ON chart (from its trigger) + one
  manual/court date. Events: 4 (2 court dates, 1 client meeting, 1 filing).
  Tasks: 5 across matters (mixed priority, 1 overdue, 1 done). Contacts: 4
  clients + opposing counsel (for M-0147) + 1 company (Maple Developments Ltd.).
  Documents: 2 per matter (metadata only). Client updates: 1 draft per matter.

## UI/UX rules

- 3-step process UI on the core flows, each step with its own background image +
  interactive animation, plus a sample showing how it works.
- Today first; module nav persistent (sidebar on desktop, bottom nav on
  phones); swipe between the main views on phones.
- Every chart: axes with units, values on bars, full labels at 390px.
- Every money figure shows its derivation on hover/tap where space allows
  (e.g. "$11,500 + $2,350 = $13,850").
- Demo banner on every screen: "Demo prototype — demo data only, not legal
  advice. Verify every deadline with a lawyer."
- Empty states are honest ("No invoices yet — draft one from unbilled time")
  never fake data.
- All actions give plain-words feedback (toast + audit entry where it matters).

## QUALITY-BAR.md + tests

- QUALITY-BAR.md: standing rules, design priorities, proven-good list
  (regression gate), UAT checklist, plus the open item: "Clio trial flows —
  user to sign into Clio and confirm no flow is missing; add any missing flow."
- `tests/regression.mjs`: engine math (deadline rules, ledger identities on the
  seed, trust separation, permission matrix, link hrefs + target=_blank,
  i18n key coverage EN+FR), seed reconciliation (every figure in the seed table
  above, asserted).
- `tests/dom-smoke.mjs`: headless Chromium, load the app, run the core flows
  (create matter, log time matter→activity→time, draft invoice, record payment,
  add deadline, switch to clerk + blocked action, search), fail on console
  errors or missing renders.
- `tests/viewport-390.mjs`: every view at 390px, zero overflow, no clipped
  labels, charts keep axes.
- `tests/live-probe.mjs`: against the production deployment — homepage 200,
  fix markers in served JS, both connected-app URLs return 200.

## Build phases

1. **Scaffold** (Agent 1): repo + Vercel project + deploy script + copied engine
   files + seed + i18n skeleton + shell + QUALITY-BAR + test harness. Live shell.
2. **Modules** (Agent 2): all 15 modules + connected-apps links + full i18n +
   regression + smoke suites. Live, green.
3. **Verify/fix** (Agent 3): all suites local + live, 390px sweep, fix defects,
   final deploy, report with per-module evidence + reconciliation proof +
   phone-test steps for the parent (parent runs the live browser tap-through
   and the phone test — builders do not claim them).
