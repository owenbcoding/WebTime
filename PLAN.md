# WebTime — Build Plan & Checklist

Implementation plan for the WebTime Chrome extension described in `README.md`, based on the
code currently in the repository. Work through the phases in order; each phase ends with an
acceptance check you can actually run.

---

## 1. Current State Snapshot

| Area | Status |
|---|---|
| `README.md` | Complete spec: features, architecture, MVP checklist |
| `manifest.json` | Minimal MV3 manifest at repo root. Only `tabs`/`storage`/`alarms` permissions; **no `action`, no icons, no UI pages** |
| `src/background/service-worker.js` | Tracking logic is largely written: active-domain detection, focus-loss pause, checkpoint alarm, serialized queue, browser restart handling |
| `src/shared/tracking.js` | Domain parsing, local-date keys, midnight splitting, session recording into daily totals |
| `src/shared/storage.js` | **Broken** — references undefined `TOTALS_KEY` (constant is `TOTAL_KEY`) and seeds fake demo data at import time |
| Popup / dashboard / settings | Do not exist |
| `src/main.js`, `src/counter.js`, `src/style.css`, root `index.html` | Untouched Vite starter template |
| `vite.config.js` | Missing. `pnpm run build` outputs the starter page only; `dist/` has no manifest and no service worker |
| `src/shared/utils.js` | Missing (referenced in README architecture) |
| Icons / assets | Only starter assets in `src/assets/`; no extension icons |
| Tests | None |

### Blockers to fix before anything else

- [ ] **Fix `src/shared/storage.js`**
  - `TOTALS_KEY` is used but `TOTAL_KEY` is declared — define one key constant and use it everywhere.
  - Delete the top-level `await saveTotals({ "2026-10-28": ... })` call. Importing a module must
    never overwrite user data; this currently wipes real totals on every service worker start.
- [ ] **Make the build produce a loadable extension** — `chrome://extensions → Load unpacked`
  on `dist/` should work after `pnpm run build`. Today it cannot.
- [ ] **Remove the Vite starter page** once the popup exists: delete `src/counter.js`, strip
  `src/main.js`, `src/style.css`, `index.html`, and the starter assets from the build graph.
  Keep files until the popup/dashboard entry points are wired, so `pnpm run dev` stays usable.

---

## 2. Decisions to Lock In

These are the choices the rest of the plan assumes. Change them now if you disagree.

1. **Source layout** — keep everything under `src/` (the README tree shows root-level folders;
   its own note says the layout is proposed). Target:
   ```text
   src/
   ├── background/service-worker.js
   ├── popup/{popup.html,popup.css,popup.js}
   ├── dashboard/{dashboard.html,dashboard.css,dashboard.js}
   ├── settings/{settings.html,settings.css,settings.js}
   └── shared/{storage.js,tracking.js,utils.js,theme.css}

   public/icons/{16,32,48,128}.png   # static, copied to dist/ automatically
   ```
2. **Build tool** — plain `vite.config.js` with multiple Rollup inputs plus a small copy plugin
   for `manifest.json`. Icons sit in `public/`, which Vite copies to `dist/` on build. No CRXJS dependency: the background worker is a single ESM
   entry with only static imports, so Rollup bundles it without HMR support. Revisit CRXJS only
   if service-worker hot reload becomes painful.
3. **UI pages** — popup (compact summary), dashboard (analytics/history, opened in a tab),
   settings (exclusions, clear data, export) as a separate page rather than folding settings
   into the dashboard. `options_ui` can point at `settings/settings.html` later.
4. **Time source** — wall-clock timestamps as today; no `performance.now()` (service workers
   are suspended, so it is meaningless across wakeups).
5. **Storage schema** (local only, no sync):
   ```js
   "webtime:totals"   // { "YYYY-MM-DD": { "domain.com": milliseconds } }
   "webtime:session"  // { domain, startedAt } | null
   "webtime:settings" // { exclusions: string[], retentionDays: number }
   ```
   Add `"webtime:schemaVersion"` only when the first migration is actually needed.
