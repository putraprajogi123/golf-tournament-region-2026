/**
 * Golf Tournament Region 2026 — Backend (Google Apps Script + Google Sheets)
 * Noble Hills by Bukit Barisan Country Club — 05 Desember 2026
 *
 * CARA PASANG (ringkas, detail di README.md):
 *  1. Buat Google Sheet baru → Extensions → Apps Script → tempel file ini.
 *  2. Jalankan fungsi `setup` sekali (izinkan akses).
 *  3. Deploy → New deployment → Web app
 *       Execute as : Me
 *       Who has access : Anyone
 *  4. Salin URL Web App (berakhiran /exec) ke API_URL di index.html.
 *
 * PIN admin default: 2026 (ubah di Project Settings → Script Properties → ADMIN_PIN).
 */

var SHEET_SCORES = 'Scores';
var SHEET_LOG = 'Log';
var HOLES = 18;
var BASE_HEAD = ['PlayerID', 'Nama', 'NamaKey', 'Kategori', 'StartHole', 'DeviceID', 'CreatedAt', 'UpdatedAt'];
var COL_H1 = BASE_HEAD.length + 1; // kolom pertama skor hole 1 (1-based) = 9 (kolom I)
var KATEGORI = ['Men', 'Ladies'];

/* ============ SETUP ============ */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var head = BASE_HEAD.slice();
  for (var i = 1; i <= HOLES; i++) head.push('H' + i);
  var sh = ss.getSheetByName(SHEET_SCORES) || ss.insertSheet(SHEET_SCORES);
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#0F3D2E').setFontColor('#FFFFFF');
  sh.setFrozenRows(1);
  var lg = ss.getSheetByName(SHEET_LOG) || ss.insertSheet(SHEET_LOG);
  lg.getRange(1, 1, 1, 7).setValues([['Waktu', 'Aksi', 'PlayerID', 'Nama', 'Hole', 'Stroke', 'DeviceID']])
    .setFontWeight('bold').setBackground('#0F3D2E').setFontColor('#FFFFFF');
  lg.setFrozenRows(1);
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('ADMIN_PIN')) props.setProperty('ADMIN_PIN', '2026');
  return 'Setup selesai';
}

