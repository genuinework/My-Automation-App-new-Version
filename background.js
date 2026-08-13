// background.js - Background Service Worker for Manifest V3 Automation Engine

const GOOGLE_APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbz-liDCczVjmjzZmhZs2kkf9q06GJ5VJu8g2ZsJi6oq9zppJsdy_79u4U2Ytgu44Y1N/exec";

const ALARM_NAME = "myAutomationRun";
const BG_API_ALARM_NAME = "backgroundDataAutomation";

const DEFAULT_AUTO_STATE = {
  running: false,
  workflowId: "",
  workflowName: "",
  targetTabId: null,
  tabId: null,
  targetTabTitle: "",
  interval: 30000,
  intervalSecs: 30,
  successfulRuns: 0,
  failedRuns: 0,
  lastRun: "-",
  nextRun: "-",
  nextRunTime: null,
  lastSubmittedPeriod: "",
  lastPeriod: "-",
  status: "STOPPED",
  message: "Automation stopped.",
  messageType: "info"
};

const DEFAULT_BG_API_STATE = {
  running: false,
  apiUrl: "",
  method: "GET",
  interval: 30000,
  intervalSecs: 30,
  mapping: {
    period: "period",
    number: "number",
    bigSmall: "bigSmall"
  },
  successfulRuns: 0,
  failedRuns: 0,
  lastPeriod: "-",
  lastRun: "-",
  nextRun: "-",
  nextRunTime: null,
  lastSubmittedPeriod: "",
  status: "STOPPED",
  message: "Background API automation stopped.",
  messageType: "info"
};

let currentAutoState = { ...DEFAULT_AUTO_STATE };
let isCycleInProgress = false;

let currentBgApiState = { ...DEFAULT_BG_API_STATE };
let isBgApiCycleInProgress = false;

