/**
 * MTA Release Sign-Off Document Generator (Enhanced with Test Results)
 *
 * This script creates a new MTA release sign-off document from a template
 * when a new row is added to the Google Sheet (triggered from Slack form).
 * It automatically populates test results from the test results spreadsheet.
 *
 * Setup:
 * 1. Replace the existing Apps Script code with this enhanced version
 * 2. Update TEST_RESULTS_SPREADSHEET_ID below
 * 3. Grant permissions to access the test results spreadsheet when prompted
 */

// ========== CONFIGURATION ==========

// Template document ID
const TEMPLATE_DOC_ID = '19u5tbIjmk1BB8qvxVDoqtbOpht7vW68PWGiBrK0PXWY';

// Destination folder ID
const DESTINATION_FOLDER_ID = '1qWJBSj4dxorG4Sds8qputmx8LMhVw9RH';

// Test results spreadsheet ID (the one where pipelines log results)
const TEST_RESULTS_SPREADSHEET_ID = '1bWZ-0V6ssuqZ10IPGNby7KURqCG-g3c9DSlH4Dy9_CY';
const TEST_RESULTS_SHEET_NAME = 'Form Responses 1';

// Column mapping for sign-off tracker sheet
const COLUMNS = {
  TIMESTAMP: 0,
  VERSION: 1,
  OPERATOR_NVR: 2,
  CLI_NVR: 3,
  STAGE_DATE: 4,
  GA_DATE: 5,
  DOC_URL: 6,
  STATUS: 7
};

// Column mapping for test results sheet
const TEST_COLS = {
  TIMESTAMP: 0,
  SNAPSHOT: 1,
  OPERATOR_NVR: 2,
  OCP_VERSION: 3,
  UI_TEST: 4,
  KONCUR: 5,     // Fixed: Koncur is column 5
  DAST: 6,       // Fixed: DAST is column 6
  ROSA: 7,
  UPGRADE: 8,
  PIPELINE_TYPE: 9
};

// ========== MAIN FUNCTION ==========

function onFormSubmit(e) {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    const lastRow = sheet.getLastRow();

    if (lastRow <= 1) {
      Logger.log('Only header row exists, skipping');
      return;
    }

    const statusCell = sheet.getRange(lastRow, COLUMNS.STATUS + 1).getValue();
    if (statusCell && statusCell !== '') {
      Logger.log('Row ' + lastRow + ' already processed, skipping');
      return;
    }

    Logger.log('Processing new row: ' + lastRow);

    const rowData = sheet.getRange(lastRow, 1, 1, sheet.getLastColumn()).getValues()[0];

    const version = rowData[COLUMNS.VERSION] || '';
    const operatorNvr = rowData[COLUMNS.OPERATOR_NVR] || '';
    const cliNvr = rowData[COLUMNS.CLI_NVR] || '';
    const stageDate = rowData[COLUMNS.STAGE_DATE] || formatDate(new Date());
    const gaDate = rowData[COLUMNS.GA_DATE] || '';

    if (!version) {
      updateSheetStatus(sheet, lastRow, 'ERROR: Version is required');
      return;
    }

    updateSheetStatus(sheet, lastRow, 'Processing...');

    // Fetch test results BEFORE creating the document
    let testResults = null;
    if (operatorNvr) {
      Logger.log('Fetching test results for NVR: ' + operatorNvr);
      testResults = fetchTestResults(operatorNvr);
      Logger.log('Test results found: ' + JSON.stringify(testResults, null, 2));
    }

    // Create the document with test results
    const newDoc = createSignOffDocument(version, operatorNvr, cliNvr, stageDate, gaDate, testResults);

    sheet.getRange(lastRow, COLUMNS.DOC_URL + 1).setValue(newDoc.url);
    updateSheetStatus(sheet, lastRow, 'Created ✓');

    Logger.log('Document created: ' + newDoc.url);

  } catch (error) {
    Logger.log('Error: ' + error.toString());
    try {
      const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
      const lastRow = sheet.getLastRow();
      updateSheetStatus(sheet, lastRow, 'ERROR: ' + error.message);
    } catch (e2) {
      Logger.log('Could not update status: ' + e2.toString());
    }
  }
}

