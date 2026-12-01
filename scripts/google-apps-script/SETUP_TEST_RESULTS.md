# MTA Test Results Logger Setup

This guide walks you through setting up the Google Apps Script to log pipeline test results to a central spreadsheet.

---

## Overview

```
Pipeline runs → Task calls webhook → Apps Script → Logs to "MTA Test Results" sheet
```

**What you'll set up:**
1. Deploy Google Apps Script as a web app
2. Get the webhook URL
3. Create Kubernetes secret with the webhook URL
4. Add task to pipeline

---

## Part 1: Deploy the Google Apps Script

### 1. Open Google Apps Script

1. Go to [script.google.com](https://script.google.com)
2. Click **New project**
3. Name it: **"MTA Test Results Logger"**

### 2. Add the Code

1. Delete the default code
2. Open: `/home/sshveta/Work/mta/mta-konflux-its/scripts/google-apps-script/test-results-logger.gs`
3. Copy the entire contents
4. Paste into the Apps Script editor
5. The spreadsheet ID is already configured:
   ```javascript
   const SPREADSHEET_ID = '1spvl2dn00lzZbZN628xjlbTtYDiQzCPq4S8iP8qZ_yY';
   ```
6. Click **Save** (💾)

### 3. Initialize the Spreadsheet Headers (Optional but Recommended)

1. In Apps Script, select function: `initializeHeaders` from the dropdown
2. Click **Run** ▶️
3. **Authorize** when prompted:
   - Click **Review permissions**
   - Choose your Google account
   - Click **Advanced** → **Go to MTA Test Results Logger (unsafe)**
   - Click **Allow**
4. Go to your spreadsheet - you should see headers in Row 1

**Or manually add headers:**
- A1: Timestamp
- B1: Snapshot
- C1: Operator NVR
- D1: OCP Version
- E1: UI Test Status
- F1: UI Branch
- G1: DAST Status
- H1: Koncur Status
- I1: Koncur Branch
- J1: Pipeline Link
- K1: Pipeline Type

### 4. Test the Script (Optional)

1. Select function: `testLogResults`
2. Click **Run** ▶️
3. Check your spreadsheet - you should see a test row added
4. Delete the test row

### 5. Deploy as Web App

1. Click **Deploy** → **New deployment**
2. Click the gear icon ⚙️ next to "Select type"
3. Choose **Web app**
4. Configure:
   - **Description**: "MTA Test Results Logger"
   - **Execute as**: **Me** (your account)
   - **Who has access**: **Anyone** ⚠️ Required for pipelines to call it
5. Click **Deploy**
6. **IMPORTANT**: Copy the **Web app URL**
   - Format: `https://script.google.com/macros/s/ABC123.../exec`
   - **Save this URL** - you'll need it for the Kubernetes secret

---

## Part 2: Create Kubernetes Secret

### 1. Connect to Your Konflux Cluster

```bash
# Login to your cluster (adjust as needed)
oc login --token=YOUR_TOKEN --server=YOUR_SERVER
```

### 2. Create the Secret

Replace `YOUR_WEBHOOK_URL` with the URL from Part 1, Step 5:

```bash
oc create secret generic google-sheet-webhook \
  --from-literal=url='YOUR_WEBHOOK_URL' \
  -n art-mta-tenant
```

**Example:**
```bash
oc create secret generic google-sheet-webhook \
  --from-literal=url='https://script.google.com/macros/s/AKfycbxABC123.../exec' \
  -n art-mta-tenant
```

### 3. Verify the Secret

```bash
oc get secret google-sheet-webhook -n art-mta-tenant
```

You should see:
```
NAME                    TYPE     DATA   AGE
google-sheet-webhook    Opaque   1      5s
```

---

## Part 3: Test the Webhook

### Test from Command Line

```bash
# Get the webhook URL from the secret
WEBHOOK_URL=$(oc get secret google-sheet-webhook -n art-mta-tenant -o jsonpath='{.data.url}' | base64 -d)

# Send a test request
curl -X POST \
  -H 'Content-Type: application/json' \
  -d '{
    "snapshot": "test-snapshot",
    "nvr": "mta-operator-container-8.3.4.202612011234.p2.gtest123.assembly.stream.el9",
    "ocp_version": "4.20",
    "ui_tests": "PASS",
    "dast_scan": "PASS",
    "koncur_tests": "PASS",
    "pipeline": "https://test-link.com",
    "pipeline_type": "UI"
  }' \
  "$WEBHOOK_URL"
```

**Expected response:**
```json
{"success":true,"message":"Test results logged successfully"}
```

**Check your spreadsheet** - you should see a new row with the test data!

If successful, delete the test row.

---

## Part 4: Add Task to Pipeline

This is done in the code - we'll add the `log-to-spreadsheet` task to the UI pipeline.

The task will automatically:
- Extract test results from the pipeline
- Call the webhook
- Log results to your spreadsheet

---

## Troubleshooting

### "Permission denied" when running script

1. Re-authorize the script in Apps Script
2. Make sure you're logged in with the correct Google account

### Webhook returns 404 or error

1. Check the deployment URL is correct
2. Re-deploy the script: Deploy → Manage deployments → Edit → New version → Deploy
3. Update the Kubernetes secret with the new URL

### No data appears in spreadsheet

1. Check Apps Script **Executions** (⚡ icon) for errors
2. Verify the spreadsheet ID is correct
3. Test with the curl command above

### Secret not found in pipeline

1. Make sure the secret is in the correct namespace: `art-mta-tenant`
2. Verify secret name matches what's in the task: `google-sheet-webhook`

---

## Maintenance

### Update the Script

1. Edit code in Apps Script editor
2. Click **Save**
3. Deploy → Manage deployments → Edit → **New version** → Deploy
4. URL stays the same, no need to update Kubernetes secret

### View Logs

- Apps Script → **Executions** (left sidebar) to see all webhook calls and errors

### Add More Columns

1. Update `TEST_COLUMNS` mapping in the script
2. Update `initializeHeaders()` function
3. Update pipeline task parameters

---

## What's Next?

After completing this setup:
1. ✅ Webhook is deployed and accessible
2. ✅ Kubernetes secret is created
3. 🔄 Add `log-to-spreadsheet` task to pipelines (next step)
4. 🔄 Test with actual pipeline run

Your test results will start appearing in the spreadsheet automatically!
