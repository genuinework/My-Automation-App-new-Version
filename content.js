// content.js - Manages element selection and highlighting on the webpage for Element 1, Element 2 & Element 3

(function () {
  let isPickerActive = false;
  let activeSlot = 1;

  const SLOT_NAMES = {
    1: "Element 1",
    2: "Element 2",
    3: "Element 3"
  };

  // Create floating highlight overlay box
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

  // Create floating instruction banner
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
    const name = SLOT_NAMES[slot] || `Element ${slot}`;
    banner.innerText = `🎯 Element Picker Active — Click ${name} (Press Esc to cancel)`;
  }

  // Mouse Over Listener - Move highlight box over element
  function handleMouseOver(e) {
    if (!isPickerActive) return;
    const target = e.target;

    // Do not highlight our own UI overlays
    if (target === highlightBox || target === banner) return;

    const rect = target.getBoundingClientRect();

    highlightBox.style.width = rect.width + "px";
    highlightBox.style.height = rect.height + "px";
    highlightBox.style.top = (rect.top + window.scrollY) + "px";
    highlightBox.style.left = (rect.left + window.scrollX) + "px";
    highlightBox.style.display = "block";
  }

  // Click Listener - Select element & extract info
  function handleClick(e) {
    if (!isPickerActive) return;

    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) {
      e.stopImmediatePropagation();
    }

    const target = e.target;
    if (target === highlightBox || target === banner) return;

    // Extract requested details (handles inputs, textareas, selects, and nested elements)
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

    // Send data back to extension popup
    if (chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({
        action: "ELEMENT_SELECTED",
        data: elementData,
        slot: currentSlot
      });
    }

    // Turn off picker after selection
    stopPicker();
  }

  // Keydown Listener - Cancel with Escape key
  function handleKeyDown(e) {
    if (isPickerActive && e.key === "Escape") {
      stopPicker();
      if (chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ action: "PICKER_STOPPED" });
      }
    }
  }

  // Generate robust CSS Selector for any element
  function generateCssSelector(el) {
    if (!(el instanceof Element)) return "";

    const escapeId = (id) => {
      if (typeof CSS !== "undefined" && CSS.escape) {
        return CSS.escape(id);
      }
      return id.replace(/([^\w-])/g, "\\$1");
    };

    if (el.id && !/^\d/.test(el.id)) {
      return `#${escapeId(el.id)}`;
    }

    const path = [];
    while (el && el.nodeType === Node.ELEMENT_NODE) {
      let selector = el.nodeName.toLowerCase();

      if (el.id && !/^\d/.test(el.id)) {
        selector = `#${escapeId(el.id)}`;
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
          selector += `:nth-of-type(${nth})`;
        }
      }
      path.unshift(selector);
      el = el.parentElement;
    }
    return path.join(" > ");
  }

  // Start Picker mode
  function startPicker(slot = 1) {
    activeSlot = slot;
    isPickerActive = true;
    updateBannerText(slot);
    banner.style.display = "block";

    document.addEventListener("mouseover", handleMouseOver, true);
    document.addEventListener("click", handleClick, true);
    document.addEventListener("keydown", handleKeyDown, true);
  }

  // Stop Picker mode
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

  // Listen for control commands from popup.js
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

        // Slot keys mapping for elements 1, 2, 3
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
            error: `${name} not found`,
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
})();
