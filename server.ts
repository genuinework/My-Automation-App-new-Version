import express from "express";
import path from "path";
import fs from "fs";
import { JSDOM } from "jsdom";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(express.json());

const GOOGLE_APPS_SCRIPT_URL =
  process.env.GOOGLE_APPS_SCRIPT_URL ||
  "https://script.google.com/macros/s/AKfycbwZBBSaQpZhBawguRS7j90EWoHdsHM1BpsH5k3DjY2Q7V7qi_OUTTVMm4Vyi18gQOrH/exec";

// Types
export interface WorkflowElement {
  cssSelector: string;
  tagName?: string;
  text?: string;
}

export interface Workflow {
  id: string;
  name: string;
  targetUrl: string;
  elements: {
    element1: WorkflowElement;
    element2: WorkflowElement;
    element3: WorkflowElement;
  };
  createdAt: string;
}

export interface AutomationLog {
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

export interface AutomationState {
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

// In-Memory / File Persistent Store
let workflows: Workflow[] = [
  {
    id: "wf_wingo_default",
    name: "WinGo Data Extractor",
    targetUrl: "https://example.com/wingo",
    elements: {
      element1: { cssSelector: ".period-no", tagName: "DIV", text: "20260812001" },
      element2: { cssSelector: ".result-num", tagName: "SPAN", text: "7" },
      element3: { cssSelector: ".big-small-tag", tagName: "SPAN", text: "Big" }
    },
    createdAt: new Date().toISOString()
  }
];

let automationState: AutomationState = {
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
  message: "Server automation stopped."
};

let automationLogs: AutomationLog[] = [];
let workerTimeoutId: NodeJS.Timeout | null = null;
let isCycleExecuting = false;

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

function addLog(log: Omit<AutomationLog, "id">) {
  const newLog: AutomationLog = {
    id: "log_" + Date.now() + "_" + Math.random().toString(36).substring(2, 6),
    ...log
  };
  automationLogs.unshift(newLog);
  if (automationLogs.length > 100) {
    automationLogs = automationLogs.slice(0, 100);
  }
}

function clearServerTimer() {
  if (workerTimeoutId) {
    clearTimeout(workerTimeoutId);
    workerTimeoutId = null;
  }
}

function scheduleNextServerRun() {
  if (!automationState.running) return;

  clearServerTimer();

  const intervalSecs = automationState.intervalSecs || 30;
  const nextRunMs = Date.now() + intervalSecs * 1000;
  automationState.nextRunTime = nextRunMs;

  workerTimeoutId = setTimeout(() => {
    runServerAutomationCycle();
  }, intervalSecs * 1000);
}

async function runServerAutomationCycle() {
  if (isCycleExecuting) return;
  isCycleExecuting = true;

  if (!automationState.running) {
    isCycleExecuting = false;
    return;
  }

  const wf = workflows.find((w) => w.id === automationState.workflowId);

  if (!wf) {
    automationState.failedRuns += 1;
    automationState.status = "Error";
    automationState.message = "Selected workflow no longer exists.";
    addLog({
      timestamp: formatDateTime(),
      workflowId: automationState.workflowId || "unknown",
      workflowName: automationState.workflowName || "Unknown",
      status: "error",
      element1: "-",
      element2: "-",
      element3: "-",
      error: "Selected workflow no longer exists."
    });
    isCycleExecuting = false;
    scheduleNextServerRun();
    return;
  }

  const targetUrl = wf.targetUrl;
  const sel1 = wf.elements.element1.cssSelector;
  const sel2 = wf.elements.element2.cssSelector;
  const sel3 = wf.elements.element3.cssSelector;

  try {
    // Perform server-side fetch with browser User-Agent
    const res = await fetch(targetUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
      }
    });

    if (!res.ok) {
      throw new Error(`Target website returned HTTP ${res.status}`);
    }

    const htmlText = await res.text();
    const dom = new JSDOM(htmlText, { url: targetUrl });
    const document = dom.window.document;

    const el1 = sel1 ? document.querySelector(sel1) : null;
    const el2 = sel2 ? document.querySelector(sel2) : null;
    const el3 = sel3 ? document.querySelector(sel3) : null;

    const text1 = el1 ? (el1.textContent || "").trim() : "";
    const text2 = el2 ? (el2.textContent || "").trim() : "";
    const text3 = el3 ? (el3.textContent || "").trim() : "";

    if (!text1 || !text2 || !text3) {
      automationState.failedRuns += 1;
      automationState.status = "Error";
      const errDetail = `Required elements not found on target page. (${!text1 ? 'Element 1 missing' : ''} ${!text2 ? 'Element 2 missing' : ''} ${!text3 ? 'Element 3 missing' : ''})`.trim();
      automationState.message = errDetail;
      automationState.lastRun = formatDateTime();

      addLog({
        timestamp: formatDateTime(),
        workflowId: wf.id,
        workflowName: wf.name,
        status: "error",
        element1: text1 || "-",
        element2: text2 || "-",
        element3: text3 || "-",
        error: errDetail
      });

      isCycleExecuting = false;
      scheduleNextServerRun();
      return;
    }

    // Post extracted elements to Google Sheets
    const payload = {
      element1: { text: text1, tagName: el1?.tagName || "DIV", cssSelector: sel1 },
      element2: { text: text2, tagName: el2?.tagName || "SPAN", cssSelector: sel2 },
      element3: { text: text3, tagName: el3?.tagName || "SPAN", cssSelector: sel3 }
    };

    const sheetsRes = await fetch(GOOGLE_APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      redirect: "follow",
      body: JSON.stringify(payload)
    });

    let sheetsJson: any = {};
    try {
      sheetsJson = await sheetsRes.json();
    } catch (e) {}

