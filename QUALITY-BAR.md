# QUALITY-BAR — EasyLaw

Standing rules + proven-good list + regression gate. No fix or update ships
unless the suite is green AND the live flow has had a user-perspective
acceptance test (live browser tap-through + phone test). A green suite with an
untested live flow is unfinished work.

## Standing rules (user-set)

1. **Always free (Dec 4, 2026):** free tiers only, no paid keys, no spending,
   no paywall. EasyLaw is browser-only: localStorage (`easylaw-v1`), no
   server, no keys, no Supabase, no Stripe, no paid APIs.
2. **Always do a UAT as a user (Dec 4, 2026):** every build and fix round gets
   a user-perspective acceptance test — live browser tap-through of the real
   flows plus the phone test — before it is called done.
3. **New fixes must never compromise the basics (Dec 3, 2026):** a regression
   suite runs after each fix or update; no update ships unless it is green.
4. **3-step UI (Dec 1, 2026):** simple 3-step process for the core flows
   (new matter, log time, draft invoice, add deadline, add task, record
   payment) — each step with its own background image and interactive
   animation, plus a sample showing how it works. Mobile-fit 390px, no
   overflow, swipe navigation, less clutter, short crisp screens, few words,
   visuals over paragraphs, clear Next options.
5. **User testing (Nov 29, 2026):** verify every feature pulls the right
   values; apply fixes for anything found.
6. **Demo honesty:** demo banner on every screen; rule sets and every
   computed date carry a "DEMO — not lawyer-verified" badge; seed dates
   follow the engine's own math. This app gives direction and organisation
   only, never legal advice. Document records are metadata only — files are
   not stored; label that honestly.
7. **Visual quality — Matter financial intelligence benchmark (Dec 5,
   2026):** every graph, chart, card and table matches the ChatGPT "Matter
   financial intelligence" dashboard: clean hierarchy, legible labels at
   390px, computed figures, nothing truncated or clipped. Every chart has a
   visible value on every bar/segment, axes with units, restrained colour
   (one accent + muted neutrals, colour never the only signal), and every
   figure is computed live from the underlying data — no hard-coded showcase
   numbers anywhere in the shipped UI.
8. **Trust is never revenue, never budget:** trust accounting is a separate,
   auditable subsystem. Trust, billing and financial reporting are distinct
   records with reconciliation; trust funds are never netted into revenue or
   budget anywhere in the UI. Proved by the suite (trust-separation checks).
9. **Full EN/FR UI:** every user-facing string translated; no hardcoded
   English outside the i18n map. EN and FR key sets must be identical.
10. **No placeholders:** ship only working views. Unbuilt modules are not
    listed as clickable nav items; Agent 2 adds each nav item as it builds
    the module.

## Time entry — the core flow (user direction, Dec 5, 2026)

Docket time entry is the core of EasyLaw, not a side module. It is first-class
and prominent:

- **Three entry points, all opening the same wizard:** (1) the + Create menu
  ("New time entry", first item, in Clio order); (2) the Today dashboard (a
  prominent "Log time" action); (3) the Time & expenses module — Agent 2's
  job; the wizard is exposed as `window.openTimeWizard` so Agent 2 opens it
  with no changes. Reachable in one tap from the main screen.
- **The wizard:** Matter → Activity → Time → Review, with Clio's field set
  (Date, Duration, Matter, Description, Activity category, Rate,
  Billable/Non-billable, Add timer — a real running timer that fills the
  duration on stop). Amount shown live (hours × rate); the review shows
  duration, rate, amount and billing before confirming. A matter must exist
  before a rate/entry can complete.
- **Rate options (same shape as DocketCA, so the two apps agree):** Activity
  rate (default — Research $300, Court prep $400, Client comm $250,
  Drafting $400, Admin $200) / Matter rate (the matter's hourlyRate:
  M-0147 $350/h, M-0155 $300/h; n/a for Fixed fee / Contingency) / Custom
  rate (user-entered $/h, must be > 0). The chosen rate and its source
  (Activity | Matter | Custom) are stored on the entry. `entryDollars`
  prefers the stored rate and falls back to the activity rate table, so the
  seed entries (no stored rate) price exactly as the spec's seed tables say.
