// =====================================================
// PATCH PIN untuk Code.gs (Google Apps Script)
// Salin ke projek Apps Script anda. Fail ini TIDAK dideploy oleh GitHub.
//
// 1. Apps Script > Project Settings > Script Properties:
//    tambah property APP_PIN = <PIN anda, sekurang-kurangnya 8 aksara>
// 2. Tampal dua fungsi di bawah ke Code.gs.
// 3. Tambah semakan di baris PERTAMA doGet dan selepas JSON.parse dalam doPost
//    (lihat contoh di bawah).
// 4. Deploy > Manage deployments > Edit > Version: New version > Deploy
//    (kekalkan deployment yang sama supaya URL tidak berubah).
// =====================================================

function isAuthorized_(pin) {
  var expected = PropertiesService.getScriptProperties().getProperty('APP_PIN');
  return !!expected && String(pin || '') === expected;
}

function unauthorized_() {
  return ContentService
    .createTextOutput(JSON.stringify({ result: 'error', error: 'unauthorized' }))
    .setMimeType(ContentService.MimeType.JSON);
}

// ---------- Contoh penggunaan ----------
//
// function doGet(e) {
//   if (!isAuthorized_(e.parameter.pin)) return unauthorized_();
//   ... kod sedia ada ...
// }
//
// function doPost(e) {
//   try {
//     var data = JSON.parse(e.postData.contents);
//     if (!isAuthorized_(data.pin)) return unauthorized_();
//     ... kod sedia ada ...
//   } catch (f) { ... }
// }
