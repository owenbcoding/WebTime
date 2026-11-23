
import {
  getDomain,
  recordSessionUntil,
} from "../shared/tracking.js";

import {
  getSession,
  saveSession,
} from "../shared/storage.js";

const CHECKPOINT_ALARM = "webtime-checkpoint";

// Serialize operations to prevent overlapping storage updates.
let queue = Promise.resolve();

function enqueue(task) {
  queue = queue
    .then(task)
    .catch((error) => {
      console.error("[WebTime]", error);
    });

  return queue;
}

// Find the active website in the focused Chrome window.
async function getActiveDomain() {
  const win = await chrome.windows.getLastFocused();

  if (!win || !win.focused || win.type !== "normal") {
    return null;
  }

  const [tab] = await chrome.tabs.query({
    active: true,
    windowId: win.id,
  });

  if (!tab?.url) {
    return null;
  }

  return getDomain(tab.url);
}

// Record the previous session and reconcile the active website.
async function reconcile() {
  const now = Date.now();

  // Save time spent on the previous website.
  await recordSessionUntil(now);

  const activeDomain = await getActiveDomain();
  const previousSession = await getSession();

  // Nothing changed, so keep the existing session.
  if (previousSession?.domain === activeDomain) {
    return;
  }

  // Start a new session or pause tracking.
  if (!activeDomain) {
    await saveSession(null);
    return;
  }

  await saveSession({
    domain: activeDomain,
    startedAt: now,
  });

  console.log("[WebTime] Tracking:", activeDomain);
}

// Create a recurring checkpoint alarm.
async function ensureCheckpointAlarm() {
  await chrome.alarms.create(CHECKPOINT_ALARM, {
    periodInMinutes: 1,
  });
}

// Tab switched.
chrome.tabs.onActivated.addListener(() => {
  enqueue(reconcile);
});

// Website navigation or page load.
chrome.tabs.onUpdated.addListener(
  (_tabId, changeInfo) => {
    if (changeInfo.url || changeInfo.status === "complete") {
      enqueue(reconcile);
    }
  }
);

// Active tab closed.
chrome.tabs.onRemoved.addListener(() => {
  enqueue(reconcile);
});

// Chrome window focus changed.
chrome.windows.onFocusChanged.addListener((windowId) => {
  enqueue(async () => {
    if (windowId === chrome.windows.WINDOW_ID_NONE) {
      // Chrome has lost focus. Finish and pause the session.
      await recordSessionUntil(Date.now());
      await saveSession(null);

      console.log("[WebTime] Tracking paused");
      return;
    }

    await reconcile();
  });
});

// Periodic checkpoint.
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === CHECKPOINT_ALARM) {
    enqueue(reconcile);
  }
});

// Extension installed or updated.
chrome.runtime.onInstalled.addListener((details) => {
  enqueue(async () => {
    await ensureCheckpointAlarm();

    // Only clear the session on a fresh installation.
    if (details.reason === "install") {
      await saveSession(null);
    }

    await reconcile();
  });
});

// Chrome browser started.
chrome.runtime.onStartup.addListener(() => {
  enqueue(async () => {
    // Do not count time while Chrome was closed.
    await saveSession(null);

    await ensureCheckpointAlarm();
    await reconcile();
  });
});