- **Billing buckets:** Billable → Invoiced on confirm; Non-billable tracked
  separately. Fixed-fee / Contingency matters record new time as
  Non-billable by arrangement ($0) regardless of the rate choice — never
  silently billed.
- **Today shows today's logged time** (hours + amount), computed from the
  ledger, updating when a new entry is logged.
- **Permissions:** the clerk CAN log time (same model as DocketCA). Entry
  edit/delete is owner-or-lawyer with the "Needs a lawyer" block + audit
  entry — enforced by Agent 2's Time & expenses module, which owns entry
  edit/delete.

## Clio map alignment (Dec 5, 2026 — from inside the signed-in trial, 7:21–7:25 p.m. EST)

EasyLaw adopts Clio's navigation names, module names, field orders and the
bill-generation flow wherever it has the same module. The trial activation
link redirected to Clio sign-in, so the map comes from the signed-in trial
session; nothing was created, saved, sent, invited or paid there.

### Adopted

- **Nav names + order:** Today, Calendar, Inbox, Matters, Contacts,
  Documents, Manage (expands: All tasks, Time & expenses, Invoices, Online
  payments, Accounts, Reports, App integrations). "Today" replaces
  "Dashboard" as the module name: greeting with the current user's name
  ("Good evening, …" shape), tabs Priorities / Your tasks / Notifications,
  "Today's agenda" panel.
