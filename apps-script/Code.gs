/**
 * Gebyar Semarak Merah Putih — backend Google Apps Script.
 * Pasang di Spreadsheet: Extensions > Apps Script. Deploy > New deployment > Web app
 * (Execute as: Me, Who has access: Anyone). Salin URL ke js/config.js (APPS_SCRIPT_URL).
 *
 * Sheet otomatis dibuat: Identitas_Usaha, Karakteristik_Usaha, Pengunjung, Log_Error.
 * Idempotent: data yang sama (id sama / kunci sama) tidak dihitung ganda.
 */
var SHEETS = {
  identitas:     { name: 'Identitas_Usaha',     key: function (r) { return r.email; } },
  karakteristik: { name: 'Karakteristik_Usaha', key: function (r) { return r.email + '|' + r.date; } },
  pengunjung:    { name: 'Pengunjung',          key: function (r) { return r.device + '|' + r.date; } }
};
var COMMON = ['id', 'kunci', 'diterima', 'tanggal', 'waktu_input', 'email', 'perangkat', 'lat', 'lng', 'akurasi_m'];

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var r = JSON.parse(e.postData.contents);
    var cfg = SHEETS[r.type];
    if (!cfg) return out({ ok: false, status: 'error', message: 'tipe tidak dikenal' });
    var sh = getSheet_(cfg.name);
    var kunci = cfg.key(r);
    var data = r.data || {};
    var keys = Object.keys(data);
    var headers = ensureHeaders_(sh, COMMON.concat(keys));
    var idCol = headers.indexOf('id') + 1, kCol = headers.indexOf('kunci') + 1;
    var last = sh.getLastRow();
    if (last > 1) {
      var ids = sh.getRange(2, idCol, last - 1, 1).getValues();
      var ks = sh.getRange(2, kCol, last - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) {
        if (ids[i][0] === r.id || ks[i][0] === kunci) return out({ ok: true, status: 'duplicate' });
      }
    }
    var base = { id: r.id, kunci: kunci, diterima: new Date(), tanggal: r.date, waktu_input: r.ts, email: r.email,
                 perangkat: r.device, lat: r.lat, lng: r.lng, akurasi_m: r.acc };
    var row = headers.map(function (h) { return h in base ? base[h] : (h in data ? data[h] : ''); });
    sh.appendRow(row);
    return out({ ok: true, status: 'saved' });
  } catch (err) {
    try { getSheet_('Log_Error').appendRow([new Date(), String(err), e && e.postData ? e.postData.contents : '']); } catch (x) {}
    return out({ ok: false, status: 'error', message: String(err) });
  } finally { lock.releaseLock(); }
}

/** GET ?action=status&email=... → apakah identitas sudah ada & tanggal karakteristik yang sudah diisi. */
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action !== 'status' || !p.email) return out({ ok: true, app: 'Gebyar Semarak Merah Putih' });
  var email = String(p.email).toLowerCase();
  var res = { ok: true, identitas: false, tanggal_kar: [] };
  var ss = SpreadsheetApp.getActive();
  var s1 = ss.getSheetByName(SHEETS.identitas.name);
  if (s1 && s1.getLastRow() > 1) {
    var h1 = s1.getRange(1, 1, 1, s1.getLastColumn()).getValues()[0], c1 = h1.indexOf('email');
    res.identitas = s1.getRange(2, c1 + 1, s1.getLastRow() - 1, 1).getValues().some(function (v) { return String(v[0]).toLowerCase() === email; });
  }
  var s2 = ss.getSheetByName(SHEETS.karakteristik.name);
  if (s2 && s2.getLastRow() > 1) {
    var h2 = s2.getRange(1, 1, 1, s2.getLastColumn()).getValues()[0], ce = h2.indexOf('email'), ct = h2.indexOf('tanggal');
    s2.getRange(2, 1, s2.getLastRow() - 1, s2.getLastColumn()).getValues().forEach(function (row) {
      if (String(row[ce]).toLowerCase() === email) res.tanggal_kar.push(fmt_(row[ct]));
    });
  }
  return out(res);
}

function fmt_(d) { return Object.prototype.toString.call(d) === '[object Date]' ? Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(d); }
function getSheet_(name) { var ss = SpreadsheetApp.getActive(); return ss.getSheetByName(name) || ss.insertSheet(name); }
function ensureHeaders_(sh, wanted) {
  var cur = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].filter(String) : [];
  var changed = false;
  wanted.forEach(function (h) { if (cur.indexOf(h) < 0) { cur.push(h); changed = true; } });
  if (changed) { sh.getRange(1, 1, 1, cur.length).setValues([cur]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return cur;
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** Jalankan sekali untuk membuat semua sheet. */
function setup() { Object.keys(SHEETS).forEach(function (k) { ensureHeaders_(getSheet_(SHEETS[k].name), COMMON); }); getSheet_('Log_Error'); }
