/**
 * School WhatsApp Consent Form Platform — Google Apps Script (Pure V8, Asia/Singapore)
 *
 * Role in v2 Architecture:
 * - Never placed on the synchronous WhatsApp caregiver hot path (handled by Cloudflare Worker + D1).
 * - Serves as HMAC-verified Async Mirror to Google Sheets (human-readable school workbook & exports),
 *   Google Drive File Vault (Reference PDFs + Caregiver Uploads + Immutable Daily Raw Webhook JSONL),
 *   Meta Media API uploader/refresher, and Printable SHA-256 PDF Audit Report generator.
 */

var FOLDER_NAMES = {
  REF: '01_Reference_Files',
  UPLOADS: '02_Caregiver_Uploads',
  AUDIT: '03_Audit_Logs'
};

var SHEET_SCHEMAS = {
  Directory: [
    'row_id', 'student_id', 'student_code', 'student_name', 'class_name', 'grade',
    'caregiver_id', 'caregiver_name', 'phone_e164', 'relationship', 'preferred_lang', 'opt_in_status', 'updated_utc'
  ],
  Forms: [
    'form_id', 'short_code', 'title', 'sender_label', 'created_by', 'deadline_utc',
    'dual_caregiver_mode', 'dispatch_mode', 'drive_file_name', 'drive_file_url', 'file_sha256',
    'wa_media_id', 'status', 'question_count', 'updated_utc'
  ],
  Sessions: [
    'session_id', 'form_id', 'form_title', 'student_id', 'student_name', 'class_name',
    'caregiver_name', 'caregiver_phone', 'status', 'consent_outcome', 'has_alert_flag',
    'alert_summary', 'current_q_idx', 'answers_summary', 'answers_json',
    'last_wamid', 'error_code', 'confirmed_utc', 'updated_utc'
  ],
  AuditLog: [
    'audit_id', 'seq', 'event_utc', 'form_id', 'student_id', 'session_id',
    'caregiver_phone', 'wamid', 'action', 'question_id', 'value_text',
    'file_sha256', 'prev_hash', 'entry_hash'
  ],
  SyncStatus: [
    'key', 'value', 'updated_utc'
  ]
};

// =========================================================
// HTTP ENTRYPOINTS
// =========================================================

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : 'health';
  if (action === 'health') {
    var props = PropertiesService.getScriptProperties();
    return jsonOut({
      ok: true,
      service: 'consent-form-gas',
      env: typeof APP_ENV !== 'undefined' ? APP_ENV : 'Dev',
      version: typeof APP_VERSION !== 'undefined' ? APP_VERSION : '1.0.0',
      rootFolderId: typeof ROOT_FOLDER_ID !== 'undefined' ? ROOT_FOLDER_ID : '',
      spreadsheetId: props.getProperty('MASTER_SPREADSHEET_ID') || '',
      timestampUtc: new Date().toISOString()
    });
  }
  return jsonOut({ ok: false, error: 'Unsupported GET action' });
}