6. **In-flight time** — totals only update on checkpoint/reconcile (≤ 1 minute granularity), so
   the popup/dashboard must add `Date.now() - session.startedAt` for the current domain when
   displaying "today", otherwise the newest minute is invisible.

---

## 3. Phase 0 — Shared Data Layer

- [ ] Rewrite `src/shared/storage.js`
  - [ ] Single `KEYS` object (`totals`, `session`, `settings`) — no bare string literals elsewhere.
  - [ ] `getTotals()` / `saveTotals()` return `{}` on first run; no seeded data.
  - [ ] `getSession()` / `saveSession()` accept `null` cleanly.
  - [ ] `getSettings()` with defaults (`{ exclusions: [], retentionDays: 90 }`) and
        `saveSettings()` that validates shape.
  - [ ] `clearHistory()` — deletes totals and session, preserves settings.
- [ ] Create `src/shared/utils.js`
  - [ ] `formatDuration(ms)` → `1h 04m` / `12m 30s` / `<1m`.
  - [ ] `getLocalDateKey(ts)` and `getNextLocalMidnight(ts)` — move out of `tracking.js` so both
        storage and UI use one implementation (currently duplicated logic risk).
  - [ ] `sumDay(dayTotals)` and `rankSites(dayTotals, limit)` → sorted `[{ domain, ms }]`.
  - [ ] `isExcluded(domain, settings)` — suffix match so `youtube.com` excludes
        `m.youtube.com` but not `notyoutube.com`.
  - [ ] `escapeHtml` helper if any UI builds markup from domains.
- [ ] Extend `src/shared/tracking.js`
  - [ ] Skip recording when the current domain is excluded (check at record time, not only at
        session start, so newly excluded sites stop immediately).
  - [ ] Clamp absurd elapsed values (e.g. system clock jumps backwards, > 24 h segment) rather
        than writing garbage into totals.
  - [ ] On reconcile, drop totals older than `settings.retentionDays` (do it once per day key,
        not every checkpoint).
- [ ] Export pure helpers from `utils.js`/`tracking.js` so the time-splitting logic can be
      exercised in Node without Chrome APIs.

**Acceptance:** importing `storage.js` in Node with a `chrome.storage.local` stub mutates
nothing; `recordSessionUntil` still splits a session across local midnight and resumes from
`startedAt`.

---

## 4. Phase 1 — Extension Scaffolding & Build

- [ ] Add `vite.config.js`
  - [ ] Rollup inputs: `popup`, `dashboard`, `settings`, and
        `service-worker: src/background/service-worker.js`.
  - [ ] Emit the worker at a stable path (`dist/background/service-worker.js`) via
        `entryFileNames`, not the hashed `assets/` folder.
  - [ ] Copy `manifest.json` into `dist/` on build (small `closeBundle` plugin in the config is
        enough; avoids a dependency).
  - [ ] Copy/emit icons to `dist/icons/`.
- [ ] Update `manifest.json`
  - [ ] Add `"action": { "default_popup": "popup/popup.html", "default_title": "WebTime" }`.
  - [ ] Add `"icons"` and `"action.default_icon"` (16/32/48/128).
  - [ ] Confirm permissions are minimal: `tabs`, `storage`, `alarms`. Do **not** add
        `activeTab`, `scripting`, or host permissions — the extension never reads page content.
  - [ ] Keep `"type": "module"` for the service worker.
  - [ ] Optionally declare `"options_ui": { "page": "settings/settings.html" }` once settings exists.
- [ ] Add placeholder `popup.html` / `dashboard.html` / `settings.html` entries so the multi-page
      build is exercised before logic goes in.
- [ ] Create real 16/32/48/128 PNG icons in `public/icons/` (teal-on-charcoal mark per README
      design direction).
- [ ] Document in README that `pnpm run dev` is for UI only and the extension must be verified
      from `dist/` after `pnpm run build` (and that Chrome needs a reload after each build).

