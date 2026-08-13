/**
 * My Automation App - Google Apps Script Web App Backend
 * 
 * Appends 3 extracted webpage elements from Chrome Extension to Google Sheet.
 * 
 * Columns:
 * Column A: Date & Time
 * Column B: Element 1
 * Column C: Element 2
 * Column D: Element 3
 */

// CONFIGURATION: Replace with your actual Google Spreadsheet ID
const SPREADSHEET_ID = "PASTE_YOUR_GOOGLE_SHEET_ID_HERE";
const SHEET_NAME = "Sheet1";

/**
 * Handles GET requests (Health check in browser)
 */
function doGet(e) {
  var response = {
    "success": true,
    "message": "My Automation App Google Apps Script is running"
  };
  return ContentService.createTextOutput(JSON.stringify(response))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Handles POST requests from Chrome Extension
 */
function doPost(e) {
  try {
    Logger.log("Incoming POST Event: " + JSON.stringify(e));

    // Check if postData exists
    if (!e || !e.postData || !e.postData.contents) {
      return createJsonResponse(false, "No POST data received in request.");
    }

    var data = {};
    try {
      data = JSON.parse(e.postData.contents);
    } catch (parseError) {
      Logger.log("JSON Parse Error: " + parseError.toString());
      return createJsonResponse(false, "Invalid JSON payload provided.");
    }

    Logger.log("Parsed Request Data: " + JSON.stringify(data));

    // Helper to safely extract text from element object or string
    function extractText(elementObj) {
      if (elementObj === null || elementObj === undefined) return "";
      if (typeof elementObj === "object") {
        if (elementObj.text !== undefined && elementObj.text !== null) {
          return String(elementObj.text).trim();
        }
        if (elementObj.value !== undefined && elementObj.value !== null) {
          return String(elementObj.value).trim();
        }
      }
      if (typeof elementObj === "string") {
        return elementObj.trim();
      }
      return String(elementObj).trim();
    }

    // Extract values for 3 elements (supporting element1/2/3 as well as period/number/bigSmall)
    var el1Text = extractText(data.element1 || data.period);
    var el2Text = extractText(data.element2 || data.number);
    var el3Text = extractText(data.element3 || data.bigSmall);

    // Validate that all 3 elements are present
    if (!el1Text || !el2Text || !el3Text) {
      return createJsonResponse(false, "All 3 elements are required");
    }

    // Verify SPREADSHEET_ID placeholder
    if (!SPREADSHEET_ID || SPREADSHEET_ID === "PASTE_YOUR_GOOGLE_SHEET_ID_HERE") {
      return createJsonResponse(false, "Spreadsheet ID is not configured in Code.gs. Please paste your Google Spreadsheet ID.");
    }

    // Open Spreadsheet by ID
    var ss;
    try {
      ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    } catch (ssErr) {
      Logger.log("Spreadsheet ID Error: " + ssErr.toString());
      return createJsonResponse(false, "Spreadsheet ID error: Could not open spreadsheet with ID '" + SPREADSHEET_ID + "'. Please check the ID and permissions.");
    }

    // Open specific sheet tab by name
    var sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) {
      Logger.log("Sheet Name Error: Sheet '" + SHEET_NAME + "' not found.");
      return createJsonResponse(false, "Sheet name error: Sheet tab named '" + SHEET_NAME + "' was not found in the spreadsheet.");
    }

    // Ensure header row exists if sheet is brand new / empty
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(["Date & Time", "Element 1", "Element 2", "Element 3"]);
    }

    // Prepare timestamp row and append
    var timestamp = new Date();
    var rowData = [timestamp, el1Text, el2Text, el3Text];

    sheet.appendRow(rowData);
    Logger.log("Successfully appended row: " + JSON.stringify(rowData));

    // Return exact requested success JSON response
    var response = {
      "success": true,
      "message": "3 elements saved successfully"
    };

    return ContentService.createTextOutput(JSON.stringify(response))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    Logger.log("Error in doPost: " + error.toString());
    return createJsonResponse(false, "Execution error: " + error.toString());
  }
}

/**
 * Temporary TEST function to debug Google Sheet connectivity directly from Apps Script editor
 */
function testWriteToSheet() {
  try {
    Logger.log("Starting testWriteToSheet execution...");

    if (!SPREADSHEET_ID || SPREADSHEET_ID === "PASTE_YOUR_GOOGLE_SHEET_ID_HERE") {
      Logger.log("ERROR: Spreadsheet ID is not configured. Please paste your Google Spreadsheet ID into SPREADSHEET_ID.");
      return;
    }

    var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    var sheet = ss.getSheetByName(SHEET_NAME);

    if (!sheet) {
      Logger.log("ERROR: Sheet tab named '" + SHEET_NAME + "' was not found in the spreadsheet.");
      return;
    }

    // Ensure header row exists if sheet is brand new / empty
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(["Date & Time", "Element 1", "Element 2", "Element 3"]);
    }

    var testRow = [
      new Date(),
      "TEST_ELEMENT_1",
      "TEST_ELEMENT_2",
      "TEST_ELEMENT_3"
    ];

    sheet.appendRow(testRow);
    Logger.log("TEST ROW WRITTEN SUCCESSFULLY");
  } catch (error) {
    Logger.log("Error in testWriteToSheet: " + error.toString());
  }
}

/**
 * Helper to build JSON responses
 */
function createJsonResponse(success, message) {
  var response = {
    "success": success,
    "message": message
  };
  return ContentService.createTextOutput(JSON.stringify(response))
    .setMimeType(ContentService.MimeType.JSON);
}