function doPost(e) {
  var lock = null;
  try {
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var envelope = JSON.parse(rawBody);

    // Verify Worker HMAC-SHA256 signature + replay timestamp window (5 min)
    var verified = verifySignedEnvelope(envelope);
    if (!verified.ok) {
      return jsonOut({ ok: false, authError: true, error: verified.error });
    }

    var req = verified.payload || {};
    var action = String(req.action || '');
    var data = req.data || {};

    if (action === 'health') {
      var ws = ensureWorkspace();
      return jsonOut({
        ok: true,
        env: typeof APP_ENV !== 'undefined' ? APP_ENV : 'Dev',
        spreadsheetId: ws.spreadsheet.getId(),
        spreadsheetUrl: ws.spreadsheet.getUrl(),
        folders: {
          root: ws.root.getId(),
          ref: ws.refFolder.getId(),
          uploads: ws.uploadsFolder.getId(),
          audit: ws.auditFolder.getId()
        },
        timestampUtc: new Date().toISOString()
      });
    }

    if (action === 'initWorkspace') {
      lock = LockService.getScriptLock();
      lock.waitLock(25000);
      var initialized = ensureWorkspace();
      return jsonOut({
        ok: true,
        spreadsheetId: initialized.spreadsheet.getId(),
        spreadsheetUrl: initialized.spreadsheet.getUrl(),
        rootFolderId: initialized.root.getId(),
        refFolderId: initialized.refFolder.getId(),
        uploadsFolderId: initialized.uploadsFolder.getId(),
        auditFolderId: initialized.auditFolder.getId()
      });
    }

    if (action === 'sheetsSync') {
      lock = LockService.getScriptLock();
      lock.waitLock(25000);
      var syncRes = handleSheetsSync(data.items || []);
      return jsonOut(syncRes);
    }

    if (action === 'uploadReferenceFile') {
      lock = LockService.getScriptLock();
      lock.waitLock(25000);
      var uploadRes = handleUploadReferenceFile(data);
      return jsonOut(uploadRes);
    }

    if (action === 'ensureReferenceFilesPublic') {
      lock = LockService.getScriptLock();
      lock.waitLock(25000);
      var pubRes = handleEnsureReferenceFilesPublic(data);
      return jsonOut(pubRes);
    }

    if (action === 'refreshWaMedia') {
      var refreshRes = handleRefreshWaMedia(data);
      return jsonOut(refreshRes);
    }

    if (action === 'uploadCaregiverMedia') {
      lock = LockService.getScriptLock();
      lock.waitLock(25000);
      var cgRes = handleUploadCaregiverMedia(data);
      return jsonOut(cgRes);
    }

    if (action === 'appendRawAudit') {
      lock = LockService.getScriptLock();
      lock.waitLock(25000);
      var rawRes = handleAppendRawAudit(data.entries || []);
      return jsonOut(rawRes);
    }

    if (action === 'exportAuditPdf') {
      var pdfRes = handleExportAuditPdf(data);
      return jsonOut(pdfRes);
    }

    return jsonOut({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut({
      ok: false,
      error: String(err && err.message ? err.message : err)
    });
  } finally {
    if (lock) {
      try { lock.releaseLock(); } catch (ignore) {}
    }
  }
}

// =========================================================
// HMAC SIGNATURE VERIFICATION
// =========================================================

function verifySignedEnvelope(envelope) {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('WORKER_HMAC_SECRET') || '';

  // Allow one-time bootstrap if secret not configured yet AND setupSecret matches or empty in fresh Dev setup
  if (!secret) {
    if (envelope && envelope.bootstrapSecret && envelope.payload && envelope.payload.action === 'initWorkspace') {
      props.setProperty('WORKER_HMAC_SECRET', String(envelope.bootstrapSecret));
      return { ok: true, payload: envelope.payload };
    }
    return { ok: false, error: 'WORKER_HMAC_SECRET is not configured in GAS Script Properties' };
  }

  if (!envelope || typeof envelope.payloadJson !== 'string' || !envelope.ts || !envelope.sig) {
    return { ok: false, error: 'Missing signed envelope fields (payloadJson, ts, sig)' };
  }

  var nowSec = Math.floor(Date.now() / 1000);
  var reqTs = Number(envelope.ts);
  if (!reqTs || Math.abs(nowSec - reqTs) > 300) {
    return { ok: false, error: 'Signed request timestamp expired or invalid' };
  }

  var message = String(reqTs) + '.' + envelope.payloadJson;
  var sigBytes = Utilities.computeHmacSha256Signature(message, secret, Utilities.Charset.UTF_8);
  var expectedHex = bytesToHex(sigBytes);

  if (!timingSafeEqual(expectedHex, String(envelope.sig).toLowerCase())) {
    return { ok: false, error: 'Invalid HMAC signature' };
  }

  return { ok: true, payload: JSON.parse(envelope.payloadJson) };
}

function bytesToHex(bytes) {
  var out = [];
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i];
    if (b < 0) b += 256;
    var h = b.toString(16);
    out.push(h.length === 1 ? '0' + h : h);
  }
  return out.join('');
}