function updateSheetStatus(sheet, row, status) {
  sheet.getRange(row, COLUMNS.STATUS + 1).setValue(status);
}

// ========== FETCH TEST RESULTS ==========

/**
 * Fetch test results from the test results spreadsheet by NVR
 */
function fetchTestResults(nvr) {
  try {
    const testSheet = SpreadsheetApp.openById(TEST_RESULTS_SPREADSHEET_ID)
      .getSheetByName(TEST_RESULTS_SHEET_NAME);

    if (!testSheet) {
      Logger.log('Test results sheet not found');
      return null;
    }

    const data = testSheet.getDataRange().getValues();

    // Skip header row
    if (data.length <= 1) {
      Logger.log('No test data found');
      return null;
    }

    // Find all matching rows for this NVR
    const matchingRows = [];
    for (let i = 1; i < data.length; i++) {
      if (data[i][TEST_COLS.OPERATOR_NVR] === nvr) {
        matchingRows.push({
          timestamp: data[i][TEST_COLS.TIMESTAMP],
          ocpVersion: data[i][TEST_COLS.OCP_VERSION],
          uiTest: data[i][TEST_COLS.UI_TEST],
          dast: data[i][TEST_COLS.DAST],
          koncur: data[i][TEST_COLS.KONCUR],
          rosa: data[i][TEST_COLS.ROSA],
          upgrade: data[i][TEST_COLS.UPGRADE],
          pipelineType: data[i][TEST_COLS.PIPELINE_TYPE]
        });
      }
    }

    if (matchingRows.length === 0) {
      Logger.log('No test results found for NVR: ' + nvr);
      return null;
    }

    // Group by OCP version
    return aggregateTestResultsByOCP(matchingRows);

  } catch (error) {
    Logger.log('Error fetching test results: ' + error.toString());
    return null;
  }
}

/**
 * Aggregate test results by OCP version
 */
function aggregateTestResultsByOCP(rows) {
  const ocpMap = {};

  // Group by OCP version
  for (const row of rows) {
    const ocp = row.ocpVersion || 'Unknown';

    if (!ocpMap[ocp]) {
      ocpMap[ocp] = {
        uiTest: '',
        dast: '',
        koncur: '',
        rosa: '',
        upgrade: '',
        latestTimestamp: null
      };
    }

    // Keep the most recent result for each test type per OCP version
    const current = ocpMap[ocp];
    const rowTime = new Date(row.timestamp);

    if (!current.latestTimestamp || rowTime > current.latestTimestamp) {
      current.latestTimestamp = rowTime;

      // Update test statuses (only if they have values)
      if (row.uiTest) current.uiTest = row.uiTest;
      if (row.dast) current.dast = row.dast;
      if (row.koncur) current.koncur = row.koncur;
      if (row.rosa) current.rosa = row.rosa;
      if (row.upgrade) current.upgrade = row.upgrade;
    }
  }

  // Sort OCP versions (highest first)
  const sortedVersions = Object.keys(ocpMap).sort((a, b) => {
    return compareVersions(b, a); // Descending order
  });

  return {
    byOcpVersion: ocpMap,
    sortedOcpVersions: sortedVersions
  };
}

/**
 * Compare version strings (e.g., "4.22" vs "5.0")
 */
function compareVersions(v1, v2) {
  if (v1 === 'Unknown') return -1;
  if (v2 === 'Unknown') return 1;

  const parts1 = v1.split('.').map(Number);
  const parts2 = v2.split('.').map(Number);

  for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
    const p1 = parts1[i] || 0;
    const p2 = parts2[i] || 0;

    if (p1 !== p2) {
      return p1 - p2;
    }
  }

  return 0;
}

