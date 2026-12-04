/**
 * Google Apps Script for Automatic Data Cleanup
 *
 * This script automatically deletes spreadsheet rows with timestamps older than 20 days.
 *
 * Setup Instructions:
 * 1. Open your Google Sheet: https://docs.google.com/spreadsheets/d/1bWZ-0V6ssuqZ10IPGNby7KURqCG-g3c9DSlH4Dy9_CY/edit
 * 2. Click Extensions → Apps Script
 * 3. Delete any existing code in the editor
 * 4. Paste this entire script
 * 5. Click the disk icon to save (name it "Auto Cleanup")
 * 6. Set up time-based trigger:
 *    - Click the clock icon (Triggers) in the left sidebar
 *    - Click "+ Add Trigger" (bottom right)
 *    - Choose function: cleanupOldData
 *    - Choose event source: Time-driven
 *    - Choose type of time trigger: Day timer
 *    - Choose time of day: 2am to 3am (or your preferred time)
 *    - Click Save
 * 7. Grant permissions when prompted
 *
 * The script will now run automatically every day and delete rows older than 20 days.
 */

function cleanupOldData() {
  const RETENTION_DAYS = 20;
  const SHEET_NAME = 'Form Responses 1';  // The sheet where form responses are stored

  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);

    if (!sheet) {
      Logger.log('Error: Sheet "' + SHEET_NAME + '" not found');
      return;
    }

    const dataRange = sheet.getDataRange();
    const data = dataRange.getValues();

    // Skip if only header row exists
    if (data.length <= 1) {
      Logger.log('No data rows to process');
      return;
    }

    const now = new Date();
    const cutoffDate = new Date(now.getTime() - (RETENTION_DAYS * 24 * 60 * 60 * 1000));

    Logger.log('Current date: ' + now);
    Logger.log('Cutoff date (20 days ago): ' + cutoffDate);

    let deletedCount = 0;

    // Iterate backwards to avoid index shifting issues when deleting rows
    for (let i = data.length - 1; i >= 1; i--) {  // Start at 1 to skip header row
      const timestamp = data[i][0];  // Column A (index 0) contains the timestamp

      // Check if timestamp is valid and older than cutoff
      if (timestamp instanceof Date && timestamp < cutoffDate) {
        sheet.deleteRow(i + 1);  // +1 because sheet rows are 1-indexed
        deletedCount++;
        Logger.log('Deleted row ' + (i + 1) + ' with timestamp: ' + timestamp);
      }
    }

    Logger.log('Cleanup complete. Deleted ' + deletedCount + ' rows older than ' + RETENTION_DAYS + ' days');

    // Optional: Send email notification if rows were deleted
    // Uncomment the lines below and replace with your email to get notifications
    /*
    if (deletedCount > 0) {
      MailApp.sendEmail({
        to: 'your-email@redhat.com',
        subject: 'MTA Test Results Cleanup Report',
        body: 'Cleanup completed. Deleted ' + deletedCount + ' rows older than ' + RETENTION_DAYS + ' days.\n\n' +
              'Cutoff date: ' + cutoffDate
      });
    }
    */

  } catch (error) {
    Logger.log('Error during cleanup: ' + error.toString());

    // Optional: Send error notification
    // Uncomment the lines below and replace with your email to get error notifications
    /*
    MailApp.sendEmail({
      to: 'your-email@redhat.com',
      subject: 'MTA Test Results Cleanup Error',
      body: 'Error during cleanup: ' + error.toString()
    });
    */
  }
}

/**
 * Manual test function - run this once to verify the script works
 * This will show you what would be deleted without actually deleting anything
 */
function testCleanupDryRun() {
  const RETENTION_DAYS = 20;
  const SHEET_NAME = 'Form Responses 1';

  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);

  if (!sheet) {
    Logger.log('Error: Sheet "' + SHEET_NAME + '" not found');
    return;
  }

  const dataRange = sheet.getDataRange();
  const data = dataRange.getValues();

  if (data.length <= 1) {
    Logger.log('No data rows to process');
    return;
  }

  const now = new Date();
  const cutoffDate = new Date(now.getTime() - (RETENTION_DAYS * 24 * 60 * 60 * 1000));

  Logger.log('=== DRY RUN - No rows will be deleted ===');
  Logger.log('Current date: ' + now);
  Logger.log('Cutoff date (20 days ago): ' + cutoffDate);
  Logger.log('');

  let wouldDeleteCount = 0;

  for (let i = 1; i < data.length; i++) {  // Skip header row
    const timestamp = data[i][0];

    if (timestamp instanceof Date && timestamp < cutoffDate) {
      wouldDeleteCount++;
      Logger.log('Would delete row ' + (i + 1) + ': ' + timestamp + ' | Snapshot: ' + data[i][1]);
    }
  }

  Logger.log('');
  Logger.log('=== Summary ===');
  Logger.log('Total data rows: ' + (data.length - 1));
  Logger.log('Rows that would be deleted: ' + wouldDeleteCount);
  Logger.log('Rows that would remain: ' + (data.length - 1 - wouldDeleteCount));
}