function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// =========================================================
// WORKSPACE INITIALIZATION (DRIVE FOLDERS + MASTER SHEET)
// =========================================================

function ensureWorkspace() {
  var props = PropertiesService.getScriptProperties();
  var rootId = (typeof ROOT_FOLDER_ID !== 'undefined' && ROOT_FOLDER_ID)
    ? ROOT_FOLDER_ID
    : (props.getProperty('ROOT_FOLDER_ID') || '');

  var root;
  if (rootId) {
    root = DriveApp.getFolderById(rootId);
  } else {
    var defaultName = 'ConsentForm_' + (typeof APP_ENV !== 'undefined' ? APP_ENV : 'Dev');
    var existingRoots = DriveApp.getFoldersByName(defaultName);
    root = existingRoots.hasNext() ? existingRoots.next() : DriveApp.createFolder(defaultName);
    props.setProperty('ROOT_FOLDER_ID', root.getId());
  }

  var refFolder = getOrCreateSubfolder(root, FOLDER_NAMES.REF);
  var uploadsFolder = getOrCreateSubfolder(root, FOLDER_NAMES.UPLOADS);
  var auditFolder = getOrCreateSubfolder(root, FOLDER_NAMES.AUDIT);

  var ssId = props.getProperty('MASTER_SPREADSHEET_ID') || '';
  var spreadsheet = null;
  if (ssId) {
    try {
      spreadsheet = SpreadsheetApp.openById(ssId);
    } catch (e) {
      spreadsheet = null;
    }
  }

  if (!spreadsheet) {
    var ssName = 'ConsentForm_Master_' + (typeof APP_ENV !== 'undefined' ? APP_ENV : 'Dev');
    var files = root.getFilesByName(ssName);
    if (files.hasNext()) {
      spreadsheet = SpreadsheetApp.openById(files.next().getId());
    } else {
      spreadsheet = SpreadsheetApp.create(ssName);
      var ssFile = DriveApp.getFileById(spreadsheet.getId());
      ssFile.moveTo(root);
    }
    props.setProperty('MASTER_SPREADSHEET_ID', spreadsheet.getId());
  }

  ensureTabs(spreadsheet);

  return {
    root: root,
    refFolder: refFolder,
    uploadsFolder: uploadsFolder,
    auditFolder: auditFolder,
    spreadsheet: spreadsheet
  };
}

function getOrCreateSubfolder(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function ensureTabs(spreadsheet) {
  var names = Object.keys(SHEET_SCHEMAS);
  for (var i = 0; i < names.length; i++) {
    var tabName = names[i];
    var headers = SHEET_SCHEMAS[tabName];
    var sheet = spreadsheet.getSheetByName(tabName);
    if (!sheet) {
      sheet = spreadsheet.insertSheet(tabName);
    }
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, headers.length)
        .setFontWeight('bold')
        .setBackground('#065f46')
        .setFontColor('#ffffff');
    }
  }
  var defaultSheet = spreadsheet.getSheetByName('Sheet1');
  if (defaultSheet && spreadsheet.getSheets().length > 1) {
    try { spreadsheet.deleteSheet(defaultSheet); } catch (ignore) {}
  }
}

// =========================================================
// ASYNC SHEETS MIRROR (IDEMPOTENT BATCH UPSERT)
// =========================================================

function handleSheetsSync(items) {
  if (!items || !items.length) {
    return { ok: true, processed: 0 };
  }
  var ws = ensureWorkspace();
  var grouped = {};
  var rawAuditEntries = [];

  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    if (item.table_name === 'RawWebhook') {
      rawAuditEntries.push(item.payload || {});
      continue;
    }
    var target = mapOutboxTable(item.table_name);
    if (!target) continue;
    if (!grouped[target]) grouped[target] = [];
    grouped[target].push(item);
  }

  var counts = {};
  var tabNames = Object.keys(grouped);
  for (var t = 0; t < tabNames.length; t++) {
    var tabName = tabNames[t];
    counts[tabName] = upsertTabRows(ws.spreadsheet, tabName, grouped[tabName]);
  }

  // Also mirror each session into a dedicated per-form sheet tab (Form_<short_code>) with one column per question
  if (grouped.Sessions && grouped.Sessions.length > 0) {
    upsertPerFormQuestionTabs(ws.spreadsheet, grouped.Sessions);
  }

  if (rawAuditEntries.length > 0) {
    handleAppendRawAudit(rawAuditEntries);
  }

  upsertTabRows(ws.spreadsheet, 'SyncStatus', [{
    row_id: 'last_sync',
    op: 'upsert',
    payload: {
      key: 'last_sync',
      value: JSON.stringify(counts),
      updated_utc: new Date().toISOString()
    }
  }]);

  return {
    ok: true,
    processed: items.length,
    counts: counts,
    spreadsheetUrl: ws.spreadsheet.getUrl()
  };
}

