import React, { useState, useEffect } from "react";
import JSZip from "jszip";
import {
  MousePointer,
  Download,
  Copy,
  Check,
  Code2,
  Sparkles,
  AlertCircle,
  FileText,
  FolderKanban,
  Trash2,
  Play,
  Send,
  Plus,
  Server,
  Square,
  RefreshCw,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Globe,
  Smartphone
} from "lucide-react";

// Synchronized file contents for ZIP generation and Code Viewer
const FILES = {
  "manifest.json": `{
  "manifest_version": 3,
  "name": "My Automation App",
  "version": "1.3.0",
  "description": "Capture 3 webpage elements, save reusable automation workflows, and send data to Google Sheets.",
  "permissions": [
    "activeTab",
    "scripting",
    "storage",
    "tabs",
    "alarms"
  ],
  "background": {
    "service_worker": "background.js"
  },
  "host_permissions": [
    "http://*/*",
    "https://*/*",
    "https://script.google.com/*",
    "https://script.googleusercontent.com/*"
  ],
  "content_scripts": [
    {
      "matches": ["http://*/*", "https://*/*"],
      "js": ["content.js"],
      "run_at": "document_idle"
    }
  ],
  "action": {
    "default_popup": "popup.html",
    "default_title": "My Automation App"
  }
}`,

  "background.js": `// background.js - Background Service Worker for Manifest V3 Automation Engine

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
  status: "Stopped",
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
let autoTimeoutId = null;
let isCycleInProgress = false;

let currentBgApiState = { ...DEFAULT_BG_API_STATE };
let bgApiTimeoutId = null;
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
    chrome.storage.local.get(["automationState", "autoState"], (result) => {
      const stored = result.automationState || result.autoState;
      if (stored) {
        currentAutoState = { ...DEFAULT_AUTO_STATE, ...stored };
      } else {
        currentAutoState = { ...DEFAULT_AUTO_STATE };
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
      autoState: currentAutoState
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

function clearAllSchedules() {
  if (autoTimeoutId) {
    clearTimeout(autoTimeoutId);
    autoTimeoutId = null;
  }
  chrome.alarms.clear(ALARM_NAME, () => {});
}

function setupAlarm(intervalSecs) {
  chrome.alarms.clear(ALARM_NAME, () => {
    const periodInMinutes = Math.max(0.1, intervalSecs / 60);
    chrome.alarms.create(ALARM_NAME, {
      delayInMinutes: periodInMinutes,
      periodInMinutes: periodInMinutes
    });
  });
}

function scheduleNextCycle() {
  if (!currentAutoState.running) return;

  clearAllSchedules();

  const intervalSecs = currentAutoState.intervalSecs || Math.round((currentAutoState.interval || 30000) / 1000);
  const intervalMs = currentAutoState.interval || (intervalSecs * 1000);
  const nextRunMs = Date.now() + intervalMs;

  currentAutoState.nextRunTime = nextRunMs;
  currentAutoState.nextRun = formatDateTime(new Date(nextRunMs));
  saveAutoState();

  autoTimeoutId = setTimeout(() => {
    executeAutomationCycle();
  }, intervalMs);

  setupAlarm(intervalSecs);
}

function clearBgApiSchedules() {
  if (bgApiTimeoutId) {
    clearTimeout(bgApiTimeoutId);
    bgApiTimeoutId = null;
  }
  chrome.alarms.clear(BG_API_ALARM_NAME, () => {});
}

function setupBgApiAlarm(intervalSecs) {
  chrome.alarms.clear(BG_API_ALARM_NAME, () => {
    const periodInMinutes = Math.max(0.1, intervalSecs / 60);
    chrome.alarms.create(BG_API_ALARM_NAME, {
      delayInMinutes: periodInMinutes,
      periodInMinutes: periodInMinutes
    });
  });
}

function scheduleNextBgApiCycle() {
  if (!currentBgApiState.running) return;

  clearBgApiSchedules();

  const intervalSecs = currentBgApiState.intervalSecs || Math.round((currentBgApiState.interval || 30000) / 1000);
  const intervalMs = currentBgApiState.interval || (intervalSecs * 1000);
  const nextRunMs = Date.now() + intervalMs;

  currentBgApiState.nextRunTime = nextRunMs;
  currentBgApiState.nextRun = formatDateTime(new Date(nextRunMs));
  saveBgApiState();

  bgApiTimeoutId = setTimeout(() => {
    executeBgApiCycle();
  }, intervalMs);

  setupBgApiAlarm(intervalSecs);
}

async function handleCycleFailure(errorMsg) {
  const nowStr = formatDateTime();
  currentAutoState.failedRuns += 1;
  currentAutoState.lastRun = nowStr;
  currentAutoState.status = "Error";
  currentAutoState.message = errorMsg;
  currentAutoState.messageType = "error";
  await saveAutoState();
}

async function handleAutomationStopped(stopMessage = "Automation stopped.") {
  currentAutoState.running = false;
  currentAutoState.status = "Stopped";
  currentAutoState.message = stopMessage;
  currentAutoState.messageType = stopMessage.includes("closed") || stopMessage.includes("paused") ? "error" : "info";
  currentAutoState.nextRunTime = null;
  currentAutoState.nextRun = "-";
  await saveAutoState();
  clearAllSchedules();
}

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

  clearBgApiSchedules();
  await getBgApiState();

  if (!currentBgApiState.running || !currentBgApiState.apiUrl) {
    isBgApiCycleInProgress = false;
    return;
  }

  try {
    const fetchOptions = {
      method: currentBgApiState.method || "GET",
      headers: { "Accept": "application/json" }
    };

    const apiRes = await fetch(currentBgApiState.apiUrl, fetchOptions);
    if (!apiRes.ok) {
      throw new Error("HTTP Error " + apiRes.status);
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

    if (!strPeriod || !strNumber || !strBigSmall) {
      const nowStr = formatDateTime();
      currentBgApiState.failedRuns += 1;
      currentBgApiState.lastRun = nowStr;
      currentBgApiState.status = "RUNNING";
      currentBgApiState.message = "Failed: Missing Period, Number, or Big/Small in API response.";
      currentBgApiState.messageType = "error";
      await saveBgApiState();
      isBgApiCycleInProgress = false;
      scheduleNextBgApiCycle();
      return;
    }

    if (currentBgApiState.lastSubmittedPeriod && strPeriod === currentBgApiState.lastSubmittedPeriod) {
      const nowStr = formatDateTime();
      currentBgApiState.lastRun = nowStr;
      currentBgApiState.lastPeriod = strPeriod;
      currentBgApiState.status = "RUNNING";
      currentBgApiState.message = "Duplicate period skipped (" + strPeriod + ").";
      currentBgApiState.messageType = "info";
      await saveBgApiState();
      isBgApiCycleInProgress = false;
      scheduleNextBgApiCycle();
      return;
    }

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
      currentBgApiState.status = "RUNNING";
      currentBgApiState.message = "Google Sheets upload failed.";
      currentBgApiState.messageType = "error";
    }

    await saveBgApiState();

  } catch (err) {
    const nowStr = formatDateTime();
    currentBgApiState.failedRuns += 1;
    currentBgApiState.lastRun = nowStr;
    currentBgApiState.status = "RUNNING";
    currentBgApiState.message = "API Fetch Error: " + (err.message || "Network Error");
    currentBgApiState.messageType = "error";
    await saveBgApiState();
  }

  isBgApiCycleInProgress = false;
  scheduleNextBgApiCycle();
}

// WEBPAGE DOM AUTOMATION CYCLE
async function executeAutomationCycle() {
  if (isCycleInProgress) return;
  isCycleInProgress = true;

  clearAllSchedules();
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

  if (!targetTab || !targetTabId) {
    await handleCycleFailure("No suitable webpage tab found. (Target tab closed)");
    isCycleInProgress = false;
    scheduleNextCycle();
    return;
  }

  const tabUrl = targetTab.url || "";
  if ((!tabUrl.startsWith("http://") && !tabUrl.startsWith("https://")) || isUrlRestricted(tabUrl)) {
    await handleCycleFailure("Unsupported webpage.");
    isCycleInProgress = false;
    scheduleNextCycle();
    return;
  }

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
    scheduleNextCycle();
    return;
  }

  const selectorsPayload = {
    element1: wf.elements?.element1?.cssSelector || wf.elements?.period?.cssSelector || "",
    element2: wf.elements?.element2?.cssSelector || wf.elements?.number?.cssSelector || "",
    element3: wf.elements?.element3?.cssSelector || wf.elements?.bigSmall?.cssSelector || ""
  };

  chrome.tabs.sendMessage(targetTabId, { action: "RUN_WORKFLOW", selectors: selectorsPayload }, async (response) => {
    if (chrome.runtime.lastError || !response) {
      await handleCycleFailure("Workflow cannot run on this page.");
      isCycleInProgress = false;
      scheduleNextCycle();
      return;
    }

    if (response.success === false) {
      const errMsg = response.error || "Workflow cannot run on this page.";
      await handleCycleFailure(errMsg);
      isCycleInProgress = false;
      scheduleNextCycle();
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
        scheduleNextCycle();
        return;
      }

      if (currentAutoState.lastSubmittedPeriod && el1Text === currentAutoState.lastSubmittedPeriod) {
        const nowStr = formatDateTime();
        currentAutoState.lastRun = nowStr;
        currentAutoState.status = "Running";
        currentAutoState.message = "Duplicate period skipped (" + el1Text + ").";
        currentAutoState.messageType = "info";
        await saveAutoState();

        isCycleInProgress = false;
        scheduleNextCycle();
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

        if (sheetsResponse.ok || responseJson.success) {
          const nowStr = formatDateTime();
          currentAutoState.successfulRuns += 1;
          currentAutoState.lastRun = nowStr;
          currentAutoState.lastSubmittedPeriod = el1Text;
          currentAutoState.status = "Running";
          currentAutoState.message = "Data saved to Google Sheets at " + nowStr;
          currentAutoState.messageType = "success";
          await saveAutoState();
        } else {
          await handleCycleFailure(responseJson.message || "Google Sheets upload failed.");
        }
      } catch (err) {
        await handleCycleFailure("Google Sheets upload failed.");
      }
    } else {
      await handleCycleFailure("Workflow cannot run on this page.");
    }

    isCycleInProgress = false;
    scheduleNextCycle();
  });
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    executeAutomationCycle();
  } else if (alarm.name === BG_API_ALARM_NAME) {
    executeBgApiCycle();
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  if (currentAutoState.running && (currentAutoState.targetTabId === tabId || currentAutoState.tabId === tabId)) {
    handleAutomationStopped("Automation paused: target tab closed.");
  }
});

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
        if (!res.ok) throw new Error("HTTP " + res.status);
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

  if (request.action === "START_BG_API_AUTOMATION" || request.action === "START_BACKGROUND_AUTOMATION") {
    const { apiUrl, method, interval, mapping } = request;

    if (!apiUrl) {
      sendResponse({ success: false, message: "Please provide a valid API URL." });
      return true;
    }

    const intervalMs = parseInt(interval || "30000", 10);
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

  if (request.action === "STOP_BG_API_AUTOMATION" || request.action === "STOP_BACKGROUND_AUTOMATION") {
    currentBgApiState.running = false;
    currentBgApiState.status = "STOPPED";
    currentBgApiState.message = "Background API automation stopped.";
    currentBgApiState.messageType = "info";
    currentBgApiState.nextRunTime = null;
    currentBgApiState.nextRun = "-";

    clearBgApiSchedules();
    saveBgApiState().then(() => {
      sendResponse({ success: true, state: currentBgApiState });
    });
    return true;
  }

  if (request.action === "START_AUTOMATION") {
    const { workflowId, interval, intervalSecs, targetTabId, tabId, workflowName } = request;

    if (currentAutoState.running) {
      sendResponse({ success: false, message: "DOM Automation is already running.", state: currentAutoState });
      return true;
    }

    const effectiveTabId = targetTabId || tabId;
    const effectiveIntervalMs = interval ? parseInt(interval, 10) : (parseInt(intervalSecs || "30", 10) * 1000);
    const effectiveIntervalSecs = Math.round(effectiveIntervalMs / 1000);

    chrome.tabs.get(effectiveTabId, async (tab) => {
      if (chrome.runtime.lastError || !tab) {
        sendResponse({ success: false, message: "Target tab closed or unavailable." });
        return;
      }

      currentAutoState = {
        ...DEFAULT_AUTO_STATE,
        running: true,
        workflowId: workflowId,
        workflowName: workflowName || "Workflow",
        targetTabId: effectiveTabId,
        tabId: effectiveTabId,
        targetTabTitle: tab.title || "Target Tab",
        interval: effectiveIntervalMs,
        intervalSecs: effectiveIntervalSecs,
        status: "Running",
        message: "Automation started for " + (workflowName || "Workflow"),
        messageType: "active",
        successfulRuns: 0,
        failedRuns: 0,
        lastRun: "-",
        nextRun: "-",
        nextRunTime: null,
        lastSubmittedPeriod: ""
      };

      await saveAutoState();
      sendResponse({ success: true, state: currentAutoState });
      executeAutomationCycle();
    });

    return true;
  }

  if (request.action === "STOP_AUTOMATION") {
    handleAutomationStopped("Automation stopped.").then(() => {
      sendResponse({ success: true, state: currentAutoState });
    });
    return true;
  }
});

async function resumeIfNeeded() {
  await Promise.all([getAutoState(), getBgApiState()]);

  if (currentAutoState.running) {
    const targetTabId = currentAutoState.targetTabId || currentAutoState.tabId;
    if (targetTabId) {
      chrome.tabs.get(targetTabId, (tab) => {
        if (chrome.runtime.lastError || !tab) {
          handleAutomationStopped("Automation paused: target tab closed.");
        } else {
          chrome.alarms.get(ALARM_NAME, (alarm) => {
            if (!alarm) setupAlarm(currentAutoState.intervalSecs || 30);
          });
          const now = Date.now();
          if (!currentAutoState.nextRunTime || currentAutoState.nextRunTime <= now) {
            executeAutomationCycle();
          } else {
            scheduleNextCycle();
          }
        }
      });
    } else {
      handleAutomationStopped("Automation paused: target tab closed.");
    }
  }

  if (currentBgApiState.running) {
    chrome.alarms.get(BG_API_ALARM_NAME, (alarm) => {
      if (!alarm) setupBgApiAlarm(currentBgApiState.intervalSecs || 30);
    });
    const now = Date.now();
    if (!currentBgApiState.nextRunTime || currentBgApiState.nextRunTime <= now) {
      executeBgApiCycle();
    } else {
      scheduleNextBgApiCycle();
    }
  }
}

chrome.runtime.onInstalled.addListener(() => {
  resumeIfNeeded();
});

chrome.runtime.onStartup.addListener(() => {
  resumeIfNeeded();
});

resumeIfNeeded();`,

  "popup.html": `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>My Automation App</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <div class="container">
    <header>
      <h1>My Automation App</h1>
      <p class="subtitle">3-Element Web Automation</p>
    </header>

    <div class="controls">
      <button id="startBtn" class="btn btn-primary">Start Element Picker</button>
      <button id="stopBtn" class="btn btn-secondary" disabled>Stop Picker</button>
    </div>

    <div class="status-bar">
      <div id="statusCounter" class="status-counter">0/3 selected</div>
      <div id="statusMessage" class="status-message info">Ready</div>
    </div>

    <div class="elements-grid">
      <!-- Element 1 Card -->
      <div class="element-card" id="cardEl1">
        <div class="card-header">
          <span class="card-title">Element 1</span>
          <div class="card-actions">
            <button class="btn-select-slot btn-xs" data-slot="1">Select Element 1</button>
            <button class="btn-clear-slot btn-xs btn-danger-outline" data-slot="1" title="Clear Element 1">&times;</button>
          </div>
        </div>
        <div class="field-group">
          <label for="el1Text">Selected Text:</label>
          <textarea id="el1Text" readonly rows="2" placeholder="No Element 1 selected..."></textarea>
        </div>
        <div class="field-row">
          <div class="field-group flex-1">
            <label for="el1Tag">Tag</label>
            <input type="text" id="el1Tag" readonly placeholder="HTML Tag">
          </div>
          <div class="field-group flex-2">
            <label for="el1Selector">Selector</label>
            <input type="text" id="el1Selector" readonly placeholder="CSS Selector">
          </div>
        </div>
      </div>

      <!-- Element 2 Card -->
      <div class="element-card" id="cardEl2">
        <div class="card-header">
          <span class="card-title">Element 2</span>
          <div class="card-actions">
            <button class="btn-select-slot btn-xs" data-slot="2">Select Element 2</button>
            <button class="btn-clear-slot btn-xs btn-danger-outline" data-slot="2" title="Clear Element 2">&times;</button>
          </div>
        </div>
        <div class="field-group">
          <label for="el2Text">Selected Text:</label>
          <textarea id="el2Text" readonly rows="2" placeholder="No Element 2 selected..."></textarea>
        </div>
        <div class="field-row">
          <div class="field-group flex-1">
            <label for="el2Tag">Tag</label>
            <input type="text" id="el2Tag" readonly placeholder="HTML Tag">
          </div>
          <div class="field-group flex-2">
            <label for="el2Selector">Selector</label>
            <input type="text" id="el2Selector" readonly placeholder="CSS Selector">
          </div>
        </div>
      </div>

      <!-- Element 3 Card -->
      <div class="element-card" id="cardEl3">
        <div class="card-header">
          <span class="card-title">Element 3</span>
          <div class="card-actions">
            <button class="btn-select-slot btn-xs" data-slot="3">Select Element 3</button>
            <button class="btn-clear-slot btn-xs btn-danger-outline" data-slot="3" title="Clear Element 3">&times;</button>
          </div>
        </div>
        <div class="field-group">
          <label for="el3Text">Selected Text:</label>
          <textarea id="el3Text" readonly rows="2" placeholder="No Element 3 selected..."></textarea>
        </div>
        <div class="field-row">
          <div class="field-group flex-1">
            <label for="el3Tag">Tag</label>
            <input type="text" id="el3Tag" readonly placeholder="HTML Tag">
          </div>
          <div class="field-group flex-2">
            <label for="el3Selector">Selector</label>
            <input type="text" id="el3Selector" readonly placeholder="CSS Selector">
          </div>
        </div>
      </div>
    </div>

    <div class="actions">
      <button id="sendSheetsBtn" class="btn btn-sheets" disabled>Send 3 Elements to Google Sheets</button>
      <div class="action-row">
        <button id="saveWorkflowBtn" class="btn btn-purple" disabled>Save Workflow</button>
        <button id="copyBtn" class="btn btn-action" disabled>Copy All Data</button>
        <button id="clearBtn" class="btn btn-danger">Clear All</button>
      </div>
    </div>

    <!-- Saved Workflows Section -->
    <div class="workflows-section">
      <div class="section-header">
        <span class="section-title">Saved Workflows</span>
        <span id="workflowsCounter" class="workflows-badge">0 saved workflows</span>
      </div>
      <div id="workflowsList" class="workflows-list">
        <div class="empty-workflows">No saved workflows yet.</div>
      </div>
      <div class="section-footer">
        <button id="clearAllWorkflowsBtn" class="btn btn-xs btn-danger-outline" style="display: none;">Clear All Workflows</button>
      </div>
    </div>

    <!-- Automation Section -->
    <div class="automation-section">
      <div class="section-header">
        <span class="section-title">Automation</span>
        <span id="autoStatusBadge" class="auto-badge stopped">Stopped</span>
      </div>

      <div class="field-group">
        <label for="autoWorkflowSelect">Workflow:</label>
        <select id="autoWorkflowSelect" class="form-select">
          <option value="">-- Select Workflow --</option>
        </select>
      </div>

      <div class="field-group">
        <label for="autoIntervalSelect">Interval:</label>
        <select id="autoIntervalSelect" class="form-select">
          <option value="10">10 Seconds</option>
          <option value="30" selected>30 Seconds</option>
          <option value="60">1 Minute</option>
          <option value="300">5 Minutes</option>
        </select>
      </div>

      <div id="autoStatusCard" class="auto-status-card">
        <div class="auto-status-header">
          <span class="auto-status-label">Status:</span>
          <span id="autoStatusText" class="auto-status-value stopped">Stopped</span>
        </div>
        <div id="autoDetails" class="auto-details">
          <div class="auto-detail-row">
            <span>Successful Runs:</span>
            <strong id="autoDetailSuccess" class="stat-success">0</strong>
          </div>
          <div class="auto-detail-row">
            <span>Failed Runs:</span>
            <strong id="autoDetailFailed" class="stat-failed">0</strong>
          </div>
          <div class="auto-detail-row">
            <span>Last Run:</span>
            <strong id="autoDetailLastRun">-</strong>
          </div>
          <div class="auto-detail-row highlight-row">
            <span>Next Run:</span>
            <strong id="autoDetailNextRun" class="stat-next">-</strong>
          </div>
        </div>
        <div id="autoMessage" class="auto-message-text info">Automation stopped.</div>
      </div>

      <div class="action-row">
        <button id="startAutoBtn" class="btn btn-purple">Start Automation</button>
        <button id="stopAutoBtn" class="btn btn-secondary" disabled>Stop Automation</button>
      </div>
    </div>

    <!-- Save Workflow Modal -->
    <div id="saveWorkflowModal" class="modal-overlay" style="display: none;">
      <div class="modal-card">
        <h3>Save Workflow</h3>
        <div class="modal-field">
          <label for="workflowNameInput">Workflow Name</label>
          <input type="text" id="workflowNameInput" placeholder="e.g. 3-Element Workflow" autofocus>
        </div>
        <div class="modal-actions">
          <button id="confirmSaveWorkflowBtn" class="btn btn-primary">Save</button>
          <button id="cancelSaveWorkflowBtn" class="btn btn-secondary">Cancel</button>
        </div>
      </div>
    </div>

    <!-- Delete Single Workflow Modal -->
    <div id="deleteConfirmModal" class="modal-overlay" style="display: none;">
      <div class="modal-card">
        <h3>Delete Workflow</h3>
        <p id="deleteConfirmMsg" class="modal-text">Delete workflow?</p>
        <div class="modal-actions">
          <button id="confirmDeleteBtn" class="btn btn-danger-solid">Delete</button>
          <button id="cancelDeleteBtn" class="btn btn-secondary">Cancel</button>
        </div>
      </div>
    </div>

    <!-- Clear All Workflows Modal -->
    <div id="clearAllConfirmModal" class="modal-overlay" style="display: none;">
      <div class="modal-card">
        <h3>Clear All Workflows</h3>
        <p class="modal-text">Delete all saved workflows?</p>
        <div class="modal-actions">
          <button id="confirmClearAllWorkflowsBtn" class="btn btn-danger-solid">Clear All</button>
          <button id="cancelClearAllWorkflowsBtn" class="btn btn-secondary">Cancel</button>
        </div>
      </div>
    </div>
  </div>

  <script src="popup.js"></script>
</body>
</html>`,

  "popup.js": `// popup.js - Handles 3-element selection, workflows & Google Sheets messaging

const GOOGLE_APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbz-liDCczVjmjzZmhZs2kkf9q06GJ5VJu8g2ZsJi6oq9zppJsdy_79u4U2Ytgu44Y1N/exec";

const SLOT_NAMES = {
  1: "Element 1",
  2: "Element 2",
  3: "Element 3"
};

document.addEventListener("DOMContentLoaded", async () => {
  const startBtn = document.getElementById("startBtn");
  const stopBtn = document.getElementById("stopBtn");
  const sendSheetsBtn = document.getElementById("sendSheetsBtn");
  const copyBtn = document.getElementById("copyBtn");
  const clearBtn = document.getElementById("clearBtn");
  const saveWorkflowBtn = document.getElementById("saveWorkflowBtn");

  const statusCounter = document.getElementById("statusCounter");
  const statusMessage = document.getElementById("statusMessage");

  // Workflow Manager DOM elements
  const workflowsCounter = document.getElementById("workflowsCounter");
  const workflowsList = document.getElementById("workflowsList");
  const clearAllWorkflowsBtn = document.getElementById("clearAllWorkflowsBtn");

  // Save Workflow Modal elements
  const saveWorkflowModal = document.getElementById("saveWorkflowModal");
  const workflowNameInput = document.getElementById("workflowNameInput");
  const confirmSaveWorkflowBtn = document.getElementById("confirmSaveWorkflowBtn");
  const cancelSaveWorkflowBtn = document.getElementById("cancelSaveWorkflowBtn");

  // Delete Single Workflow Modal elements
  const deleteConfirmModal = document.getElementById("deleteConfirmModal");
  const deleteConfirmMsg = document.getElementById("deleteConfirmMsg");
  const confirmDeleteBtn = document.getElementById("confirmDeleteBtn");
  const cancelDeleteBtn = document.getElementById("cancelDeleteBtn");

  // Clear All Workflows Modal elements
  const clearAllConfirmModal = document.getElementById("clearAllConfirmModal");
  const confirmClearAllWorkflowsBtn = document.getElementById("confirmClearAllWorkflowsBtn");
  const cancelClearAllWorkflowsBtn = document.getElementById("cancelClearAllWorkflowsBtn");

  // Automation DOM elements
  const autoWorkflowSelect = document.getElementById("autoWorkflowSelect");
  const autoIntervalSelect = document.getElementById("autoIntervalSelect");
  const startAutoBtn = document.getElementById("startAutoBtn");
  const stopAutoBtn = document.getElementById("stopAutoBtn");
  const autoStatusBadge = document.getElementById("autoStatusBadge");
  const autoStatusText = document.getElementById("autoStatusText");
  const autoDetailSuccess = document.getElementById("autoDetailSuccess");
  const autoDetailFailed = document.getElementById("autoDetailFailed");
  const autoDetailLastRun = document.getElementById("autoDetailLastRun");
  const autoDetailNextRun = document.getElementById("autoDetailNextRun");
  const autoMessage = document.getElementById("autoMessage");

  // State for the 3 elements
  let elementsData = {
    1: null,
    2: null,
    3: null
  };

  // State for Workflows
  let workflows = [];
  let pendingDeleteId = null;

  // State for Automation
  let isAutomationRunning = false;
  let countdownIntervalId = null;

  let activePickingSlot = null;
  let isSequentialPicking = false;
  let isRestrictedPage = false;

  // Helper function to check if a URL is restricted
  function isUrlRestricted(url) {
    if (!url) return true;
    const restrictedPrefixes = [
      "chrome://",
      "chrome-extension://",
      "edge://",
      "about:",
      "view-source:",
      "https://chrome.google.com/webstore",
      "https://chromewebstore.google.com"
    ];
    return restrictedPrefixes.some((prefix) => url.startsWith(prefix));
  }

  // Detect restricted pages immediately on popup load
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && isUrlRestricted(tab.url)) {
    isRestrictedPage = true;
    startBtn.disabled = true;
    startBtn.textContent = "Unavailable on this page";
    stopBtn.disabled = true;
    if (sendSheetsBtn) sendSheetsBtn.disabled = true;
    if (saveWorkflowBtn) saveWorkflowBtn.disabled = true;
    updateStatus("Cannot pick elements on this system page.", "error");
  } else {
    updateStatus("Ready", "info");
  }

  // Load saved data on popup open
  if (chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(["automationData", "threeElementsData", "pickerActive", "activePickingSlot", "workflows"], (result) => {
      if (result.automationData) {
        elementsData = { ...elementsData, ...result.automationData };
      } else if (result.threeElementsData) {
        elementsData = { ...elementsData, ...result.threeElementsData };
      }
      if (result.workflows && Array.isArray(result.workflows)) {
        workflows = result.workflows;
      }
      if (result.pickerActive && !isRestrictedPage && result.activePickingSlot) {
        activePickingSlot = result.activePickingSlot;
        setPickerStateUI(true);
      }
      renderUI();
      renderWorkflows();
    });
  }

  // Listen for messages sent from content.js
  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message) => {
      if (message.action === "ELEMENT_SELECTED") {
        const slot = message.slot || activePickingSlot || 1;
        elementsData[slot] = message.data;

        renderUI();

        if (isSequentialPicking) {
          const nextEmptySlot = getNextEmptySlot();
          if (nextEmptySlot) {
            const capturedName = SLOT_NAMES[slot] || \`Slot \${slot}\`;
            const nextName = SLOT_NAMES[nextEmptySlot] || \`Slot \${nextEmptySlot}\`;
            updateStatus(\`\${capturedName} captured! Next: Select \${nextName}...\`, "active");
            setTimeout(() => {
              startPickingForSlot(nextEmptySlot, true);
            }, 300);
          } else {
            isSequentialPicking = false;
            activePickingSlot = null;
            setPickerStateUI(false);
            updateStatus("3/3 elements selected", "success");
          }
        } else {
          activePickingSlot = null;
          setPickerStateUI(false);
          const count = getSelectedCount();
          const slotName = SLOT_NAMES[slot] || \`Slot \${slot}\`;
          if (count === 3) {
            updateStatus("3/3 elements selected", "success");
          } else {
            updateStatus(\`\${slotName} selected successfully!\`, "success");
          }
        }
      } else if (message.action === "PICKER_STOPPED") {
        isSequentialPicking = false;
        activePickingSlot = null;
        setPickerStateUI(false);
        if (!isRestrictedPage) {
          updateStatus("Element picker stopped.", "info");
        }
      }
    });
  }

  function getNextEmptySlot() {
    for (let i = 1; i <= 3; i++) {
      if (!elementsData[i] || (!elementsData[i].text && !elementsData[i].cssSelector)) return i;
    }
    return null;
  }

  function getSelectedCount() {
    let count = 0;
    for (let i = 1; i <= 3; i++) {
      if (elementsData[i] && (elementsData[i].text || elementsData[i].tagName || elementsData[i].cssSelector)) {
        count++;
      }
    }
    return count;
  }

  function escapeHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function buildPayload() {
    return {
      element1: {
        text: (elementsData[1]?.text || "").trim(),
        tagName: elementsData[1]?.tagName || "",
        cssSelector: elementsData[1]?.cssSelector || ""
      },
      element2: {
        text: (elementsData[2]?.text || "").trim(),
        tagName: elementsData[2]?.tagName || "",
        cssSelector: elementsData[2]?.cssSelector || ""
      },
      element3: {
        text: (elementsData[3]?.text || "").trim(),
        tagName: elementsData[3]?.tagName || "",
        cssSelector: elementsData[3]?.cssSelector || ""
      }
    };
  }

  function renderUI() {
    const count = getSelectedCount();

    if (statusCounter) {
      statusCounter.innerText = \`\${count}/3 elements selected\`;
    }

    for (let i = 1; i <= 3; i++) {
      const data = elementsData[i];
      const textEl = document.getElementById(\`el\${i}Text\`);
      const tagEl = document.getElementById(\`el\${i}Tag\`);
      const selectorEl = document.getElementById(\`el\${i}Selector\`);
      const cardEl = document.getElementById(\`cardEl\${i}\`);

      if (textEl) textEl.value = data?.text || "";
      if (tagEl) tagEl.value = data?.tagName || "";
      if (selectorEl) selectorEl.value = data?.cssSelector || "";

      if (cardEl) {
        if (activePickingSlot === i) {
          cardEl.classList.add("active-picking");
        } else {
          cardEl.classList.remove("active-picking");
        }

        if (data && (data.text || data.tagName || data.cssSelector)) {
          cardEl.classList.add("has-data");
        } else {
          cardEl.classList.remove("has-data");
        }
      }
    }

    if (sendSheetsBtn) sendSheetsBtn.disabled = count !== 3 || isRestrictedPage;
    if (saveWorkflowBtn) saveWorkflowBtn.disabled = count !== 3 || isRestrictedPage;
    if (copyBtn) copyBtn.disabled = count === 0;

    if (chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ automationData: elementsData });
    }
  }

  function renderWorkflows() {
    if (workflowsCounter) {
      const count = workflows.length;
      workflowsCounter.textContent = \`\${count} saved workflow\${count === 1 ? "" : "s"}\`;
    }

    populateAutoWorkflowDropdown();

    if (!workflowsList) return;

    if (workflows.length === 0) {
      workflowsList.innerHTML = \`<div class="empty-workflows">No saved workflows yet.</div>\`;
      if (clearAllWorkflowsBtn) clearAllWorkflowsBtn.style.display = "none";
      return;
    }

    if (clearAllWorkflowsBtn) clearAllWorkflowsBtn.style.display = "inline-block";

    workflowsList.innerHTML = workflows.map((wf) => {
      return \`
        <div class="workflow-card">
          <div class="workflow-card-top">
            <span class="workflow-name">\${escapeHtml(wf.name)}</span>
            <div class="workflow-card-actions">
              <button class="btn btn-xs btn-primary btn-run-wf" data-id="\${wf.id}">Run</button>
              <button class="btn btn-xs btn-sheets btn-run-send-wf" data-id="\${wf.id}">Run & Send</button>
              <button class="btn btn-xs btn-danger-outline btn-delete-wf" data-id="\${wf.id}">Delete</button>
            </div>
          </div>
        </div>
      \`;
    }).join("");

    workflowsList.querySelectorAll(".btn-run-wf").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const id = e.target.getAttribute("data-id");
        runWorkflow(id);
      });
    });

    workflowsList.querySelectorAll(".btn-run-send-wf").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const id = e.target.getAttribute("data-id");
        runAndSendWorkflow(id);
      });
    });

    workflowsList.querySelectorAll(".btn-delete-wf").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const id = e.target.getAttribute("data-id");
        const wf = workflows.find((w) => w.id === id);
        if (wf) {
          pendingDeleteId = id;
          if (deleteConfirmMsg) {
            deleteConfirmMsg.textContent = \`Delete workflow "\${wf.name}"?\`;
          }
          if (deleteConfirmModal) {
            deleteConfirmModal.style.display = "flex";
          }
        }
      });
    });
  }

  if (saveWorkflowBtn) {
    saveWorkflowBtn.addEventListener("click", () => {
      const count = getSelectedCount();
      if (count !== 3) {
        updateStatus("Please select all 3 elements before saving.", "error");
        return;
      }
      if (saveWorkflowModal) {
        saveWorkflowModal.style.display = "flex";
        if (workflowNameInput) {
          workflowNameInput.value = "";
          workflowNameInput.focus();
        }
      }
    });
  }

  if (confirmSaveWorkflowBtn) {
    confirmSaveWorkflowBtn.addEventListener("click", () => {
      let name = workflowNameInput ? workflowNameInput.value.trim() : "";
      if (!name) {
        name = \`Workflow \${workflows.length + 1}\`;
      }

      const newWorkflow = {
        id: \`wf-\${Date.now()}-\${Math.floor(Math.random() * 10000)}\`,
        name: name,
        createdAt: new Date().toISOString(),
        elements: {
          element1: {
            text: elementsData[1]?.text || "",
            tagName: elementsData[1]?.tagName || "",
            cssSelector: elementsData[1]?.cssSelector || ""
          },
          element2: {
            text: elementsData[2]?.text || "",
            tagName: elementsData[2]?.tagName || "",
            cssSelector: elementsData[2]?.cssSelector || ""
          },
          element3: {
            text: elementsData[3]?.text || "",
            tagName: elementsData[3]?.tagName || "",
            cssSelector: elementsData[3]?.cssSelector || ""
          }
        }
      };

      workflows.push(newWorkflow);

      if (chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ workflows: workflows });
      }

      if (saveWorkflowModal) saveWorkflowModal.style.display = "none";
      renderWorkflows();
      updateStatus(\`Workflow "\${name}" saved!\`, "success");
    });
  }

  if (cancelSaveWorkflowBtn) {
    cancelSaveWorkflowBtn.addEventListener("click", () => {
      if (saveWorkflowModal) saveWorkflowModal.style.display = "none";
    });
  }

  if (confirmDeleteBtn) {
    confirmDeleteBtn.addEventListener("click", () => {
      if (pendingDeleteId) {
        const wf = workflows.find((w) => w.id === pendingDeleteId);
        const name = wf ? wf.name : "Workflow";
        workflows = workflows.filter((w) => w.id !== pendingDeleteId);
        pendingDeleteId = null;

        if (chrome.storage && chrome.storage.local) {
          chrome.storage.local.set({ workflows: workflows });
        }

        renderWorkflows();
        updateStatus(\`Deleted workflow "\${name}".\`, "info");
      }
      if (deleteConfirmModal) deleteConfirmModal.style.display = "none";
    });
  }

  if (cancelDeleteBtn) {
    cancelDeleteBtn.addEventListener("click", () => {
      pendingDeleteId = null;
      if (deleteConfirmModal) deleteConfirmModal.style.display = "none";
    });
  }

  if (clearAllWorkflowsBtn) {
    clearAllWorkflowsBtn.addEventListener("click", () => {
      if (workflows.length === 0) return;
      if (clearAllConfirmModal) clearAllConfirmModal.style.display = "flex";
    });
  }

  if (confirmClearAllWorkflowsBtn) {
    confirmClearAllWorkflowsBtn.addEventListener("click", () => {
      workflows = [];
      if (chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ workflows: [] });
      }
      renderWorkflows();
      updateStatus("Cleared all saved workflows.", "info");
      if (clearAllConfirmModal) clearAllConfirmModal.style.display = "none";
    });
  }

  if (cancelClearAllWorkflowsBtn) {
    cancelClearAllWorkflowsBtn.addEventListener("click", () => {
      if (clearAllConfirmModal) clearAllConfirmModal.style.display = "none";
    });
  }

  function runWorkflow(workflowId) {
    return new Promise(async (resolve) => {
      const wf = workflows.find((w) => w.id === workflowId);
      if (!wf) {
        updateStatus("Workflow not found.", "error");
        resolve(false);
        return;
      }

      updateStatus("Workflow running...", "active");

      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!activeTab || !activeTab.id || isUrlRestricted(activeTab.url)) {
        updateStatus("Workflow cannot run on this page.", "error");
        resolve(false);
        return;
      }

      try {
        await chrome.scripting.executeScript({
          target: { tabId: activeTab.id },
          files: ["content.js"]
        });
      } catch (e) {}

      const selectorsPayload = {
        element1: wf.elements?.element1?.cssSelector || wf.elements?.period?.cssSelector || "",
        element2: wf.elements?.element2?.cssSelector || wf.elements?.number?.cssSelector || "",
        element3: wf.elements?.element3?.cssSelector || wf.elements?.bigSmall?.cssSelector || ""
      };

      chrome.tabs.sendMessage(activeTab.id, { action: "RUN_WORKFLOW", selectors: selectorsPayload }, (response) => {
        if (chrome.runtime.lastError || !response) {
          updateStatus("Workflow cannot run on this page.", "error");
          resolve(false);
          return;
        }

        if (response.success === false) {
          updateStatus(response.error || "Workflow execution failed.", "error");
          resolve(false);
          return;
        }

        if (response.success === true && response.data) {
          elementsData[1] = response.data[1] || null;
          elementsData[2] = response.data[2] || null;
          elementsData[3] = response.data[3] || null;

          renderUI();

          const v1 = response.data[1]?.text || "";
          const v2 = response.data[2]?.text || "";
          const v3 = response.data[3]?.text || "";

          updateStatus(\`Workflow completed.\\nElement 1 = \${v1}\\nElement 2 = \${v2}\\nElement 3 = \${v3}\`, "success");
          resolve(true);
        } else {
          updateStatus("Workflow execution failed.", "error");
          resolve(false);
        }
      });
    });
  }

  async function runAndSendWorkflow(workflowId) {
    const success = await runWorkflow(workflowId);
    if (!success) return;

    const el1Text = (elementsData[1]?.text || "").trim();
    const el2Text = (elementsData[2]?.text || "").trim();
    const el3Text = (elementsData[3]?.text || "").trim();

    if (!el1Text || !el2Text || !el3Text) {
      updateStatus("Please select valid elements", "error");
      return;
    }

    updateStatus("Sending 3 elements to Google Sheets...", "active");

    const payload = buildPayload();

    try {
      const response = await fetch(GOOGLE_APPS_SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        redirect: "follow",
        body: JSON.stringify(payload)
      });

      let responseJson = {};
      try {
        responseJson = await response.json();
      } catch (e) {}

      if (response.ok || responseJson.success) {
        updateStatus("Data saved to Google Sheets successfully!", "success");
      } else {
        updateStatus(responseJson.message || "Google Sheets upload failed.", "error");
      }
    } catch (err) {
      updateStatus("Google Sheets upload failed.", "error");
    }
  }

  async function startPickingForSlot(slot, sequential = false) {
    if (isRestrictedPage) return;

    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!activeTab || !activeTab.id || isUrlRestricted(activeTab.url)) {
      isRestrictedPage = true;
      startBtn.disabled = true;
      startBtn.textContent = "Unavailable on this page";
      stopBtn.disabled = true;
      if (sendSheetsBtn) sendSheetsBtn.disabled = true;
      if (saveWorkflowBtn) saveWorkflowBtn.disabled = true;
      updateStatus("Cannot pick elements on this system page.", "error");
      return;
    }

    activePickingSlot = slot;
    isSequentialPicking = sequential;

    const slotName = SLOT_NAMES[slot] || \`Element \${slot}\`;

    const trySendMessage = () => {
      chrome.tabs.sendMessage(activeTab.id, { action: "START_PICKER", slot: slot }, async (response) => {
        if (chrome.runtime.lastError) {
          try {
            await chrome.scripting.executeScript({
              target: { tabId: activeTab.id },
              files: ["content.js"]
            });
            chrome.tabs.sendMessage(activeTab.id, { action: "START_PICKER", slot: slot }, (resp) => {
              if (chrome.runtime.lastError || !resp) {
                updateStatus("Cannot pick elements on this page.", "error");
                return;
              }
              if (resp && resp.status === "PICKER_STARTED") {
                setPickerStateUI(true);
                updateStatus(\`Picker Active! Click webpage element for \${slotName}.\`, "active");
                renderUI();
                if (chrome.storage && chrome.storage.local) {
                  chrome.storage.local.set({ pickerActive: true, activePickingSlot: slot });
                }
              }
            });
          } catch (e) {
            updateStatus("Cannot pick elements on this page.", "error");
          }
          return;
        }

        if (response && response.status === "PICKER_STARTED") {
          setPickerStateUI(true);
          updateStatus(\`Picker Active! Click webpage element for \${slotName}.\`, "active");
          renderUI();
          if (chrome.storage && chrome.storage.local) {
            chrome.storage.local.set({ pickerActive: true, activePickingSlot: slot });
          }
        }
      });
    };

    trySendMessage();
  }

  startBtn.addEventListener("click", () => {
    const nextSlot = getNextEmptySlot() || 1;
    startPickingForSlot(nextSlot, true);
  });

  document.querySelectorAll(".btn-select-slot").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const slot = parseInt(e.target.getAttribute("data-slot"), 10);
      startPickingForSlot(slot, false);
    });
  });

  document.querySelectorAll(".btn-clear-slot").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const slot = parseInt(e.target.getAttribute("data-slot"), 10);
      elementsData[slot] = null;
      renderUI();
      const slotName = SLOT_NAMES[slot] || \`Element \${slot}\`;
      updateStatus(\`Cleared \${slotName}.\`, "info");
    });
  });

  stopBtn.addEventListener("click", async () => {
    if (isRestrictedPage) return;

    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (activeTab && activeTab.id) {
      chrome.tabs.sendMessage(activeTab.id, { action: "STOP_PICKER" }, () => {
        if (chrome.runtime.lastError) {}
      });
    }
    isSequentialPicking = false;
    activePickingSlot = null;
    setPickerStateUI(false);
    renderUI();
    updateStatus("Element picker disabled.", "info");
    if (chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ pickerActive: false, activePickingSlot: null });
    }
  });

  if (sendSheetsBtn) {
    sendSheetsBtn.addEventListener("click", async () => {
      const el1Text = (elementsData[1]?.text || "").trim();
      const el2Text = (elementsData[2]?.text || "").trim();
      const el3Text = (elementsData[3]?.text || "").trim();

      if (!el1Text || !el2Text || !el3Text) {
        updateStatus("Please select valid elements", "error");
        return;
      }

      sendSheetsBtn.disabled = true;
      updateStatus("Sending 3 elements to Google Sheets...", "active");

      const payload = buildPayload();

      try {
        const response = await fetch(GOOGLE_APPS_SCRIPT_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          redirect: "follow",
          body: JSON.stringify(payload)
        });

        let responseJson = {};
        try {
          responseJson = await response.json();
        } catch (e) {}

        if (response.ok || responseJson.success) {
          updateStatus("Data saved to Google Sheets successfully!", "success");
        } else {
          updateStatus(responseJson.message || "Google Sheets upload failed.", "error");
        }
      } catch (err) {
        updateStatus("Google Sheets upload failed.", "error");
      } finally {
        sendSheetsBtn.disabled = getSelectedCount() !== 3;
      }
    });
  }

  copyBtn.addEventListener("click", () => {
    let copyTextParts = [];
    if (elementsData[1]?.text) copyTextParts.push(\`Element 1: \${elementsData[1].text}\`);
    if (elementsData[2]?.text) copyTextParts.push(\`Element 2: \${elementsData[2].text}\`);
    if (elementsData[3]?.text) copyTextParts.push(\`Element 3: \${elementsData[3].text}\`);

    const textToCopy = copyTextParts.join("\\n");
    if (!textToCopy) return;

    navigator.clipboard.writeText(textToCopy).then(() => {
      updateStatus("Copied selected values to clipboard!", "success");
    }).catch(() => {
      updateStatus("Copied to clipboard!", "success");
    });
  });

  clearBtn.addEventListener("click", () => {
    elementsData = { 1: null, 2: null, 3: null };
    renderUI();
    updateStatus("Cleared all values.", "info");

    if (chrome.storage && chrome.storage.local) {
      chrome.storage.local.remove(["automationData", "threeElementsData", "pickerActive", "activePickingSlot"]);
    }
  });

  function setPickerStateUI(isActive) {
    if (isRestrictedPage) return;
    startBtn.disabled = isActive;
    startBtn.textContent = isActive ? "Picker Running..." : "Start Element Picker";
    stopBtn.disabled = !isActive;
  }

  function updateStatus(text, type) {
    statusMessage.textContent = text;
    statusMessage.className = "status-message";
    if (type) {
      statusMessage.classList.add(type);
    }
  }

  function populateAutoWorkflowDropdown() {
    if (!autoWorkflowSelect) return;
    const previousValue = autoWorkflowSelect.value;
    autoWorkflowSelect.innerHTML = "";

    if (workflows.length === 0) {
      autoWorkflowSelect.innerHTML = \`<option value="">-- No saved workflows --</option>\`;
      autoWorkflowSelect.disabled = true;
      if (startAutoBtn && !isAutomationRunning) {
        startAutoBtn.disabled = true;
      }
      return;
    }

    autoWorkflowSelect.disabled = isAutomationRunning;
    if (startAutoBtn && !isAutomationRunning) {
      startAutoBtn.disabled = isRestrictedPage;
    }

    workflows.forEach((wf) => {
      const opt = document.createElement("option");
      opt.value = wf.id;
      opt.textContent = wf.name;
      autoWorkflowSelect.appendChild(opt);
    });

    if (previousValue && workflows.some((w) => w.id === previousValue)) {
      autoWorkflowSelect.value = previousValue;
    } else if (workflows.length > 0) {
      autoWorkflowSelect.value = workflows[0].id;
    }
  }

  function updateAutoMessage(text, type) {
    if (!autoMessage) return;
    autoMessage.textContent = text || "";
    autoMessage.className = "auto-message-text";
    if (type) {
      autoMessage.classList.add(type);
    }
  }

  function updatePopupAutoUI(state) {
    if (!state) return;

    isAutomationRunning = !!state.running;

    if (startAutoBtn) startAutoBtn.disabled = isAutomationRunning || isRestrictedPage || workflows.length === 0;
    if (stopAutoBtn) stopAutoBtn.disabled = !isAutomationRunning;
    if (autoWorkflowSelect) autoWorkflowSelect.disabled = isAutomationRunning;
    if (autoIntervalSelect) autoIntervalSelect.disabled = isAutomationRunning;

    const statusStr = state.status || (isAutomationRunning ? "Running" : "Stopped");
    const statusClass = statusStr.toLowerCase();

    if (autoStatusBadge) {
      autoStatusBadge.textContent = statusStr;
      autoStatusBadge.className = "auto-badge " + statusClass;
    }
    if (autoStatusText) {
      autoStatusText.textContent = statusStr;
      autoStatusText.className = "auto-status-value " + statusClass;
    }

    if (autoDetailSuccess) autoDetailSuccess.textContent = String(state.successfulRuns || 0);
    if (autoDetailFailed) autoDetailFailed.textContent = String(state.failedRuns || 0);
    if (autoDetailLastRun) autoDetailLastRun.textContent = state.lastRun || "-";

    if (state.workflowId && autoWorkflowSelect && workflows.some((w) => w.id === state.workflowId)) {
      autoWorkflowSelect.value = state.workflowId;
    }
    if (state.intervalSecs && autoIntervalSelect) {
      autoIntervalSelect.value = String(state.intervalSecs);
    }

    updateAutoMessage(state.message, state.messageType || (isAutomationRunning ? "active" : "info"));

    if (countdownIntervalId) {
      clearInterval(countdownIntervalId);
      countdownIntervalId = null;
    }

    if (isAutomationRunning && state.nextRunTime) {
      const updateCountdown = () => {
        const remainingMs = state.nextRunTime - Date.now();
        const secs = Math.ceil(remainingMs / 1000);
        if (secs <= 0) {
          if (autoDetailNextRun) autoDetailNextRun.textContent = "Running now...";
        } else {
          if (autoDetailNextRun) {
            autoDetailNextRun.textContent = secs + (secs === 1 ? " second" : " seconds");
          }
        }
      };

      updateCountdown();
      countdownIntervalId = setInterval(updateCountdown, 1000);
    } else {
      if (autoDetailNextRun) autoDetailNextRun.textContent = "-";
    }
  }

  function syncAutomationStatus() {
    chrome.runtime.sendMessage({ action: "GET_AUTOMATION_STATUS" }, (response) => {
      if (chrome.runtime.lastError) return;
      if (response && response.state) {
        updatePopupAutoUI(response.state);
      }
    });
  }

  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message) => {
      if (message.action === "AUTO_STATE_UPDATED" && message.state) {
        updatePopupAutoUI(message.state);
      }
    });
  }

  syncAutomationStatus();

  if (startAutoBtn) {
    startAutoBtn.addEventListener("click", async () => {
      if (isAutomationRunning) {
        updateAutoMessage("Automation is already running.", "info");
        return;
      }

      if (workflows.length === 0) {
        updateAutoMessage("Please save at least one workflow first.", "error");
        return;
      }

      const selectedWfId = autoWorkflowSelect ? autoWorkflowSelect.value : "";
      if (!selectedWfId) {
        updateAutoMessage("Please select a workflow.", "error");
        return;
      }

      const wf = workflows.find((w) => w.id === selectedWfId);
      if (!wf) {
        updateAutoMessage("Selected workflow not found.", "error");
        return;
      }

      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!activeTab || !activeTab.id || isUrlRestricted(activeTab.url)) {
        updateAutoMessage("Workflow cannot run on this page.", "error");
        if (autoStatusBadge) {
          autoStatusBadge.textContent = "Error";
          autoStatusBadge.className = "auto-badge error";
        }
        if (autoStatusText) {
          autoStatusText.textContent = "Error";
          autoStatusText.className = "auto-status-value error";
        }
        return;
      }

      updateAutoMessage("Validating webpage elements...", "active");

      try {
        await chrome.scripting.executeScript({
          target: { tabId: activeTab.id },
          files: ["content.js"]
        });
      } catch (e) {}

      const selectorsPayload = {
        element1: wf.elements?.element1?.cssSelector || wf.elements?.period?.cssSelector || "",
        element2: wf.elements?.element2?.cssSelector || wf.elements?.number?.cssSelector || "",
        element3: wf.elements?.element3?.cssSelector || wf.elements?.bigSmall?.cssSelector || ""
      };

      chrome.tabs.sendMessage(activeTab.id, { action: "RUN_WORKFLOW", selectors: selectorsPayload }, (response) => {
        if (chrome.runtime.lastError || !response || response.success === false) {
          updateAutoMessage("Workflow cannot run on this page.", "error");
          if (autoStatusBadge) {
            autoStatusBadge.textContent = "Error";
            autoStatusBadge.className = "auto-badge error";
          }
          if (autoStatusText) {
            autoStatusText.textContent = "Error";
            autoStatusText.className = "auto-status-value error";
          }
          return;
        }

        const intervalSecsStr = autoIntervalSelect ? autoIntervalSelect.value : "30";
        const intervalMs = parseInt(intervalSecsStr, 10) * 1000;

        chrome.runtime.sendMessage({
          action: "START_AUTOMATION",
          workflowId: wf.id,
          workflowName: wf.name,
          interval: intervalMs,
          intervalSecs: intervalSecsStr,
          targetTabId: activeTab.id,
          tabId: activeTab.id
        }, (startResponse) => {
          if (chrome.runtime.lastError || !startResponse) {
            updateAutoMessage("Failed to communicate with background service worker.", "error");
            return;
          }
          if (startResponse.success) {
            updatePopupAutoUI(startResponse.state);
          } else {
            updateAutoMessage(startResponse.message || "Automation start failed.", "error");
          }
        });
      });
    });
  }

  if (stopAutoBtn) {
    stopAutoBtn.addEventListener("click", () => {
      chrome.runtime.sendMessage({ action: "STOP_AUTOMATION" }, (response) => {
        if (response && response.state) {
          updatePopupAutoUI(response.state);
        }
      });
    });
  }
});`,

  "content.js": `// content.js - Manages element selection and highlighting on the webpage for Element 1, Element 2 & Element 3

(function () {
  let isPickerActive = false;
  let activeSlot = 1;

  const SLOT_NAMES = {
    1: "Element 1",
    2: "Element 2",
    3: "Element 3"
  };

  let highlightBox = document.getElementById("my-auto-app-highlight-box");
  if (!highlightBox) {
    highlightBox = document.createElement("div");
    highlightBox.id = "my-auto-app-highlight-box";
    highlightBox.style.position = "absolute";
    highlightBox.style.pointerEvents = "none";
    highlightBox.style.border = "2px dashed #2563eb";
    highlightBox.style.backgroundColor = "rgba(37, 99, 235, 0.15)";
    highlightBox.style.zIndex = "999999999";
    highlightBox.style.transition = "all 0.05s ease";
    highlightBox.style.display = "none";
    highlightBox.style.borderRadius = "3px";
    document.body.appendChild(highlightBox);
  }

  let banner = document.getElementById("my-auto-app-banner");
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "my-auto-app-banner";
    banner.style.position = "fixed";
    banner.style.top = "12px";
    banner.style.left = "50%";
    banner.style.transform = "translateX(-50%)";
    banner.style.backgroundColor = "#1e293b";
    banner.style.color = "#ffffff";
    banner.style.padding = "8px 16px";
    banner.style.borderRadius = "20px";
    banner.style.fontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    banner.style.fontSize = "13px";
    banner.style.fontWeight = "600";
    banner.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.2)";
    banner.style.zIndex = "999999999";
    banner.style.display = "none";
    banner.innerText = "🎯 Element Picker Active — Click Element 1 (Press Esc to cancel)";
    document.body.appendChild(banner);
  }

  function updateBannerText(slot) {
    const name = SLOT_NAMES[slot] || \`Element \${slot}\`;
    banner.innerText = \`🎯 Element Picker Active — Click \${name} (Press Esc to cancel)\`;
  }

  function handleMouseOver(e) {
    if (!isPickerActive) return;
    const target = e.target;
    if (target === highlightBox || target === banner) return;

    const rect = target.getBoundingClientRect();
    highlightBox.style.width = rect.width + "px";
    highlightBox.style.height = rect.height + "px";
    highlightBox.style.top = (rect.top + window.scrollY) + "px";
    highlightBox.style.left = (rect.left + window.scrollX) + "px";
    highlightBox.style.display = "block";
  }

  function handleClick(e) {
    if (!isPickerActive) return;

    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) {
      e.stopImmediatePropagation();
    }

    const target = e.target;
    if (target === highlightBox || target === banner) return;

    let text = "";
    if (target.value !== undefined && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {
      text = target.value;
    }
    if (!text) {
      text = target.innerText || target.textContent || "";
    }
    text = text.trim();

    const tagName = target.tagName ? target.tagName.toUpperCase() : "";
    const cssSelector = generateCssSelector(target);

    const elementData = {
      text: text,
      tagName: tagName,
      cssSelector: cssSelector
    };

    const currentSlot = activeSlot;

    if (chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({
        action: "ELEMENT_SELECTED",
        data: elementData,
        slot: currentSlot
      });
    }

    stopPicker();
  }

  function handleKeyDown(e) {
    if (isPickerActive && e.key === "Escape") {
      stopPicker();
      if (chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ action: "PICKER_STOPPED" });
      }
    }
  }

  function generateCssSelector(el) {
    if (!(el instanceof Element)) return "";

    const escapeId = (id) => {
      if (typeof CSS !== "undefined" && CSS.escape) {
        return CSS.escape(id);
      }
      return id.replace(/([^\\w-])/g, "\\\\$1");
    };

    if (el.id && !/^\\d/.test(el.id)) {
      return \`#\${escapeId(el.id)}\`;
    }

    const path = [];
    while (el && el.nodeType === Node.ELEMENT_NODE) {
      let selector = el.nodeName.toLowerCase();

      if (el.id && !/^\\d/.test(el.id)) {
        selector = \`#\${escapeId(el.id)}\`;
        path.unshift(selector);
        break;
      } else {
        let sibling = el;
        let nth = 1;
        while ((sibling = sibling.previousElementSibling)) {
          if (sibling.nodeName.toLowerCase() === selector) {
            nth++;
          }
        }
        if (nth !== 1) {
          selector += \`:nth-of-type(\${nth})\`;
        }
      }
      path.unshift(selector);
      el = el.parentElement;
    }
    return path.join(" > ");
  }

  function startPicker(slot = 1) {
    activeSlot = slot;
    isPickerActive = true;
    updateBannerText(slot);
    banner.style.display = "block";

    document.addEventListener("mouseover", handleMouseOver, true);
    document.addEventListener("click", handleClick, true);
    document.addEventListener("keydown", handleKeyDown, true);
  }

  function stopPicker() {
    isPickerActive = false;
    highlightBox.style.display = "none";
    banner.style.display = "none";

    document.removeEventListener("mouseover", handleMouseOver, true);
    document.removeEventListener("click", handleClick, true);
    document.removeEventListener("keydown", handleKeyDown, true);

    if (chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ pickerActive: false });
    }
  }

  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.action === "START_PICKER") {
        const slotToPick = request.slot || 1;
        startPicker(slotToPick);
        sendResponse({ status: "PICKER_STARTED", slot: slotToPick });
      } else if (request.action === "STOP_PICKER") {
        stopPicker();
        sendResponse({ status: "PICKER_STOPPED" });
      } else if (request.action === "RUN_WORKFLOW") {
        const selectors = request.selectors || {};
        const results = {};
        let missingSlot = null;

        const slotKeys = {
          1: selectors.element1 || selectors.period || selectors[1],
          2: selectors.element2 || selectors.number || selectors[2],
          3: selectors.element3 || selectors.bigSmall || selectors[3]
        };

        for (let i = 1; i <= 3; i++) {
          const sel = slotKeys[i];
          if (!sel) {
            missingSlot = i;
            break;
          }
          let el = null;
          try {
            el = document.querySelector(sel);
          } catch (e) {
            el = null;
          }

          if (!el) {
            missingSlot = i;
            break;
          }

          let text = "";
          if (el.value !== undefined && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) {
            text = el.value;
          }
          if (!text) {
            text = el.innerText || el.textContent || "";
          }
          text = text.trim();

          if (!text) {
            missingSlot = i;
            break;
          }

          const tagName = el.tagName ? el.tagName.toUpperCase() : "";
          const cssSelector = generateCssSelector(el) || sel;

          results[i] = {
            text: text,
            tagName: tagName,
            cssSelector: cssSelector
          };
        }

        if (missingSlot !== null) {
          const namesMap = { 1: "Element 1", 2: "Element 2", 3: "Element 3" };
          const name = namesMap[missingSlot] || "Element";
          sendResponse({
            success: false,
            error: \`\${name} not found\`,
            missingSlot: missingSlot
          });
        } else {
          sendResponse({
            success: true,
            data: results
          });
        }
      }
      return true;
    });
  }
})();`,

  "style.css": `/* style.css - Styling for 3 Element Capture extension popup UI */

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  width: 350px;
  background-color: #f8fafc;
  color: #0f172a;
  padding: 14px;
}

.container {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

header h1 {
  font-size: 17px;
  font-weight: 700;
  color: #1e293b;
}

.subtitle {
  font-size: 11px;
  color: #64748b;
  margin-top: 2px;
}

.controls {
  display: flex;
  gap: 8px;
}

.status-bar {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.status-counter {
  font-size: 13px;
  font-weight: 700;
  color: #2563eb;
  background-color: #eff6ff;
  border: 1px solid #bfdbfe;
  padding: 6px 10px;
  border-radius: 6px;
  text-align: center;
  white-space: pre-wrap;
  line-height: 1.4;
}

.status-message {
  font-size: 11px;
  padding: 6px;
  border-radius: 6px;
  background-color: #f1f5f9;
  color: #475569;
  border: 1px solid #e2e8f0;
  text-align: center;
}

.status-message.active {
  background-color: #f0fdf4;
  color: #166534;
  border-color: #bbf7d0;
}

.status-message.success {
  background-color: #f0fdf4;
  color: #15803d;
  border-color: #bbf7d0;
}

.status-message.error {
  background-color: #fef2f2;
  color: #b91c1c;
  border-color: #fecaca;
}

.status-message.info {
  background-color: #f8fafc;
  color: #475569;
  border-color: #e2e8f0;
}

.elements-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 380px;
  overflow-y: auto;
  padding-right: 2px;
}

.element-card {
  background-color: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
  transition: all 0.2s ease;
}

.element-card.active-picking {
  border-color: #2563eb;
  box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.2);
  background-color: #f8fafc;
}

.element-card.has-data {
  border-color: #cbd5e1;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.card-title {
  font-size: 12px;
  font-weight: 700;
  color: #1e293b;
}

.card-actions {
  display: flex;
  gap: 4px;
  align-items: center;
}

.btn-xs {
  font-size: 10px;
  padding: 3px 6px;
  border-radius: 4px;
  border: 1px solid #cbd5e1;
  background-color: #f1f5f9;
  color: #334155;
  cursor: pointer;
  font-weight: 600;
  transition: all 0.15s ease;
}

.btn-xs:hover {
  background-color: #2563eb;
  color: #ffffff;
  border-color: #2563eb;
}

.btn-danger-outline {
  color: #ef4444;
  border-color: #fecaca;
  background-color: #fff5f5;
  padding: 2px 6px;
}

.btn-danger-outline:hover {
  background-color: #ef4444;
  color: #ffffff;
  border-color: #ef4444;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.field-row {
  display: flex;
  gap: 6px;
}

.flex-1 { flex: 1; }
.flex-2 { flex: 2; }

.field-group label {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #64748b;
}

.field-group textarea, .field-group input {
  width: 100%;
  padding: 5px 7px;
  font-size: 11px;
  font-family: inherit;
  background-color: #f8fafc;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  color: #0f172a;
  resize: vertical;
}

.actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 4px;
}

.action-row {
  display: flex;
  gap: 8px;
}

.btn {
  flex: 1;
  padding: 8px 12px;
  font-size: 12px;
  font-weight: 600;
  border-radius: 6px;
  border: 1px solid transparent;
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-primary {
  background-color: #2563eb;
  color: #ffffff;
}

.btn-secondary {
  background-color: #e2e8f0;
  color: #334155;
  border-color: #cbd5e1;
}

.btn-sheets {
  background-color: #0f766e;
  color: #ffffff;
  padding: 10px 12px;
  font-size: 13px;
}

.btn-action {
  background-color: #10b981;
  color: #ffffff;
}

.btn-danger {
  background-color: #f1f5f9;
  color: #ef4444;
  border-color: #e2e8f0;
}

.btn-purple {
  background-color: #7c3aed;
  color: #ffffff;
}

.btn-danger-solid {
  background-color: #dc2626;
  color: #ffffff;
}

/* Workflows Section */
.workflows-section {
  background-color: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 4px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.section-title {
  font-size: 13px;
  font-weight: 700;
  color: #1e293b;
}

.workflows-badge {
  font-size: 10px;
  font-weight: 600;
  background-color: #f1f5f9;
  color: #475569;
  padding: 2px 8px;
  border-radius: 12px;
  border: 1px solid #cbd5e1;
}

.workflows-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 200px;
  overflow-y: auto;
}

.empty-workflows {
  font-size: 11px;
  color: #94a3b8;
  text-align: center;
  padding: 12px;
  background-color: #f8fafc;
  border: 1px dashed #e2e8f0;
  border-radius: 6px;
}

.workflow-card {
  background-color: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: all 0.15s ease;
}

.workflow-card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.workflow-name {
  font-size: 12px;
  font-weight: 700;
  color: #0f172a;
}

.workflow-card-actions {
  display: flex;
  gap: 4px;
}

.section-footer {
  display: flex;
  justify-content: flex-end;
  padding-top: 2px;
}

/* Modals */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(15, 23, 42, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 99999;
  padding: 14px;
  backdrop-filter: blur(2px);
}

.modal-card {
  background-color: #ffffff;
  border-radius: 10px;
  padding: 16px;
  width: 100%;
  max-width: 320px;
  box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.2);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.modal-card h3 {
  font-size: 14px;
  font-weight: 700;
  color: #0f172a;
}

.modal-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.modal-field label {
  font-size: 11px;
  font-weight: 600;
  color: #475569;
}

.modal-field input {
  padding: 7px 10px;
  font-size: 12px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  outline: none;
}

.modal-text {
  font-size: 12px;
  color: #334155;
  line-height: 1.4;
}

.modal-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  margin-top: 4px;
}

/* Automation Section */
.automation-section {
  background-color: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 4px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.form-select {
  width: 100%;
  padding: 6px 8px;
  font-size: 11px;
  font-family: inherit;
  background-color: #f8fafc;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  color: #0f172a;
  outline: none;
  cursor: pointer;
}

.auto-badge {
  font-size: 10px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 12px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.auto-badge.stopped {
  background-color: #f1f5f9;
  color: #64748b;
  border: 1px solid #cbd5e1;
}

.auto-badge.running {
  background-color: #f0fdf4;
  color: #166534;
  border: 1px solid #bbf7d0;
}

.auto-badge.error {
  background-color: #fef2f2;
  color: #dc2626;
  border: 1px solid #fecaca;
}

.auto-status-card {
  background-color: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.auto-status-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  font-weight: 700;
}

.auto-status-label {
  color: #475569;
}

.auto-status-value.stopped {
  color: #64748b;
}

.auto-status-value.running {
  color: #16a34a;
}

.auto-status-value.error {
  color: #dc2626;
}

.auto-details {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 4px;
  border-top: 1px solid #e2e8f0;
  font-size: 11px;
}

.auto-detail-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: #475569;
}

.auto-detail-row strong {
  font-weight: 600;
  color: #0f172a;
}

.auto-detail-row.highlight-row {
  background-color: #eff6ff;
  margin: 2px -6px -2px -6px;
  padding: 4px 6px;
  border-radius: 4px;
  border: 1px solid #bfdbfe;
}

.stat-success {
  color: #16a34a !important;
}

.stat-failed {
  color: #dc2626 !important;
}

.stat-next {
  color: #2563eb !important;
}

.auto-message-text {
  font-size: 11px;
  padding: 4px 6px;
  border-radius: 4px;
  text-align: center;
  background-color: #ffffff;
  border: 1px solid #e2e8f0;
  color: #475569;
  margin-top: 2px;
}

.auto-message-text.info {
  color: #475569;
  border-color: #e2e8f0;
}

.auto-message-text.success {
  color: #15803d;
  background-color: #f0fdf4;
  border-color: #bbf7d0;
}

.auto-message-text.error {
  color: #b91c1c;
  background-color: #fef2f2;
  border-color: #fecaca;
}

.auto-message-text.active {
  color: #1d4ed8;
  background-color: #eff6ff;
  border-color: #bfdbfe;
}`
};