function formatDateTime(d = new Date()) {
  const day = String(d.getDate()).padStart(2, "0");
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = monthNames[d.getMonth()];
  const year = d.getFullYear();

  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const seconds = String(d.getSeconds()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  hours = hours ? hours : 12;
  const strHours = String(hours).padStart(2, "0");

  return day + " " + month + " " + year + ", " + strHours + ":" + minutes + ":" + seconds + " " + ampm;
}

function isUrlRestricted(url) {
  if (!url) return true;
  const restrictedPrefixes = [
    "chrome://",
    "chrome-extension://",
    "edge://",
    "about:",
    "view-source:",
    "file://",
    "https://chrome.google.com/webstore",
    "https://chromewebstore.google.com"
  ];
  return restrictedPrefixes.some((prefix) => url.startsWith(prefix));
}

// Load Webpage DOM State
async function getAutoState() {
  return new Promise((resolve) => {
    chrome.storage.local.get(["automationState", "autoState", "running", "workflowId", "tabId", "targetTabId", "interval", "intervalSecs", "successfulRuns", "failedRuns", "lastRun", "lastPeriod"], (result) => {
      const stored = result.automationState || result.autoState;
      if (stored) {
        currentAutoState = { ...DEFAULT_AUTO_STATE, ...stored };
      } else {
        currentAutoState = {
          ...DEFAULT_AUTO_STATE,
          running: !!result.running,
          workflowId: result.workflowId || "",
          targetTabId: result.targetTabId || result.tabId || null,
          tabId: result.tabId || result.targetTabId || null,
          interval: result.interval || 30000,
          intervalSecs: result.intervalSecs || 30,
          successfulRuns: result.successfulRuns || 0,
          failedRuns: result.failedRuns || 0,
          lastRun: result.lastRun || "-",
          lastPeriod: result.lastPeriod || "",
          lastSubmittedPeriod: result.lastPeriod || ""
        };
      }
      resolve(currentAutoState);
    });
  });
}

// Persist Webpage DOM State
async function saveAutoState(newState) {
  if (newState) {
    currentAutoState = { ...currentAutoState, ...newState };
  }
  return new Promise((resolve) => {
    chrome.storage.local.set({
      automationState: currentAutoState,
      autoState: currentAutoState,
      running: currentAutoState.running,
      workflowId: currentAutoState.workflowId,
      tabId: currentAutoState.targetTabId || currentAutoState.tabId,
      targetTabId: currentAutoState.targetTabId || currentAutoState.tabId,
      interval: currentAutoState.interval,
      intervalSecs: currentAutoState.intervalSecs,
      successfulRuns: currentAutoState.successfulRuns,
      failedRuns: currentAutoState.failedRuns,
      lastRun: currentAutoState.lastRun,
      lastPeriod: currentAutoState.lastPeriod || currentAutoState.lastSubmittedPeriod
    }, () => {
      try {
        chrome.runtime.sendMessage({
          action: "AUTO_STATE_UPDATED",
          state: currentAutoState
        }).catch(() => {});
      } catch (e) {}
      resolve(currentAutoState);
    });
  });
}

// Load Background API State
async function getBgApiState() {
  return new Promise((resolve) => {
    chrome.storage.local.get(["bgApiState"], (result) => {
      if (result.bgApiState) {
        currentBgApiState = { ...DEFAULT_BG_API_STATE, ...result.bgApiState };
      } else {
        currentBgApiState = { ...DEFAULT_BG_API_STATE };
      }
      resolve(currentBgApiState);
    });
  });
}

// Persist Background API State
async function saveBgApiState(newState) {
  if (newState) {
    currentBgApiState = { ...currentBgApiState, ...newState };
  }
  return new Promise((resolve) => {
    chrome.storage.local.set({ bgApiState: currentBgApiState }, () => {
      try {
        chrome.runtime.sendMessage({
          action: "BG_API_STATE_UPDATED",
          state: currentBgApiState
        }).catch(() => {});
      } catch (e) {}
      resolve(currentBgApiState);
    });
  });
}

async function clearAllSchedules() {
  return new Promise((resolve) => {
    chrome.alarms.clear(ALARM_NAME, () => {
      resolve();
    });
  });
}

async function setupAlarm(intervalSecs) {
  // Ensure minimum interval is 30 seconds for background Manifest V3 alarm reliability
  const safeSecs = Math.max(30, parseInt(intervalSecs || "30", 10));
  const periodInMinutes = safeSecs / 60;

  await clearAllSchedules();

  return new Promise((resolve) => {
    chrome.alarms.create(ALARM_NAME, {
      delayInMinutes: periodInMinutes,
      periodInMinutes: periodInMinutes
    });
    resolve();
  });
}

async function scheduleNextCycle() {
  await getAutoState();
  if (!currentAutoState.running) return;

  const intervalSecs = Math.max(30, currentAutoState.intervalSecs || Math.round((currentAutoState.interval || 30000) / 1000));
  const intervalMs = intervalSecs * 1000;
  const nextRunMs = Date.now() + intervalMs;

  currentAutoState.intervalSecs = intervalSecs;
  currentAutoState.interval = intervalMs;
  currentAutoState.nextRunTime = nextRunMs;
  currentAutoState.nextRun = formatDateTime(new Date(nextRunMs));
  await saveAutoState();

  await setupAlarm(intervalSecs);
}

async function clearBgApiSchedules() {
  return new Promise((resolve) => {
    chrome.alarms.clear(BG_API_ALARM_NAME, () => {
      resolve();
    });
  });
}

async function setupBgApiAlarm(intervalSecs) {
  const safeSecs = Math.max(30, parseInt(intervalSecs || "30", 10));
  const periodInMinutes = safeSecs / 60;

  await clearBgApiSchedules();

  return new Promise((resolve) => {
    chrome.alarms.create(BG_API_ALARM_NAME, {
      delayInMinutes: periodInMinutes,
      periodInMinutes: periodInMinutes
    });
    resolve();
  });
}

async function scheduleNextBgApiCycle() {
  await getBgApiState();
  if (!currentBgApiState.running) return;

  const intervalSecs = Math.max(30, currentBgApiState.intervalSecs || Math.round((currentBgApiState.interval || 30000) / 1000));
  const intervalMs = intervalSecs * 1000;
  const nextRunMs = Date.now() + intervalMs;

  currentBgApiState.intervalSecs = intervalSecs;
  currentBgApiState.interval = intervalMs;
  currentBgApiState.nextRunTime = nextRunMs;
  currentBgApiState.nextRun = formatDateTime(new Date(nextRunMs));
  await saveBgApiState();

  await setupBgApiAlarm(intervalSecs);
}

async function handleCycleFailure(errorMsg) {
  const nowStr = formatDateTime();
  currentAutoState.failedRuns += 1;
  currentAutoState.lastRun = nowStr;
  currentAutoState.status = "ERROR";
  currentAutoState.message = errorMsg;
  currentAutoState.messageType = "error";
  await saveAutoState();
}

async function handleAutomationStopped(stopMessage = "Automation stopped.", newStatus = "STOPPED") {
  currentAutoState.running = false;
  currentAutoState.status = newStatus;
  currentAutoState.message = stopMessage;
  currentAutoState.messageType = newStatus === "PAUSED" ? "error" : "info";
  currentAutoState.nextRunTime = null;
  currentAutoState.nextRun = "-";
  await saveAutoState();
  await clearAllSchedules();
}

// Helper to look up nested key path in JSON object
function getNestedValue(obj, path) {
  if (!obj || !path) return undefined;
  const parts = path.trim().split(".");
  let curr = obj;
  if (Array.isArray(curr) && curr.length > 0) {
    curr = curr[0];
  }
  for (const p of parts) {
    if (curr === null || curr === undefined) return undefined;
    if (Array.isArray(curr) && !isNaN(p)) {
      curr = curr[parseInt(p, 10)];
    } else {
      curr = curr[p];
    }
  }
  return curr;
}

// BACKGROUND API AUTOMATION CYCLE
async function executeBgApiCycle() {
  if (isBgApiCycleInProgress) return;
  isBgApiCycleInProgress = true;

  try {
    await getBgApiState();

    if (!currentBgApiState.running || !currentBgApiState.apiUrl) {
      isBgApiCycleInProgress = false;
      return;
    }

    const fetchOptions = {
      method: currentBgApiState.method || "GET",
      headers: { "Accept": "application/json" }
    };

    const apiRes = await fetch(currentBgApiState.apiUrl, fetchOptions);
    if (!apiRes.ok) {
      throw new Error(`HTTP Error ${apiRes.status}`);
    }

    const data = await apiRes.json();
    const mapping = currentBgApiState.mapping || { period: "period", number: "number", bigSmall: "bigSmall" };

    let periodVal = getNestedValue(data, mapping.period);
    let numberVal = getNestedValue(data, mapping.number);
    let bigSmallVal = getNestedValue(data, mapping.bigSmall);

    if (periodVal === undefined && data.period !== undefined) periodVal = data.period;
    if (numberVal === undefined && data.number !== undefined) numberVal = data.number;
    if (bigSmallVal === undefined) {
      if (data.bigSmall !== undefined) bigSmallVal = data.bigSmall;
      else if (data.big_small !== undefined) bigSmallVal = data.big_small;
      else if (data.result !== undefined) bigSmallVal = data.result;
    }

    const strPeriod = periodVal !== undefined && periodVal !== null ? String(periodVal).trim() : "";
    const strNumber = numberVal !== undefined && numberVal !== null ? String(numberVal).trim() : "";
    const strBigSmall = bigSmallVal !== undefined && bigSmallVal !== null ? String(bigSmallVal).trim() : "";

    // Validate fields
    if (!strPeriod || !strNumber || !strBigSmall) {
      const nowStr = formatDateTime();
      currentBgApiState.failedRuns += 1;
      currentBgApiState.lastRun = nowStr;
      currentBgApiState.status = "ERROR";
      currentBgApiState.message = "Failed: Missing Period, Number, or Big/Small in API response.";
      currentBgApiState.messageType = "error";
      await saveBgApiState();
      isBgApiCycleInProgress = false;
      await scheduleNextBgApiCycle();
      return;
    }

    // Duplicate Period Protection - DO NOT send duplicate rows to Google Sheets
    if (currentBgApiState.lastSubmittedPeriod && strPeriod === currentBgApiState.lastSubmittedPeriod) {
      const nowStr = formatDateTime();
      currentBgApiState.lastRun = nowStr;
      currentBgApiState.lastPeriod = strPeriod;
      currentBgApiState.status = "RUNNING";
      currentBgApiState.message = "Duplicate period skipped (" + strPeriod + ").";
      currentBgApiState.messageType = "info";
      await saveBgApiState();
      isBgApiCycleInProgress = false;
      await scheduleNextBgApiCycle();
      return;
    }

    // Post to Google Sheets
    const payload = {
      element1: {
        text: strPeriod,
        tagName: "API",
        cssSelector: mapping.period || "period"
      },
      element2: {
        text: strNumber,
        tagName: "API",
        cssSelector: mapping.number || "number"
      },
      element3: {
        text: strBigSmall,
        tagName: "API",
        cssSelector: mapping.bigSmall || "bigSmall"
      },
      period: strPeriod,
      number: strNumber,
      bigSmall: strBigSmall
    };

    const sheetsResponse = await fetch(GOOGLE_APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      redirect: "follow",
      body: JSON.stringify(payload)
    });

    let responseJson = {};
    try {
      responseJson = await sheetsResponse.json();
    } catch (e) {}

    const nowStr = formatDateTime();
    if (sheetsResponse.ok || responseJson.success) {
      currentBgApiState.successfulRuns += 1;
      currentBgApiState.lastPeriod = strPeriod;
      currentBgApiState.lastSubmittedPeriod = strPeriod;
      currentBgApiState.lastRun = nowStr;
      currentBgApiState.status = "RUNNING";
      currentBgApiState.message = "Data saved to Google Sheets at " + nowStr;
      currentBgApiState.messageType = "success";
    } else {
      currentBgApiState.failedRuns += 1;
      currentBgApiState.lastRun = nowStr;
      currentBgApiState.status = "ERROR";
      currentBgApiState.message = "Google Sheets upload failed.";
      currentBgApiState.messageType = "error";
    }

    await saveBgApiState();
  } catch (err) {
    console.error("Bg API Fetch error:", err);
    const nowStr = formatDateTime();
    currentBgApiState.failedRuns += 1;
    currentBgApiState.lastRun = nowStr;
    currentBgApiState.status = "ERROR";
    currentBgApiState.message = "API Fetch Error: " + (err.message || "Network Error");
    currentBgApiState.messageType = "error";
    await saveBgApiState();
  }

  isBgApiCycleInProgress = false;
  await scheduleNextBgApiCycle();
}