function mapOutboxTable(name) {
  if (name === 'Directory' || name === 'students' || name === 'caregivers') return 'Directory';
  if (name === 'Forms' || name === 'forms') return 'Forms';
  if (name === 'Sessions' || name === 'sessions') return 'Sessions';
  if (name === 'AuditLog' || name === 'audit_events') return 'AuditLog';
  if (name === 'SyncStatus') return 'SyncStatus';
  return null;
}

function upsertTabRows(spreadsheet, tabName, items) {
  var headers = SHEET_SCHEMAS[tabName];
  if (!headers) return 0;
  var sheet = spreadsheet.getSheetByName(tabName);
  if (!sheet) {
    ensureTabs(spreadsheet);
    sheet = spreadsheet.getSheetByName(tabName);
  }

  var lastRow = sheet.getLastRow();
  var keyIndexMap = {};
  if (lastRow >= 2) {
    var existingKeys = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var r = 0; r < existingKeys.length; r++) {
      var k = String(existingKeys[r][0] || '');
      if (k) keyIndexMap[k] = r + 2;
    }
  }

  var toAppend = [];
  var updatedCount = 0;

  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var p = item.payload || {};
    var keyVal = String(item.row_id || p[headers[0]] || '');
    if (!keyVal) continue;

    if (item.op === 'delete') {
      // Keep audit trail intact; mark archived/deleted only on mutable tables
      if (tabName !== 'AuditLog' && keyIndexMap[keyVal]) {
        var delRowIdx = keyIndexMap[keyVal];
        var statusCol = headers.indexOf('status');
        if (statusCol >= 0) {
          sheet.getRange(delRowIdx, statusCol + 1).setValue('archived');
        }
      }
      continue;
    }

    var rowValues = [];
    for (var c = 0; c < headers.length; c++) {
      var colName = headers[c];
      var val = (c === 0) ? keyVal : p[colName];
      if (val === undefined || val === null) val = '';
      if (typeof val === 'object') val = JSON.stringify(val);
      rowValues.push(val);
    }

    if (keyIndexMap[keyVal]) {
      var rowNum = keyIndexMap[keyVal];
      sheet.getRange(rowNum, 1, 1, headers.length).setValues([rowValues]);
      updatedCount++;
    } else {
      toAppend.push(rowValues);
      keyIndexMap[keyVal] = lastRow + toAppend.length;
      updatedCount++;
    }
  }

  if (toAppend.length > 0) {
    sheet.getRange(lastRow + 1, 1, toAppend.length, headers.length).setValues(toAppend);
  }

  return updatedCount;
}

