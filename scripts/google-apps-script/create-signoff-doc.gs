/**
 * MTA Release Sign-Off Document Generator
 *
 * This script creates a new MTA release sign-off document from a template.
 * It's designed to be called from Slack Workflow Builder.
 *
 * Setup:
 * 1. Open Google Apps Script: script.google.com
 * 2. Create a new project
 * 3. Paste this code
 * 4. Update TEMPLATE_DOC_ID and DESTINATION_FOLDER_ID below
 * 5. Deploy as Web App (Execute as: Me, Access: Anyone)
 * 6. Copy the web app URL for Slack Workflow Builder
 */

// ========== CONFIGURATION ==========
// TODO: Update these IDs from your Google Drive URLs

// Template document ID (from the URL: docs.google.com/document/d/TEMPLATE_ID/edit)
// Template name: "MTA z-stream Release QE Sign Off Template" (in Templates folder)
const TEMPLATE_DOC_ID = '19u5tbIjmk1BB8qvxVDoqtbOpht7vW68PWGiBrK0PXWY';

// Destination folder ID (from the URL: drive.google.com/drive/folders/FOLDER_ID)
// This is where the new sign-off docs will be created
const DESTINATION_FOLDER_ID = '1qWJBSj4dxorG4Sds8qputmx8LMhVw9RH';

// ========== MAIN FUNCTION ==========

/**
 * Handles POST requests from Slack Workflow Builder
 */
function doPost(e) {
  try {
    // Parse incoming data
    const params = JSON.parse(e.postData.contents);

    const version = params.version || '';
    const operatorNvr = params.operator_nvr || '';
    const cliNvr = params.cli_nvr || '';
    const stageDate = params.stage_date || formatDate(new Date());
    const gaDate = params.ga_date || '';

    // Validate required fields
    if (!version) {
      return createErrorResponse('Version is required');
    }

    // Create the document
    const newDoc = createSignOffDocument(version, operatorNvr, cliNvr, stageDate, gaDate);

    // Return success response
    return createSuccessResponse(newDoc);

  } catch (error) {
    Logger.log('Error: ' + error.toString());
    return createErrorResponse(error.toString());
  }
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

  // Replace CLI NVR if provided (it's in a specific location in the template)
  if (cliNvr) {
    // The CLI NVR might not have a placeholder in template, so we add it after operator NVR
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
 * This is a simple mapping - expand as needed
 */
function getJiraVersionId(version) {
  // You can maintain a mapping here or construct it programmatically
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
 * Creates a success JSON response
 */
function createSuccessResponse(doc) {
  return ContentService.createTextOutput(JSON.stringify({
    success: true,
    doc_name: doc.name,
    doc_url: doc.url,
    message: `Created: ${doc.name}`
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
 * Test function - run this from the Apps Script editor to test
 */
function testCreateDocument() {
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