    if (sheetsRes.ok || sheetsJson.success) {
      const nowStr = formatDateTime();
      automationState.successfulRuns += 1;
      automationState.lastRun = nowStr;
      automationState.status = "Running";
      automationState.message = `Data saved to Google Sheets at ${nowStr}`;

      addLog({
        timestamp: nowStr,
        workflowId: wf.id,
        workflowName: wf.name,
        status: "success",
        element1: text1,
        element2: text2,
        element3: text3
      });
    } else {
      automationState.failedRuns += 1;
      automationState.status = "Error";
      automationState.lastRun = formatDateTime();
      const errStr = sheetsJson.message || "Google Sheets upload failed.";
      automationState.message = errStr;

      addLog({
        timestamp: formatDateTime(),
        workflowId: wf.id,
        workflowName: wf.name,
        status: "error",
        element1: text1,
        element2: text2,
        element3: text3,
        error: errStr
      });
    }
  } catch (error: any) {
    const errorMsg = error?.message || "Failed to connect to target webpage.";
    automationState.failedRuns += 1;
    automationState.status = "Error";
    automationState.lastRun = formatDateTime();
    automationState.message = errorMsg;

    addLog({
      timestamp: formatDateTime(),
      workflowId: wf.id,
      workflowName: wf.name,
      status: "error",
      element1: "-",
      element2: "-",
      element3: "-",
      error: errorMsg
    });
  }

  isCycleExecuting = false;
  scheduleNextServerRun();
}

// GET /health (Required for health checks / Render)
app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// REST API Endpoints

// GET /api/workflows
app.get("/api/workflows", (req, res) => {
  res.json({ success: true, workflows });
});

// POST /api/workflows
app.post("/api/workflows", (req, res) => {
  const { name, targetUrl, elements } = req.body;

  if (!name || !targetUrl || !elements) {
    res.status(400).json({ success: false, message: "Missing required fields: name, targetUrl, elements." });
    return;
  }

  const newWf: Workflow = {
    id: "wf_" + Date.now(),
    name: name.trim(),
    targetUrl: targetUrl.trim(),
    elements: {
      element1: {
        cssSelector: elements.element1?.cssSelector || "",
        tagName: elements.element1?.tagName || "DIV",
        text: elements.element1?.text || ""
      },
      element2: {
        cssSelector: elements.element2?.cssSelector || "",
        tagName: elements.element2?.tagName || "SPAN",
        text: elements.element2?.text || ""
      },
      element3: {
        cssSelector: elements.element3?.cssSelector || "",
        tagName: elements.element3?.tagName || "SPAN",
        text: elements.element3?.text || ""
      }
    },
    createdAt: new Date().toISOString()
  };

  workflows.push(newWf);
  res.json({ success: true, workflow: newWf, workflows });
});

// DELETE /api/workflows/:id
app.delete("/api/workflows/:id", (req, res) => {
  const { id } = req.params;
  workflows = workflows.filter((w) => w.id !== id);
  if (automationState.workflowId === id && automationState.running) {
    automationState.running = false;
    automationState.status = "Stopped";
    automationState.message = "Active workflow was deleted. Server automation stopped.";
    clearServerTimer();
  }
  res.json({ success: true, workflows });
});

// GET /api/automation/status
app.get("/api/automation/status", (req, res) => {
  res.json({
    success: true,
    state: automationState,
    recentLogs: automationLogs.slice(0, 15)
  });
});

// GET /api/automation/logs
app.get("/api/automation/logs", (req, res) => {
  res.json({
    success: true,
    logs: automationLogs
  });
});

// POST /api/automation/start
app.post("/api/automation/start", (req, res) => {
  const { workflowId, intervalSecs } = req.body;

  if (automationState.running) {
    res.json({
      success: false,
      message: "Automation already running.",
      state: automationState
    });
    return;
  }

  const wf = workflows.find((w) => w.id === workflowId);
  if (!wf) {
    res.status(404).json({ success: false, message: "Workflow not found." });
    return;
  }

  clearServerTimer();

  automationState = {
    running: true,
    workflowId: wf.id,
    workflowName: wf.name,
    targetUrl: wf.targetUrl,
    intervalSecs: parseInt(intervalSecs || "30", 10),
    successfulRuns: 0,
    failedRuns: 0,
    lastRun: "-",
    nextRunTime: null,
    status: "Running",
    message: `Server automation started for ${wf.name}`
  };

  res.json({
    success: true,
    message: `Server background automation started for ${wf.name}`,
    state: automationState
  });

  // Execute first cycle asynchronously
  runServerAutomationCycle();
});

// POST /api/automation/stop
app.post("/api/automation/stop", (req, res) => {
  clearServerTimer();
  automationState.running = false;
  automationState.status = "Stopped";
  automationState.nextRunTime = null;
  automationState.message = "Server background automation stopped.";

  res.json({
    success: true,
    message: "Server background automation stopped.",
    state: automationState
  });
});

// Start Express + Vite
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    // Resolve production build dist directory
    const possibleDistPaths = [
      path.join(process.cwd(), "dist"),
      path.resolve(__dirname),
      path.join(__dirname, "..", "dist")
    ];
    
    let distPath = possibleDistPaths.find((p) => fs.existsSync(path.join(p, "index.html"))) || possibleDistPaths[0];

    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (req, res, next) => {
        if (req.path.startsWith("/api/") || req.path === "/health") {
          return next();
        }
        const indexPath = path.join(distPath, "index.html");
        if (fs.existsSync(indexPath)) {
          res.sendFile(indexPath);
        } else {
          res.status(404).send("index.html not found in build directory");
        }
      });
    } else {
      console.warn("Production build dist directory not found at " + distPath);
      app.use("*", (req, res) => {
        res.status(500).send("Build output directory not found. Please run 'npm run build' first.");
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

startServer();
