/**
 * MTA Release Sign-Off Document Generator (Google Sheet Triggered)
 *
 * This script creates a new MTA release sign-off document from a template
 * when a new row is added to the Google Sheet (triggered from Slack form).
 *
 * Setup:
 * 1. Create a Google Sheet to collect form responses
 * 2. Open the sheet → Extensions → Apps Script
 * 3. Paste this code
 * 4. Update TEMPLATE_DOC_ID and DESTINATION_FOLDER_ID below
 * 5. Set up the onFormSubmit trigger (see SETUP_SHEET.md)
 */

// ========== CONFIGURATION ==========

// Template document ID (from the URL: docs.google.com/document/d/TEMPLATE_ID/edit)
// Template name: "MTA z-stream Release QE Sign Off Template" (in Templates folder)
const TEMPLATE_DOC_ID = '19u5tbIjmk1BB8qvxVDoqtbOpht7vW68PWGiBrK0PXWY';

// Destination folder ID (from the URL: drive.google.com/drive/folders/FOLDER_ID)
// This is where the new sign-off docs will be created (NOT in Templates folder)
const DESTINATION_FOLDER_ID = '1qWJBSj4dxorG4Sds8qputmx8LMhVw9RH';

// Column mapping (adjust if your sheet columns are different)
const COLUMNS = {
  TIMESTAMP: 0,      // A - Automatically added by form
  VERSION: 1,        // B - MTA Version
  OPERATOR_NVR: 2,   // C - Operator NVR
  CLI_NVR: 3,        // D - CLI NVR
  STAGE_DATE: 4,     // E - Stage Date
  GA_DATE: 5,        // F - GA Date
  DOC_URL: 6,        // G - Document URL (populated by script)
  STATUS: 7          // H - Status (populated by script)
};

// ========== MAIN FUNCTION ==========

/**
 * Triggered when the sheet changes (new row added by Slack)
 * This runs automatically when Slack adds form data to the sheet
 */
function onFormSubmit(e) {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();

    // Find the last row with data
    const lastRow = sheet.getLastRow();

    // Skip if it's just the header row
    if (lastRow <= 1) {
      Logger.log('Only header row exists, skipping');
      return;
    }

    // Check if this row has already been processed (has a status)
    const statusCell = sheet.getRange(lastRow, COLUMNS.STATUS + 1).getValue();
    if (statusCell && statusCell !== '') {
      Logger.log('Row ' + lastRow + ' already processed, skipping');
      return;
    }

    Logger.log('Processing new row: ' + lastRow);

    // Get the data from the new row
    const rowData = sheet.getRange(lastRow, 1, 1, sheet.getLastColumn()).getValues()[0];

    const version = rowData[COLUMNS.VERSION] || '';
    const operatorNvr = rowData[COLUMNS.OPERATOR_NVR] || '';
    const cliNvr = rowData[COLUMNS.CLI_NVR] || '';
    const stageDate = rowData[COLUMNS.STAGE_DATE] || formatDate(new Date());
    const gaDate = rowData[COLUMNS.GA_DATE] || '';

    // Validate required fields
    if (!version) {
      updateSheetStatus(sheet, lastRow, 'ERROR: Version is required');
      return;
    }

    // Update status to "Processing..."
    updateSheetStatus(sheet, lastRow, 'Processing...');

    // Create the document
    const newDoc = createSignOffDocument(version, operatorNvr, cliNvr, stageDate, gaDate);

    // Update the sheet with the doc URL and success status
    sheet.getRange(lastRow, COLUMNS.DOC_URL + 1).setValue(newDoc.url);
    updateSheetStatus(sheet, lastRow, 'Created ✓');

    Logger.log('Document created: ' + newDoc.url);

  } catch (error) {
    Logger.log('Error: ' + error.toString());

    // Update sheet with error status
    try {
      const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
      const lastRow = sheet.getLastRow();
      updateSheetStatus(sheet, lastRow, 'ERROR: ' + error.message);
    } catch (e2) {
      Logger.log('Could not update status: ' + e2.toString());
    }
  }
}

/**
 * Updates the status column in the sheet
 */
