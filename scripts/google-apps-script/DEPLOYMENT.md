# MTA Test Results Logger - Deployment Guide

This guide covers deploying and using the test results logger in Konflux pipelines.

---

## Overview

**Purpose**: Automatically log test results from all pipelines to a central Google Sheet

**Flow**:
```
Pipeline runs → log-to-spreadsheet task → Google Apps Script → Google Sheet
```

---

## Deployed Configuration

### Google Sheet
- **Name**: Results
- **URL**: https://docs.google.com/spreadsheets/d/1bWZ-0V6ssuqZ10IPGNby7KURqCG-g3c9DSlH4Dy9_CY/edit
- **Access**: Shared with MTA team

### Google Apps Script Webhook
- **URL**: `https://script.google.com/a/macros/redhat.com/s/AKfycby0rQxzEEoQPug1qLBDrXfV1TifVIJd-LSMfenHEQFnvq-UKOl0i6Yc0pR9tKC8S78Tmw/exec`
- **Access**: Anyone within RedHat
- **Script location**: Attached to the Google Sheet (Extensions → Apps Script)

### Sheet Columns
| Column | Description |
|--------|-------------|
| A | Timestamp (auto-generated) |
| B | Snapshot name |
| C | Operator NVR |
| D | OCP Version |
| E | UI Test Status (PASS/FAIL/SKIPPED/N/A) |
| F | UI Test Branch |
| G | DAST Status (PASS/FAIL/SKIPPED/N/A) |
| H | Koncur Test Status (PASS/FAIL/SKIPPED/N/A) |
| I | Koncur Test Branch |
| J | Pipeline Link (Konflux UI) |
| K | Pipeline Type (UI/ROSA/CLI/Upgrade/etc.) |

---

## Kubernetes Secret Setup

The webhook URL must be stored as a Kubernetes secret in the `art-mta-tenant` namespace.

### Create the Secret

```bash
# Login to Konflux cluster
oc login --token=YOUR_TOKEN --server=YOUR_SERVER

# Create the secret
oc create secret generic google-sheet-webhook \
  --from-literal=url='https://script.google.com/a/macros/redhat.com/s/AKfycby0rQxzEEoQPug1qLBDrXfV1TifVIJd-LSMfenHEQFnvq-UKOl0i6Yc0pR9tKC8S78Tmw/exec' \
  -n art-mta-tenant
```

### Verify the Secret

```bash
oc get secret google-sheet-webhook -n art-mta-tenant
```

Expected output:
```
NAME                    TYPE     DATA   AGE
google-sheet-webhook    Opaque   1      5s
```

---

## Using in Pipelines

### Add the Task to Your Pipeline

The `log-to-spreadsheet` task is located at: `tasks/log-to-spreadsheet.yaml`

**Example usage in a pipeline:**

```yaml
- name: log-test-results
  when:
    - input: "$(tasks.deploy-operator.status)"
      operator: in
      values: ["Succeeded"]
  params:
    - name: operatorNVR
      value: "$(tasks.extract-operator-nvr.results.operatorNVR)"
    - name: snapshotName
      value: "$(context.pipelineRun.name)"
    - name: ocpVersion
      value: "4.21"  # Can be extracted dynamically
    - name: uiTestStatus
      value: "$(tasks.run-e2e-tests.status)"
    - name: dastStatus
      value: "$(tasks.run-dast-scan.status)"
    - name: koncurStatus
      value: "$(tasks.run-koncur-tests.status)"
    - name: pipelineLink
      value: "https://konflux-ui.apps.kflux-ocp-p01.7ayg.p1.openshiftapps.com/ns/art-mta-tenant/applications/fbc-mta-8-3/pipelineruns/$(context.pipelineRun.name)"
    - name: pipelineType
      value: "UI"
  taskRef:
    resolver: git
    params:
      - name: url
        value: https://github.com/migtools/mta-konflux-its
      - name: revision
        value: main
      - name: pathInRepo
        value: tasks/log-to-spreadsheet.yaml
```

### Task Parameters