interface ServerWorkflow {
  id: string;
  name: string;
  targetUrl: string;
  elements: {
    element1: { cssSelector: string; tagName?: string; text?: string };
    element2: { cssSelector: string; tagName?: string; text?: string };
    element3: { cssSelector: string; tagName?: string; text?: string };
  };
  createdAt: string;
}

interface ServerAutomationState {
  running: boolean;
  workflowId: string;
  workflowName: string;
  targetUrl: string;
  intervalSecs: number;
  successfulRuns: number;
  failedRuns: number;
  lastRun: string;
  nextRunTime: number | null;
  status: "Stopped" | "Running" | "Error";
  message: string;
}

interface ServerLog {
  id: string;
  timestamp: string;
  workflowId: string;
  workflowName: string;
  status: "success" | "error";
  element1: string;
  element2: string;
  element3: string;
  error?: string;
}

export function App() {
  const [viewMode, setViewMode] = useState<"mobile_controller" | "extension_studio">("mobile_controller");

  // Server Automation State
  const [serverState, setServerState] = useState<ServerAutomationState>({
    running: false,
    workflowId: "",
    workflowName: "",
    targetUrl: "",
    intervalSecs: 30,
    successfulRuns: 0,
    failedRuns: 0,
    lastRun: "-",
    nextRunTime: null,
    status: "Stopped",
    message: "Initializing server connection..."
  });

  const [serverWorkflows, setServerWorkflows] = useState<ServerWorkflow[]>([]);
  const [serverLogs, setServerLogs] = useState<ServerLog[]>([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>("");
  const [selectedInterval, setSelectedInterval] = useState<string>("30");
  const [actionError, setActionError] = useState<string>("");
  const [actionSuccess, setActionSuccess] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Modal State for New Workflow
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [newWfName, setNewWfName] = useState<string>("");
  const [newWfUrl, setNewWfUrl] = useState<string>("");
  const [newEl1, setNewEl1] = useState<string>("");
  const [newEl2, setNewEl2] = useState<string>("");
  const [newEl3, setNewEl3] = useState<string>("");

  // Countdown timer for Next Run
  const [secondsUntilNext, setSecondsUntilNext] = useState<number | null>(null);

  // Extension Studio State
  const [activeTab, setActiveTab] = useState<keyof typeof FILES>("manifest.json");
  const [copiedFile, setCopiedFile] = useState<string | null>(null);
  const [isZipping, setIsZipping] = useState(false);

  // Poll server state every 2 seconds
  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const res = await fetch("/api/automation/status");
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.state) {
            setServerState(data.state);
            if (data.recentLogs) setServerLogs(data.recentLogs);
            if (!selectedWorkflowId && data.state.workflowId) {
              setSelectedWorkflowId(data.state.workflowId);
            }
          }
        }
      } catch (err) {}
    };

    const fetchWorkflows = async () => {
      try {
        const res = await fetch("/api/workflows");
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.workflows) {
            setServerWorkflows(data.workflows);
            if (!selectedWorkflowId && data.workflows.length > 0) {
              setSelectedWorkflowId(data.workflows[0].id);
            }
          }
        }
      } catch (err) {}
    };

    fetchStatus();
    fetchWorkflows();

    const interval = setInterval(() => {
      fetchStatus();
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  // Update countdown timer
  useEffect(() => {
    if (!serverState.running || !serverState.nextRunTime) {
      setSecondsUntilNext(null);
      return;
    }

    const updateTimer = () => {
      const remainingMs = serverState.nextRunTime! - Date.now();
      const secs = Math.max(0, Math.ceil(remainingMs / 1000));
      setSecondsUntilNext(secs);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [serverState.running, serverState.nextRunTime]);

  // Handlers for Server Automation
  const handleStartAutomation = async () => {
    if (!selectedWorkflowId) {
      setActionError("Please select a workflow to start automation.");
      return;
    }

    setActionError("");
    setActionSuccess("");
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/automation/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workflowId: selectedWorkflowId,
          intervalSecs: parseInt(selectedInterval, 10)
        })
      });

      const data = await res.json();
      if (data.success) {
        setServerState(data.state);
        setActionSuccess(data.message || "Automation started successfully!");
      } else {
        setActionError(data.message || "Failed to start automation.");
      }
    } catch (err: any) {
      setActionError("Network error starting automation.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStopAutomation = async () => {
    setActionError("");
    setActionSuccess("");
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/automation/stop", {
        method: "POST",
        headers: { "Content-Type": "application/json" }
      });

      const data = await res.json();
      if (data.success) {
        setServerState(data.state);
        setActionSuccess("Automation stopped.");
      } else {
        setActionError("Failed to stop automation.");
      }
    } catch (err) {
      setActionError("Network error stopping automation.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWfName || !newWfUrl || !newEl1 || !newEl2 || !newEl3) {
      setActionError("All fields and 3 element CSS selectors are required.");
      return;
    }

    setActionError("");
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newWfName,
          targetUrl: newWfUrl,
          elements: {
            element1: { cssSelector: newEl1 },
            element2: { cssSelector: newEl2 },
            element3: { cssSelector: newEl3 }
          }
        })
      });

      const data = await res.json();
      if (data.success && data.workflows) {
        setServerWorkflows(data.workflows);
        setSelectedWorkflowId(data.workflow.id);
        setIsCreateModalOpen(false);
        setNewWfName("");
        setNewWfUrl("");
        setNewEl1("");
        setNewEl2("");
        setNewEl3("");
        setActionSuccess(`Workflow "${data.workflow.name}" created!`);
      } else {
        setActionError(data.message || "Failed to create workflow.");
      }
    } catch (err) {
      setActionError("Failed to communicate with server.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteWorkflow = async (id: string) => {
    try {
      const res = await fetch(`/api/workflows/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success && data.workflows) {
        setServerWorkflows(data.workflows);
        if (selectedWorkflowId === id) {
          setSelectedWorkflowId(data.workflows[0]?.id || "");
        }
      }
    } catch (err) {}
  };

  // ZIP Downloader
  const handleDownloadZip = async () => {
    setIsZipping(true);
    try {
      const zip = new JSZip();
      Object.entries(FILES).forEach(([filename, content]) => {
        zip.file(filename, content);
      });
      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "My_Automation_App_Extension.zip";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("ZIP creation failed", err);
    } finally {
      setIsZipping(false);
    }
  };

  const handleCopyCode = (filename: keyof typeof FILES) => {
    navigator.clipboard.writeText(FILES[filename]);
    setCopiedFile(filename);
    setTimeout(() => setCopiedFile(null), 2000);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-purple-500/30">
      {/* App Header */}
      <header className="bg-slate-900 border-b border-slate-800 sticky top-0 z-40 px-4 py-3 shadow-md">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-br from-purple-600 to-blue-600 rounded-xl shadow-lg">
              <Server className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                My Automation App
                <span className="text-[10px] uppercase font-bold tracking-wider bg-purple-950 text-purple-400 border border-purple-800 px-2 py-0.5 rounded-full">
                  Server Automation Engine
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                Continuous Server-Side Web Automation & Background Extractor
              </p>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => setViewMode("mobile_controller")}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                viewMode === "mobile_controller"
                  ? "bg-purple-600 text-white shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Mobile Dashboard</span>
            </button>
            <button
              onClick={() => setViewMode("extension_studio")}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                viewMode === "extension_studio"
                  ? "bg-purple-600 text-white shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Extension Studio</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 md:p-6 space-y-6">
        {viewMode === "mobile_controller" ? (
          /* ======================================================== */
          /* MOBILE RESPONSIVE SERVER CONTROLLER DASHBOARD            */
          /* ======================================================== */
          <div className="space-y-6">
            {/* Action Feedback Notifications */}
            {actionError && (
              <div className="p-3 bg-red-950/80 border border-red-800 text-red-200 rounded-xl text-xs flex items-center gap-2 shadow">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}
            {actionSuccess && (
              <div className="p-3 bg-emerald-950/80 border border-emerald-800 text-emerald-200 rounded-xl text-xs flex items-center gap-2 shadow">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{actionSuccess}</span>
              </div>
            )}

            {/* Main Server Controller Card */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 md:p-6 shadow-xl space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    <Server className="w-5 h-5 text-purple-400" />
                    Server Automation Controller
                  </h2>
                  <p className="text-xs text-slate-400">
                    Runs continuously on the server even if phone is locked, app is closed, or disconnected.
                  </p>
                </div>
                <div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                      serverState.running
                        ? "bg-emerald-950 text-emerald-400 border border-emerald-800 animate-pulse"
                        : serverState.status === "Error"
                        ? "bg-red-950 text-red-400 border border-red-800"
                        : "bg-slate-800 text-slate-400 border border-slate-700"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        serverState.running
                          ? "bg-emerald-400"
                          : serverState.status === "Error"
                          ? "bg-red-400"
                          : "bg-slate-500"
                      }`}
                    />
                    Status: {serverState.status}
                  </span>
                </div>
              </div>

              {/* Form Controls */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Workflow Dropdown */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 block">Select Workflow:</label>
                  <select
                    value={selectedWorkflowId}
                    onChange={(e) => setSelectedWorkflowId(e.target.value)}
                    disabled={serverState.running}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-purple-500 disabled:opacity-50 transition"
                  >
                    {serverWorkflows.length === 0 ? (
                      <option value="">No workflows available</option>
                    ) : (
                      serverWorkflows.map((wf) => (
                        <option key={wf.id} value={wf.id}>
                          {wf.name} ({wf.targetUrl})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {/* Interval Dropdown */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 block">Interval:</label>
                  <select
                    value={selectedInterval}
                    onChange={(e) => setSelectedInterval(e.target.value)}
                    disabled={serverState.running}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-purple-500 disabled:opacity-50 transition"
                  >
                    <option value="10">10 Seconds</option>
                    <option value="30">30 Seconds</option>
                    <option value="60">1 Minute</option>
                    <option value="300">5 Minutes</option>
                  </select>
                </div>
              </div>

              {/* Status Message Banner */}
              <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 font-mono flex items-center gap-2">
                <Clock className="w-4 h-4 text-purple-400 shrink-0" />
                <span>{serverState.message || "Server ready for background execution."}</span>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  onClick={handleStartAutomation}
                  disabled={serverState.running || isSubmitting || !selectedWorkflowId}
                  className="w-full py-3 px-4 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white font-bold text-xs rounded-xl shadow-lg hover:shadow-purple-500/20 transition cursor-pointer flex items-center justify-center gap-2 active:scale-95"
                >
                  <Play className="w-4 h-4 fill-white" />
                  <span>START AUTOMATION</span>
                </button>

                <button
                  onClick={handleStopAutomation}
                  disabled={!serverState.running || isSubmitting}
                  className="w-full py-3 px-4 bg-red-600/90 hover:bg-red-600 disabled:opacity-40 text-white font-bold text-xs rounded-xl shadow-lg transition cursor-pointer flex items-center justify-center gap-2 active:scale-95"
                >
                  <Square className="w-4 h-4 fill-white" />
                  <span>STOP AUTOMATION</span>
                </button>
              </div>
            </div>

            {/* Execution Metrics Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow space-y-1">
                <span className="text-xs text-slate-400 font-medium block">Successful Runs</span>
                <strong className="text-2xl font-black text-emerald-400 block font-mono">
                  {serverState.successfulRuns || 0}
                </strong>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow space-y-1">
                <span className="text-xs text-slate-400 font-medium block">Failed Runs</span>
                <strong className="text-2xl font-black text-red-400 block font-mono">
                  {serverState.failedRuns || 0}
                </strong>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow space-y-1">
                <span className="text-xs text-slate-400 font-medium block">Last Run</span>
                <span className="text-xs font-bold text-slate-200 block font-mono truncate">
                  {serverState.lastRun || "-"}
                </span>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow space-y-1">
                <span className="text-xs text-slate-400 font-medium block">Next Run</span>
                <span className="text-xs font-bold text-purple-400 block font-mono">
                  {serverState.running
                    ? secondsUntilNext !== null
                      ? `${secondsUntilNext} second${secondsUntilNext === 1 ? "" : "s"}`
                      : "Running now..."
                    : "-"}
                </span>
              </div>
            </div>

            {/* Workflows Management Card */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <FolderKanban className="w-4 h-4 text-purple-400" />
                  Server Saved Workflows ({serverWorkflows.length})
                </h3>
                <button
                  onClick={() => setIsCreateModalOpen(true)}
                  className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white font-medium text-xs rounded-xl transition flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Workflow</span>
                </button>
              </div>

              <div className="space-y-2">
                {serverWorkflows.length === 0 ? (
                  <div className="p-4 bg-slate-950 border border-dashed border-slate-800 rounded-xl text-center text-xs text-slate-500">
                    No workflows stored on server. Click "New Workflow" to add one.
                  </div>
                ) : (
                  serverWorkflows.map((wf) => (
                    <div
                      key={wf.id}
                      className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-white flex items-center gap-2">
                          <span>{wf.name}</span>
                          <span className="text-[10px] text-slate-500 font-mono">ID: {wf.id}</span>
                        </div>
                        <div className="text-[11px] text-purple-400 font-mono truncate max-w-md flex items-center gap-1">
                          <Globe className="w-3 h-3 text-purple-400" />
                          <span>{wf.targetUrl}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono flex gap-2">
                          <span>El1: {wf.elements?.element1?.cssSelector || "-"}</span>
                          <span>El2: {wf.elements?.element2?.cssSelector || "-"}</span>
                          <span>El3: {wf.elements?.element3?.cssSelector || "-"}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => {
                            setSelectedWorkflowId(wf.id);
                            setActionSuccess(`Selected "${wf.name}" for automation.`);
                          }}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg transition cursor-pointer"
                        >
                          Select
                        </button>
                        <button
                          onClick={() => handleDeleteWorkflow(wf.id)}
                          className="p-1.5 bg-red-950/60 hover:bg-red-800 text-red-400 hover:text-white border border-red-900 rounded-lg transition cursor-pointer"
                          title="Delete Workflow"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Automation Execution Logs */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-purple-400" />
                  Recent Automation Logs
                </h3>
                <span className="text-xs text-slate-400 font-mono">
                  showing last {serverLogs.length} execution logs
                </span>
              </div>

              <div className="overflow-x-auto">
                {serverLogs.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500 bg-slate-950 border border-slate-800 rounded-xl">
                    No execution logs yet.
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 font-semibold text-[11px] uppercase tracking-wider">
                        <th className="py-2 px-3">Timestamp</th>
                        <th className="py-2 px-3">Workflow</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Element 1</th>
                        <th className="py-2 px-3">Element 2</th>
                        <th className="py-2 px-3">Element 3</th>
                        <th className="py-2 px-3">Details / Error</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono">
                      {serverLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-950/50 transition">
                          <td className="py-2 px-3 text-slate-300 whitespace-nowrap">{log.timestamp}</td>
                          <td className="py-2 px-3 text-purple-300 font-bold whitespace-nowrap">{log.workflowName}</td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                log.status === "success"
                                  ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                                  : "bg-red-950 text-red-400 border border-red-800"
                              }`}
                            >
                              {log.status}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-slate-200">{log.element1}</td>
                          <td className="py-2 px-3 text-slate-200">{log.element2}</td>
                          <td className="py-2 px-3 text-slate-200">{log.element3}</td>
                          <td className="py-2 px-3 text-slate-400 max-w-xs truncate">
                            {log.error ? <span className="text-red-400">{log.error}</span> : "Saved to Google Sheets"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* ======================================================== */
          /* EXTENSION STUDIO & ZIP DOWNLOAD VIEW                      */
          /* ======================================================== */
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-xl">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Code2 className="w-5 h-5 text-purple-400" />
                  Chrome Extension Source & Packaging
                </h2>
                <p className="text-xs text-slate-400">
                  Inspect extension files or download complete Manifest V3 package.
                </p>
              </div>

              <button
                onClick={handleDownloadZip}
                disabled={isZipping}
                className="px-4 py-2.5 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-bold text-xs rounded-xl shadow-lg transition flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isZipping ? "Generating ZIP..." : "Download Extension ZIP"}</span>
              </button>
            </div>

            {/* Code Viewer */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex gap-1 overflow-x-auto pb-1 text-xs">
                  {Object.keys(FILES).map((filename) => (
                    <button
                      key={filename}
                      onClick={() => setActiveTab(filename as keyof typeof FILES)}
                      className={`px-3 py-1.5 rounded-lg font-mono text-xs whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
                        activeTab === filename
                          ? "bg-purple-600 text-white font-semibold"
                          : "text-slate-400 hover:text-slate-200 bg-slate-950"
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{filename}</span>
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => handleCopyCode(activeTab)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-xs rounded-lg transition flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {copiedFile === activeTab ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Code</span>
                    </>
                  )}
                </button>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
                <pre className="p-4 text-xs font-mono text-slate-300 overflow-auto max-h-[500px] leading-relaxed">
                  <code>{FILES[activeTab]}</code>
                </pre>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Modal: Create Server Workflow */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateWorkflow}
            className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-md w-full space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-bold text-sm text-white">New Server Workflow</h3>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-400 hover:text-white font-bold"
              >
                &times;
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-300 block mb-1">Workflow Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. WinGo Live Data Extractor"
                  value={newWfName}
                  onChange={(e) => setNewWfName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-slate-200 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-300 block mb-1">Target Webpage URL</label>
                <input
                  type="url"
                  required
                  placeholder="https://example.com/wingo"
                  value={newWfUrl}
                  onChange={(e) => setNewWfUrl(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-slate-200 focus:outline-none focus:border-purple-500 font-mono"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-300 block mb-1">Element 1 CSS Selector</label>
                <input
                  type="text"
                  required
                  placeholder=".period-no or #period"
                  value={newEl1}
                  onChange={(e) => setNewEl1(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-slate-200 focus:outline-none focus:border-purple-500 font-mono"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-300 block mb-1">Element 2 CSS Selector</label>
                <input
                  type="text"
                  required
                  placeholder=".result-num or #number"
                  value={newEl2}
                  onChange={(e) => setNewEl2(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-slate-200 focus:outline-none focus:border-purple-500 font-mono"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-300 block mb-1">Element 3 CSS Selector</label>
                <input
                  type="text"
                  required
                  placeholder=".big-small-tag or #bigsmall"
                  value={newEl3}
                  onChange={(e) => setNewEl3(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-slate-200 focus:outline-none focus:border-purple-500 font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-xl font-medium transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-xs rounded-xl font-bold transition cursor-pointer"
              >
                Save Workflow
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default App;