// WEBPAGE DOM AUTOMATION CYCLE
async function executeAutomationCycle() {
  if (isCycleInProgress) return;
  isCycleInProgress = true;

  try {
    await getAutoState();

    if (!currentAutoState.running) {
      isCycleInProgress = false;
      return;
    }

    let targetTabId = currentAutoState.targetTabId || currentAutoState.tabId;
    let targetTab = null;

    if (targetTabId) {
      try {
        targetTab = await chrome.tabs.get(targetTabId);
      } catch (e) {
        targetTab = null;
      }
    }

    // Fallback: search for active HTTP tab if missing
    if (!targetTab) {
      const activeTabs = await chrome.tabs.query({ active: true, currentWindow: true });
      if (activeTabs && activeTabs.length > 0) {
        const candidate = activeTabs[0];
        if (candidate.url && (candidate.url.startsWith("http://") || candidate.url.startsWith("https://")) && !isUrlRestricted(candidate.url)) {
          targetTab = candidate;
          targetTabId = candidate.id;
          currentAutoState.targetTabId = targetTabId;
          currentAutoState.tabId = targetTabId;
          currentAutoState.targetTabTitle = candidate.title || "Target Tab";
          await saveAutoState();
        }
      }
    }

    // Tab closed or unavailable -> Pause automation
    if (!targetTab || !targetTabId) {
      await handleAutomationStopped("Automation paused: target tab closed.", "PAUSED");
      isCycleInProgress = false;
      return;
    }

    const tabUrl = targetTab.url || "";
    if ((!tabUrl.startsWith("http://") && !tabUrl.startsWith("https://")) || isUrlRestricted(tabUrl)) {
      await handleCycleFailure("Unsupported webpage. Automation cannot run on system pages.");
      isCycleInProgress = false;
      await scheduleNextCycle();
      return;
    }

    // Safely inject content script
    try {
      await chrome.scripting.executeScript({
        target: { tabId: targetTabId },
        files: ["content.js"]
      });
    } catch (e) {}

    const storageData = await new Promise((res) => chrome.storage.local.get(["workflows"], res));
    const workflows = storageData.workflows || [];
    const wf = workflows.find((w) => w.id === currentAutoState.workflowId);

    if (!wf) {
      await handleCycleFailure("Selected workflow no longer exists.");
      isCycleInProgress = false;
      await scheduleNextCycle();
      return;
    }

    const selectorsPayload = {
      element1: wf.elements?.element1?.cssSelector || wf.elements?.period?.cssSelector || "",
      element2: wf.elements?.element2?.cssSelector || wf.elements?.number?.cssSelector || "",
      element3: wf.elements?.element3?.cssSelector || wf.elements?.bigSmall?.cssSelector || ""
    };

    // Send message to tab content script
    const response = await new Promise((resolve) => {
      chrome.tabs.sendMessage(targetTabId, { action: "RUN_WORKFLOW", selectors: selectorsPayload }, (resp) => {
        if (chrome.runtime.lastError) {
          resolve({ success: false, error: "Workflow cannot run on this page." });
        } else {
          resolve(resp || { success: false, error: "Workflow execution failed." });
        }
      });
    });

    if (!response || response.success === false) {
      const errMsg = (response && response.error) ? response.error : "Workflow cannot run on this page.";
      await handleCycleFailure(errMsg);
      isCycleInProgress = false;
      await scheduleNextCycle();
      return;
    }

    if (response.success === true && response.data) {
      const liveData = response.data;
      const el1Text = (liveData[1]?.text || "").trim();
      const el2Text = (liveData[2]?.text || "").trim();
      const el3Text = (liveData[3]?.text || "").trim();

      if (!el1Text || !el2Text || !el3Text) {
        const missingSlot = response.missingSlot || (!el1Text ? 1 : (!el2Text ? 2 : 3));
        const namesMap = { 1: "Element 1", 2: "Element 2", 3: "Element 3" };
        const missingName = namesMap[missingSlot] || "Element";
        await handleCycleFailure(missingName + " not found.");
        isCycleInProgress = false;
        await scheduleNextCycle();
        return;
      }

      // Duplicate Period Protection - DO NOT send duplicate rows to Google Sheets
      if (currentAutoState.lastSubmittedPeriod && el1Text === currentAutoState.lastSubmittedPeriod) {
        const nowStr = formatDateTime();
        currentAutoState.lastRun = nowStr;
        currentAutoState.lastPeriod = el1Text;
        currentAutoState.status = "RUNNING";
        currentAutoState.message = "Duplicate period skipped (" + el1Text + ").";
        currentAutoState.messageType = "info";
        await saveAutoState();

        isCycleInProgress = false;
        await scheduleNextCycle();
        return;
      }

      const payload = {
        element1: {
          text: el1Text,
          tagName: liveData[1]?.tagName || "",
          cssSelector: liveData[1]?.cssSelector || ""
        },
        element2: {
          text: el2Text,
          tagName: liveData[2]?.tagName || "",
          cssSelector: liveData[2]?.cssSelector || ""
        },
        element3: {
          text: el3Text,
          tagName: liveData[3]?.tagName || "",
          cssSelector: liveData[3]?.cssSelector || ""
        }
      };

      try {
        const sheetsResponse = await fetch(GOOGLE_APPS_SCRIPT_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          redirect: "follow",
          body: JSON.stringify(payload)
        });

        let responseJson = {};
        try {
          responseJson = await sheetsResponse.json();
        } catch (e) {}

        const nowStr = formatDateTime();
        if (sheetsResponse.ok || responseJson.success) {
          currentAutoState.successfulRuns += 1;
          currentAutoState.lastRun = nowStr;
          currentAutoState.lastSubmittedPeriod = el1Text;
          currentAutoState.lastPeriod = el1Text;
          currentAutoState.status = "RUNNING";
          currentAutoState.message = "Data saved to Google Sheets at " + nowStr;
          currentAutoState.messageType = "success";
          await saveAutoState();
        } else {
          await handleCycleFailure(responseJson.message || "Google Sheets upload failed.");
        }
      } catch (err) {
        await handleCycleFailure("Google Sheets upload failed: Network Error");
      }
    }
  } catch (cycleErr) {
    console.error("Automation cycle error:", cycleErr);
    await handleCycleFailure("Cycle error: " + (cycleErr.message || "Unknown error"));
  }

  isCycleInProgress = false;
  await scheduleNextCycle();
}

