# MTA Sign-Off Document Automation Setup

This guide walks you through setting up automated creation of MTA release sign-off documents from Slack.

## Overview

- **Trigger**: Slack Workflow (form submission)
- **Action**: Google Apps Script creates a new sign-off doc from template
- **Result**: Link to the new document posted back to Slack

---

## Part 1: Deploy the Google Apps Script

### 1. Create the Apps Script Project

1. Go to [script.google.com](https://script.google.com)
2. Click **New project**
3. Name it "MTA Sign-Off Doc Generator"

### 2. Add the Code

1. Delete the default code
2. Copy the entire contents of `create-signoff-doc.gs` and paste it
3. The configuration should already have the correct IDs:
   ```javascript
   const TEMPLATE_DOC_ID = '19u5tbIjmk1BB8qvxVDoqtbOpht7vW68PWGiBrK0PXWY';
   const DESTINATION_FOLDER_ID = '1qWJBSj4dxorG4Sds8qputmx8LMhVw9RH';
   ```
   
   These point to:
   - Template: "MTA z-stream Release QE Sign Off Template" (in Templates folder)
   - Destination: Your sign-off docs folder

### 3. Test the Script (Optional but Recommended)

1. In the Apps Script editor, select the function `testCreateDocument` from the dropdown
2. Click **Run**
3. Authorize the script when prompted (you'll need to review permissions)
4. Check the **Execution log** - it should show a Google Docs URL
5. Visit the URL to verify the test document was created correctly
6. Delete the test document from your Drive folder

### 4. Deploy as Web App

1. Click **Deploy** → **New deployment**
2. Click the gear icon ⚙️ next to "Select type"
3. Choose **Web app**
4. Configure:
   - **Description**: "MTA Sign-Off Doc Creator"
   - **Execute as**: **Me** (your account)
   - **Who has access**: **Anyone** (required for Slack to call it)
5. Click **Deploy**
6. **Important**: Copy the **Web app URL** - you'll need this for Slack
   - It looks like: `https://script.google.com/macros/s/ABC123.../exec`

### 5. Note the Web App URL

Save this URL somewhere - you'll paste it into Slack Workflow Builder.

---

## Part 2: Create the Slack Workflow

### 1. Open Workflow Builder

1. In Slack, click your workspace name → **Tools** → **Workflow Builder**
2. Click **Create Workflow**

### 2. Configure the Workflow Trigger

1. **Name**: "Create MTA Sign-Off Doc"
2. **Choose a way to start**: Select **Shortcut**
3. **Shortcut name**: "Create MTA sign-off document"
4. **Short description**: "Generate a new MTA release sign-off document"
5. Click **Next**

### 3. Add a Form Step

1. Click **Add Step** → **Send a form**
2. Configure the form:
   - **Form title**: "Create MTA Sign-Off Document"
   - **Submit button text**: "Create Document"

3. Add these form fields:

   **Field 1: Version** (required)
   - Question: "MTA Version Number"
   - Answer type: Short answer
   - Placeholder: "e.g., 8.2.4"
   - Variable name: `version`

   **Field 2: Operator NVR** (required)
   - Question: "Operator NVR"
   - Answer type: Long answer
   - Placeholder: "mta-operator-container-8.2.4-..."
   - Variable name: `operator_nvr`

   **Field 3: CLI NVR** (required)
   - Question: "CLI NVR"
   - Answer type: Long answer
   - Placeholder: "mta-cli-container-8.2.4-..."
   - Variable name: `cli_nvr`

   **Field 4: Stage Date** (optional)
   - Question: "Stage Date"
   - Answer type: Short answer
   - Placeholder: "dd/mm/yyyy (leave blank for today)"
   - Variable name: `stage_date`

   **Field 5: GA Date** (optional)
   - Question: "GA Date"
   - Answer type: Short answer
   - Placeholder: "dd/mm/yyyy (leave blank if unknown)"
   - Variable name: `ga_date`

4. Click **Save**

### 4. Add a Webhook Step

1. Click **Add Step** → **Send a webhook**
2. **Webhook URL**: Paste your Google Apps Script web app URL from Part 1, Step 4
3. **Request body**: Select "JSON"
4. Click **Add a variable** and map the form fields:
   ```json
   {
     "version": "Insert variable: version",
     "operator_nvr": "Insert variable: operator_nvr",
     "cli_nvr": "Insert variable: cli_nvr",
     "stage_date": "Insert variable: stage_date",
     "ga_date": "Insert variable: ga_date"
   }
   ```
   
   **Note**: For each value, click "Insert a variable" button and select the matching form field.

5. Click **Save**

### 5. Add a Success Message Step

1. Click **Add Step** → **Send a message**
2. **Send this message to**: Person who clicked the button (or choose a channel)
3. **Message text**:
   ```
   ✅ Sign-off document created successfully!
   
   Document: Insert variable: doc_name from webhook
   Link: Insert variable: doc_url from webhook
   ```
   
   (Use "Insert a variable" and select variables from the webhook response)

4. Click **Save**

### 6. Publish the Workflow

1. Review all steps
2. Click **Publish** (top right)
3. The workflow is now live!

---

## Usage

### From Slack:

1. Click the **⚡ Shortcuts** button (lightning bolt, bottom left of message box)
2. Search for "Create MTA sign-off document"
3. Fill out the form:
   - Version: `8.2.4`
   - Operator NVR: `mta-operator-container-8.2.4-202611060434.p2.gdee0f37.assembly.stream.el9`
   - CLI NVR: `mta-cli-container-8.2.4-202611060434.p2.gab99cee.assembly.stream.el9`
   - Stage Date: `05/11/2026` (optional)
   - GA Date: `12/11/2026` (optional)
4. Click **Create Document**
5. Wait a few seconds for the confirmation message with the doc link

---

## Troubleshooting

### "Webhook failed" error in Slack

1. Check the Apps Script execution logs:
   - Go to [script.google.com](https://script.google.com)
   - Open your project
   - Click **Executions** (left sidebar)
   - Look for errors

2. Common issues:
   - **Permission denied**: Re-authorize the script
   - **Invalid folder/template ID**: Double-check the IDs in the script configuration
   - **Rate limit**: Wait a few minutes and try again

### Document created but formatting is wrong

1. Open the template document and verify placeholder text matches what the script expects
2. Update the `replacements` object in the script if placeholders changed
3. Redeploy the script: **Deploy** → **Manage deployments** → Edit → **Deploy**

### Need to update the script

1. Make changes in the Apps Script editor
2. Save the script
3. **Deploy** → **Manage deployments** 
4. Click the edit icon (pencil) next to your deployment
5. Update **Version**: Select **New version**
6. Click **Deploy**
7. No changes needed in Slack - same webhook URL still works

---

## Customization

### Adding More Jira Version Mappings

Edit the `getJiraVersionId()` function in the script:

```javascript
const versionMap = {
  '8.3.1': '112020',
  '8.2.4': '112436',
  '8.2.5': 'YOUR_JIRA_VERSION_ID',  // Add more here
};
```

### Changing Date Format

Edit the `formatDate()` function to change from dd/mm/yyyy to another format.

### Adding More Form Fields

1. Add the field in Slack Workflow Builder form
2. Add the variable to the webhook JSON payload
3. Update the script's `createSignOffDocument()` function to use the new field

---

## Maintenance

### When the template changes

1. Update the placeholder text replacements in the script
2. Test with `testCreateDocument()`
3. Redeploy (see "Need to update the script" above)

### Regular tasks

- Keep the Jira version mapping up to date
- Review Apps Script execution logs monthly for errors
- Test the workflow after major Slack updates

---

## Security Note

The web app is set to "Anyone" access, but it only creates documents - no data is exposed. The webhook URL is not secret, but someone would need to know the exact URL to call it. Consider:

- Reviewing Apps Script execution logs regularly
- Setting up Google Cloud logging if needed
- Using a service account for production environments