function upsertPerFormQuestionTabs(spreadsheet, sessionItems) {
  var byForm = {};
  for (var i = 0; i < sessionItems.length; i++) {
    var p = sessionItems[i].payload || {};
    var code = String(p.form_short_code || '').replace(/[^a-zA-Z0-9_-]/g, '');
    var qCols = Array.isArray(p.question_columns) ? p.question_columns : [];
    if (!code || !qCols.length) continue;
    var tabName = 'Form_' + code;
    if (!byForm[tabName]) byForm[tabName] = [];
    byForm[tabName].push(sessionItems[i]);
  }

  var baseHeaders = ['session_id', 'student_name', 'class_name', 'caregiver_name', 'caregiver_phone', 'status', 'consent_outcome', 'confirmed_utc'];
  var tabs = Object.keys(byForm);
  for (var t = 0; t < tabs.length; t++) {
    var tabName = tabs[t];
    var items = byForm[tabName];
    var sampleCols = items[items.length - 1].payload.question_columns || [];
    var headers = baseHeaders.slice();
    for (var q = 0; q < sampleCols.length; q++) {
      headers.push(String(sampleCols[q].header || ('Q' + (q + 1))));
    }

    var sheet = spreadsheet.getSheetByName(tabName);
    if (!sheet) {
      sheet = spreadsheet.insertSheet(tabName);
    }
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, headers.length)
        .setFontWeight('bold')
        .setBackground('#065f46')
        .setFontColor('#ffffff');
    } else {
      // Ensure any newly added question headers exist in row 1
      var existingWidth = Math.max(sheet.getLastColumn(), headers.length);
      var currentHeaders = sheet.getRange(1, 1, 1, existingWidth).getValues()[0];
      for (var h = 0; h < headers.length; h++) {
        if (!currentHeaders[h]) {
          sheet.getRange(1, h + 1).setValue(headers[h]).setFontWeight('bold').setBackground('#065f46').setFontColor('#ffffff');
        }
      }
    }

    var lastRow = sheet.getLastRow();
    var keyMap = {};
    if (lastRow >= 2) {
      var keys = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var r = 0; r < keys.length; r++) {
        var k = String(keys[r][0] || '');
        if (k) keyMap[k] = r + 2;
      }
    }

    var toAppend = [];
    for (var idx = 0; idx < items.length; idx++) {
      var item = items[idx];
      var payload = item.payload || {};
      var sid = String(item.row_id || payload.session_id || '');
      if (!sid) continue;
      var qColumns = Array.isArray(payload.question_columns) ? payload.question_columns : [];
      var row = [
        sid,
        payload.student_name || '',
        payload.class_name || '',
        payload.caregiver_name || '',
        payload.caregiver_phone || '',
        payload.status || '',
        payload.consent_outcome || '',
        payload.confirmed_utc || ''
      ];
      var qMap = {};
      for (var qm = 0; qm < qColumns.length; qm++) {
        if (qColumns[qm] && qColumns[qm].id) qMap[qColumns[qm].id] = qColumns[qm].value || '';
      }
      for (var c = 0; c < sampleCols.length; c++) {
        var colId = sampleCols[c] && sampleCols[c].id;
        var val = (colId && Object.prototype.hasOwnProperty.call(qMap, colId))
          ? qMap[colId]
          : (qColumns[c] ? (qColumns[c].value || '') : '');
        row.push(val);
      }
      if (keyMap[sid]) {
        sheet.getRange(keyMap[sid], 1, 1, row.length).setValues([row]);
      } else {
        toAppend.push(row);
        keyMap[sid] = lastRow + toAppend.length;
      }
    }
    if (toAppend.length > 0) {
      sheet.getRange(lastRow + 1, 1, toAppend.length, headers.length).setValues(toAppend);
    }
  }
}

// =========================================================
// REFERENCE FILES & CAREGIVER UPLOADS (GOOGLE DRIVE + META MEDIA)
// =========================================================

