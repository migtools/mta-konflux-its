/**
 * MTA Test Results Logger - Production Version
 *
 * This script receives test results from multiple pipelines (UI, ROSA, CLI, etc.)
 * and logs them to a central Google Sheet.
 *
 * Spreadsheet: "Results"
 * Sheet URL: https://docs.google.com/spreadsheets/d/1bWZ-0V6ssuqZ10IPGNby7KURqCG-g3c9DSlH4Dy9_CY/edit
 * Webhook URL: https://script.google.com/a/macros/redhat.com/s/AKfycby0rQxzEEoQPug1qLBDrXfV1TifVIJd-LSMfenHEQFnvq-UKOl0i6Yc0pR9tKC8S78Tmw/exec
 * Access: Anyone within RedHat
 */

// ========== CONFIGURATION ==========

const SPREADSHEET_ID = '1bWZ-0V6ssuqZ10IPGNby7KURqCG-g3c9DSlH4Dy9_CY';
const SHEET_NAME = 'Results';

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

// ========== WEBHOOK HANDLERS ==========

/**
 * Handles POST requests from pipelines
 */
function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    logTestResults(data);
    return createSuccessResponse('Test results logged successfully');
  } catch (error) {
    Logger.log('Error in doPost: ' + error.toString());
    return createErrorResponse(error.toString());
  }
}

/**
 * Handles GET requests (for testing)
 */
function doGet(e) {
  return createSuccessResponse('Results Logger is running. Use POST to submit test results.');
}

// ========== CORE FUNCTIONS ==========

/**
 * Logs test results to the spreadsheet
 */
function logTestResults(data) {
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = spreadsheet.getSheetByName(SHEET_NAME);

  if (!sheet) {
    throw new Error('Sheet "' + SHEET_NAME + '" not found in spreadsheet');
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

// ========== HELPER FUNCTIONS ==========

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

// ========== TEST FUNCTIONS ==========

/**
 * Test function - run this to test manually
 */
function testLogResults() {
  const testData = {
    snapshot: 'fbc-mta-8-3-20261201-120000-000',
    nvr: 'mta-operator-container-8.3.5.202612011200.p2.gtest789.assembly.stream.el9',
    ocp_version: '4.21',
    ui_tests: ':white_check_mark:',
    ui_branch: 'release-0.11',
    dast_scan: ':white_check_mark:',
    koncur_tests: ':white_check_mark:',
    koncur_branch: 'release-0.11',
    pipeline: 'https://konflux-ui.apps.kflux-ocp-p01.7ayg.p1.openshiftapps.com/test',
    pipeline_type: 'UI'
  };

  logTestResults(testData);
  Logger.log('Test data logged successfully');
}

/**
 * Test NVR lookup
 */
function testLookupNVR() {
  const testNVR = 'mta-operator-container-8.3.5.202612011200.p2.gtest789.assembly.stream.el9';
  const results = getTestResultsByNVR(testNVR);

  if (results) {
    Logger.log('Found results for ' + testNVR);
    Logger.log(JSON.stringify(results, null, 2));
  } else {
    Logger.log('No results found for ' + testNVR);
  }
}