| Parameter | Required | Description | Example |
|-----------|----------|-------------|---------|
| `operatorNVR` | Yes | Operator NVR | `mta-operator-container-8.3.4...` |
| `snapshotName` | Yes | Snapshot/build name | `fbc-mta-8-3-20261201...` |
| `ocpVersion` | No | OCP version tested | `4.21` |
| `uiTestStatus` | No | UI test status | `Succeeded` or `Failed` or `SKIPPED` |
| `dastStatus` | No | DAST scan status | `Succeeded` or `Failed` or `SKIPPED` |
| `koncurStatus` | No | Koncur test status | `Succeeded` or `Failed` or `SKIPPED` |
| `pipelineLink` | Yes | Link to pipeline run | `https://konflux-ui.apps...` |
| `pipelineType` | No | Type of pipeline | `UI`, `ROSA`, `CLI`, `Upgrade` (default: `UI`) |
| `webhookSecretName` | No | Secret name | `google-sheet-webhook` (default) |
| `webhookSecretKey` | No | Key in secret | `url` (default) |

**Note**: Test status values can be:
- Tekton task status: `Succeeded`, `Failed`, `Skipped`
- Or plain text: `PASS`, `FAIL`, `SKIPPED`

The task automatically converts them to: `PASS`, `FAIL`, `SKIPPED`, or `N/A`

---

## Status Conversion

The script automatically converts emojis and status values:

| Input | Output |
|-------|--------|
| `:white_check_mark:` | `PASS` |
| `Succeeded` | `PASS` |
| `:x:` | `FAIL` |
| `Failed` | `FAIL` |
| `None` | `SKIPPED` |
| `SKIPPED` | `SKIPPED` |
| (empty) | `N/A` |

---

## Viewing Results

### Access the Sheet
Open: https://docs.google.com/spreadsheets/d/1bWZ-0V6ssuqZ10IPGNby7KURqCG-g3c9DSlH4Dy9_CY/edit

### Filter Results
- **By NVR**: Use spreadsheet filters on Column C
- **By Pipeline Type**: Filter Column K
- **By Test Status**: Filter columns E, G, or H
- **By Date**: Filter Column A (Timestamp)

### Export Data
- **File** → **Download** → Choose format (CSV, Excel, etc.)

---

## Troubleshooting

### Secret Not Found
```
Error: secret "google-sheet-webhook" not found
```

**Solution**: Create the secret (see "Create the Secret" above)

### Webhook Returns 401/403
**Cause**: Webhook URL is restricted to RedHat users only

**Solution**: Pipeline must run with RedHat service account credentials (default in Konflux)

### No Data Appearing in Sheet
1. Check Apps Script execution logs:
   - Open the sheet → Extensions → Apps Script
   - Click **Executions** (⚡ icon in left sidebar)
   - Look for recent executions and errors

2. Check pipeline logs:
   - Look for the `log-test-results` task output
   - Should show `✅ Test results logged successfully`

3. Check the webhook URL in the secret:
   ```bash
   oc get secret google-sheet-webhook -n art-mta-tenant -o jsonpath='{.data.url}' | base64 -d
   ```

### Wrong Data Format
If data appears incorrect in the sheet, check:
- Task parameter values in the pipeline
- Status conversion (see "Status Conversion" above)

---

## Maintenance

### Update the Webhook URL
If the Google Apps Script is redeployed and the URL changes:

```bash
# Delete old secret
oc delete secret google-sheet-webhook -n art-mta-tenant

# Create new secret with updated URL
oc create secret generic google-sheet-webhook \
  --from-literal=url='NEW_WEBHOOK_URL_HERE' \
  -n art-mta-tenant
```

### Update the Script
1. Open: https://docs.google.com/spreadsheets/d/1bWZ-0V6ssuqZ10IPGNby7KURqCG-g3c9DSlH4Dy9_CY/edit
2. Click **Extensions** → **Apps Script**
3. Make changes to the script
4. Click **Save**
5. **Deploy** → **Manage deployments** → **Edit** → **New version** → **Deploy**
6. URL stays the same (no need to update secret)

---

## Integration with Sign-Off Docs

The test results can be automatically pulled into sign-off documents:

**Function**: `getTestResultsByNVR(nvr)`

This function is available in the Apps Script and can be called from the sign-off doc creation script to lookup test results for a specific NVR.

**Example**:
```javascript
const results = getTestResultsByNVR('mta-operator-container-8.3.4...');
// Returns: {nvr, ocp_version, ui_test_status, dast_status, koncur_status, ...}
```

---

## Related Documentation

- **Sign-Off Doc Automation**: `scripts/google-apps-script/SETUP_SHEET.md`
- **Task Definition**: `tasks/log-to-spreadsheet.yaml`
- **Apps Script Source**: `scripts/google-apps-script/test-results-logger-clean.gs`