- **Module names (Clio's):** Today; All tasks; Time & expenses; Invoices
  (bill generation — select clients → settings → review + generate drafts);
  Accounts (tabs Accounts / Transactions / Reconciliation / Trust ledger);
  Inbox (module 15: Client portals, Emails, Text messages, Meetings,
  Internal messages, Logs).
- **Create (+) menu order (for Agent 2):** New time entry, New event, New
  task, New matter, New expense, New contact, Record payment, New invoice,
  New document, New note, New bill.
- **Field orders (for Agent 2):** new matter (Client REQUIRED, Description,
  Group matters together, Status, Display number, Practice area — Clio's
  12-area list, Responsible attorney, Related contacts, Location, Court,
  Custom fields); new time entry (Date, Duration, Matter, Description,
  Activity category, Rate, Billable/Non-billable, Add timer); new task
  (Name, Description, Due date, Matter, Task type, Priority, Time estimate,
  Assignee); new event (Title, All day, Start/End, Event type, Matter,
  Calendar, Location, Attendees, Description).
- **Matters tabs:** Matters / Clients / Leads / Pending (Leads = matters
  with status Pending). **Contacts tabs:** Contacts / Conflict checks.
  **Documents sidebar:** Recents, Starred, Private, Firm, Contacts,
  Matters, Trash, Settings. **Reports (Clio's 12):** Accounts receivable,
  Billing history, Client, Credit notes, Matter productivity by user,
  Payment, Payments collected, Productivity, Revenue, Tax, Time entries,
  Trust.
- **Scaffold scope of this alignment (Phase 1):** Today greeting + tabs +
  agenda; nav names/order with only built items clickable (Today, Matters,
  Contacts, Manage); Manage as the settings area incl. Connected apps.

### Deliberately not adopted (with reason)

- **Grow + Work** — locked paid upsells in Clio ("Contact your
  administrator…", "Contact sales"). Excluded entirely; no upsell UI in
  EasyLaw, ever (free rule).
- **Online payments** — locked/subscribers only in Clio (credit cards
  2.95%). EasyLaw records payments manually; no online payment processing
  (free rule). Not listed in the Manage submenu; the omission is recorded
  here, not hidden behind a dead link.
- **Trial/subscribe banner** ("6 days left in trial. Subscribe.") — EasyLaw
  is free; no trial, no subscribe UI.
- **"Set up firm name / Invite user" wizard** — no wizard; firm name lives
  in the seed/settings; inviting users is meaningless browser-only.
- **Clio's empty-everything trial state** — EasyLaw ships the demo seed so
  flows are testable (deliberate difference, marked DEMO).
- **App integrations, Referral rewards, Tour** — not applicable browser-only.

## Design priorities

- **Today scannability:** priorities first (overdue, critical, high-priority),
  then today's agenda, then the computed figures. Calm and neutral; a
  Critical tag + subtle accent on that row only.
- **Every money figure shows its derivation** on hover/tap where space allows
  (e.g. trust "Received $5,000 − Used $2,000 = $3,000").
- **Matter financials from the one shared ledger:** fee budget / budget
  remaining / unbilled work / hours recorded + fee-budget bar; billed +
  unbilled = total work value; collected + outstanding = invoiced.
- **Search from the header** finds matters, contacts and deadlines, and links
  into the right view.

## Proven-good list (regression gate — Phase 2 modules, Dec 5, 2026)

- **All 15 Phase 2 modules live** (Calendar, Inbox, Documents, All tasks,
  Time & expenses, Invoices, Accounts, Docketing, Client updates, Reports,
  Create (+) remaining ten items, Start timer, Users/roles enforcement,
  Matters/Contacts create-edit, in-module connected-app links).
  Suites: regression 293/293, DOM smoke 266/266, viewport-390 63/63, live probe 88/88 (against the live deployment, incl. byte-identity of every served file).
- **Calendar:** Month/Week/Day/List views; new event in Clio's field order
  (Title, All day, Start/End, Event type, Matter, Calendar, Location,
  Attendees, Description); calendars My, Firm, Tasks, Statute of
  Limitations; reminders as badges (today / 1 / 3 / 7 days); court-date
  entries link to Legal Help, deadline entries to DocketCA.
- **Inbox:** six Clio tabs; Internal messages + Logs are real (audit
  trail); Client portals shows "No client portals yet"; Emails / Text
  messages show honest browser-only empty states.
- **Documents:** sidebar Recents, Starred, Private, Firm, Contacts,
  Matters, Trash, Settings; metadata-only records, labelled honestly;
  star/trash/restore; matter filter.
- **All tasks:** Outstanding/Completed tabs, My/All toggle, Clio columns,
  3-step create in Clio's field order, complete/reopen.
- **Time & expenses:** ledger with matter filter (All + each matter),
  All/Time/Expense/Fixed-fee filters, per-matter totals, third wizard
  entry point via `window.openTimeWizard`, entry edit/delete with the
  owner-or-lawyer gate ("Needs a lawyer" block + audit entry), approve-as-
  billable is lawyer-only, Manage categories.
- **Billing honesty (fix round, Dec 5, 2026):** a billable entry reads
  "Billable · Unbilled" from log time until a bill is actually generated
  for it — it is NEVER "Invoiced" merely for being logged. Reports'
  Billed counts only Paid/Invoiced billing, so it agrees with Invoices'
  Invoiced ($14,500 on the seed), and Reports shows the "Billed +
  Unbilled = total work value" line. Bill generation derives its lines
  from the ledger, so freshly logged billable time appears as a billable
  line (smoke: Singh 3 lines $1,850 after logging $600). Editing an entry
  never invoices or un-invoices it; approving a suggestion as billable
  lands it Unbilled. Generating a bill is the ONLY path to "Invoiced".
- **Invoices (bill generation):** "Generate bills from your firm's
  billable activities", select clients, Bill for Matters/Clients toggle,
  bill settings, "Show only clients with billable activities"; no invoice
  until billable time/expenses exist. Seed: Singh: 2 lines $1,250; Rossi: 2
  lines $645; Nguyen: 2 lines $2,000; firm-wide $3,895 — asserted in the
  suite. Record payment updates Collected/Outstanding everywhere
  (smoke: INV-2026-001 paid → collected $7,500 → $12,100); write-offs
  lawyer-only and create credit notes. Drafts only — nothing ever sends.
- **Accounts:** Accounts / Transactions / Reconciliation / Trust ledger
  tabs; Operating + Trust demo accounts; reconciliation toggle per
  transaction; trust ledger per matter with retainer forecast
  (`forecastRunway`), 75%/90% alerts, draft replenishment request with
  lawyer approval. The Matter filter's "All" is the firm aggregate
  (Received $11,000 / Used $4,000 / Balance $7,000, every matter's rows,
  firm forecast) — never a silent fall-back to the first matter. The
  forecast card shows weeks in the value and the depletion date in the sub
  line, so value and date never split across lines. Trust is NEVER revenue
  and NEVER budget — asserted.
- **Docketing:** ON Rule 3.01 chart + BC/AB/FC demo sets, cascade preview
  (accept moves the trigger and rebuilds chart deadlines from the engine),
  Why panel with rule sentence + steps + verification history; every rule
  set and date marked DEMO — not lawyer-verified; DocketCA links in the
  module, every Why panel, matter deadline lists and calendar entries.
- **Modals (fix round, Dec 5, 2026):** every flow dialog is a flex
  column capped to the viewport (`max-height: calc(100vh - 4rem)`) with a
  scrolling body, so the footer — Back / Cancel / Next / Confirm — is
  always visible at any viewport height (smoke asserts Next/Confirm inside
  a 1920×800 viewport for the New matter wizard's tallest step and the New
  bill review). Textareas are full-width block fields like inputs (the New
  matter description no longer sits inline and centred). Contact-card
  emails wrap (`overflow-wrap: anywhere`) instead of clipping at the card
  edge. The contact form's buttons read "+ Add email / + Add phone /
  + Add address" (the "addAddresse" key leak is fixed).
- **Modals, horizontal (fix round 2, Dec 5, 2026):** the round-1 vertical
  fix was in, but the live browser still showed a horizontal scrollbar
  with Next/Confirm off-screen right. Root cause, proven in headless
  repro: the `.field > input` block/100%-width rule also caught
  checkboxes — the "Group matters together" checkbox was a 100%-wide block
  above its label, and its UA margins pushed the label 4px wider than the
  dialog body. Checkboxes/radios are now inline beside their label, and
  the dialog is hardened by construction: `min-width: 0` (defeats the
  flex-item automatic minimum size) + `max-width: min(560px, calc(100vw -
  1.6rem))`, a wrapping footer, and no horizontal scroll on the overlay or
  the body. Smoke asserts Next/Confirm inside the viewport (x and y) with
  zero horizontal overflow inside the modal at 1920×800, 1280×800,
  1024×768 and 390×844 for New matter (all 3 steps), New bill (all 3
  steps), New contact and the time wizard. CORRECTION (fix round 3): the
  cached-build theory was wrong — the button was never off-screen. It was
  white text on a white background (see next item); the geometry checks
  passed because the rect was always inside the viewport.
- **Modals, invisible primary button (fix round 3, Dec 5, 2026):** the
  Next/Confirm button was INVISIBLE IN PLACE in every dialog — white text
  on a white background — while Cancel showed and the button stayed
  enabled and clickable through accessibility controls. Root cause,
  proven by computed styles (not geometry): `.modal-foot button`
  (specificity 0,1,1) beats `.primary-btn` (0,1,0) on `background`, so the
  footer's primary got `var(--surface)` (white) while keeping
  `.primary-btn`'s white text. Fix: `.modal-foot button.primary-btn`
  re-asserts `background: var(--accent); color: var(--on-accent)` at
  (0,2,1). Reproduced in Chromium at 1920×1000 against the live files
  (byte-identical to the deployed commit): the pre-fix screenshot shows
  Cancel only; the post-fix screenshot shows the dark-blue Next. Lesson
  recorded: geometry checks are not visibility checks — the suite now
  asserts the PAINTED colours (accent background rgb(31, 78, 121) with
  contrasting text) for the primary button in every dialog at 1920/1280/
  1024/390. The cache theory is dead: the failure reproduced from a fresh
  load of byte-identical files, and all served files md5-match the commit.
- **Review steps show summaries, not samples/forms (fix round 3, Dec 5,
  2026):** (1) the time wizard's Review step no longer renders the sample
  strip — the fixed "2 h / $600" sample sat above the real "Duration: 1 h
  / Amount: $300" and read as the entry's own values (steps 1–3 keep the
  strip); (2) New matter Review is a summary only — Related contacts,
  Location, Court and Custom field moved to the Fee step as editable
  fields and appear on Review as summary rows (their values are saved by
  confirmFlow as before).
- **Forecast grammar (fix round 3, Dec 5, 2026):** exactly 1.0 week reads
  "1 week" / "1 semaine" (singular), anything else stays plural ("0.5
  weeks"). Asserted rendered for both cases in the suite.
- **Entry status after billing (fix round 2, Dec 5, 2026):** one display
  vocabulary in every view — a billable entry reads its BILLING state,
  not its status field: freshly logged work reads "Unbilled", it becomes
  "Invoiced" when a bill is actually generated for it, collected work
  reads "Paid". The status field alone ("Billable") never appears as a
  displayed status — it hid billed work in both Time & expenses and the
  matter Time entries table. `entryStatusKey` in finance.js; the same
  label in both views, EN + FR (smoke: log $600 → Unbilled; generate
  INV-2026-106 → Invoiced in both views; a fresh bill for Singh finds 0
  lines, $0).
- **Trust forecast stability (fix round 2, Dec 5, 2026):** the forecast
  is computed from today's DATE (local midnight), not the live clock — the
  old anchor made the depletion date jitter minute-to-minute (0.8 weeks /
  Dec 11 at 8:57 p.m. → 0.7 weeks / Dec 10 at 9:01 p.m. with no new
  entries). The depletion date is formatted from local parts, never
  `toISOString` (UTC shifted the day for evening hours). The displayed
  weeks + date are now stable within a day and change only when entries
  change or a new day starts — asserted in the suite (00:30 vs 23:30 give
  identical values).
- **Trust ledger $0 rows (fix round 2, Dec 5, 2026):** zero-amount trust
  rows are not rendered in the Trust ledger (per-matter or All) or the
  matter trust table — a $0 "transfer" adds $0 to received, used and
  balance, so it is noise. The seed has no $0 rows (none ever existed in
  git); the rows in the live browser came from stored browser state. The
  trust flows already reject amount 0 at validation (`errAmount`), so no
  new $0 rows can be created from the UI. Totals are unaffected.
- **Step-bar label cut + bill sample stuck on the first client (fix round
  4, Dec 5, 2026):** (1) the UAT saw "3 (no label)" on the time wizard's
  Review step bar at 1920×1000 — that does NOT reproduce (the "Time" label
  is in the DOM, has width and paints at 1920/1366/1280/1024, under DejaVu
  Sans and under a 20px root font; the desktop bar has ~160px of slack).
  The reproducible instance of the same defect is at 390px, where the bar
  overflowed by ~30px and the active "Review" label was half-cut ("Revi");
  the 390 sweep's generic clipped() helper skipped the bar because its
  overflow-x is auto. Fix: the bar tightens below 480px (smaller gap,
  font and step-number badge) so all four labels fit without scrolling;
  the guard is an explicit all-labels-visible check in both browser
  suites (1920 + 390, EN + FR), not the generic helper. (2) The New bill
  sample strip always showed the FIRST client (Harpreet Singh) — after
  selecting Maria Rossi it still read "Harpreet Singh / 0 billable lines
  / $0" above a real summary of "Maria Rossi · 2 billable lines · $645".
  The strip now follows the flow's selected client (`opts.clientId`
  threaded through stepArtHtml; no selection yet → first client, as
  before), and bill Review shows no strip — the real summary is directly
  below (same reason as the time wizard's round-3 Review).
- **Matter sample stuck on the first client/matter (fix round 5, Dec 5,
  2026):** same defect class as the bill strip — the New matter strip
  always described the FIRST matter (Harpreet Singh / Litigation /
  Hourly · $350/h), so creating a matter for Maria Rossi still showed
  Singh's sample, including on Review above the real summary. The strip
  now follows the flow's entered client, practice area, fee arrangement
  and rate (`opts` threaded through stepArtHtml; nothing entered yet →
  first client/matter, as before), and matter Review shows no strip. An
  entered arrangement never borrows the first matter's rate (a Fixed-fee
  matter shows no $ rate). The strip follows SELECT changes live
  (wireFlow re-renders on change); the rate is a number input, so it
  lands on the next render.
- **Wizard activity list disconnected from Manage categories (fix round 6,
  Dec 5, 2026 — user-reported):** a category added via Manage categories
  was saved (toast "Saved.", Time page line listed it) but never appeared
  in Step 2 of the New time entry wizard — the dropdown read only the
  hardcoded `CATEGORIES`, while Manage categories writes
  `state.customCategories`. One source of truth now:
  `allCategories(state)` (built-ins with their `RATES` + customs) feeds
  the wizard dropdown, the Time page line, the expense category select
  and Manage categories. Custom categories are stored as `{name, rate}`
  (older stored state holds plain strings — readers accept both and
  `loadState` migrates them); adding one requires a rate above $0 and
  rejects a duplicate name. `buildTimeEntry` accepts a custom category
  only when the caller passes the shared list + activity rate, and
  `summarizeFinance` lazy-inits a bucket for custom categories (it used
  to crash on `byCat[e.category]` for an unknown category). The Step 2
  sample strip follows the selected activity (it sat on "Research 2 h
  $600" for every activity). Delete: the button already existed and
  worked — what it lacked was a guard. A category with time entries or
  expenses can't be deleted; the block states the reason in plain words
  ("This category is used by time entries, so it can't be deleted.") and
  the list marks such categories "(in use)". Only an unused category can
  be deleted.
- **DocketCA links (fix round, Dec 5, 2026):** the Why-panel link reads
  "Open DocketCA — deadline, rule and financial views" — it no longer
  promises a specific deadline, because DocketCA has no deep-link route
  (no hash/query routing in its app); the link lands on the DocketCA home
  page.
- **Client updates:** drafts per matter in EN + FR with real preview text;
  drafts only, nothing sends.
- **Reports:** Clio's 12, computed from the shared ledger, one slice state
  (lawyer / practice area / matter / period) updating charts and tables;
  axes with units on every chart; Credit notes honest empty state.
  **Phase 3 (Dec 5, 2026): the KPI cards now follow the slice** — collected,
  outstanding, unbilled, utilization and trust are derived from the same
  sliced aggregation (`summarizeBI` + slice-filtered invoices) as the charts
  and tables, never firm-wide. Slice to M-0147 → collected $2,000,
  outstanding $4,600, unbilled $1,000, trust $3,000, billed $6,600,
  utilization 92% (23/25 h) — asserted in the suite and in DOM smoke.
  Reports moved to `reports.js` (fin.js was 88.2KB against the 90KB
  single-file upload cap; fin.js now ~82KB). Two more slice fixes in the
  same area: utilization is recorded/total hours (87% firm-wide, per the
  spec seed table — the old billable-only definition gave 63% and disagreed
  with Today) and fixed-fee billed/remaining now include the invoiced fixed
  fee (M-0151: billed $3,500, remaining $0, 100% — the old row showed $0 /
  $3,500).
- **Create (+) — all eleven items** in Clio order, each opening its real
  flow; New matter in Clio's field order with Client REQUIRED (Save
  disabled until selected), 3-step; New expense → disbursement; Record
  payment → payment flow; New note → matter note; New bill → bill
  generation.
- **Start timer (header):** running timer that becomes a time entry on
  stop (wizard opens prefilled with the timed duration).
- **Users/roles:** clerk blocked from approveReplenishment,
  verifyCritical (critical dates only), acceptRuleChange,
  approveSuggestion (approve-as-billable), writeOff — each with the
  "Needs a lawyer — switch to the lawyer profile" block + audit entry.
  Entry edit/delete owner-or-lawyer.
- **Matters/Contacts create-edit:** Matters 3-step create + close/reopen;
  Contacts New person/company, Conflict checks (name search across
  matters/contacts), Manage tags. Matters tabs Matters/Clients/Leads/
  Pending; Contacts tabs Contacts/Conflict checks.
  **Phase 3 (Dec 5, 2026): New person has Clio's repeat fields** — Add
  email / Add phone / Add address, up to 5 each, stored as arrays on the
  contact (scalar email/phone kept as the first value so the seed-shaped
  views keep working) and shown in full on the contact card. Pinned by a
  regression check (confirmFlow stores 2+2+2) and a DOM smoke flow.
  Fixed alongside: typed values in the contact and task forms survive a
  mid-form re-render (Add-another / select change used to wipe them and
  Save then failed with "Enter a name"), and added-but-unfilled repeat
  rows survive the next Add click.
- **3-step flows (Phase 3, Dec 5, 2026):** every step of the time-entry
  wizard, New matter, bill generation and New task now has its own
  background image + interactive animation (CSS gradient + inline SVG
  scene, one gradient per step, floating glyph — same approach as
  DocketCA's `.step-art`, no external assets, $0) plus a sample strip
  showing how the flow works, computed from the ledger (time: M-2026-0147
  → Research → 2 h → $600; bill: Singh → 2 lines → $1,250; matter: Singh
  → Civil litigation → Hourly $350/h; task: first task → matter →
  priority → due date). Shared helper `stepart.js`, used by the app.js
  wizard and the fin.js flows. Pinned in regression (each step renders
  `.step-art` + `.sample-strip`) and DOM smoke (live wizard + flows).
  The step bar + fade animation are unchanged.
- **Connected apps (§15):** DocketCA links (Docketing module, Why panels,
  matter deadline lists, calendar deadline entries) and Legal Help links
  (matter court/hearing section, calendar court-date entries), exact hrefs,
  `target="_blank"`, EN + FR.
- Seed reconciliation unchanged: billed $14,500; collected $7,500;
  outstanding $7,000; invoiced $14,500; trust $7,000 — asserted after
  every Phase 2 change.
- DOM smoke (headless Chromium): all Phase 2 flows end to end — bill
  generation ($1,250 draft INV-2026-106), record payment (collected
  $7,500 → $12,100), task complete, reconciliation toggle, Why panel,
  clerk gates, header timer → wizard prefilled — zero console errors.
- 390px sweep: every view, zero horizontal overflow, no clipped labels
  (grid min-content blowout in Documents fixed with `min-width: 0`).

## UAT checklist (skeleton — parent runs the live browser tap-through + phone test)

- Seed reconciliation: firm billed $14,500; unbilled time $3,600; total work
  value $18,100; recorded hours 45; total hours 52 (incl. 7 non-billable);
  utilization 87%; collected $7,500; outstanding $7,000; invoiced $14,500;
  trust received $11,000 / used $4,000 / balance $7,000. Per-matter figures
  in the spec's seed table, all asserted by `tests/regression.mjs`.
- Rule 3.01 engine spot-checks (20-day, 7-day, deemed service, limitation)
  and ON chart recomputation from each matter's trigger.
- Trust separation: trust never enters billed, collected, outstanding or
  budget — asserted per matter and firm-wide.
- Permissions: Law Clerk blocked from the four lawyer-only actions
  (approveReplenishment, verifyCritical, acceptRuleChange,
  approveSuggestion); lawyer edits any entry, others only their own.
- Connected apps: DocketCA + Legal Help links in Manage with exact hrefs and
  `target="_blank"`; live probe verifies both URLs return 200.
- i18n: EN/FR identical key sets; shell keys present in both languages.
- Time entry wizard (core flow): Matter → Activity → Time → Review with
  live amount, rate options (Activity / Matter / Custom) and the fixed-fee
  $0 path — regression covers each rate option, the fixed-fee and
  contingency $0 paths, the entryDollars fallback, and seed reconciliation
  unchanged (firm billed still $14,500). DOM smoke runs the wizard end to
  end through BOTH scaffold entry points (Create menu + Today Log time):
  Activity-rate entry 2 h × $300 = $600 lands in the ledger as Unbilled
  (M-0147 billed stays $6,600, unbilled $1,000 → $1,600; Today shows
  2 h · $600), Matter-rate entry 1 h × $300 = $300 (Today 3 h · $900),
  fixed-fee entry $0 with M-0151 billed unchanged at $3,500. Today shows
  today's logged time (hours + amount). 390px sweep covers the wizard
  (steps 1–2, zero overflow, cancel clean).
- Clio naming: Today (not Dashboard), Manage (not Settings), nav in Clio
  order with only built items clickable; no Grow/Work/Online payments UI.
  Create menu in Clio order with only "New time entry" built.
- DOM smoke (headless Chromium): Today renders with greeting + tabs, Matters
  list + detail, Contacts, Manage, search — zero console errors.
- 390px sweep: Today + Matters, zero horizontal overflow, no clipped labels.

## UAT checklist (skeleton — parent runs the live browser tap-through + phone test)

- [ ] Time entry wizard: Create menu (+) → "New time entry" (first item)
      opens the 4-step wizard; Matter → Activity → Time → Review; live
      amount updates as duration/rate change; review shows duration, rate,
      amount, billing; confirm lands the entry in the ledger (matter
      billed rises, Today logged time rises).
- [ ] Time entry wizard: Today "Log time" button opens the same wizard;
      Matter-rate option prices at the matter's hourlyRate; Custom rate
      requires > $0; fixed-fee matter time records $0 Non-billable.
- [ ] Time entry wizard at 390px: no overflow, no clipped labels, timer
      start/stop fills the duration.
- [ ] Live site loads; demo banner on every screen.
- [ ] Today: greeting shows the current user's name; Priorities / Your tasks /
      Notifications tabs switch; Today's agenda shows today's events + tasks.
- [ ] Today figures match the seed table (unbilled $3,600, outstanding
      $7,000, collected $7,500, trust $7,000, hours 45, utilization 87%).
- [ ] Matters list: 4 matters, budget states correct; matter detail opens
      with financials, time list, trust ledger, deadlines, tasks, documents,
      invoices.
- [ ] Contacts: 6 contacts, each shows its linked matters.
- [ ] Manage: Connected apps lists DocketCA + Legal Help with working links
      (open in a new tab).
- [ ] Search: "Singh" finds the matter; "Adeyemi" finds the contact;
      "mediation" finds the deadline.
- [ ] EN/FR toggle translates the shell; profile switcher changes the
      greeting name.
- [ ] Phone (390px): no overflow, no clipped labels on Today or Matters.
- [ ] Calendar: Month/Week/Day/List switch; new event saves in Clio's field
      order; reminder badges show; court-date entry links to Legal Help.
- [ ] Inbox: all six tabs; Internal messages/Logs show real audit entries;
      Client portals "No client portals yet".
- [ ] Documents: sidebar filters work; new document record saves as
      metadata only; star/trash/restore.
- [ ] All tasks: 3-step create; complete moves a task to Completed.
- [ ] Time & expenses: matter filter; edit/delete blocked for the clerk on
      another's entry; approve-as-billable blocked for the clerk.
- [ ] Invoices: bill generation for Singh produces a $1,250 draft;
      record payment on INV-2026-001 moves Collected $7,500 → $12,100;
      write-off blocked for the clerk.
- [ ] Accounts: Trust ledger per matter; reconciliation toggle; draft
      replenishment request needs lawyer approval.
- [ ] Docketing: ON chart builds from a trigger; Why panel shows the rule
      math; cascade preview moves dates on accept.
- [ ] Client updates: draft preview shows real EN + FR text.
- [ ] Reports: all 12 types; slice changes update KPIs, charts and
      tables together (slice to M-0147 → collected $2,000, outstanding
      $4,600, unbilled $1,000, trust $3,000, billed $6,600, 92%); axes
      show units; Credit notes empty state.
- [ ] Time entry wizard: every step shows its own background art +
      sample strip (Matter → Activity → Time → Review); New matter, bill
      generation and New task show theirs too.
- [ ] New person: Add email / Add phone / Add address each add a row;
      two of each save and all show on the contact card.
- [ ] Create (+): all 11 items open their real flows; New matter requires
      a client before Save.
- [ ] Start timer: start in the header, stop opens the wizard prefilled.
- [ ] EN/FR toggle translates the Phase 2 modules; profile switcher
      changes the greeting name and the gates.
- [ ] Phone (390px): every module view, no overflow, no clipped labels.

## Open items

- **Clio trial flows — user to sign into Clio and confirm no flow is
  missing; add any missing flow.** (Recorded as an open item, not a defect.)
- **Phase 2 known gaps (honest scope, not defects):**
  - `cascadeRows` reads `deadline.dateISO` (DocketCA shape); EasyLaw
    stores `date` — fin.js normalizes at the call site (see the
    regression check); the engine itself is untouched.
- **Phase 3 gaps closed (Dec 5, 2026):** per-step background images +
  sample strips on the 3-step flows; Reports KPI cards following the
  slice; repeatable email/phone/address on contact create — all fixed,
  tested and live (see the proven-good list above).
- Agent 3 verifies: all suites local + live, 390px sweep, fix defects,
  final deploy, report with per-module evidence + reconciliation proof +
  phone-test steps for the parent (parent runs the live browser
  tap-through and the phone test — builders do not claim them).
