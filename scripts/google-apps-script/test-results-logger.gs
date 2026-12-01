/**
 * MTA Test Results Logger
 *
 * This script receives test results from multiple pipelines (UI, ROSA, CLI, etc.)
 * and logs them to a central Google Sheet.
 *
 * Setup:
 * 1. Create a new Google Sheet named "MTA Test Results"
 * 2. Go to script.google.com and create a new project
 * 3. Paste this code
 * 4. Update SPREADSHEET_ID below
 * 5. Deploy as Web App (Execute as: Me, Access: Anyone)
 * 6. Copy the web app URL for your pipelines
 */

// ========== CONFIGURATION ==========

// Test Results Spreadsheet ID (from the URL: docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit)
const SPREADSHEET_ID = '1spvl2dn00lzZbZN628xjlbTtYDiQzCPq4S8iP8qZ_yY';

// Sheet name (tab name in the spreadsheet)
const SHEET_NAME = 'MTA Test Results';

// Column mapping
const TEST_COLUMNS = {
  TIMESTAMP: 0,       // A - When the test ran
  SNAPSHOT: 1,        // B - Snapshot name
  NVR: 2,            // C - Operator NVR
  OCP_VERSION: 3,    // D - OCP version tested
  UI_TEST_STATUS: 4, // E - UI test status
  UI_BRANCH: 5,      // F - UI test branch
  DAST_STATUS: 6,    // G - DAST scan status
  KONCUR_STATUS: 7,  // H - Koncur test status
  KONCUR_BRANCH: 8,  // I - Koncur test branch
  PIPELINE_LINK: 9,  // J - Link to pipeline run
  PIPELINE_TYPE: 10  // K - Type of pipeline (UI, ROSA, CLI, etc.)
};

// ========== MAIN FUNCTION ==========

/**
 * Handles POST requests from pipelines
 */
function doPost(e) {
  try {
    // Parse incoming data
    const data = JSON.parse(e.postData.contents);

    Logger.log('Received test results: ' + JSON.stringify(data));

    // Log the test results
    logTestResults(data);

    // Return success response
    return createSuccessResponse('Test results logged successfully');

  } catch (error) {
    Logger.log('Error: ' + error.toString());
    return createErrorResponse(error.toString());
  }
}

/**
 * Handles GET requests (for testing)
 */
function doGet(e) {
  return createSuccessResponse('MTA Test Results Logger is running. Use POST to submit test results.');
}

/**
 * Logs test results to the spreadsheet
 */
function logTestResults(data) {
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = spreadsheet.getSheetByName(SHEET_NAME);

  // Create sheet if it doesn't exist
  if (!sheet) {
    sheet = spreadsheet.insertSheet(SHEET_NAME);
    initializeHeaders(sheet);
  }

  // Prepare row data
  const rowData = [
    new Date(),                           // Timestamp
    data.snapshot || '',                  // Snapshot
    data.nvr || data.operator_nvr || '',  // NVR (handle different field names)
    data.ocp_version || '',               // OCP version
    parseStatus(data.ui_tests),           // UI test status
    data.ui_branch || '',                 // UI branch
    parseStatus(data.dast_scan),          // DAST status
    parseStatus(data.koncur_tests),       // Koncur status
    data.koncur_branch || '',             // Koncur branch
    data.pipeline || data.pipeline_link || '', // Pipeline link
    data.pipeline_type || 'UI'            // Pipeline type
  ];

  // Append the row
  sheet.appendRow(rowData);

  Logger.log('Test results logged for NVR: ' + rowData[TEST_COLUMNS.NVR]);

  return rowData;
}

/**
 * Parse status from emoji or text
 */
function parseStatus(status) {
  if (!status) return 'N/A';

  // Convert emoji to text
  if (status.includes(':white_check_mark:') || status === 'Succeeded') {
    return 'PASS';
  } else if (status.includes(':x:') || status === 'Failed') {
    return 'FAIL';
  } else if (status === 'None' || status === 'SKIPPED') {
    return 'SKIPPED';
  }

  return status;
}

/**
 * Initialize sheet headers
 */
function initializeHeaders(sheet) {
  const headers = [
    'Timestamp',
    'Snapshot',
    'Operator NVR',
    'OCP Version',
    'UI Test Status',
    'UI Branch',
    'DAST Status',
    'Koncur Status',
    'Koncur Branch',
    'Pipeline Link',
    'Pipeline Type'
  ];

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  sheet.setFrozenRows(1);

  // Set column widths
  sheet.setColumnWidth(1, 150);  // Timestamp
  sheet.setColumnWidth(2, 200);  // Snapshot
  sheet.setColumnWidth(3, 400);  // NVR
  sheet.setColumnWidth(10, 300); // Pipeline Link

  Logger.log('Headers initialized');
}

/**
 * Find test results for a specific NVR
 * This is called by the sign-off doc creator script
 */
