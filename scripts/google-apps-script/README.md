# MTA Sign-Off Document Automation

Automatically create MTA release sign-off documents from Slack using Google Sheets and Google Apps Script.

## What This Does

- **Input**: Fill out a Slack form with version, NVRs, and dates
- **Process**: Slack saves to Google Sheet → Script auto-triggers → Doc created
- **Output**: New sign-off doc created with link saved back to the sheet

## Files

**Recommended Approach (Slack → Sheet → Script):**
- `create-signoff-from-sheet.gs` - Apps Script triggered by sheet changes
- `SETUP_SHEET.md` - Complete setup instructions (START HERE)

**Alternative Approach (Direct webhook - requires Slack paid plan):**
- `create-signoff-doc.gs` - Apps Script web app
- `SETUP.md` - Setup for webhook approach

## Quick Start

1. **Read SETUP_SHEET.md** for the recommended approach
2. Create a Google Sheet
3. Set up Apps Script with trigger
4. Create Slack Workflow that adds to the sheet
5. Use the workflow link in Slack to create docs

## Example Usage

In Slack, run the "Create MTA sign-off document" shortcut:

```
Version: 8.2.4
Operator NVR: mta-operator-container-8.2.4-202611060434.p2.gdee0f37.assembly.stream.el9
CLI NVR: mta-cli-container-8.2.4-202611060434.p2.gab99cee.assembly.stream.el9
Stage Date: 05/11/2026
GA Date: 12/11/2026
```

Result: A new doc "MTA 8.2.4 QE Sign Off" is created in your Google Drive folder.

## Template Location

- **Template**: "MTA z-stream Release QE Sign Off Template" (in Templates folder)
  - URL: https://docs.google.com/document/d/19u5tbIjmk1BB8qvxVDoqtbOpht7vW68PWGiBrK0PXWY/edit
- **New Docs Created In**: Main sign-off docs folder (NOT in Templates folder)
  - URL: https://drive.google.com/drive/folders/1qWJBSj4dxorG4Sds8qputmx8LMhVw9RH

## Support

If you encounter issues:
1. Check Apps Script execution logs
2. Review SETUP.md troubleshooting section
3. Test with the `testCreateDocument()` function