// ========== CREATE SIGN-OFF DOCUMENT ==========

function createSignOffDocument(version, operatorNvr, cliNvr, stageDate, gaDate, testResults) {
  const template = DriveApp.getFileById(TEMPLATE_DOC_ID);
  const folder = DriveApp.getFolderById(DESTINATION_FOLDER_ID);

  const docName = `MTA ${version} QE Sign Off`;
  const newFile = template.makeCopy(docName, folder);
  const newDoc = DocumentApp.openById(newFile.getId());
  const body = newDoc.getBody();

  // Basic replacements
  const replacements = {
    '<version>': version,
    'mta-operator-container-8.3.1-202610080743.p2.g8603921.assembly.stream.el9': operatorNvr,
    'MTA <version>': `MTA ${version}`,
    'MTA <release number>': `MTA ${version}`,
    '<release number>': version,
    '<Upgrade path e.g 8.3.0 -> 8.3.1>': generateUpgradePath(version)
  };

  for (const [placeholder, value] of Object.entries(replacements)) {
    body.replaceText(placeholder, value);
  }

  if (cliNvr) {
    body.replaceText('NVR:', `CLI NVR: ${cliNvr}\nNVR:`);
  }

  const jiraVersionId = getJiraVersionId(version);
  if (jiraVersionId) {
    const jiraUrl = `https://redhat.atlassian.net/projects/MTA/versions/${jiraVersionId}/tab/release-report-all-issues`;
    body.replaceText('https://redhat.atlassian.net/projects/MTA/versions/112020/tab/release-report-all-issues', jiraUrl);
  }

  if (stageDate) {
    body.replaceText('\\(\\(xx/yy/202z\\)\\)', `(${stageDate})`);
  }

  // Update with test results
  if (testResults) {
    updateDocWithTestResults(body, testResults);
  }

  newDoc.saveAndClose();

  return {
    id: newFile.getId(),
    name: docName,
    url: newFile.getUrl()
  };
}

/**
 * Update document with test results
 */
