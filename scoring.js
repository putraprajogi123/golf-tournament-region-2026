/* Golf Tournament Region 2026 — Data lapangan & perhitungan System 36
 * Dipakai oleh app.js (browser) dan oleh test (Node).
 */
(function (root) {
  'use strict';

  var COURSE = {
    name: 'Lapangan Golf Bukit Barisan, Tuntungan',
    tee: 'B',
    par: [4, 4, 5, 3, 4, 4, 5, 3, 4, 4, 3, 5, 4, 5, 3, 4, 4, 4],
    si: [17, 13, 5, 9, 1, 7, 3, 11, 15, 18, 12, 4, 16, 6, 14, 2, 10, 8],
    meter: [256, 346, 460, 174, 388, 353, 493, 164, 281, 295, 160, 483, 337, 458, 127, 395, 360, 363]
  };

  // Poin System 36 untuk satu hole.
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

  // Ringkasan satu kartu: holes = array 18 (angka atau null).
  function summarize(holes) {
    var par = COURSE.par;
    var thru = 0, gross = 0, pts = 0, parPlayed = 0;
    var out = { gross: 0, pts: 0, par: 0, n: 0 }, inn = { gross: 0, pts: 0, par: 0, n: 0 };
    for (var i = 0; i < 18; i++) {
      var v = holes ? holes[i] : null;
      if (!isScore(v)) continue;
      var p = holePoints(v, par[i]);
      thru++; gross += v; pts += p; parPlayed += par[i];
      var half = i < 9 ? out : inn;
      half.gross += v; half.pts += p; half.par += par[i]; half.n++;
    }
    var finished = thru === 18;
    var hcp = finished ? 36 - pts : null;
    var net = finished ? gross - hcp : null;
    return {
      thru: thru, gross: gross, pts: pts, toPar: gross - parPlayed,
      finished: finished, hcp: hcp, net: net, out: out, inn: inn
    };
  }

  // Nilai countback (net): back 9, 6, 3, 1 hole terakhir (hole 10–18, 13–18, 16–18, 18)
  // dikurangi 1/2, 1/3, 1/6, 1/18 handicap.
  function countbackValues(holes, hcp) {
    function sum(a, b) { var s = 0; for (var i = a; i <= b; i++) s += holes[i - 1]; return s; }
    return [
      sum(10, 18) - hcp / 2,
      sum(13, 18) - hcp / 3,
      sum(16, 18) - hcp / 6,
      sum(18, 18) - hcp / 18
    ];
  }

  function cmpCountback(a, b) {
    for (var i = 0; i < a.length; i++) {
      var d = a[i] - b[i];
      if (Math.abs(d) > 1e-9) return d;
    }
    return 0;
  }

  // players: [{id, nama, kategori, holes}] → baris leaderboard terurut.
  function rankPlayers(players) {
    var rows = players.map(function (p) {
      var s = summarize(p.holes);
      return { id: p.id, nama: p.nama, kategori: p.kategori, holes: p.holes, s: s,
        cb: s.finished ? countbackValues(p.holes, s.hcp) : null, pos: null, posLabel: '–', byCountback: false };
    });
    var fin = rows.filter(function (r) { return r.s.finished; });
    var run = rows.filter(function (r) { return !r.s.finished; });
    fin.sort(function (a, b) {
      if (a.s.net !== b.s.net) return a.s.net - b.s.net;
      var c = cmpCountback(a.cb, b.cb);
      if (c !== 0) return c;
      return a.nama.localeCompare(b.nama);
    });
    for (var i = 0; i < fin.length; i++) {
      var r = fin[i];
      var prev = i > 0 ? fin[i - 1] : null;
      var next = i < fin.length - 1 ? fin[i + 1] : null;
      var sameAsPrev = prev && prev.s.net === r.s.net && cmpCountback(prev.cb, r.cb) === 0;
      r.pos = sameAsPrev ? prev.pos : i + 1;
      var tied = sameAsPrev || (next && next.s.net === r.s.net && cmpCountback(next.cb, r.cb) === 0);
      r.posLabel = (tied ? 'T' : '') + r.pos;
      r.byCountback = !tied && ((prev && prev.s.net === r.s.net) || (next && next.s.net === r.s.net));
    }
    run.sort(function (a, b) {
      if (b.s.thru !== a.s.thru) return b.s.thru - a.s.thru;
      if (b.s.pts !== a.s.pts) return b.s.pts - a.s.pts;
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

  var api = { COURSE: COURSE, holePoints: holePoints, holeLabel: holeLabel, summarize: summarize,
    countbackValues: countbackValues, rankPlayers: rankPlayers, playOrder: playOrder, isScore: isScore };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Scoring = api;
})(this);
