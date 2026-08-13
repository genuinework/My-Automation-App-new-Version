# My Automation App (Version 1.0)

A lightweight, beginner-friendly **Chrome Extension Manifest V3** that allows users to pick any element on a webpage and extract its visible text, HTML tag name, and CSS selector.

---

## 🚀 Features

- **Element Picker Mode**: Hover over any HTML element on a webpage to highlight it.
- **Data Extraction**:
  - `text`: Extracts the clean, visible text content of the element.
  - `tagName`: Identifies the element's HTML tag (e.g. `BUTTON`, `DIV`, `H1`).
  - `cssSelector`: Automatically generates a precise CSS selector for the element.
- **Send to Google Sheets**: Send extracted element data (`text`, `tagName`, `cssSelector`) automatically to a Google Apps Script Web App.
- **Copy & Clear**:
  - **Copy Data**: Copies extracted text directly to your clipboard.
  - **Clear**: Resets all extracted fields in the popup interface.
- **Privacy First**: Does NOT collect passwords, cookies, authentication tokens, or private browser data.

---

## 🛠️ How to Load Unpacked in Google Chrome

1. Open **Google Chrome**.
2. Navigate to `chrome://extensions` in the address bar.
3. Enable **Developer mode** using the toggle switch in the top right corner.
4. Click the **Load unpacked** button in the top left corner.
5. Select the folder containing these project files (`manifest.json`, `popup.html`, `popup.js`, `content.js`, `style.css`, `README.md`).
6. The extension **My Automation App** is now installed! Pin it to your Chrome toolbar for quick access.

---

## 💡 How to Use

1. **Configure Google Sheets Integration**:
   - Open `popup.js` and update `const GOOGLE_APPS_SCRIPT_URL = "PASTE_YOUR_WEB_APP_URL_HERE";` with your deployed Google Apps Script Web App URL.
2. Click the **My Automation App** extension icon in your Chrome toolbar.
3. Click **Start Element Picker**.
4. Hover over any element on the webpage to highlight it.
5. Click the desired element to extract its information.
6. Open the popup to view the extracted **Selected Text**, **HTML Tag**, and **CSS Selector**.
7. Click **Send to Google Sheets** to push the data directly to your Google Sheet!
8. Click **Copy Data** to copy the text to your clipboard, or **Clear** to reset.
9. Click **Stop Picker** or press `Escape` on your keyboard at any time to cancel element selection.

---

## 📁 File Structure

- `Code.gs`: Google Apps Script Web App backend to save extracted data into a Google Sheet.
- `manifest.json`: Manifest V3 configuration file.
- `popup.html`: Structure for the extension popup UI.
- `popup.js`: Logic for popup buttons, messages, and storage.
- `content.js`: Injected script for webpage highlighting and element selection.
- `style.css`: Stylesheet for the popup UI.
- `README.md`: Setup and usage documentation.

---

## 📊 Google Apps Script Web App Setup Guide

This backend script automatically appends element data extracted by **My Automation App** into a Google Sheet in real-time.

### Google Sheet Structure
- **Column A**: Date & Time
- **Column B**: Selected Text
- **Column C**: HTML Tag
- **Column D**: CSS Selector

### Step-by-Step Deployment Instructions

1. **Create or Open a Google Sheet**:
   - Go to [Google Sheets](https://sheets.new) and create a new blank spreadsheet.
   - Name your sheet (e.g. `My Automation App - Collected Data`).

2. **Open Apps Script Editor**:
   - In the Google Sheet top menu, click **Extensions** > **Apps Script**.

3. **Paste the Code**:
   - Delete any placeholder code in `Code.gs`.
   - Copy and paste the complete `Code.gs` script from this project into the editor.

4. **Save the Project**:
   - Click the **Save** icon (floppy disk) or press `Ctrl + S` (`Cmd + S` on Mac).

5. **Deploy as Web App**:
   - Click the blue **Deploy** button at the top right > select **New deployment**.
   - Click the gear icon next to "Select type" and select **Web app**.
   - Configure settings:
     - **Description**: `My Automation App Web App`
     - **Execute as**: `Me (your-email@gmail.com)`
     - **Who has access**: `Anyone` *(Crucial so the extension can send data without OAuth login)*
   - Click **Deploy**.

6. **Authorize the Script**:
   - Click **Authorize access**.
   - Select your Google account.
   - Click **Advanced** > **Go to Untitled project (unsafe)** (Google shows a standard warning for unverified scripts).
   - Click **Allow**.

7. **Copy Your Web App URL**:
   - Copy the generated **Web App URL** (looks like `https://script.google.com/macros/s/.../exec`).

8. **Test the Web App**:
   - Open a new browser tab and paste your Web App URL.
   - You should see: `{"success":true,"message":"Google Apps Script Web App for My Automation App is running."}`
   - You can also test sending a POST request from the extension or cURL/Postman.