// Alarm Listener
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    executeAutomationCycle();
  } else if (alarm.name === BG_API_ALARM_NAME) {
    executeBgApiCycle();
  }
});

// Target Tab Closed Listener
chrome.tabs.onRemoved.addListener((tabId) => {
  if (currentAutoState.running && (currentAutoState.targetTabId === tabId || currentAutoState.tabId === tabId)) {
    handleAutomationStopped("Automation paused: target tab closed.", "PAUSED");
  }
});

// Message Listeners
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "GET_AUTOMATION_STATUS" || request.action === "GET_BG_API_STATUS") {
    Promise.all([getAutoState(), getBgApiState()]).then(([domState, bgState]) => {
      sendResponse({
        success: true,
        state: domState,
        automationState: domState,
        bgApiState: bgState
      });
    });
    return true;
  }

  if (request.action === "TEST_API") {
    const { apiUrl, method } = request;
    fetch(apiUrl, { method: method || "GET", headers: { "Accept": "application/json" } })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json) => {
        sendResponse({ success: true, data: json });
      })
      .catch((err) => {
        sendResponse({ success: false, error: err.message || "Failed to fetch API" });
      });
    return true;
  }

  // START BACKGROUND API AUTOMATION
  if (request.action === "START_BG_API_AUTOMATION" || request.action === "START_BACKGROUND_AUTOMATION") {
    const { apiUrl, method, interval, mapping } = request;

    if (!apiUrl) {
      sendResponse({ success: false, message: "Please provide a valid API URL." });
      return true;
    }

    const intervalMs = Math.max(30000, parseInt(interval || "30000", 10));
    const intervalSecs = Math.round(intervalMs / 1000);

    currentBgApiState = {
      ...DEFAULT_BG_API_STATE,
      running: true,
      apiUrl: apiUrl,
      method: method || "GET",
      interval: intervalMs,
      intervalSecs: intervalSecs,
      mapping: mapping || { period: "period", number: "number", bigSmall: "bigSmall" },
      status: "RUNNING",
      message: "Background API automation started.",
      messageType: "active",
      successfulRuns: 0,
      failedRuns: 0,
      lastPeriod: "-",
      lastRun: "-",
      nextRun: "-",
      nextRunTime: null,
      lastSubmittedPeriod: ""
    };

    saveBgApiState().then(() => {
      sendResponse({ success: true, state: currentBgApiState });
      executeBgApiCycle();
    });

    return true;
  }

  // STOP BACKGROUND API AUTOMATION
  if (request.action === "STOP_BG_API_AUTOMATION" || request.action === "STOP_BACKGROUND_AUTOMATION") {
    currentBgApiState.running = false;
    currentBgApiState.status = "STOPPED";
    currentBgApiState.message = "Background API automation stopped.";
    currentBgApiState.messageType = "info";
    currentBgApiState.nextRunTime = null;
    currentBgApiState.nextRun = "-";

    clearBgApiSchedules().then(() => {
      saveBgApiState().then(() => {
        sendResponse({ success: true, state: currentBgApiState });
      });
    });
    return true;
  }

  // WEBPAGE DOM MODE START
  if (request.action === "START_AUTOMATION") {
    const { workflowId, interval, intervalSecs, targetTabId, tabId, workflowName } = request;

    const effectiveTabId = targetTabId || tabId;
    const requestedSecs = intervalSecs || (interval ? Math.round(parseInt(interval, 10) / 1000) : 30);
    const safeIntervalSecs = Math.max(30, requestedSecs);
    const safeIntervalMs = safeIntervalSecs * 1000;

    chrome.tabs.get(effectiveTabId, async (tab) => {
      if (chrome.runtime.lastError || !tab) {
        sendResponse({ success: false, message: "Target tab closed or unavailable." });
        return;
      }

      // Clear any existing alarm to avoid duplicates
      await clearAllSchedules();

      currentAutoState = {
        ...DEFAULT_AUTO_STATE,
        running: true,
        workflowId: workflowId,
        workflowName: workflowName || "Workflow",
        targetTabId: effectiveTabId,
        tabId: effectiveTabId,
        targetTabTitle: tab.title || "Target Tab",
        interval: safeIntervalMs,
        intervalSecs: safeIntervalSecs,
        status: "RUNNING",
        message: "Automation started for " + (workflowName || "Workflow"),
        messageType: "active",
        successfulRuns: 0,
        failedRuns: 0,
        lastRun: "-",
        nextRun: "-",
        nextRunTime: null,
        lastSubmittedPeriod: "",
        lastPeriod: "-"
      };

      await saveAutoState();
      sendResponse({ success: true, state: currentAutoState });
      executeAutomationCycle();
    });

    return true;
  }

  // WEBPAGE DOM MODE STOP
  if (request.action === "STOP_AUTOMATION") {
    handleAutomationStopped("Automation stopped.", "STOPPED").then(() => {
      sendResponse({ success: true, state: currentAutoState });
    });
    return true;
  }
});

