const KEYS = { 
  totals: "webtime:totals",
  session: "webtime:session",
  settings: "webtime:settings"
}

export async function getTotals() {
  const result = await chrome.storage.local.get(KEYS.totals);
  return result[KEYS.totals] ?? {};
}

export async function saveTotals(totals) {
  await chrome.storage.local.set({
    [KEYS.totals]: totals,
  });
}

export async function getSession() {
  const result = await chrome.storage.local.get(KEYS.session);
  return result[KEYS.session] ?? null;
}

export async function saveSession(session) {
  await chrome.storage.local.set({
    [KEYS.session]: session,
  });
}