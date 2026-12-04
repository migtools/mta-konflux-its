# MTA Release Sign-Off Document Automation

Automated system for creating MTA release sign-off documents pre-populated with test results from Konflux pipelines.

## Overview

When you trigger the Slack workflow with an MTA version and operator NVR:
1. Slack workflow writes data to a Google Spreadsheet
2. Apps Script automatically creates a sign-off document from template
3. Test results are fetched from the test results spreadsheet (populated by Konflux pipelines)
4. Sign-off document is automatically populated with test statuses

## Quick Links

### 🚀 Start Here
**Slack Workflow**: [Create MTA Sign-Off Doc](https://redhat.enterprise.slack.com/workflows/...)
- Trigger this workflow to create a new sign-off document

### 📊 Spreadsheets

**Sign-Off Tracker** (workflow writes here):
https://docs.google.com/spreadsheets/d/1QV0S6EOFEnowZMLVltYjE5BfT8kYrC_GJfTQ9H0lvhU/edit?gid=0#gid=0
- Tracks all sign-off doc creation requests
- Contains Apps Script that creates docs
- Document URLs are recorded here

**Test Results** (Konflux pipelines log here):
https://docs.google.com/spreadsheets/d/1bWZ-0V6ssuqZ10IPGNby7KURqCG-g3c9DSlH4Dy9_CY/edit?gid=707351756#gid=707351756
- Stores test results from all 3 Konflux pipelines (UI, ROSA, Upgrade)
- Auto-populated by pipeline finally tasks
- Data is auto-cleaned after 20 days

### 📁 Generated Documents

**Sign-Off Documents Folder**:
https://drive.google.com/drive/u/0/folders/1qWJBSj4dxorG4Sds8qputmx8LMhVw9RH
- All generated sign-off documents are stored here
- Named as: `MTA <version> QE Sign Off`

## How It Works

### 1. Konflux Pipelines Log Test Results

Three pipelines automatically log test results to the **Test Results spreadsheet**:

**UI Pipeline** (`mta-fbc-ui-koncur-e2e-pipeline`):
- Logs: UI Test Status, DAST Status, Koncur Status
- Logs OCP version tested (extracted from snapshot annotation)
- Task: `tasks/slack-notification.yaml`

**ROSA Pipeline** (`mta-tier0-rosa-pipeline`):
- Logs: ROSA Test Status
- Logs OCP version tested
- Task: `tasks/multicloud/slack-notification-tier0.yaml`

**Upgrade Pipeline** (`mta-fbc-upgrade-e2e-pipeline`):
- Logs: Upgrade Status (Pass if all 3 steps succeed: pre-upgrade, upgrade, post-upgrade)
- Logs OCP version tested
- Task: `tasks/slack-notification-upgrade.yaml`

**Data Format**:
- Statuses: `Pass`, `Fail`, `Skipped`
- Each pipeline run creates one row
- Same NVR can have multiple rows (different OCP versions)

### 2. User Triggers Slack Workflow

Fill in the workflow form:
- **Version**: e.g., `8.3.4`
- **Operator NVR**: e.g., `mta-operator-container-8.3.4-1`
- **CLI NVR**: e.g., `mta-cli-container-8.3.4-1`
- **Stage Date**: e.g., `04/12/2026`
- **GA Date**: e.g., `10/12/2026`

### 3. Apps Script Creates Document

**Location**: Sign-Off Tracker spreadsheet → Extensions → Apps Script

**What it does**:
1. Detects new row added to spreadsheet
2. Fetches test results from Test Results spreadsheet by Operator NVR
3. Groups results by OCP version
4. Creates new document from template
5. Populates with:
   - Version, NVR, dates
   - OCP versions tested (e.g., OCP 5.0, OCP 4.22, OCP 4.21)
   - Test statuses: ✅ Passed / ❌ Failed / ⏭️ Skipped
6. Saves document URL back to Sign-Off Tracker spreadsheet

### 4. Document is Ready

The generated sign-off document contains:
- **MTA Regression on OCP**: UI test status per OCP version
- **Security(DAST)**: Aggregated DAST status across all OCP versions
- **ROSA**: Aggregated ROSA test status
- **MTA Hub Koncur**: Aggregated Koncur test status
- **Operator Upgrade**: Aggregated upgrade status

## Test Result Aggregation Rules

**Per-OCP Version** (UI tests):
- Each OCP version row shows the most recent UI test status for that OCP version

**Aggregated** (DAST, Koncur, ROSA, Upgrade):
- Shows the first non-empty status found across all OCP versions
- Uses most recent test run if multiple exist

**Example**:
If the spreadsheet has:
```
OCP 5.0  → Upgrade: Pass
OCP 4.22 → UI: Fail, DAST: Pass, Koncur: Pass
OCP 4.21 → UI: Fail, DAST: Pass, Koncur: Pass
```

Sign-off doc shows:
```
OCP 5.0 (tier0)      → ❌ Failed (no UI test for 5.0)
OCP 4.22 (tier0)     → ❌ Failed
OCP 4.21 (tier0)     → ❌ Failed
Security(DAST)       → ✅ Passed
ROSA                 → (empty - no ROSA tests)
MTA Hub Koncur       → ✅ Passed
Operator Upgrade     → ✅ Passed
```

## Maintenance

### Auto-Cleanup (Test Results Spreadsheet)

**Script**: `docs/google-apps-script-cleanup.js`

**What it does**:
- Runs daily at 2am-3am
- Deletes rows with timestamps older than 20 days
- Keeps spreadsheet size manageable

**Setup**:
1. Test Results spreadsheet → Extensions → Apps Script
2. Already configured with time-based trigger

### Updating Form Entry IDs

If the Google Form questions change, update entry IDs in **all 3 slack notification tasks**:

1. `tasks/slack-notification.yaml` (UI pipeline)
2. `tasks/slack-notification-upgrade.yaml` (Upgrade pipeline)
3. `tasks/multicloud/slack-notification-tier0.yaml` (ROSA pipeline)

**How to find entry IDs**:
1. Open Google Form in edit mode
2. Click on a question
3. Look at URL: `entry.1234567890` is the entry ID
4. Update the form submission code in all 3 tasks

## Troubleshooting

### Sign-off doc not created

**Check**:
1. Sign-Off Tracker spreadsheet → Status column shows error?
2. Apps Script → View → Execution log for errors
3. Verify Operator NVR exactly matches what's in Test Results spreadsheet

### Test results not populating

**Check**:
1. Test Results spreadsheet has data for that NVR?
2. OCP Version column is populated?
3. Status columns have `Pass`/`Fail`/`Skipped` (not `Succeeded`/`Failed`)?

**Common issues**:
- **Wrong NVR format**: Must match exactly (including build number)
- **No test data yet**: Pipelines haven't run for this NVR
- **Column mismatch**: Apps Script column mapping doesn't match spreadsheet

### OCP versions not updating

**Check**:
1. Template has placeholders: `OCP <latest ver>`, `OCP <latest ver - 1>`, etc.
2. Test Results spreadsheet has OCP Version populated
3. Apps Script has correct TEST_COLS mapping

### Double parentheses in dates

**Check**:
- Template should have `((xx/yy/202z))` (double parentheses)
- Apps Script replaces with single parentheses `(04/12/2026)`
- If you see double in output, the regex replacement needs updating

## Architecture Diagram

```
┌─────────────────┐
│ Konflux         │
│ Pipelines       │
│ (UI/ROSA/       │
│  Upgrade)       │
└────────┬────────┘
         │
         │ Log test results
         │ (via Google Form)
         ▼
┌─────────────────────────┐
│ Test Results            │
│ Spreadsheet             │
│ (Form Responses)        │
│                         │
│ - Timestamp             │
│ - Snapshot              │
│ - Operator NVR          │
│ - OCP Version           │
│ - UI/DAST/Koncur/ROSA/  │
│   Upgrade Status        │
└─────────────────────────┘
         ▲
         │ Fetch by NVR
         │
┌────────┴────────┐       ┌─────────────────┐
│ User triggers   │──────▶│ Sign-Off Tracker│
│ Slack Workflow  │       │ Spreadsheet     │
└─────────────────┘       └────────┬────────┘
                                   │
                                   │ Apps Script
                                   │ (on change trigger)
                                   ▼
                          ┌─────────────────┐
                          │ Sign-Off Doc    │
                          │ Template        │
                          └────────┬────────┘
                                   │
                                   │ Create copy
                                   │ + populate
                                   ▼
                          ┌─────────────────┐
                          │ Generated       │
                          │ Sign-Off Doc    │
                          │                 │
                          │ MTA x.x.x       │
                          │ QE Sign Off     │
                          └─────────────────┘
```

## Files Reference

### Konflux Tasks (Git Repository)

**UI Pipeline Slack Task**:
- Path: `tasks/slack-notification.yaml`
- Logs: UI, DAST, Koncur statuses
- Form submission after Slack notification

**ROSA Pipeline Slack Task**:
- Path: `tasks/multicloud/slack-notification-tier0.yaml`
- Logs: ROSA status
- Extracts OCP version from snapshot

**Upgrade Pipeline Slack Task**:
- Path: `tasks/slack-notification-upgrade.yaml`
- Logs: Upgrade status (aggregated from pre/upgrade/post)
- Determines overall Pass/Fail

### Apps Scripts

**Sign-Off Document Creator**:
- Location: Sign-Off Tracker spreadsheet → Extensions → Apps Script
- File: `docs/google-apps-script-signoff-enhanced.js`
- Main function: `onFormSubmit()`

**Test Results Cleanup**:
- Location: Test Results spreadsheet → Extensions → Apps Script
- File: `docs/google-apps-script-cleanup.js`
- Main function: `cleanupOldData()`
- Runs: Daily at 2am-3am

## Support

For issues or questions:
1. Check the Sign-Off Tracker Status column for error messages
2. Review Apps Script execution logs
3. Verify test data exists in Test Results spreadsheet
4. Contact the MTA QE team