**Acceptance:** `pnpm run build` → `dist/manifest.json`, `dist/background/service-worker.js`,
`dist/popup/popup.html`, `dist/dashboard/dashboard.html`, `dist/settings/settings.html`,
`dist/icons/*.png`. Chrome loads `dist/` unpacked with no manifest errors, and the service worker
appears as "active" in `chrome://extensions` with no console errors.

---

## 5. Phase 2 — Tracking Hardening

The event wiring already exists; this phase closes the correctness gaps.

- [ ] Verify each trigger reconciles exactly once per change: `tabs.onActivated`,
      `tabs.onUpdated` (URL or `complete`), `tabs.onRemoved`, `windows.onFocusChanged`,
      `alarms.onAlarm`, `runtime.onInstalled`, `runtime.onStartup`.
- [ ] Confirm behavior for non-trackable contexts: `chrome://`, `chrome-extension://`,
      `about:`, `file://`, devtools, and empty/new-tab URLs all yield no session (already true
      via the protocol check — add a manual test case).
- [ ] Confirm focus loss stores elapsed time exactly once and does not double-count on the next
      reconcile (session is set to `null`, `recordSessionUntil` must be a no-op afterwards).
- [ ] Decide and implement handling for audible background tabs (out of scope for MVP — document
      that only the focused active tab is counted).
- [ ] Confirm the 1-minute alarm survives service-worker suspension and that a suspended worker
      does not lose the open session (session is persisted with a refreshed `startedAt`).
- [ ] Incognito: decide whether to track it. Default: leave split-incognito off and note it in the
      plan/README rather than adding code.

**Acceptance:** manual test matrix in §8 passes, and `chrome.storage.local` contains only the
three documented keys after an hour of browsing.

---

## 6. Phase 3 — Popup UI (MVP surface)

Files: `src/popup/popup.html`, `popup.css`, `popup.js`.

- [ ] Layout: header with logo + "WebTime", today's total, top-five list with bars, footer with
      "Clear history" and "Dashboard" actions. Fixed width ≈ 320–360 px, reads with no scroll.
- [ ] On open, read `getTotals()` + `getSession()` + `getSettings()`; add in-flight elapsed time
      for the active domain; ignore excluded domains.
- [ ] Empty state when nothing is tracked yet ("No activity today").
- [ ] Rankings: top five by ms, percentage bar relative to the #1 site, `formatDuration` labels.
- [ ] "Clear history" → confirmation step (inline "Click again to confirm", not a modal) →
      `clearHistory()` → re-render. Must also null the in-flight session.
- [ ] "Dashboard" → `chrome.tabs.create({ url: chrome.runtime.getURL("dashboard/dashboard.html") })`
      or `chrome.runtime.openOptionsPage` if the dashboard is not the options page.
- [ ] Listen to `chrome.storage.onChanged` so the popup refreshes while open.
- [ ] Dark theme tokens shared with the dashboard; no inline styles; accessible contrast and
      focus-visible states.

**Acceptance:** README MVP row "Display today's top five websites in the popup" and
"Provide a clear-history control" are checked manually against live browsing data.

---

## 7. Phases 4–6 — Dashboard, History, Settings

### Phase 4 — Analytics dashboard
- [ ] `dashboard.html/css/js`: summary cards (today, this week, all-time), ranked site table,
      and a chart.
- [ ] Day selector or 7/30-day range; render a simple CSS/DOM bar chart (no chart library) from
      `getTotals()`. SVG or divs are fine; keep it dependency-free per README.
- [ ] Per-site row: domain, today's time, share of total, 7-day sparkline (optional stretch).
- [ ] Empty state + loading state; handle missing days without `undefined` crashes.
- [ ] Link back to settings and to clear history.

### Phase 5 — Historical tracking
- [ ] History list grouped by date, newest first, limited by `retentionDays`.
- [ ] Retention pruning runs in the background layer (Phase 0), not in the UI.
- [ ] Verify totals survive browser restart and extension update (`onInstalled` only clears the
      *session* on `install`, never on `update`).