/* ============ HTTP ============ */
function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) || 'leaderboard';
    if (action === 'ping') return out_({ ok: true, serverTime: new Date().toISOString() });
    if (action === 'leaderboard') return out_({ ok: true, players: readPlayers_(), serverTime: new Date().toISOString() });
    return out_({ ok: false, error: 'unknown_action' });
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  }
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return out_({ ok: false, error: 'bad_json' });
  }
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
  } catch (err) {
    return out_({ ok: false, error: 'busy' });
  }
  try {
    switch (body.action) {
      case 'register': return out_(register_(body));
      case 'saveHoles': return out_(saveHoles_(body));
      case 'adminCheck': return out_(adminCheck_(body));
      case 'adminDelete': return out_(adminDelete_(body));
      case 'adminRename': return out_(adminRename_(body));
      default: return out_({ ok: false, error: 'unknown_action' });
    }
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

/* ============ ACTIONS ============ */
// Cek nama. Jika nama+kategori sudah ada (pemain lain / pindah HP) → status 'exists'.
function register_(b) {
  var nama = cleanName_(b.nama);
  var kat = b.kategori;
  if (nama.length < 2) return { ok: false, error: 'nama_terlalu_pendek' };
  if (KATEGORI.indexOf(kat) < 0) return { ok: false, error: 'kategori_tidak_valid' };
  if (!validId_(b.playerId)) return { ok: false, error: 'player_id_tidak_valid' };
  var t = table_();
  var byId = findRow_(t, function (r) { return r[0] === b.playerId; });
  if (byId) return { ok: true, status: 'same', player: rowToPlayer_(byId.row) };
  var key = nameKey_(nama);
  var byName = findRow_(t, function (r) { return r[2] === key && r[3] === kat; });
  if (byName) return { ok: true, status: 'exists', player: rowToPlayer_(byName.row) };
  var now = new Date();
  var row = [b.playerId, nama, key, kat, clampStart_(b.startHole), String(b.deviceId || ''), now, now];
  for (var i = 0; i < HOLES; i++) row.push('');
  t.sheet.appendRow(row);
  log_([[now, 'register', b.playerId, nama, '', '', String(b.deviceId || '')]]);
  return { ok: true, status: 'created', player: rowToPlayer_(row) };
}

// Simpan satu/lebih hole. Jika pemain belum ada (daftar saat offline) → dibuat otomatis dari `profile`.
function saveHoles_(b) {
  if (!validId_(b.playerId)) return { ok: false, error: 'player_id_tidak_valid' };
  var holes = Array.isArray(b.holes) ? b.holes : [];
  if (!holes.length) return { ok: false, error: 'tidak_ada_data' };
  for (var k = 0; k < holes.length; k++) {
    var h = holes[k].h, s = holes[k].s;
    if (!(h >= 1 && h <= HOLES && Math.floor(h) === h)) return { ok: false, error: 'hole_tidak_valid' };
    if (!(s === null || (s >= 1 && s <= 20 && Math.floor(s) === s))) return { ok: false, error: 'stroke_tidak_valid' };
  }
  var t = table_();
  var now = new Date();
  var found = findRow_(t, function (r) { return r[0] === b.playerId; });
  var rowNum;
  if (!found) {
    var p = b.profile || {};
    var nama = cleanName_(p.nama);
    if (nama.length < 2 || KATEGORI.indexOf(p.kategori) < 0) return { ok: false, error: 'player_not_found' };
    var row = [b.playerId, nama, nameKey_(nama), p.kategori, clampStart_(p.startHole), String(b.deviceId || ''), now, now];
    for (var i = 0; i < HOLES; i++) row.push('');
    t.sheet.appendRow(row);
    rowNum = t.sheet.getLastRow();
    found = { row: row, rowNum: rowNum };
  }
  rowNum = found.rowNum;
  var vals = found.row.slice(COL_H1 - 1, COL_H1 - 1 + HOLES);
  var logs = [];
  for (var j = 0; j < holes.length; j++) {
    vals[holes[j].h - 1] = holes[j].s === null ? '' : holes[j].s;
    logs.push([now, 'save', b.playerId, found.row[1], holes[j].h, holes[j].s === null ? '' : holes[j].s, String(b.deviceId || '')]);
  }
  t.sheet.getRange(rowNum, COL_H1, 1, HOLES).setValues([vals]);
  t.sheet.getRange(rowNum, 8).setValue(now);
  log_(logs);
  return { ok: true, saved: holes.length };
}

function adminCheck_(b) {
  return pinOk_(b.pin) ? { ok: true } : { ok: false, error: 'pin_salah' };
}

function adminDelete_(b) {
  if (!pinOk_(b.pin)) return { ok: false, error: 'pin_salah' };
  var t = table_();
  var f = findRow_(t, function (r) { return r[0] === b.playerId; });
  if (!f) return { ok: false, error: 'player_not_found' };
  t.sheet.deleteRow(f.rowNum);
  log_([[new Date(), 'admin_delete', b.playerId, f.row[1], '', '', 'ADMIN']]);
  return { ok: true };
}

function adminRename_(b) {
  if (!pinOk_(b.pin)) return { ok: false, error: 'pin_salah' };
  var nama = cleanName_(b.nama);
  if (nama.length < 2) return { ok: false, error: 'nama_terlalu_pendek' };
  var t = table_();
  var f = findRow_(t, function (r) { return r[0] === b.playerId; });
  if (!f) return { ok: false, error: 'player_not_found' };
  t.sheet.getRange(f.rowNum, 2, 1, 2).setValues([[nama, nameKey_(nama)]]);
  log_([[new Date(), 'admin_rename', b.playerId, f.row[1] + ' → ' + nama, '', '', 'ADMIN']]);
  return { ok: true };
}

/* ============ HELPERS ============ */
function table_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SCORES);
  if (!sh) { setup(); sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SCORES); }
  var last = sh.getLastRow();
  var width = BASE_HEAD.length + HOLES;
  var rows = last > 1 ? sh.getRange(2, 1, last - 1, width).getValues() : [];
  return { sheet: sh, rows: rows };
}

function findRow_(t, pred) {
  for (var i = 0; i < t.rows.length; i++) {
    if (pred(t.rows[i])) return { row: t.rows[i], rowNum: i + 2 };
  }
  return null;
}

function readPlayers_() {
  var t = table_();
  var list = [];
  for (var i = 0; i < t.rows.length; i++) {
    if (!t.rows[i][0]) continue;
    list.push(rowToPlayer_(t.rows[i]));
  }
  return list;
}

function rowToPlayer_(r) {
  var holes = [];
  for (var i = 0; i < HOLES; i++) {
    var v = r[COL_H1 - 1 + i];
    holes.push(v === '' || v === null || v === undefined ? null : Number(v));
  }
  var upd = r[7];
  return {
    id: String(r[0]),
    nama: String(r[1]),
    kategori: String(r[3]),
    startHole: Number(r[4]) || 1,
    holes: holes,
    updatedAt: upd instanceof Date ? upd.toISOString() : String(upd || '')
  };
}

function log_(rows) {
  if (!rows.length) return;
  var lg = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_LOG);
  if (!lg) return;
  lg.getRange(lg.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

function cleanName_(s) {
  return String(s || '').replace(/\s+/g, ' ').trim().slice(0, 40);
}

function nameKey_(s) {
  return cleanName_(s).toLowerCase().replace(/[^a-z0-9 ]/g, '');
}

function clampStart_(n) {
  n = Number(n);
  return n >= 1 && n <= HOLES ? Math.floor(n) : 1;
}

function validId_(id) {
  return typeof id === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(id);
}

function pinOk_(pin) {
  var p = PropertiesService.getScriptProperties().getProperty('ADMIN_PIN') || '2026';
  return String(pin || '') === p;
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
