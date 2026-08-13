// popup.js - Handles 3-element selection, workflows & Google Sheets messaging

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
  const autoDetails = document.getElementById("autoDetails");
  const autoDetailWorkflow = document.getElementById("autoDetailWorkflow");
  const autoDetailInterval = document.getElementById("autoDetailInterval");
  const autoDetailSuccess = document.getElementById("autoDetailSuccess");
  const autoDetailFailed = document.getElementById("autoDetailFailed");
  const autoDetailLastRun = document.getElementById("autoDetailLastRun");
  const autoDetailNextRun = document.getElementById("autoDetailNextRun");
  const autoMessage = document.getElementById("autoMessage");

  // Background API Automation DOM elements
  const bgApiUrl = document.getElementById("bgApiUrl");
  const bgApiMethod = document.getElementById("bgApiMethod");
  const bgApiInterval = document.getElementById("bgApiInterval");
  const bgApiTestBtn = document.getElementById("bgApiTestBtn");
  const bgApiTestContainer = document.getElementById("bgApiTestContainer");
  const bgApiResponseJson = document.getElementById("bgApiResponseJson");
  const mapPeriod = document.getElementById("mapPeriod");
  const mapNumber = document.getElementById("mapNumber");
  const mapBigSmall = document.getElementById("mapBigSmall");
  const bgApiStatusBadge = document.getElementById("bgApiStatusBadge");
  const bgApiStatusText = document.getElementById("bgApiStatusText");
  const bgApiSuccess = document.getElementById("bgApiSuccess");
  const bgApiFailed = document.getElementById("bgApiFailed");
  const bgApiLastPeriod = document.getElementById("bgApiLastPeriod");
  const bgApiLastRun = document.getElementById("bgApiLastRun");
  const bgApiNextRun = document.getElementById("bgApiNextRun");
  const bgApiMessage = document.getElementById("bgApiMessage");
  const bgApiStartBtn = document.getElementById("bgApiStartBtn");
  const bgApiStopBtn = document.getElementById("bgApiStopBtn");

  // State for the 3 elements
  let elementsData = {
    1: null, // Element 1
    2: null, // Element 2
    3: null  // Element 3
  };

  // State for Workflows
  let workflows = [];
  let pendingDeleteId = null;

  // State for Webpage DOM Automation
  let isAutomationRunning = false;
  let countdownIntervalId = null;

  // State for Background API Automation
  let isBgApiRunning = false;
  let bgApiCountdownIntervalId = null;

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

  // Listen for messages sent from content.js and background.js
  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message) => {
      if (message.action === "ELEMENT_SELECTED") {
        const slot = message.slot || activePickingSlot || 1;
        elementsData[slot] = message.data;

        renderUI();

        if (isSequentialPicking) {
          const nextEmptySlot = getNextEmptySlot();
          if (nextEmptySlot) {
            const capturedName = SLOT_NAMES[slot] || `Slot ${slot}`;
            const nextName = SLOT_NAMES[nextEmptySlot] || `Slot ${nextEmptySlot}`;
            updateStatus(`${capturedName} captured! Next: Select ${nextName}...`, "active");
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
          const slotName = SLOT_NAMES[slot] || `Slot ${slot}`;
          if (count === 3) {
            updateStatus("3/3 elements selected", "success");
          } else {
            updateStatus(`${slotName} selected successfully!`, "success");
          }
        }
      } else if (message.action === "PICKER_STOPPED") {
        isSequentialPicking = false;
        activePickingSlot = null;
        setPickerStateUI(false);
        if (!isRestrictedPage) {
          updateStatus("Element picker stopped.", "info");
        }
      } else if (message.action === "AUTO_STATE_UPDATED" && message.state) {
        updatePopupAutoUI(message.state);
      } else if (message.action === "BG_API_STATE_UPDATED" && message.state) {
        updatePopupBgApiUI(message.state);
      }
    });
  }

  function getSelectedCount() {
    let count = 0;
    if (elementsData[1] && elementsData[1].text) count++;
    if (elementsData[2] && elementsData[2].text) count++;
    if (elementsData[3] && elementsData[3].text) count++;
    return count;
  }

  function getNextEmptySlot() {
    for (let slot = 1; slot <= 3; slot++) {
      if (!elementsData[slot] || !elementsData[slot].text) {
        return slot;
      }
    }
    return null;
  }

  function buildPayload() {
    const el1Text = elementsData[1]?.text || "";
    const el2Text = elementsData[2]?.text || "";
    const el3Text = elementsData[3]?.text || "";

    return {
      element1: {
        text: el1Text,
        tagName: elementsData[1]?.tagName || "",
        cssSelector: elementsData[1]?.cssSelector || ""
      },
      element2: {
        text: el2Text,
        tagName: elementsData[2]?.tagName || "",
        cssSelector: elementsData[2]?.cssSelector || ""
      },
      element3: {
        text: el3Text,
        tagName: elementsData[3]?.tagName || "",
        cssSelector: elementsData[3]?.cssSelector || ""
      },
      period: el1Text,
      number: el2Text,
      bigSmall: el3Text
    };
  }

  function renderUI() {
    for (let i = 1; i <= 3; i++) {
      const data = elementsData[i];
      const textEl = document.getElementById(`el${i}Text`);
      const tagEl = document.getElementById(`el${i}Tag`);
      const selEl = document.getElementById(`el${i}Selector`);
      const cardEl = document.getElementById(`cardEl${i}`);

      if (data && data.text) {
        if (textEl) textEl.value = data.text;
        if (tagEl) tagEl.value = data.tagName || "";
        if (selEl) selEl.value = data.cssSelector || "";
        if (cardEl) cardEl.classList.add("has-value");
      } else {
        if (textEl) textEl.value = "";
        if (tagEl) tagEl.value = "";
        if (selEl) selEl.value = "";
        if (cardEl) cardEl.classList.remove("has-value");
      }
    }

    const count = getSelectedCount();
    statusCounter.textContent = `${count}/3 selected`;

    const allFilled = count === 3;
    if (sendSheetsBtn) sendSheetsBtn.disabled = !allFilled;
    if (copyBtn) copyBtn.disabled = count === 0;
    if (saveWorkflowBtn) saveWorkflowBtn.disabled = !allFilled || isRestrictedPage;

    if (chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({
        automationData: elementsData,
        threeElementsData: elementsData
      });
    }
  }

  function renderWorkflows() {
    if (!workflowsList) return;
    workflowsList.innerHTML = "";

    if (workflowsCounter) {
      workflowsCounter.textContent = `${workflows.length} saved ${workflows.length === 1 ? "workflow" : "workflows"}`;
    }

    if (clearAllWorkflowsBtn) {
      clearAllWorkflowsBtn.style.display = workflows.length > 0 ? "inline-block" : "none";
    }

    populateAutoWorkflowDropdown();

    if (workflows.length === 0) {
      workflowsList.innerHTML = `<div class="empty-workflows">No saved workflows yet. Capture 3 elements and click 'Save Workflow'.</div>`;
      return;
    }

    workflows.forEach((wf) => {
      const item = document.createElement("div");
      item.className = "workflow-item";

      const info = document.createElement("div");
      info.className = "workflow-info";

      const name = document.createElement("div");
      name.className = "workflow-name";
      name.textContent = wf.name;

      const meta = document.createElement("div");
      meta.className = "workflow-meta";
      meta.textContent = `Saved: ${wf.createdAt || "Just now"}`;

      info.appendChild(name);
      info.appendChild(meta);

      const actions = document.createElement("div");
      actions.className = "workflow-actions";

      const runBtn = document.createElement("button");
      runBtn.className = "btn-xs btn-purple-outline";
      runBtn.textContent = "Run";
      runBtn.addEventListener("click", () => runAndSendWorkflow(wf.id));

      const delBtn = document.createElement("button");
      delBtn.className = "btn-xs btn-danger-outline";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => openDeleteModal(wf.id, wf.name));

      actions.appendChild(runBtn);
      actions.appendChild(delBtn);

      item.appendChild(info);
      item.appendChild(actions);

      workflowsList.appendChild(item);
    });
  }

  if (saveWorkflowBtn) {
    saveWorkflowBtn.addEventListener("click", () => {
      if (getSelectedCount() !== 3) {
        updateStatus("Select all 3 elements before saving workflow.", "error");
        return;
      }
      if (workflowNameInput) {
        workflowNameInput.value = `Workflow ${workflows.length + 1}`;
      }
      if (saveWorkflowModal) {
        saveWorkflowModal.style.display = "flex";
        if (workflowNameInput) workflowNameInput.focus();
      }
    });
  }

  if (confirmSaveWorkflowBtn) {
    confirmSaveWorkflowBtn.addEventListener("click", () => {
      const name = workflowNameInput ? workflowNameInput.value.trim() : "";
      if (!name) return;

      const newWorkflow = {
        id: "wf_" + Date.now(),
        name: name,
        createdAt: new Date().toLocaleDateString(),
        elements: {
          element1: { ...elementsData[1] },
          element2: { ...elementsData[2] },
          element3: { ...elementsData[3] }
        }
      };

      workflows.unshift(newWorkflow);

      if (chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ workflows: workflows });
      }

      renderWorkflows();
      updateStatus(`Saved workflow "${name}".`, "success");
      if (saveWorkflowModal) saveWorkflowModal.style.display = "none";
    });
  }

  if (cancelSaveWorkflowBtn) {
    cancelSaveWorkflowBtn.addEventListener("click", () => {
      if (saveWorkflowModal) saveWorkflowModal.style.display = "none";
    });
  }

  function openDeleteModal(id, name) {
    pendingDeleteId = id;
    if (deleteConfirmMsg) {
      deleteConfirmMsg.textContent = `Delete workflow "${name}"?`;
    }
    if (deleteConfirmModal) {
      deleteConfirmModal.style.display = "flex";
    }
  }

  if (confirmDeleteBtn) {
    confirmDeleteBtn.addEventListener("click", () => {
      if (pendingDeleteId) {
        const wfIndex = workflows.findIndex((w) => w.id === pendingDeleteId);
        const name = wfIndex !== -1 ? workflows[wfIndex].name : "";
        workflows = workflows.filter((w) => w.id !== pendingDeleteId);
        pendingDeleteId = null;

        if (chrome.storage && chrome.storage.local) {
          chrome.storage.local.set({ workflows: workflows });
        }

        renderWorkflows();
        updateStatus(`Deleted workflow "${name}".`, "info");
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

  // Execute Workflow on active webpage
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

          updateStatus(`Workflow completed.\nElement 1 = ${v1}\nElement 2 = ${v2}\nElement 3 = ${v3}`, "success");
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
      updateStatus("All 3 elements must be selected.", "error");
      return;
    }

    if (!GOOGLE_APPS_SCRIPT_URL || GOOGLE_APPS_SCRIPT_URL === "PASTE_YOUR_WEB_APP_URL_HERE") {
      updateStatus("Please paste your Google Apps Script URL in popup.js.", "error");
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
    const slotName = SLOT_NAMES[slot] || `Element ${slot}`;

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
                updateStatus(`Picker Active! Click webpage element for ${slotName}.`, "active");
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
          updateStatus(`Picker Active! Click webpage element for ${slotName}.`, "active");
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
      const slotName = SLOT_NAMES[slot] || `Element ${slot}`;
      updateStatus(`Cleared ${slotName}.`, "info");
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
        updateStatus("Select all 3 elements first.", "error");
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
    if (elementsData[1]?.text) copyTextParts.push(`Element 1: ${elementsData[1].text}`);
    if (elementsData[2]?.text) copyTextParts.push(`Element 2: ${elementsData[2].text}`);
    if (elementsData[3]?.text) copyTextParts.push(`Element 3: ${elementsData[3].text}`);

    const textToCopy = copyTextParts.join("\n");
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

  // ==========================================
  // AUTOMATION ENGINE LOGIC (Delegated to Background Worker)
  // ==========================================

  function populateAutoWorkflowDropdown() {
    if (!autoWorkflowSelect) return;
    const previousValue = autoWorkflowSelect.value;
    autoWorkflowSelect.innerHTML = "";

    if (workflows.length === 0) {
      autoWorkflowSelect.innerHTML = `<option value="">-- No saved workflows --</option>`;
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

    const statusStr = (state.status || (isAutomationRunning ? "RUNNING" : "STOPPED")).toUpperCase();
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

    // Handle Live Countdown display
    if (countdownIntervalId) {
      clearInterval(countdownIntervalId);
      countdownIntervalId = null;
    }

    if (isAutomationRunning && state.nextRunTime) {
      const updateCountdown = () => {
        const remainingMs = state.nextRunTime - Date.now();
        const secs = Math.ceil(remainingMs / 1000);
        if (secs <= 0) {
          if (autoDetailNextRun) autoDetailNextRun.textContent = "Executing...";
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

  function updateBgApiMessage(text, type) {
    if (!bgApiMessage) return;
    bgApiMessage.textContent = text || "";
    bgApiMessage.className = "auto-message-text";
    if (type) {
      bgApiMessage.classList.add(type);
    }
  }

  function updatePopupBgApiUI(state) {
    if (!state) return;

    isBgApiRunning = !!state.running;

    if (bgApiStartBtn) bgApiStartBtn.disabled = isBgApiRunning;
    if (bgApiStopBtn) bgApiStopBtn.disabled = !isBgApiRunning;
    if (bgApiUrl) bgApiUrl.disabled = isBgApiRunning;
    if (bgApiMethod) bgApiMethod.disabled = isBgApiRunning;
    if (bgApiInterval) bgApiInterval.disabled = isBgApiRunning;
    if (bgApiTestBtn) bgApiTestBtn.disabled = isBgApiRunning;
    if (mapPeriod) mapPeriod.disabled = isBgApiRunning;
    if (mapNumber) mapNumber.disabled = isBgApiRunning;
    if (mapBigSmall) mapBigSmall.disabled = isBgApiRunning;

    if (state.apiUrl && bgApiUrl && !bgApiUrl.value) {
      bgApiUrl.value = state.apiUrl;
    }
    if (state.method && bgApiMethod) {
      bgApiMethod.value = state.method;
    }
    if (state.intervalSecs && bgApiInterval) {
      bgApiInterval.value = String(state.intervalSecs);
    }
    if (state.mapping) {
      if (mapPeriod && state.mapping.period) mapPeriod.value = state.mapping.period;
      if (mapNumber && state.mapping.number) mapNumber.value = state.mapping.number;
      if (mapBigSmall && state.mapping.bigSmall) mapBigSmall.value = state.mapping.bigSmall;
    }

    const statusStr = (state.status || (isBgApiRunning ? "RUNNING" : "STOPPED")).toUpperCase();
    const statusClass = statusStr.toLowerCase();

    if (bgApiStatusBadge) {
      bgApiStatusBadge.textContent = statusStr;
      bgApiStatusBadge.className = "auto-badge " + statusClass;
    }
    if (bgApiStatusText) {
      bgApiStatusText.textContent = statusStr;
      bgApiStatusText.className = "auto-status-value " + statusClass;
    }

    if (bgApiSuccess) bgApiSuccess.textContent = String(state.successfulRuns || 0);
    if (bgApiFailed) bgApiFailed.textContent = String(state.failedRuns || 0);
    if (bgApiLastPeriod) bgApiLastPeriod.textContent = state.lastPeriod || "-";
    if (bgApiLastRun) bgApiLastRun.textContent = state.lastRun || "-";

    updateBgApiMessage(state.message, state.messageType || (isBgApiRunning ? "active" : "info"));

    if (bgApiCountdownIntervalId) {
      clearInterval(bgApiCountdownIntervalId);
      bgApiCountdownIntervalId = null;
    }

    if (isBgApiRunning && state.nextRunTime) {
      const updateCountdown = () => {
        const remainingMs = state.nextRunTime - Date.now();
        const secs = Math.ceil(remainingMs / 1000);
        if (secs <= 0) {
          if (bgApiNextRun) bgApiNextRun.textContent = "Fetching API...";
        } else {
          if (bgApiNextRun) {
            bgApiNextRun.textContent = secs + (secs === 1 ? " second" : " seconds");
          }
        }
      };

      updateCountdown();
      bgApiCountdownIntervalId = setInterval(updateCountdown, 1000);
    } else {
      if (bgApiNextRun) bgApiNextRun.textContent = "-";
    }
  }

  function syncAutomationStatus() {
    chrome.runtime.sendMessage({ action: "GET_AUTOMATION_STATUS" }, (response) => {
      if (chrome.runtime.lastError) return;
      if (response) {
        if (response.automationState || response.state) {
          updatePopupAutoUI(response.automationState || response.state);
        }
        if (response.bgApiState) {
          updatePopupBgApiUI(response.bgApiState);
        }
      }
    });
  }

  // Sync on popup load
  syncAutomationStatus();

  if (bgApiTestBtn) {
    bgApiTestBtn.addEventListener("click", () => {
      const url = bgApiUrl ? bgApiUrl.value.trim() : "";
      const method = bgApiMethod ? bgApiMethod.value : "GET";

      if (!url) {
        updateBgApiMessage("Please enter a valid API URL first.", "error");
        return;
      }

      updateBgApiMessage("Testing API endpoint...", "active");

      chrome.runtime.sendMessage({ action: "TEST_API", apiUrl: url, method: method }, (response) => {
        if (chrome.runtime.lastError || !response) {
          updateBgApiMessage("Failed to reach background service worker.", "error");
          return;
        }

        if (response.success && response.data) {
          if (bgApiTestContainer) bgApiTestContainer.style.display = "block";
          if (bgApiResponseJson) bgApiResponseJson.value = JSON.stringify(response.data, null, 2);

          const sample = Array.isArray(response.data) ? response.data[0] : response.data;
          if (sample && typeof sample === "object") {
            if (sample.period && mapPeriod) mapPeriod.value = "period";
            if (sample.number !== undefined && mapNumber) mapNumber.value = "number";
            if (sample.bigSmall && mapBigSmall) mapBigSmall.value = "bigSmall";
            else if (sample.big_small && mapBigSmall) mapBigSmall.value = "big_small";
          }

          updateBgApiMessage("API returned valid JSON! Verify key mappings below.", "success");
        } else {
          updateBgApiMessage("API Error: " + (response.error || "Invalid response"), "error");
        }
      });
    });
  }

  if (bgApiStartBtn) {
    bgApiStartBtn.addEventListener("click", () => {
      const url = bgApiUrl ? bgApiUrl.value.trim() : "";
      const method = bgApiMethod ? bgApiMethod.value : "GET";
      const selectedSecs = bgApiInterval ? parseInt(bgApiInterval.value || "30", 10) : 30;

      if (!url) {
        updateBgApiMessage("Please enter a valid API URL.", "error");
        return;
      }

      const mapping = {
        period: mapPeriod ? mapPeriod.value.trim() || "period" : "period",
        number: mapNumber ? mapNumber.value.trim() || "number" : "number",
        bigSmall: mapBigSmall ? mapBigSmall.value.trim() || "bigSmall" : "bigSmall"
      };

      updateBgApiMessage("Starting background API automation...", "active");

      chrome.runtime.sendMessage({
        action: "START_BG_API_AUTOMATION",
        apiUrl: url,
        method: method,
        interval: selectedSecs * 1000,
        mapping: mapping
      }, (response) => {
        if (chrome.runtime.lastError || !response) {
          updateBgApiMessage("Failed to communicate with background service worker.", "error");
          return;
        }
        if (response.success && response.state) {
          updatePopupBgApiUI(response.state);
        } else {
          updateBgApiMessage(response.message || "Failed to start background automation.", "error");
        }
      });
    });
  }

  if (bgApiStopBtn) {
    bgApiStopBtn.addEventListener("click", () => {
      chrome.runtime.sendMessage({ action: "STOP_BG_API_AUTOMATION" }, (response) => {
        if (response && response.state) {
          updatePopupBgApiUI(response.state);
        }
      });
    });
  }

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
          autoStatusBadge.textContent = "ERROR";
          autoStatusBadge.className = "auto-badge error";
        }
        if (autoStatusText) {
          autoStatusText.textContent = "ERROR";
          autoStatusText.className = "auto-status-value error";
        }
        return;
      }

      updateAutoMessage("Starting automation background worker...", "active");

      const selectedSecs = autoIntervalSelect ? parseInt(autoIntervalSelect.value || "30", 10) : 30;
      chrome.runtime.sendMessage({
        action: "START_AUTOMATION",
        workflowId: wf.id,
        workflowName: wf.name,
        interval: selectedSecs * 1000,
        intervalSecs: selectedSecs,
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
});