function updateDocWithTestResults(body, testResults) {
  const sortedOcp = testResults.sortedOcpVersions;
  const ocpData = testResults.byOcpVersion;

  // Update OCP version placeholders
  if (sortedOcp.length >= 1) {
    const ocp1 = sortedOcp[0];
    body.replaceText('OCP <latest ver>', `OCP ${ocp1}`);
  }

  if (sortedOcp.length >= 2) {
    const ocp2 = sortedOcp[1];
    body.replaceText('OCP <latest ver - 1> \\(tier0\\)', `OCP ${ocp2} (tier0)`);
  }

  if (sortedOcp.length >= 3) {
    const ocp3 = sortedOcp[2];
    body.replaceText('OCP <latest ver -2> \\(tier0\\)', `OCP ${ocp3} (tier0)`);
  }

  // Aggregate DAST, Koncur, ROSA, Upgrade from all OCP versions
  let dastStatus = '';
  let koncurStatus = '';
  let rosaStatus = '';
  let upgradeStatus = '';

  for (const ocp of sortedOcp) {
    const data = ocpData[ocp];
    if (!dastStatus && data.dast) dastStatus = data.dast;
    if (!koncurStatus && data.koncur) koncurStatus = data.koncur;
    if (!rosaStatus && data.rosa) rosaStatus = data.rosa;
    if (!upgradeStatus && data.upgrade) upgradeStatus = data.upgrade;
  }

  // Find and update the testing summary table
  const tables = body.getTables();

  for (let tableIndex = 0; tableIndex < tables.length; tableIndex++) {
    const table = tables[tableIndex];
    const numRows = table.getNumRows();

    for (let rowIndex = 0; rowIndex < numRows; rowIndex++) {
      const row = table.getRow(rowIndex);
      const numCells = row.getNumCells();

      if (numCells >= 1) {
        // Get text from both columns
        const cell0Text = row.getCell(0).getText().trim();
        const cell1Text = numCells >= 2 ? row.getCell(1).getText().trim() : '';

        // Check for OCP version rows (UI tests) - these are in cell 1
        for (let j = 0; j < sortedOcp.length; j++) {
          const ocp = sortedOcp[j];
          const ocpPattern1 = `OCP ${ocp}`;
          const ocpPattern2 = `OCP ${ocp} (tier0)`;

          if (cell1Text === ocpPattern1 || cell1Text === ocpPattern2) {
            // Update the "Stage" column (usually column index 2)
            if (numCells >= 3) {
              const stageCell = row.getCell(2);
              stageCell.clear();
              stageCell.setText(formatTestStatus(ocpData[ocp].uiTest));
            }
            break;
          }
        }

        // Check for Security(DAST) - in cell 1
        if (cell1Text === 'Security(DAST)' && dastStatus) {
          if (numCells >= 3) {
            const stageCell = row.getCell(2);
            stageCell.clear();
            stageCell.setText(formatTestStatus(dastStatus));
          }
        }

        // Check for ROSA - in cell 1
        if (cell1Text === 'ROSA' && rosaStatus) {
          if (numCells >= 3) {
            const stageCell = row.getCell(2);
            stageCell.clear();
            stageCell.setText(formatTestStatus(rosaStatus));
          }
        }

        // Check for MTA Hub Koncur - in cell 0
        if (cell0Text === 'MTA Hub Koncur' && koncurStatus) {
          if (numCells >= 3) {
            const stageCell = row.getCell(2);
            stageCell.clear();
            stageCell.setText(formatTestStatus(koncurStatus));
          }
        }

        // Check for Operator Upgrade - in cell 0
        if (cell0Text.indexOf('Operator Upgrade') >= 0 && upgradeStatus) {
          if (numCells >= 3) {
            const stageCell = row.getCell(2);
            stageCell.clear();
            stageCell.setText(formatTestStatus(upgradeStatus));
          }
        }
      }
    }
  }
}

/**
 * Format test status as checkbox symbol
 * Handles both old format (Succeeded/Failed) and new format (Pass/Fail)
 */
function formatTestStatus(status) {
  if (!status) return 'Not started';

  status = status.toString().toLowerCase();

  // Handle new format (Pass/Fail)
  if (status === 'pass' || status === 'succeeded') {
    return '✅ Passed';
  } else if (status === 'fail' || status === 'failed') {
    return '❌ Failed';
  } else if (status === 'skipped') {
    return '⏭️ Skipped';
  } else {
    return 'Not started';
  }
}

// ========== HELPER FUNCTIONS ==========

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

function getJiraVersionId(version) {
  const versionMap = {
    '8.3.1': '112020',
    '8.2.4': '112436',
  };

  return versionMap[version] || null;
}

function formatDate(date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

// ========== TEST FUNCTIONS ==========

function testCreateDocumentManual() {
  const testData = {
    version: '8.3.4',
    operator_nvr: 'mta-operator-container-8.3.4.202612031107.p2.g3cceead.assembly.stream.el9',
    cli_nvr: 'mta-cli-container-8.3.4-1',
    stage_date: '03/12/2026',
    ga_date: '10/12/2026'
  };

  // Fetch test results
  const testResults = fetchTestResults(testData.operator_nvr);

  const result = createSignOffDocument(
    testData.version,
    testData.operator_nvr,
    testData.cli_nvr,
    testData.stage_date,
    testData.ga_date,
    testResults
  );

  Logger.log('Created document: ' + result.url);
  return result;
}

function testFetchResults() {
  const nvr = 'mta-operator-container-8.3.4-1';  // Replace with actual NVR
  const results = fetchTestResults(nvr);
  Logger.log(JSON.stringify(results, null, 2));
}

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
