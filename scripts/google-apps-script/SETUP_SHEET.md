# MTA Sign-Off Document Automation (Slack → Google Sheet → Apps Script)

This guide sets up automated creation of MTA release sign-off documents using:
- **Slack Workflow** to collect form data
- **Google Sheet** to store submissions
- **Google Apps Script** to auto-create docs when new rows are added

---

## Overview

```
Slack Workflow (Form)
  ↓
Google Sheet (new row added)
  ↓ (automatically triggers)
Google Apps Script
  ↓
New Sign-Off Doc Created
  ↓
Doc link added back to sheet
```

---

## Part 1: Create the Google Sheet

### 1. Create a New Google Sheet

1. Go to [sheets.google.com](https://sheets.google.com)
2. Click **Blank** to create a new sheet
3. Name it: **"MTA Sign-Off Doc Requests"**

### 2. Set Up Column Headers

Add these headers in Row 1:

| A | B | C | D | E | F | G | H |
|---|---|---|---|---|---|---|---|
| Timestamp | Version | Operator NVR | CLI NVR | Stage Date | GA Date | Document URL | Status |

**Tip**: You can run the `initializeSheetHeaders()` function in Apps Script (see Part 2) to do this automatically.

### 3. Note the Sheet ID

From the URL of your sheet:
```
https://docs.google.com/spreadsheets/d/SHEET_ID_HERE/edit
```

Copy the **SHEET_ID_HERE** part - you'll need it for Slack.

---

## Part 2: Set Up Google Apps Script

### 1. Open Apps Script Editor

1. In your Google Sheet, click **Extensions** → **Apps Script**
2. This opens the Apps Script editor

### 2. Add the Code

1. Delete any default code
2. Copy the entire contents of `create-signoff-from-sheet.gs` and paste it
3. The configuration should already be correct:
   ```javascript
   const TEMPLATE_DOC_ID = '19u5tbIjmk1BB8qvxVDoqtbOpht7vW68PWGiBrK0PXWY';
   const DESTINATION_FOLDER_ID = '1qWJBSj4dxorG4Sds8qputmx8LMhVw9RH';
   ```

4. Click **Save** (💾 icon)
5. Name the project: **"MTA Sign-Off Doc Generator"**

### 3. Test the Script (Optional)

1. Select function: `testCreateDocumentManual` from the dropdown
2. Click **Run**
3. **Authorize** when prompted:
   - Click **Review permissions**
   - Choose your Google account
   - Click **Advanced** → **Go to MTA Sign-Off Doc Generator (unsafe)**
   - Click **Allow**
4. Check the execution log - should show a doc URL
5. Delete the test document from your Drive folder

### 4. Set Up the Trigger

**This is the key step that makes it automatic!**

1. In Apps Script editor, click the **clock icon** ⏰ (Triggers) in the left sidebar
2. Click **+ Add Trigger** (bottom right)
3. Configure:
   - **Choose which function to run**: `onFormSubmit`
   - **Choose which deployment should run**: `Head`
   - **Select event source**: `From spreadsheet`
   - **Select event type**: `On form submit`
4. Click **Save**
5. **Authorize** if prompted (same process as step 3)

**Important**: The trigger listens for new rows being added to the sheet and automatically runs the script!

---

## Part 3: Create the Slack Workflow

### 1. Open Workflow Builder

1. In Slack, click your workspace name → **Tools** → **Workflow Builder**
2. Click **Create**

### 2. Set Up the Trigger

1. **Choose how to start**: Select **From a link**
2. **Workflow name**: `Create MTA Sign-Off Doc`
3. Click **Next**

### 3. Add a Form Step

1. Click **Add Step** → **Collect information in a form** (or similar)
2. **Form title**: "Create MTA Sign-Off Document"
3. Click **Add a question** for each field:

   **Question 1: Version**
   - Type: Short answer
   - Label: "MTA Version Number"
   - Placeholder: "e.g., 8.2.4"
   - ✅ Required

   **Question 2: Operator NVR**
   - Type: Long answer
   - Label: "Operator NVR"
   - Placeholder: "mta-operator-container-8.2.4-..."
   - ✅ Required

   **Question 3: CLI NVR**
   - Type: Long answer
   - Label: "CLI NVR"
   - Placeholder: "mta-cli-container-8.2.4-..."
   - ✅ Required

   **Question 4: Stage Date**
   - Type: Short answer
   - Label: "Stage Date"
   - Placeholder: "dd/mm/yyyy (optional)"
   - ☐ Not required

   **Question 5: GA Date**
   - Type: Short answer
   - Label: "GA Date"
   - Placeholder: "dd/mm/yyyy (optional)"
   - ☐ Not required

4. Click **Save**

### 4. Add Google Sheets Step

1. Click **Add Step** → Look for **Google Sheets** options
   - Might be under "Add apps" or "Connect an app"
   - Or search for "Add to Google Sheet" or similar

2. If this is your first time:
   - Click **Connect** to authorize Slack to access Google Sheets
   - Choose your Google account
   - Allow permissions

3. Configure the Google Sheets action:
   - **Action**: Add a row to spreadsheet (or "Create spreadsheet row")
   - **Spreadsheet**: Select your "MTA Sign-Off Doc Requests" sheet
   - **Worksheet**: Select "Sheet1" (or your sheet tab name)

4. **Map the columns** - for each column, insert the form variable:
   - **Column A (Timestamp)**: Leave blank or use "Workflow started time"
   - **Column B (Version)**: Insert variable → Select "MTA Version Number"
   - **Column C (Operator NVR)**: Insert variable → Select "Operator NVR"
   - **Column D (CLI NVR)**: Insert variable → Select "CLI NVR"
   - **Column E (Stage Date)**: Insert variable → Select "Stage Date"
   - **Column F (GA Date)**: Insert variable → Select "GA Date"
   - **Column G (Document URL)**: Leave blank (script will fill this)
   - **Column H (Status)**: Leave blank (script will fill this)

5. Click **Save**

### 5. Add Confirmation Message (Optional)

1. Click **Add Step** → **Send a message**
2. **Send to**: Person who clicked the button
3. **Message**:
   ```
   ✅ Sign-off document request submitted!
   
   Version: [Insert variable: MTA Version Number]
   
   Check the Google Sheet for the document link in a few seconds.
   Sheet: [paste your sheet URL here]
   ```
4. Click **Save**

### 6. Publish the Workflow

1. Review all steps
2. Click **Publish** (top right)
3. **Copy the workflow link** - you can share this in Slack channels

---

## Usage

### From Slack:

1. Click the workflow link (or find it in shortcuts)
2. Fill out the form:
   - Version: `8.2.4`
   - Operator NVR: `mta-operator-container-8.2.4-202611060434.p2.gdee0f37.assembly.stream.el9`
   - CLI NVR: `mta-cli-container-8.2.4-202611060434.p2.gab99cee.assembly.stream.el9`
   - Stage Date: `05/11/2026`
   - GA Date: `12/11/2026`
3. Click **Submit**
4. Wait 5-10 seconds
5. Open the Google Sheet to see:
   - Your request in a new row
   - **Document URL** column filled with the new doc link
   - **Status** showing "Created ✓"

---

## Troubleshooting

### Script doesn't run when row is added

1. Check the trigger:
   - Apps Script → Triggers (clock icon)
   - Make sure `onFormSubmit` trigger exists
   - Event type should be "On form submit" or "On change"

2. Try re-creating the trigger:
   - Delete the existing trigger
   - Add a new one

3. Alternative trigger (if form submit doesn't work):
   - Event type: **On change**
   - This triggers on any sheet change

### Status shows "ERROR: ..."

1. Open Apps Script → **Executions** (left sidebar)
2. Find the failed execution
3. Click to see the error details
4. Common fixes:
   - **Permission denied**: Re-authorize the script
   - **Template not found**: Check TEMPLATE_DOC_ID
   - **Folder not found**: Check DESTINATION_FOLDER_ID

### Document created but wrong data

1. Check column mapping in the script's `COLUMNS` object
2. Make sure sheet columns match:
   ```javascript
   const COLUMNS = {
     TIMESTAMP: 0,      // A
     VERSION: 1,        // B
     OPERATOR_NVR: 2,   // C
     CLI_NVR: 3,        // D
     STAGE_DATE: 4,     // E
     GA_DATE: 5,        // F
     DOC_URL: 6,        // G
     STATUS: 7          // H
   };
   ```
3. Adjust if your columns are in a different order

### Slack can't find Google Sheets integration

1. Make sure you're on a workspace that allows app integrations
2. Try connecting from: slack.com/apps → Search "Google Sheets"
3. Install the Google Sheets app to your workspace first
4. Then come back to Workflow Builder

---

## Viewing All Requests

The Google Sheet becomes a log of all sign-off doc requests:

| Timestamp | Version | Operator NVR | CLI NVR | Stage Date | GA Date | Document URL | Status |
|-----------|---------|--------------|---------|------------|---------|--------------|--------|
| 11/17 10:30 | 8.2.4 | mta-op... | mta-cli... | 05/11/2026 | 12/11/2026 | [link] | Created ✓ |
| 11/18 09:15 | 8.2.5 | mta-op... | mta-cli... | 18/11/2026 | 25/11/2026 | [link] | Created ✓ |

**Benefits:**
- Track all doc creation requests
- Quick access to all doc links
- See creation timestamps
- Troubleshoot failures

---

## Maintenance

### Update the script

1. Edit the script in Apps Script editor
2. Click **Save**
3. Changes take effect immediately (no redeployment needed)

### Add more Jira version mappings

Edit `getJiraVersionId()` function:
```javascript
const versionMap = {
  '8.3.1': '112020',
  '8.2.4': '112436',
  '8.2.5': 'YOUR_VERSION_ID',  // Add here
};
```

### Template changes

If the template placeholders change, update the `replacements` object in `createSignOffDocument()`.

---

## Tips

- **Pin the workflow link** in your Slack release channel
- **Share the Google Sheet** with your team for visibility
- **Filter the sheet** to see only errors: Status column → Filter → "ERROR"
- **Add conditional formatting** to highlight errors in red
