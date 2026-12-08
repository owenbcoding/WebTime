# WebTime — Working To-Do List

## Status

- `[ ]` Not started
- `[~]` In progress
- `[x]` Complete

## Recommended order

### 1. Fix storage — in progress

- [~] Rewrite `src/shared/storage.js`
  - [ ] Replace `TOTALS_KEY` with the planned `webtime:totals` key
  - [ ] Remove the demo data import-time `saveTotals(...)` call
  - [ ] Add settings support with `{ exclusions: [], retentionDays: 90 }` defaults
  - [ ] Add `clearHistory()` while preserving settings
- [ ] Verify importing `storage.js` in Node does not mutate Chrome storage

**Why first:** the current module references an undefined key and overwrites real totals at import time.

### 2. Make the extension build loadable

- [ ] Add `vite.config.js` with popup, dashboard, settings, and background worker inputs
- [ ] Emit the worker at `dist/background/service-worker.js`
- [ ] Copy `manifest.json` and icons into `dist/`
- [ ] Update `manifest.json` with action, icons, and popup page
- [ ] Run `pnpm run build` and load `dist/` as an unpacked Chrome extension

**Acceptance:** Chrome loads `dist/` without manifest or console errors.

### 3. Add shared helpers

- [ ] Create `src/shared/utils.js`
  - [ ] Duration formatting
  - [ ] Local date key and next local midnight
  - [ ] Daily totals and ranked sites
  - [ ] Domain exclusion matching
- [ ] Move date helpers out of `tracking.js`
- [ ] Add elapsed-time clamping and exclusion checks

### 4. Harden tracking

- [ ] Verify tab, window-focus, alarm, install, startup, and removal events reconcile once
- [ ] Test browser-close, focus-loss, midnight split, and non-trackable URLs
- [ ] Confirm storage has only the planned keys

### 5. Build the popup MVP

- [ ] Create popup HTML, CSS, and JavaScript
- [ ] Show today's total and top five domains
- [ ] Include in-flight session time
- [ ] Add empty state
- [ ] Add confirm-before-clear and dashboard actions
- [ ] Refresh on `chrome.storage.onChanged`

### 6. Build dashboard and settings

- [ ] Create dashboard summary cards and 7/30-day history
- [ ] Create exclusions management
- [ ] Add JSON export and clear-history controls
- [ ] Add privacy/storage footprint display

### 7. Finish manual verification

- [ ] Run the scenario matrix in `PLAN.md`
- [ ] Confirm no console errors or network requests
- [ ] Rebuild from a clean checkout and reload the unpacked extension