function handleUploadReferenceFile(data) {
  var ws = ensureWorkspace();
  var fileName = String(data.fileName || 'reference.pdf').replace(/[^a-zA-Z0-9._ -]/g, '_');
  var mimeType = String(data.mimeType || 'application/pdf');
  var formId = String(data.formId || ('draft_' + Date.now()));
  var base64Data = String(data.base64Data || '');

  if (!base64Data) {
    return { ok: false, error: 'Missing base64Data' };
  }

  var bytes = Utilities.base64Decode(base64Data);
  if (bytes.length > 10 * 1024 * 1024) {
    return { ok: false, error: 'File exceeds 10 MB limit' };
  }

  var shaBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes);
  var fileSha256 = bytesToHex(shaBytes);

  var storedName = formId + '_' + fileName;
  var blob = Utilities.newBlob(bytes, mimeType, storedName);
  var file = ws.refFolder.createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {
    // Continue even if workspace policy restricts link sharing
  }
  var publicViewUrl = 'https://drive.google.com/file/d/' + file.getId() + '/view?usp=sharing';

  var waMediaId = '';
  var waMediaUploadedAt = 0;
  var waUploadError = '';

  if (data.waPhoneNumberId && data.waAccessToken) {
    var waRes = uploadBlobToMetaMedia(blob, data.waPhoneNumberId, data.waAccessToken);
    if (waRes.ok) {
      waMediaId = waRes.mediaId;
      waMediaUploadedAt = Math.floor(Date.now() / 1000);
    } else {
      waUploadError = waRes.error;
    }
  }

  return {
    ok: true,
    driveFileId: file.getId(),
    driveFileUrl: publicViewUrl,
    fileName: fileName,
    mimeType: mimeType,
    sizeBytes: bytes.length,
    fileSha256: fileSha256,
    waMediaId: waMediaId,
    waMediaUploadedAt: waMediaUploadedAt,
    waUploadError: waUploadError
  };
}

function setFolderFilesPublicRecursive(folder, outArr, category) {
  var files = folder.getFiles();
  while (files.hasNext()) {
    var f = files.next();
    try {
      f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      var fname = f.getName();
      if (category === 'caregiver_upload' && /^stu_[a-zA-Z0-9]+_\d+_upload_\d+/.test(fname)) {
        var ext = mimeToExt(f.getMimeType(), fname);
        var shortTag = f.getId().replace(/[^a-zA-Z0-9]/g, '').slice(-4).toLowerCase();
        fname = 'upload_' + shortTag + ext;
        f.setName(fname);
      }
      outArr.push({
        id: f.getId(),
        name: fname,
        category: category,
        url: 'https://drive.google.com/file/d/' + f.getId() + '/view?usp=sharing'
      });
    } catch (e) {}
  }
  var subs = folder.getFolders();
  while (subs.hasNext()) {
    setFolderFilesPublicRecursive(subs.next(), outArr, category);
  }
}

function handleEnsureReferenceFilesPublic(data) {
  var ws = ensureWorkspace();
  var updated = [];
  if (data && data.driveFileId) {
    var single = DriveApp.getFileById(String(data.driveFileId));
    single.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    updated.push({
      id: single.getId(),
      name: single.getName(),
      category: 'single',
      url: 'https://drive.google.com/file/d/' + single.getId() + '/view?usp=sharing'
    });
    return { ok: true, updatedCount: updated.length, files: updated };
  }
  setFolderFilesPublicRecursive(ws.refFolder, updated, 'reference');
  setFolderFilesPublicRecursive(ws.uploadsFolder, updated, 'caregiver_upload');
  return { ok: true, updatedCount: updated.length, files: updated };
}

function handleRefreshWaMedia(data) {
  var driveFileId = String(data.driveFileId || '');
  if (!driveFileId || !data.waPhoneNumberId || !data.waAccessToken) {
    return { ok: false, error: 'Missing driveFileId or Meta credentials' };
  }
  var file = DriveApp.getFileById(driveFileId);
  var blob = file.getBlob();
  var waRes = uploadBlobToMetaMedia(blob, data.waPhoneNumberId, data.waAccessToken);
  if (!waRes.ok) return waRes;
  return {
    ok: true,
    waMediaId: waRes.mediaId,
    waMediaUploadedAt: Math.floor(Date.now() / 1000)
  };
}

function uploadBlobToMetaMedia(blob, phoneNumberId, accessToken) {
  var url = 'https://graph.facebook.com/v21.0/' + encodeURIComponent(phoneNumberId) + '/media';
  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    headers: {
      Authorization: 'Bearer ' + accessToken
    },
    payload: {
      messaging_product: 'whatsapp',
      file: blob
    },
    muteHttpExceptions: true
  });
  var code = res.getResponseCode();
  var text = res.getContentText();
  try {
    var parsed = JSON.parse(text);
    if (code >= 200 && code < 300 && parsed.id) {
      return { ok: true, mediaId: String(parsed.id) };
    }
    return { ok: false, error: 'Meta media upload failed (' + code + '): ' + text };
  } catch (e) {
    return { ok: false, error: 'Meta media upload parse error (' + code + '): ' + text };
  }
}