// Service Worker Restoration / Startup logic
async function resumeIfNeeded() {
  await Promise.all([getAutoState(), getBgApiState()]);

  // Resume Webpage DOM Mode if running
  if (currentAutoState.running) {
    const targetTabId = currentAutoState.targetTabId || currentAutoState.tabId;
    if (targetTabId) {
      chrome.tabs.get(targetTabId, async (tab) => {
        if (chrome.runtime.lastError || !tab) {
          await handleAutomationStopped("Automation paused: target tab closed.", "PAUSED");
        } else {
          chrome.alarms.get(ALARM_NAME, async (alarm) => {
            if (!alarm) {
              await setupAlarm(currentAutoState.intervalSecs || 30);
            }
          });
          const now = Date.now();
          if (!currentAutoState.nextRunTime || currentAutoState.nextRunTime <= now) {
            executeAutomationCycle();
          } else {
            await scheduleNextCycle();
          }
        }
      });
    } else {
      await handleAutomationStopped("Automation paused: target tab closed.", "PAUSED");
    }
  }

  // Resume Background API Mode if running
  if (currentBgApiState.running) {
    chrome.alarms.get(BG_API_ALARM_NAME, async (alarm) => {
      if (!alarm) {
        await setupBgApiAlarm(currentBgApiState.intervalSecs || 30);
      }
    });
    const now = Date.now();
    if (!currentBgApiState.nextRunTime || currentBgApiState.nextRunTime <= now) {
      executeBgApiCycle();
    } else {
      await scheduleNextBgApiCycle();
    }
  }
}

chrome.runtime.onInstalled.addListener(() => {
  resumeIfNeeded();
});

chrome.runtime.onStartup.addListener(() => {
  resumeIfNeeded();
});

resumeIfNeeded();