function updateSheetStatus(sheet, row, status) {
  sheet.getRange(row, COLUMNS.STATUS + 1).setValue(status);
}

/**
 * Creates a new sign-off document from the template
 */
function createSignOffDocument(version, operatorNvr, cliNvr, stageDate, gaDate) {
  // Get template and destination folder
  const template = DriveApp.getFileById(TEMPLATE_DOC_ID);
  const folder = DriveApp.getFolderById(DESTINATION_FOLDER_ID);

  // Create document name
  const docName = `MTA ${version} QE Sign Off`;

  // Make a copy of the template
  const newFile = template.makeCopy(docName, folder);
  const newDoc = DocumentApp.openById(newFile.getId());
  const body = newDoc.getBody();

  // Replace placeholders
  const replacements = {
    '<version>': version,
    'mta-operator-container-8.3.1-202610080743.p2.g8603921.assembly.stream.el9': operatorNvr,
    'MTA <version>': `MTA ${version}`,
    'MTA <release number>': `MTA ${version}`,
    '<release number>': version,
    '<Upgrade path e.g 8.3.0 -> 8.3.1>': generateUpgradePath(version)
  };

  // Apply replacements
  for (const [placeholder, value] of Object.entries(replacements)) {
    body.replaceText(placeholder, value);
  }

  // Replace CLI NVR if provided
  if (cliNvr) {
    body.replaceText('NVR:', `CLI NVR: ${cliNvr}\nNVR:`);
  }

  // Update Jira release link
  const jiraVersionId = getJiraVersionId(version);
  if (jiraVersionId) {
    const jiraUrl = `https://redhat.atlassian.net/projects/MTA/versions/${jiraVersionId}/tab/release-report-all-issues`;
    body.replaceText('https://redhat.atlassian.net/projects/MTA/versions/112020/tab/release-report-all-issues', jiraUrl);
  }

  // Update dates if provided
  if (stageDate) {
    body.replaceText('(xx/yy/202z)', `(${stageDate})`);
  }

  newDoc.saveAndClose();

  return {
    id: newFile.getId(),
    name: docName,
    url: newFile.getUrl()
  };
}

/**
 * Generates upgrade path text (e.g., "8.2.3 -> 8.2.4")
 */
function generateUpgradePath(version) {
  try {
    const parts = version.split('.');
    if (parts.length === 3) {
      const major = parts[0];
      const minor = parts[1];
      const patch = parseInt(parts[2]);

      if (patch > 0) {
        const previousPatch = patch - 1;
        return `${major}.${minor}.${previousPatch} -> ${version}`;
      }
    }
  } catch (e) {
    Logger.log('Could not generate upgrade path: ' + e);
  }

  return `<previous version> -> ${version}`;
}

/**
 * Attempts to map version to Jira version ID
 */
function getJiraVersionId(version) {
  const versionMap = {
    '8.3.1': '112020',
    '8.2.4': '112436',
    // Add more mappings as needed
  };

  return versionMap[version] || null;
}

/**
 * Formats a date as dd/mm/yyyy
 */
function formatDate(date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Manual test function - run this to test without form submission
 */
function testCreateDocumentManual() {
  const testData = {
    version: '8.2.5',
    operator_nvr: 'mta-operator-container-8.2.5-202611170000.p2.gtest123.assembly.stream.el9',
    cli_nvr: 'mta-cli-container-8.2.5-202611170000.p2.gtest456.assembly.stream.el9',
    stage_date: '17/11/2026',
    ga_date: '24/11/2026'
  };

  const result = createSignOffDocument(
    testData.version,
    testData.operator_nvr,
    testData.cli_nvr,
    testData.stage_date,
    testData.ga_date
  );

  Logger.log('Created document: ' + result.url);
  return result;
}

/**
 * Initialize the sheet with proper headers
 * Run this once to set up the sheet headers
 */
function initializeSheetHeaders() {
  const sheet = SpreadsheetApp.getActiveSheet();
  const headers = [
    'Timestamp',
    'Version',
    'Operator NVR',
    'CLI NVR',
    'Stage Date',
    'GA Date',
    'Document URL',
    'Status'
  ];

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  sheet.setFrozenRows(1);

  Logger.log('Headers initialized');
}