### Phase 6 — Settings & privacy controls
- [ ] Exclusion management: add domain (normalize: lowercase, strip scheme/`www.`/path), list,
      remove. Reject empty/invalid input; dedupe.
- [ ] Excluded domains must apply immediately to the running session (handled in Phase 0).
- [ ] Clear history (same semantics as popup) and "clear everything including settings".
- [ ] JSON export via `Blob` + `URL.createObjectURL`; CSV export optional.
- [ ] Reveal the raw storage footprint (bytes) or entry count so privacy claims are visible.
- [ ] Confirm settings persist across restarts.

**Acceptance:** README roadmap rows for dashboard, historical tracking, exclusions, and history
clearing can be checked; no network requests appear in the extension's DevTools network panel.

---

## 8. Phase 7 — Verification Matrix

Run these manually from an unpacked `dist/` build. Record pass/fail in this file as you go.

| # | Scenario | Expected |
|---|---|---|
| 1 | Open site A, wait 2 min, switch to B | A gets ≈2 min, B starts counting |
| 2 | Close Chrome for 10 min on site A | A gets 0 extra time |
| 3 | Focus another app for 5 min | No time counted |
| 4 | Idle on one tab 30 min with worker suspended | Session preserved, ≈30 min recorded |
| 5 | Cross local midnight while on one site | Time split between both date keys |
| 6 | Visit `chrome://settings`, `about:blank` | Nothing recorded |
| 7 | Add site to exclusions while on it | Further time not recorded |
| 8 | Clear history | Totals and session gone, settings kept |
| 9 | Reload/update extension | Totals kept, no phantom session |
| 10 | Restart browser | Totals kept, no time counted while closed |
| 11 | Popup open while browsing | Numbers refresh without reopening |
| 12 | 20+ distinct domains in a day | Popup shows exactly five, dashboard shows all |

- [ ] `pnpm run build` exits 0 and `dist/` is reproducible from a clean checkout.
- [ ] No console errors in the service worker, popup, dashboard, or settings.
- [ ] Storage keys match §2.5 exactly (inspect from the service worker console).
- [ ] Optional: add Vitest for the pure helpers (`getLocalDateKey`, midnight split,
      `formatDuration`, `isExcluded`). Only if it stays dependency-light.

---

## 9. Phase 8 — Polish & Release Readiness

- [ ] Consistent dark palette (charcoal surfaces, subtle borders, single teal accent) via one
      shared stylesheet; verify light-mode fallback or explicitly commit to dark-only.
- [ ] Keyboard navigation, focus rings, `aria-label` on icon buttons, sufficient contrast.
- [ ] Popup avoids horizontal scroll at 320 px; dashboard is responsive down to 768 px.
- [ ] Manifest metadata: description, version bump, minimum Chrome version if needed.
- [ ] README: replace "planned" language with current status, document data schema, exclusions
      behavior, and privacy limitations (focused-tab only, not screen presence).
- [ ] Store assets: 1280×800 screenshots, small promo tile, privacy justification text
      explaining `tabs` permission.
- [ ] Add LICENSE decision from README.

---

## 10. Definition of Done (MVP)

All five README MVP items must pass, with no fake data and no placeholder UI left:

- [ ] Track time on the active website.
- [ ] Pause tracking when Chrome loses focus.
- [ ] Save daily totals per domain.
- [ ] Display today's top five websites in the popup.
- [ ] Provide a clear-history control.

Stretch items from the README roadmap (dashboard analytics, history browsing, exclusions, export)
come after the MVP checklist is fully green.

---

## Suggested Execution Order

1. Fix `storage.js` (single bug, unblocks everything).
2. `vite.config.js` + manifest + placeholder pages → load `dist/` in Chrome.
3. `utils.js` + tracking hardening → verify storage contents by hand.
4. Popup → MVP visible end-to-end.
5. Dashboard + history.
6. Settings + export.
7. Verification matrix, then polish.
