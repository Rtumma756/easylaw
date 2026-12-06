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

## Proven-good list (regression gate — Phase 1 scaffold, Dec 5, 2026)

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
  Activity-rate entry 2 h × $300 = $600 lands in the ledger (M-0147 billed
  $6,600 → $7,200; Today shows 2 h · $600), Matter-rate entry 1 h × $300
  = $300 (Today 3 h · $900), fixed-fee entry $0 with M-0151 billed
  unchanged at $3,500. Today shows today's logged time (hours + amount).
  390px sweep covers the wizard (steps 1–2, zero overflow, cancel clean).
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

## Open items

- **Clio trial flows — user to sign into Clio and confirm no flow is
  missing; add any missing flow.** (Recorded as an open item, not a defect.)
- Agent 2 builds: Calendar, Inbox, Documents, All tasks, Time & expenses
  (incl. the ledger + matter filter + the third wizard entry point via
  `window.openTimeWizard` + entry edit/delete with the owner-or-lawyer
  gate), Invoices (bill generation), Accounts (incl. Trust ledger),
  Docketing, Client updates, Reports, Users/roles enforcement in flows,
  Create (+) menu remaining items (New event, New task, New matter,
  New expense, New contact, Record payment, New invoice, New document,
  New note, New bill — in that Clio order), Start timer.
