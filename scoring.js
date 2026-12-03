/* Golf Tournament Region 2026 — Data lapangan & perhitungan
 * Sesuai Ketentuan Pertandingan 6th SIPEF Golf Tournament:
 *   System 36 Handicap of the Day → dialokasikan per Stroke Index → Standard Net Stableford.
 *   Pemenang = total poin Net Stableford TERTINGGI. Skor maksimal per hole = Double Par.
 *   Seri → count back back nine (10–18, 13–18, 16–18, 18) berdasarkan poin.
 * Dipakai oleh app.js (browser) dan oleh test (Node).
 */
(function (root) {
  'use strict';

  var COURSE = {
    name: 'Noble Hills by Bukit Barisan Country Club',
    par: [4, 4, 5, 3, 4, 4, 5, 3, 4, 4, 3, 5, 4, 5, 3, 4, 4, 4],
    // Sumber: kartu skor lapangan terbaru (Des 2026)
    si: [17, 5, 13, 9, 1, 7, 3, 11, 15, 18, 12, 4, 16, 6, 14, 2, 10, 8],
    meter: [257, 347, 461, 175, 389, 354, 494, 165, 282, 295, 160, 484, 337, 458, 127, 396, 360, 364], // Tee Biru (Men) total 5.905 m
    meterRed: [218, 244, 381, 144, 283, 263, 394, 125, 229, 225, 117, 381, 239, 348, 78, 295, 261, 281] // Tee Merah (Ladies) total 4.506 m
  };

  function teeMeters(kategori) { return kategori === 'Ladies' ? COURSE.meterRed : COURSE.meter; }

  function maxStroke(i) { return COURSE.par[i] * 2; } // Double Par

  // Poin System 36 untuk satu hole (dipakai untuk menghitung Handicap of the Day).
  function holePoints(strokes, par) {
    var d = strokes - par;
    if (d <= 0) return 2;   // par atau lebih baik
    if (d === 1) return 1;  // bogey
    return 0;               // double bogey atau lebih
  }

  function holeLabel(strokes, par) {
    var d = strokes - par;
    if (strokes === 1) return 'Hole in One';
    if (d <= -3) return 'Albatross';
    if (d === -2) return 'Eagle';
    if (d === -1) return 'Birdie';
    if (d === 0) return 'Par';
    if (d === 1) return 'Bogey';
    if (d === 2) return 'Double Bogey';
    if (d === 3) return 'Triple Bogey';
    return '+' + d;
  }

  function isScore(v) {
    return typeof v === 'number' && isFinite(v) && v >= 1;
  }

  // Pukulan handicap yang diterima di hole dengan stroke index `si` untuk HCP `hcp` (0–36).
  function strokesReceived(hcp, si) {
    return Math.floor(hcp / 18) + (si <= hcp % 18 ? 1 : 0);
  }

  // Poin Standard Net Stableford untuk satu hole.
  function stablefordPoints(gross, par, received) {
    return Math.max(0, 2 + par - (gross - received));
  }

  // Ringkasan satu kartu: holes = array 18 (angka atau null).
  function summarize(holes) {
    var par = COURSE.par;
    var thru = 0, gross = 0, s36 = 0, parPlayed = 0;
    var g = [];
    var out = { gross: 0, s36: 0, stb: 0, par: 0, n: 0 }, inn = { gross: 0, s36: 0, stb: 0, par: 0, n: 0 };
    for (var i = 0; i < 18; i++) {
      var v = holes ? holes[i] : null;
      if (!isScore(v)) { g.push(null); continue; }
      v = Math.min(Math.round(v), maxStroke(i)); // batas Double Par
      g.push(v);
      var p = holePoints(v, par[i]);
      thru++; gross += v; s36 += p; parPlayed += par[i];
      var half = i < 9 ? out : inn;
      half.gross += v; half.s36 += p; half.par += par[i]; half.n++;
    }
    var finished = thru === 18;
    var hcp = finished ? 36 - s36 : null;
    var stbHoles = null, stb = null, net = null;
    if (finished) {
      stbHoles = [];
      stb = 0;
      for (var j = 0; j < 18; j++) {
        var sp = stablefordPoints(g[j], par[j], strokesReceived(hcp, COURSE.si[j]));
        stbHoles.push(sp);
        stb += sp;
        (j < 9 ? out : inn).stb += sp;
      }
      net = gross - hcp;
    }
    return {
      thru: thru, gross: gross, s36: s36, pts: s36, toPar: gross - parPlayed,
      finished: finished, hcp: hcp, net: net, stb: stb, stbHoles: stbHoles,
      capped: g, out: out, inn: inn
    };
  }

  // Count back berdasarkan poin Stableford: back 9, 6, 3, 1 hole terakhir (lebih tinggi lebih baik).
  function countbackValues(stbHoles) {
    function sum(a, b) { var s = 0; for (var i = a; i <= b; i++) s += stbHoles[i - 1]; return s; }
    return [sum(10, 18), sum(13, 18), sum(16, 18), sum(18, 18)];
  }

  function cmpCountback(a, b) { // negatif = a lebih baik
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i] - a[i];
    return 0;
  }

  var AWARDS = ['Best Point 1', 'Best Point 2', 'Best Point 3', 'Harapan 1', 'Harapan 2'];

  // players: [{id, nama, kategori, holes}] → baris leaderboard terurut.
  function rankPlayers(players) {
    var rows = players.map(function (p) {
      var s = summarize(p.holes);
      return { id: p.id, nama: p.nama, kategori: p.kategori, holes: p.holes, s: s,
        cb: s.finished ? countbackValues(s.stbHoles) : null, pos: null, posLabel: '–', byCountback: false, award: null };
    });
    var fin = rows.filter(function (r) { return r.s.finished; });
    var run = rows.filter(function (r) { return !r.s.finished; });
    fin.sort(function (a, b) {
      if (a.s.stb !== b.s.stb) return b.s.stb - a.s.stb;
      var c = cmpCountback(a.cb, b.cb);
      if (c !== 0) return c;
      return a.nama.localeCompare(b.nama);
    });
    for (var i = 0; i < fin.length; i++) {
      var r = fin[i];
      var prev = i > 0 ? fin[i - 1] : null;
      var next = i < fin.length - 1 ? fin[i + 1] : null;
      var sameAsPrev = prev && prev.s.stb === r.s.stb && cmpCountback(prev.cb, r.cb) === 0;
      var sameAsNext = next && next.s.stb === r.s.stb && cmpCountback(next.cb, r.cb) === 0;
      r.pos = sameAsPrev ? prev.pos : i + 1;
      var tied = sameAsPrev || sameAsNext;
      r.posLabel = (tied ? 'T' : '') + r.pos;
      r.byCountback = !tied && !!((prev && prev.s.stb === r.s.stb) || (next && next.s.stb === r.s.stb));
      r.award = r.pos <= 5 ? AWARDS[r.pos - 1] : null;
    }
    run.sort(function (a, b) {
      if (b.s.thru !== a.s.thru) return b.s.thru - a.s.thru;
      if (b.s.s36 !== a.s.s36) return b.s.s36 - a.s.s36;
      return a.nama.localeCompare(b.nama);
    });
    return fin.concat(run);
  }

  // Urutan main dari hole awal (mis. mulai 10 → 10..18, 1..9).
  function playOrder(start) {
    start = start >= 1 && start <= 18 ? start : 1;
    var o = [];
    for (var i = 0; i < 18; i++) o.push(((start - 1 + i) % 18) + 1);
    return o;
  }

  var api = { COURSE: COURSE, teeMeters: teeMeters, maxStroke: maxStroke, holePoints: holePoints, holeLabel: holeLabel,
    strokesReceived: strokesReceived, stablefordPoints: stablefordPoints, summarize: summarize,
    countbackValues: countbackValues, rankPlayers: rankPlayers, playOrder: playOrder, isScore: isScore };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Scoring = api;
})(this);
