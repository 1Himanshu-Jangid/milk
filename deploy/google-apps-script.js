// Paste this into Extensions -> Apps Script inside a blank Google Sheet
// in your Gmail/Google account, then Deploy -> New deployment -> Web app
// (Execute as: Me, Who has access: Anyone), and add the Web App URL
// as GOOGLE_SCRIPT_URL in Vercel Environment Variables.

const SHEET_NAME = 'MilkKhataDB';
const CHUNK_SIZE = 40000;

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  return sheet;
}

function doGet() {
  const sheet = getOrCreateSheet();
  const lastRow = sheet.getLastRow();
  let raw = '';
  if (lastRow >= 1) {
    const values = sheet.getRange(1, 1, lastRow, 1).getValues();
    raw = values.map((r) => String(r[0] || '')).join('');
  }
  return ContentService.createTextOutput(
    JSON.stringify({ ok: true, data: raw ? JSON.parse(raw) : null })
  ).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const sheet = getOrCreateSheet();
  const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
  const chunks = [];
  for (let i = 0; i < raw.length; i += CHUNK_SIZE) {
    chunks.push([raw.slice(i, i + CHUNK_SIZE)]);
  }
  sheet.clearContents();
  if (chunks.length > 0) {
    sheet.getRange(1, 1, chunks.length, 1).setValues(chunks);
  }
  return ContentService.createTextOutput(
    JSON.stringify({ ok: true })
  ).setMimeType(ContentService.MimeType.JSON);
}