function getTestResultsByNVR(nvr) {
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = spreadsheet.getSheetByName(SHEET_NAME);

  if (!sheet) {
    return null;
  }

  const data = sheet.getDataRange().getValues();

  // Skip header row, search from newest to oldest
  for (let i = data.length - 1; i >= 1; i--) {
    const row = data[i];
    if (row[TEST_COLUMNS.NVR] === nvr) {
      return {
        timestamp: row[TEST_COLUMNS.TIMESTAMP],
        snapshot: row[TEST_COLUMNS.SNAPSHOT],
        nvr: row[TEST_COLUMNS.NVR],
        ocp_version: row[TEST_COLUMNS.OCP_VERSION],
        ui_test_status: row[TEST_COLUMNS.UI_TEST_STATUS],
        ui_branch: row[TEST_COLUMNS.UI_BRANCH],
        dast_status: row[TEST_COLUMNS.DAST_STATUS],
        koncur_status: row[TEST_COLUMNS.KONCUR_STATUS],
        koncur_branch: row[TEST_COLUMNS.KONCUR_BRANCH],
        pipeline_link: row[TEST_COLUMNS.PIPELINE_LINK],
        pipeline_type: row[TEST_COLUMNS.PIPELINE_TYPE]
      };
    }
  }

  return null; // Not found
}

/**
 * Creates a success JSON response
 */
function createSuccessResponse(message) {
  return ContentService.createTextOutput(JSON.stringify({
    success: true,
    message: message
  })).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Creates an error JSON response
 */
function createErrorResponse(errorMessage) {
  return ContentService.createTextOutput(JSON.stringify({
    success: false,
    error: errorMessage
  })).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Test function - run this to test manually
 */
function testLogResults() {
  const testData = {
    snapshot: 'fbc-mta-8-3-20261119-123456-000',
    nvr: 'mta-operator-container-8.3.4.202611191234.p2.g3cceead.assembly.stream.el9',
    ocp_version: '4.20',
    ui_tests: ':white_check_mark:',
    ui_branch: 'release-0.11',
    dast_scan: ':white_check_mark:',
    koncur_tests: ':x:',
    koncur_branch: 'release-0.11',
    pipeline: 'https://konflux-ui.apps.kflux-ocp-p01.7ayg.p1.openshiftapps.com/...',
    pipeline_type: 'UI'
  };

  logTestResults(testData);
  Logger.log('Test data logged successfully');
}

/**
 * Test NVR lookup
 */
function testLookupNVR() {
  const results = getTestResultsByNVR('mta-operator-container-8.3.4.202611191234.p2.g3cceead.assembly.stream.el9');
  Logger.log('Found results: ' + JSON.stringify(results));
}

/**
 * Run this function to initialize headers - callable from dropdown
 * UPDATED VERSION - 2026-12-01
 */
function setupHeaders() {
  Logger.log('!!!!! FUNCTION setupHeaders ENTERED - NEW VERSION 2026-12-01 !!!!!');
  Logger.log('!!!!! If you see this, the new script is loaded !!!!!');

  try {
    Logger.log('=== START setupHeaders ===');
    Logger.log('Step 1: Configuration values');
    Logger.log('  SPREADSHEET_ID: ' + SPREADSHEET_ID);
    Logger.log('  SHEET_NAME: ' + SHEET_NAME);

    Logger.log('Step 2: Opening spreadsheet...');
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    Logger.log('  SUCCESS: Spreadsheet opened');
    Logger.log('  Spreadsheet name: ' + spreadsheet.getName());

    Logger.log('Step 3: Getting all sheets...');
    const sheets = spreadsheet.getSheets();
    Logger.log('  Total sheets: ' + sheets.length);
    for (let i = 0; i < sheets.length; i++) {
      Logger.log('  Sheet ' + (i+1) + ': "' + sheets[i].getName() + '"');
    }

    Logger.log('Step 4: Looking for sheet named: "' + SHEET_NAME + '"');
    let sheet = spreadsheet.getSheetByName(SHEET_NAME);
    Logger.log('  Result: ' + (sheet ? 'FOUND' : 'NOT FOUND'));

    if (!sheet) {
      Logger.log('Step 5: Creating new sheet...');
      sheet = spreadsheet.insertSheet(SHEET_NAME);
      Logger.log('  SUCCESS: Sheet created');
      Logger.log('  New sheet name: ' + sheet.getName());
    } else {
      Logger.log('Step 5: Using existing sheet');
    }

    Logger.log('Step 6: Checking sheet object...');
    Logger.log('  Sheet is null? ' + (sheet === null));
    Logger.log('  Sheet is undefined? ' + (sheet === undefined));
    Logger.log('  Sheet type: ' + typeof sheet);

    if (sheet) {
      Logger.log('  Sheet name: ' + sheet.getName());
      Logger.log('Step 7: Calling initializeHeaders...');

      // Inline the header initialization to avoid function call issues
      const headers = [
        'Timestamp',
        'Snapshot',
        'Operator NVR',
        'OCP Version',
        'UI Test Status',
        'UI Branch',
        'DAST Status',
        'Koncur Status',
        'Koncur Branch',
        'Pipeline Link',
        'Pipeline Type'
      ];

      Logger.log('  Setting headers...');
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      Logger.log('  Setting bold...');
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
      Logger.log('  Freezing header row...');
      sheet.setFrozenRows(1);
      Logger.log('  Setting column widths...');
      sheet.setColumnWidth(1, 150);
      sheet.setColumnWidth(2, 200);
      sheet.setColumnWidth(3, 400);
      sheet.setColumnWidth(10, 300);

      Logger.log('=== SUCCESS: Headers initialized! ===');
    } else {
      Logger.log('=== ERROR: Sheet is still null/undefined! ===');
    }
  } catch (error) {
    Logger.log('=== EXCEPTION CAUGHT ===');
    Logger.log('Error message: ' + error.message);
    Logger.log('Error stack: ' + error.stack);
    throw error;
  }
}