function mimeToExt(mimeType, origName) {
  var m = String(mimeType || '').toLowerCase();
  if (m.indexOf('pdf') !== -1) return '.pdf';
  if (m.indexOf('jpeg') !== -1 || m.indexOf('jpg') !== -1) return '.jpg';
  if (m.indexOf('png') !== -1) return '.png';
  if (m.indexOf('webp') !== -1) return '.webp';
  if (m.indexOf('heic') !== -1) return '.heic';
  var match = String(origName || '').match(/(\.[a-zA-Z0-9]{2,5})$/);
  return match ? match[1].toLowerCase() : '';
}

function buildShortUploadName(studentName, origName, mimeType) {
  var ext = mimeToExt(mimeType, origName);
  var stuSlug = String(studentName || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 12);
  var tag = Math.floor(Date.now() % 1679616).toString(36);
  while (tag.length < 4) tag = '0' + tag;
  var base = stuSlug ? (stuSlug + '_' + tag) : ('file_' + tag);
  return base + ext;
}

function handleUploadCaregiverMedia(data) {
  var ws = ensureWorkspace();
  var formId = String(data.formId || 'unknown_form');
  var mimeType = String(data.mimeType || 'application/octet-stream');
  var bytes = Utilities.base64Decode(String(data.base64Data || ''));

  var shortName = data.shortFileName
    ? String(data.shortFileName).replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 28)
    : buildShortUploadName(data.studentName || '', data.fileName || '', mimeType);
  if (!shortName) shortName = buildShortUploadName('', '', mimeType);

  var formFolder = getOrCreateSubfolder(ws.uploadsFolder, formId);
  var sha256 = bytesToHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes));
  var blob = Utilities.newBlob(bytes, mimeType, shortName);
  var file = formFolder.createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {
    // Continue even if workspace policy restricts link sharing
  }
  var publicViewUrl = 'https://drive.google.com/file/d/' + file.getId() + '/view?usp=sharing';

  return {
    ok: true,
    driveFileId: file.getId(),
    driveFileUrl: publicViewUrl,
    fileName: file.getName(),
    fileSha256: sha256
  };
}

// =========================================================
// IMMUTABLE DAILY RAW AUDIT JSONL + PRINTABLE PDF AUDIT PACKET
// =========================================================

function handleAppendRawAudit(entries) {
  if (!entries || !entries.length) return { ok: true, appended: 0 };
  var ws = ensureWorkspace();
  var dateStr = Utilities.formatDate(new Date(), 'Asia/Singapore', 'yyyy-MM-dd');
  var fileName = dateStr + '.jsonl';

  var lines = [];
  for (var i = 0; i < entries.length; i++) {
    lines.push(JSON.stringify(entries[i]));
  }
  var chunk = lines.join('\n') + '\n';

  var existing = ws.auditFolder.getFilesByName(fileName);
  if (existing.hasNext()) {
    var f = existing.next();
    var current = f.getBlob().getDataAsString('UTF-8');
    f.setContent(current + chunk);
    return { ok: true, appended: entries.length, fileId: f.getId(), fileName: fileName };
  } else {
    var created = ws.auditFolder.createFile(fileName, chunk, 'application/x-ndjson');
    return { ok: true, appended: entries.length, fileId: created.getId(), fileName: fileName };
  }
}

function handleExportAuditPdf(data) {
  var ws = ensureWorkspace();
  var form = data.form || {};
  var sessions = data.sessions || [];
  var generatedUtc = new Date().toISOString();

  var rowsHtml = [];
  for (var i = 0; i < sessions.length; i++) {
    var s = sessions[i];
    rowsHtml.push(
      '<tr>' +
      '<td>' + escapeHtml(s.student_name || '') + '</td>' +
      '<td>' + escapeHtml(s.class_name || '') + '</td>' +
      '<td>' + escapeHtml(s.caregiver_name || '') + '<br><small>' + escapeHtml(s.caregiver_phone || '') + '</small></td>' +
      '<td><strong>' + escapeHtml(s.status || '') + '</strong></td>' +
      '<td>' + escapeHtml(s.answers_summary || '') + '</td>' +
      '<td><small>' + escapeHtml(s.confirmed_utc || '') + '<br>' + escapeHtml(s.last_wamid || '') + '</small></td>' +
      '</tr>'
    );
  }

  var html =
    '<html><head><style>' +
    'body{font-family:Arial,sans-serif;font-size:10px;color:#1f2937;}' +
    'h1{color:#065f46;font-size:16px;margin-bottom:4px;}' +
    '.meta{background:#f3f4f6;padding:8px;border-radius:4px;margin-bottom:12px;}' +
    'table{width:100%;border-collapse:collapse;}' +
    'th,td{border:1px solid #d1d5db;padding:5px;text-align:left;vertical-align:top;}' +
    'th{background:#065f46;color:#fff;}' +
    '</style></head><body>' +
    '<h1>Consent Form Audit Report — ' + escapeHtml(form.title || 'Untitled Form') + '</h1>' +
    '<div class="meta">' +
    '<strong>Form ID:</strong> ' + escapeHtml(form.id || '') + ' | ' +
    '<strong>Sender:</strong> ' + escapeHtml(form.sender_label || '') + ' | ' +
    '<strong>Generated (UTC):</strong> ' + escapeHtml(generatedUtc) + '<br>' +
    '<strong>Reference Document:</strong> ' + escapeHtml(form.drive_file_name || 'None') +
    ' (SHA-256: <code>' + escapeHtml(form.file_sha256 || 'N/A') + '</code>)<br>' +
    '<strong>Audit Chain Tip Hash:</strong> <code>' + escapeHtml(data.chainTipHash || 'N/A') + '</code>' +
    '</div>' +
    '<table><thead><tr>' +
    '<th>Student</th><th>Class</th><th>Caregiver</th><th>Status</th><th>Responses</th><th>Confirmed UTC / WAMID</th>' +
    '</tr></thead><tbody>' + rowsHtml.join('') + '</tbody></table>' +
    '</body></html>';

  var pdfBlob = Utilities.newBlob(html, 'text/html', 'report.html').getAs('application/pdf');
  var safeTitle = String(form.short_code || form.id || 'form').replace(/[^a-zA-Z0-9_-]/g, '_');
  var pdfName = 'Audit_' + safeTitle + '_' + Utilities.formatDate(new Date(), 'Asia/Singapore', 'yyyyMMdd_HHmm') + '.pdf';
  pdfBlob.setName(pdfName);

  var pdfSha = bytesToHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, pdfBlob.getBytes()));
  var saved = ws.auditFolder.createFile(pdfBlob);

  return {
    ok: true,
    fileId: saved.getId(),
    fileUrl: saved.getUrl(),
    fileName: pdfName,
    pdfSha256: pdfSha
  };
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// =========================================================
// NIGHTLY RECONCILIATION TRIGGER (OPTIONAL)
// =========================================================

function nightlyReconcileFromWorker() {
  var props = PropertiesService.getScriptProperties();
  var workerUrl = (typeof WORKER_URL !== 'undefined' && WORKER_URL) ? WORKER_URL : (props.getProperty('WORKER_URL') || '');
  var secret = props.getProperty('WORKER_HMAC_SECRET') || '';
  if (!workerUrl || !secret) return;

  var ts = Math.floor(Date.now() / 1000);
  var sig = bytesToHex(Utilities.computeHmacSha256Signature(String(ts) + '.reconcile', secret, Utilities.Charset.UTF_8));
  var url = workerUrl.replace(/\/+$/, '') + '/api/internal/reconcile?ts=' + ts + '&sig=' + sig;

  var res = UrlFetchApp.fetch(url, { method: 'get', muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return;
  var parsed = JSON.parse(res.getContentText());
  if (parsed && parsed.ok && parsed.items && parsed.items.length) {
    handleSheetsSync(parsed.items);
  }
}
