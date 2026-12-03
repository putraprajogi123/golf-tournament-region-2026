/* Golf Tournament Region 2026 — logika aplikasi */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var API = String(CFG.API_URL || '').trim();
  var REFRESH = Math.max(10, Number(CFG.REFRESH_SECONDS) || 30);
  var SC = window.Scoring;
  var C = SC.COURSE;
  var ADMIN_MODE = /[?&]admin(=|&|$)/.test(location.search);

  /* ---------- storage ---------- */
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem('gtr26_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('gtr26_' + k, JSON.stringify(v)); } catch (e) { /* penuh / private */ } },
    del: function (k) { try { localStorage.removeItem('gtr26_' + k); } catch (e) { /* abaikan */ } }
  };

  function emptyHoles() { var a = []; for (var i = 0; i < 18; i++) a.push(null); return a; }
  function normHoles(h) {
    var a = emptyHoles();
    if (Array.isArray(h)) for (var i = 0; i < 18; i++) a[i] = SC.isScore(h[i]) ? Math.round(h[i]) : null;
    return a;
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16);
    (window.crypto || window.msCrypto).getRandomValues(b);
    var h = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  var deviceId = LS.get('device', null);
  if (!deviceId) { deviceId = uuid(); LS.set('device', deviceId); }
  var profile = LS.get('profile', null);
  var holes = normHoles(LS.get('holes', null));
  var queue = LS.get('queue', []);
  if (!Array.isArray(queue)) queue = [];
  var cur = LS.get('cur', null);
  var edit = null;
  var tab = 'hole';
  var lbCat = 'Men';
  var lbCache = LS.get('lb', null);
  var flushing = false;
  var syncErr = null;
  var adminPin = null;
  try { adminPin = sessionStorage.getItem('gtr26_pin'); } catch (e) { adminPin = null; }

  /* ---------- utils ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cleanName(s) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, 40); }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtM(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function hhmm(d) { return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }

  var toastTimer = null;
  function toast(msg, ms) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add('hidden'); }, ms || 2600);
  }

  function modal(html, actions) {
    var m = $('modal'), s = $('sheet');
    s.innerHTML = html;
    m.classList.remove('hidden');
    Array.prototype.forEach.call(s.querySelectorAll('[data-act]'), function (b) {
      b.addEventListener('click', function () {
        var fn = actions && actions[b.getAttribute('data-act')];
        closeModal();
        if (fn) fn();
      });
    });
  }
  function closeModal() { $('modal').classList.add('hidden'); $('sheet').innerHTML = ''; }
  $('modal').addEventListener('click', function (e) { if (e.target === $('modal')) closeModal(); });

  /* ---------- API ---------- */
  function withTimeout(ms) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms);
    return { signal: ctrl ? ctrl.signal : undefined, done: function () { clearTimeout(timer); } };
  }
  function apiPost(body, ms) {
    var to = withTimeout(ms || 15000);
    // text/plain → tanpa preflight CORS (cocok untuk Apps Script)
    return fetch(API, { method: 'POST', body: JSON.stringify(body), signal: to.signal, redirect: 'follow' })
      .then(function (r) { return r.json(); })
      .finally(to.done);
  }
  function apiGetLeaderboard(ms) {
    var to = withTimeout(ms || 15000);
    var url = API + (API.indexOf('?') >= 0 ? '&' : '?') + 'action=leaderboard&_=' + Date.now();
    return fetch(url, { signal: to.signal, redirect: 'follow', cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .finally(to.done);
  }

  /* ---------- antrian sinkron ---------- */
  function enqueue(h, s) {
    queue = queue.filter(function (q) { return q.h !== h; });
    queue.push({ h: h, s: s, t: Date.now() });
    LS.set('queue', queue);
  }
  function flush() {
    if (!API || !profile || flushing || !queue.length) { renderSync(); return Promise.resolve(); }
    flushing = true;
    renderSync();
    var batch = queue.slice();
    return apiPost({
      action: 'saveHoles', playerId: profile.id, deviceId: deviceId,
      profile: { nama: profile.nama, kategori: profile.kategori, startHole: profile.startHole },
      holes: batch.map(function (q) { return { h: q.h, s: q.s }; })
    }).then(function (j) {
      if (j && j.ok) {
        queue = queue.filter(function (q) { return !batch.some(function (b) { return b.h === q.h && b.t === q.t; }); });
        LS.set('queue', queue);
        syncErr = null;
      } else {
        syncErr = (j && j.error) || 'gagal';
      }
    }).catch(function () {
      syncErr = 'offline';
    }).then(function () {
      flushing = false;
      renderSync();
      if (queue.length && !syncErr) flush();
    });
  }
  function renderSync() {
    var el = $('h-sync');
    if (!el) return;
    var dot = 'dot', txt;
    if (!API) { dot += ' demo'; txt = 'Mode demo'; }
    else if (flushing) { dot += ' wait'; txt = 'Mengirim…'; }
    else if (queue.length) { dot += ' wait'; txt = queue.length + ' menunggu sinyal'; }
    else txt = 'Tersinkron';
    el.innerHTML = '<span class="' + dot + '"></span><span>' + esc(txt) + '</span>';
  }

  /* ---------- LOGIN ---------- */
  (function initLogin() {
    var sel = $('lg-start'), html = '';
    for (var i = 1; i <= 18; i++) html += '<option value="' + i + '">Hole ' + i + '</option>';
    sel.innerHTML = html;
    if (CFG.EVENT_DATE) $('lg-date').textContent = CFG.EVENT_DATE;
    Array.prototype.forEach.call($('lg-cat').querySelectorAll('button'), function (b) {
      b.addEventListener('click', function () {
        Array.prototype.forEach.call($('lg-cat').querySelectorAll('button'), function (x) { x.classList.toggle('on', x === b); });
      });
    });
    $('lg-form').addEventListener('submit', function (e) { e.preventDefault(); doLogin(); });
  })();

  function loginCat() { var b = $('lg-cat').querySelector('button.on'); return b ? b.getAttribute('data-v') : 'Men'; }
  function setLoginBusy(busy) {
    var b = $('lg-go');
    b.disabled = busy;
    b.firstChild.nodeValue = busy ? 'Memeriksa nama… ' : 'Mulai Main ';
  }

  function doLogin() {
    var nama = cleanName($('lg-name').value);
    $('lg-err').textContent = '';
    if (nama.length < 2) { $('lg-err').textContent = 'Isi nama minimal 2 huruf.'; $('lg-name').focus(); return; }
    var p = { id: uuid(), nama: nama, kategori: loginCat(), startHole: Number($('lg-start').value) || 1, deviceId: deviceId };
    if (!API) { startWith(p, null); return; }
    setLoginBusy(true);
    apiPost({ action: 'register', playerId: p.id, nama: p.nama, kategori: p.kategori, startHole: p.startHole, deviceId: deviceId }, 12000)
      .then(function (j) {
        setLoginBusy(false);
        if (j && j.ok && j.status === 'exists') {
          var pl = j.player, n = SC.summarize(pl.holes).thru;
          modal(
            '<h3>Nama sudah terdaftar</h3>' +
            '<p><b>' + esc(pl.nama) + '</b> (' + esc(pl.kategori) + ') sudah ada di leaderboard' +
            (n ? ' dan sudah mengisi <b>' + n + ' hole</b>' : '') + '.</p>' +
            '<p>Apakah itu Anda (misalnya pindah HP)?</p>' +
            '<button type="button" class="btn btn-green" data-act="yes">Ya, lanjutkan kartu itu</button>' +
            '<button type="button" class="btn btn-ghost" data-act="no">Bukan, saya ganti nama</button>',
            {
              yes: function () { p.id = pl.id; p.nama = pl.nama; p.startHole = pl.startHole || p.startHole; startWith(p, pl.holes); },
              no: function () { $('lg-name').focus(); $('lg-name').select(); }
            });
          return;
        }
        if (j && j.ok) { startWith(p, j.player && j.player.holes); return; }
        var msg = { nama_terlalu_pendek: 'Isi nama minimal 2 huruf.', kategori_tidak_valid: 'Pilih kategori.' }[j && j.error];
        if (msg) { $('lg-err').textContent = msg; return; }
        startWith(p, null);
        toast('Server sibuk — lanjut dulu, skor dikirim otomatis nanti.', 3500);
      })
      .catch(function () {
        setLoginBusy(false);
        startWith(p, null);
        toast('Tidak ada sinyal — lanjut offline, skor dikirim otomatis nanti.', 3500);
      });
  }

  function startWith(p, srvHoles) {
    profile = { id: p.id, nama: p.nama, kategori: p.kategori, startHole: p.startHole };
    LS.set('profile', profile);
    holes = normHoles(srvHoles);
    LS.set('holes', holes);
    queue = [];
    LS.set('queue', queue);
    cur = firstUnfilled() || profile.startHole;
    LS.set('cur', cur);
    edit = null;
    showMain();
  }

  /* ---------- MAIN ---------- */
  function order() { return SC.playOrder(profile ? profile.startHole : 1); }
  function firstUnfilled() {
    var o = order();
    for (var i = 0; i < o.length; i++) if (holes[o[i] - 1] == null) return o[i];
    return null;
  }
  function nextUnfilledAfter(h) {
    var o = order(), idx = o.indexOf(h);
    for (var k = 1; k < 18; k++) { var c = o[(idx + k) % 18]; if (holes[c - 1] == null) return c; }
    return null;
  }
  function prevInOrder(h) { var o = order(), idx = o.indexOf(h); return o[(idx + 17) % 18]; }

  function showMain() {
    $('login').classList.add('hidden');
    $('main').classList.remove('hidden');
    $('demo-banner').classList.toggle('hidden', !!API);
    $('h-name').textContent = profile.nama + ' · ' + profile.kategori;
    lbCat = profile.kategori;
    setSeg($('lb-cat'), lbCat);
    if (!(cur >= 1 && cur <= 18)) cur = firstUnfilled() || profile.startHole;
    setTab('hole');
    renderSync();
    flush();
  }
  function showLogin() {
    $('main').classList.add('hidden');
    $('login').classList.remove('hidden');
    $('lg-name').value = '';
    $('lg-err').textContent = '';
    setLoginBusy(false);
  }
  function setSeg(el, v) {
    Array.prototype.forEach.call(el.querySelectorAll('button'), function (b) { b.classList.toggle('on', b.getAttribute('data-v') === v); });
  }

  function setTab(t) {
    tab = t;
    ['hole', 'kartu', 'lb', 'info'].forEach(function (x) { $('tab-' + x).classList.toggle('on', x === t); });
    Array.prototype.forEach.call(document.querySelectorAll('.nav button'), function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === t); });
    if (t === 'hole') renderHole();
    if (t === 'kartu') renderKartu();
    if (t === 'lb') { renderLB(); loadLB(false); }
    if (t === 'info') renderInfo();
    renderHeader();
    window.scrollTo(0, 0);
  }
  Array.prototype.forEach.call(document.querySelectorAll('.nav button'), function (b) {
    b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
  });

  function renderHeader() {
    var s = SC.summarize(holes);
    var map = {
      hole: ['HOLE ' + cur, 'dari 18'],
      kartu: ['KARTU SAYA', 'Thru ' + s.thru],
      lb: ['LEADERBOARD', ''],
      info: ['INFO LAPANGAN', '']
    }[tab];
    $('h-title').textContent = map[0];
    $('h-sub').textContent = map[1];
  }

  /* ---------- HOLE ---------- */
  function renderHole() {
    var i = cur - 1, par = C.par[i];
    var img = $('hole-img');
    img.style.visibility = 'visible';
    img.src = 'holes/hole' + pad2(cur) + '.jpg';
    img.alt = 'Peta GPS Hole ' + cur;
    $('c-par').textContent = par;
    $('c-si').textContent = C.si[i];
    var ladies = profile && profile.kategori === 'Ladies';
    $('c-mlbl').textContent = ladies ? 'TEE MERAH' : 'TEE BIRU';
    $('c-m').textContent = SC.teeMeters(profile && profile.kategori)[i] + ' m';

    var dh = '';
    for (var h = 1; h <= 18; h++) {
      var cls = 'hd' + (holes[h - 1] != null ? ' done' : '') + (h === cur ? ' cur' : '');
      dh += '<button type="button" class="' + cls + '" data-h="' + h + '" aria-label="Hole ' + h + '">' + h + '</button>';
    }
    $('dots').innerHTML = dh;
    var active = $('dots').querySelector('.cur');
    if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest', inline: 'center' });

    if (edit == null) edit = holes[i] != null ? Math.min(holes[i], SC.maxStroke(i)) : par;
    $('s-max').textContent = '(maks ' + SC.maxStroke(i) + ')';
    renderStepper();
    $('saved-note').textContent = holes[i] != null ? 'Tersimpan: ' + holes[i] : 'Belum diisi';
    $('b-prev').textContent = '‹ Hole ' + prevInOrder(cur);
    $('b-clear').classList.toggle('hidden', holes[i] == null);
  }
  function renderStepper() {
    var par = C.par[cur - 1];
    var pts = SC.holePoints(edit, par);
    $('s-val').textContent = edit;
    var pill = $('s-pill');
    pill.className = 'pill p' + pts;
    pill.textContent = SC.holeLabel(edit, par) + ' · ' + pts + ' poin S36';
  }
  $('hole-img').addEventListener('error', function () { this.style.visibility = 'hidden'; });
  $('dots').addEventListener('click', function (e) {
    var b = e.target.closest('[data-h]');
    if (b) goHole(Number(b.getAttribute('data-h')));
  });
  $('s-minus').addEventListener('click', function () { if (edit > 1) { edit--; renderStepper(); } });
  $('s-plus').addEventListener('click', function () { if (edit < SC.maxStroke(cur - 1)) { edit++; renderStepper(); } else toast('Maksimal Double Par = ' + SC.maxStroke(cur - 1) + ' pukulan'); });
  $('b-prev').addEventListener('click', function () { goHole(prevInOrder(cur)); });
  $('b-save').addEventListener('click', saveHole);
  $('b-clear').addEventListener('click', function () {
    var h = cur;
    modal('<h3>Hapus skor Hole ' + h + '?</h3><p>Skor hole ini akan dikosongkan dan leaderboard ikut ter-update.</p>' +
      '<button type="button" class="btn btn-green" data-act="yes">Ya, hapus</button>' +
      '<button type="button" class="btn btn-ghost" data-act="no">Batal</button>',
      { yes: function () { holes[h - 1] = null; LS.set('holes', holes); enqueue(h, null); flush(); edit = null; renderHole(); toast('Skor Hole ' + h + ' dihapus'); } });
  });

  function goHole(h) {
    cur = h;
    LS.set('cur', cur);
    edit = null;
    if (tab !== 'hole') setTab('hole');
    else { renderHole(); renderHeader(); window.scrollTo(0, 0); }
  }

  function saveHole() {
    var h = cur, wasFilled = holes[h - 1] != null;
    holes[h - 1] = edit;
    LS.set('holes', holes);
    enqueue(h, edit);
    flush();
    var nxt = nextUnfilledAfter(h);
    if (nxt == null) {
      toast(wasFilled ? 'Hole ' + h + ' diperbarui · kartu 18 hole lengkap' : 'Ronde selesai! 18 hole lengkap', 3200);
      setTab('kartu');
    } else {
      toast('Hole ' + h + ' tersimpan (' + edit + ')');
      goHole(nxt);
    }
  }

  /* ---------- KARTU ---------- */
  function mark(s, par) {
    var d = s - par;
    return d <= -2 ? 'mk eg' : d === -1 ? 'mk bd' : d === 0 ? 'mk' : d === 1 ? 'mk bg' : 'mk db';
  }
  function renderKartu() {
    var s = SC.summarize(holes);
    $('k-gross').textContent = s.gross;
    $('k-pts').textContent = s.s36;
    $('k-hcp').textContent = s.finished ? s.hcp : '–';
    $('k-net').textContent = s.finished ? s.stb : '–';
    $('k-note').textContent = s.finished ? 'Ronde selesai — POIN = total Net Stableford (penentu juara).' : 'Thru ' + s.thru + '/18 · HCP & POIN Stableford tampil setelah 18 hole.';
    var html = '';
    [[0, 'OUT', s.out], [9, 'IN', s.inn]].forEach(function (hf) {
      var a = hf[0], p = 0;
      html += '<div class="tbl"><div class="tr tk th"><span>HOLE</span><span>PAR</span><span>SKOR</span><span>S36</span><span>STB</span></div>';
      for (var i = a; i < a + 9; i++) {
        var v = s.capped[i], par = C.par[i];
        p += par;
        html += '<button type="button" class="tr tk trow" data-h="' + (i + 1) + '" aria-label="Koreksi hole ' + (i + 1) + '">' +
          '<span class="hn">' + (i + 1) + '</span><span class="pp">' + par + '</span>' +
          '<span>' + (v != null ? '<span class="' + mark(v, par) + '">' + v + '</span>' : '<span class="pp">–</span>') + '</span>' +
          '<span class="pp">' + (v != null ? SC.holePoints(v, par) : '') + '</span>' +
          '<span class="pt">' + (s.finished ? s.stbHoles[i] : '') + '</span></button>';
      }
      html += '<div class="tr tk tsum"><span>' + hf[1] + '</span><span>' + p + '</span><span>' + (hf[2].n ? hf[2].gross : '–') + '</span><span>' + hf[2].s36 + '</span><span>' + (s.finished ? hf[2].stb : '–') + '</span></div></div>';
    });
    $('k-halves').innerHTML = html;
  }
  $('k-halves').addEventListener('click', function (e) {
    var b = e.target.closest('[data-h]');
    if (b) goHole(Number(b.getAttribute('data-h')));
  });
  $('b-logout').addEventListener('click', function () {
    var warn = queue.length && API
      ? '<p><b style="color:#8A2C14">Perhatian: ' + queue.length + ' skor belum terkirim ke server.</b> Sebaiknya tunggu sampai ada sinyal.</p>'
      : '<p>Skor Anda tetap aman di server. Untuk melanjutkan, masuk lagi dengan nama &amp; kategori yang sama.</p>';
    modal('<h3>Keluar dari kartu ini?</h3>' + warn +
      '<button type="button" class="btn btn-ghost" data-act="yes">Ya, keluar</button>' +
      '<button type="button" class="btn btn-green" data-act="no">Batal</button>',
      { yes: function () {
        profile = null; holes = emptyHoles(); queue = []; cur = null; edit = null;
        LS.del('profile'); LS.del('holes'); LS.del('queue'); LS.del('cur');
        showLogin();
      } });
  });

  /* ---------- LEADERBOARD ---------- */
  function mergedPlayers(list) {
    var players = (list || []).filter(function (p) { return p && p.id; }).map(function (p) {
      return { id: p.id, nama: p.nama, kategori: p.kategori, holes: normHoles(p.holes) };
    });
    if (!profile) return players;
    var mine = null;
    players.forEach(function (p) { if (p.id === profile.id) mine = p; });
    if (mine) {
      // Ambil skor dari server untuk hole yang kosong di HP ini (mis. diisi di HP lain).
      var changed = false;
      for (var i = 0; i < 18; i++) {
        var pending = queue.some(function (q) { return q.h === i + 1; });
        if (holes[i] == null && !pending && mine.holes[i] != null) { holes[i] = mine.holes[i]; changed = true; }
      }
      if (changed) LS.set('holes', holes);
      mine.holes = holes.slice();
      mine.nama = profile.nama;
      mine.kategori = profile.kategori;
    } else {
      players.push({ id: profile.id, nama: profile.nama, kategori: profile.kategori, holes: holes.slice() });
    }
    return players;
  }

  var lbLoading = false;
  function loadLB(manual) {
    if (!API) { lbCache = { players: [], time: null }; renderLB(); return; }
    if (lbLoading) return;
    lbLoading = true;
    if (manual) $('lb-time').textContent = 'Memuat…';
    apiGetLeaderboard().then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.error) || 'gagal');
      lbCache = { players: j.players || [], time: new Date().toISOString() };
      LS.set('lb', lbCache);
    }).catch(function () {
      if (manual) toast('Gagal memuat — cek sinyal. Menampilkan data terakhir.', 3000);
      if (lbCache) lbCache.stale = true;
    }).then(function () {
      lbLoading = false;
      if (tab === 'lb') renderLB();
    });
  }

  function renderLB() {
    var players = mergedPlayers(lbCache ? lbCache.players : []);
    // Pemain yang belum mengisi satu hole pun tidak ditampilkan (kecuali diri sendiri)
    var rows = SC.rankPlayers(players.filter(function (p) {
      return p.kategori === lbCat && (SC.summarize(p.holes).thru > 0 || (profile && p.id === profile.id));
    }));
    var isAdmin = ADMIN_MODE && !!adminPin;
    var html = '';
    rows.forEach(function (r) {
      var s = r.s, me = profile && r.id === profile.id;
      var top = s.finished && r.pos === 1;
      var sub, subCls = '';
      if (s.finished) {
        sub = (r.award && r.posLabel.charAt(0) !== 'T' ? r.award : 'Selesai') + (r.byCountback ? ' · CB' : '');
        subCls = r.byCountback ? 'cb' : r.award ? 'aw' : '';
      }
      else if (s.thru === 0) sub = 'Belum mulai';
      else { sub = 'Sedang main · Thru ' + s.thru; subCls = 'run'; }
      html += '<div class="lgrid lrow' + (top ? ' top' : me ? ' me' : '') + '">' +
        '<span><span class="pos' + (top ? ' p1' : s.finished ? ' fin' : '') + '">' + esc(s.finished ? r.posLabel : '–') + '</span></span>' +
        '<span class="pname"><b>' + esc(r.nama) + (me ? ' (Anda)' : '') + '</b><small class="' + subCls + '">' + esc(sub) + '</small></span>' +
        '<span class="c">' + (s.thru ? s.gross : '–') + '</span>' +
        '<span class="c">' + (s.thru ? s.s36 : '–') + '</span>' +
        '<span class="c">' + (s.finished ? s.hcp : '–') + '</span>' +
        '<span class="c netv">' + (s.finished ? s.stb : '–') + '</span></div>';
      if (isAdmin && !me) {
        html += '<div class="adm' + (top ? ' top' : '') + '"><button type="button" data-ren="' + esc(r.id) + '" data-nm="' + esc(r.nama) + '">Ganti nama</button>' +
          '<button type="button" class="del" data-del="' + esc(r.id) + '" data-nm="' + esc(r.nama) + '">Hapus</button></div>';
      }
    });
    if (!rows.length) html = '<div class="empty">Belum ada pemain ' + esc(lbCat) + ' yang mengisi skor.</div>';
    if (!API) html += '<div class="empty" style="padding-top:12px">Mode demo — hanya kartu Anda yang tampil. Isi API_URL di config.js agar semua pemain terlihat.</div>';
    $('lb-list').innerHTML = html;

    var t = lbCache && lbCache.time ? new Date(lbCache.time) : null;
    $('lb-time').textContent = !API ? 'Mode demo' : t ? (lbCache.stale ? 'Offline · data ' + hhmm(t) : 'Update ' + hhmm(t) + ' · otomatis tiap ' + REFRESH + ' dtk') : 'Memuat…';
    $('adminbar').classList.toggle('hidden', !ADMIN_MODE);
    $('adm-state').textContent = adminPin ? 'Aktif' : '';
  }
  Array.prototype.forEach.call($('lb-cat').querySelectorAll('button'), function (b) {
    b.addEventListener('click', function () { lbCat = b.getAttribute('data-v'); setSeg($('lb-cat'), lbCat); renderLB(); });
  });
  $('lb-refresh').addEventListener('click', function () { flush(); loadLB(true); });

  /* admin */
  $('adm-ok').addEventListener('click', function () {
    var pin = $('adm-pin').value.trim();
    if (!pin || !API) return;
    apiPost({ action: 'adminCheck', pin: pin }).then(function (j) {
      if (j && j.ok) {
        adminPin = pin;
        try { sessionStorage.setItem('gtr26_pin', pin); } catch (e) { /* abaikan */ }
        toast('Mode admin aktif');
        renderLB();
      } else toast('PIN salah');
    }).catch(function () { toast('Gagal — cek sinyal'); });
  });
  $('lb-list').addEventListener('click', function (e) {
    var ren = e.target.closest('[data-ren]'), del = e.target.closest('[data-del]');
    if (ren) {
      var nm = window.prompt('Nama baru untuk "' + ren.getAttribute('data-nm') + '":', ren.getAttribute('data-nm'));
      if (nm == null || cleanName(nm).length < 2) return;
      apiPost({ action: 'adminRename', pin: adminPin, playerId: ren.getAttribute('data-ren'), nama: cleanName(nm) })
        .then(function (j) { toast(j && j.ok ? 'Nama diubah' : 'Gagal: ' + ((j && j.error) || '')); loadLB(true); })
        .catch(function () { toast('Gagal — cek sinyal'); });
    }
    if (del) {
      if (!window.confirm('Hapus pemain "' + del.getAttribute('data-nm') + '" dari leaderboard?')) return;
      apiPost({ action: 'adminDelete', pin: adminPin, playerId: del.getAttribute('data-del') })
        .then(function (j) { toast(j && j.ok ? 'Pemain dihapus' : 'Gagal: ' + ((j && j.error) || '')); loadLB(true); })
        .catch(function () { toast('Gagal — cek sinyal'); });
    }
  });

  /* ---------- INFO ---------- */
  function renderInfo() {
    var html = '';
    var ladies = profile && profile.kategori === 'Ladies';
    var tm = SC.teeMeters(profile && profile.kategori);
    var tot = tm.reduce(function (x, y) { return x + y; }, 0);
    $('i-teelbl').textContent = ladies ? 'JARAK MERAH' : 'JARAK BIRU';
    $('i-tot').textContent = fmtM(tot) + ' m';
    [[0, 'OUT'], [9, 'IN']].forEach(function (hf) {
      var a = hf[0], p = 0, m = 0;
      html += '<div class="tbl"><div class="tr tr5 th"><span>HOLE</span><span>PAR</span><span>S.I.</span><span>' + (ladies ? 'MERAH' : 'BIRU') + ' (m)</span></div>';
      for (var i = a; i < a + 9; i++) {
        p += C.par[i]; m += tm[i];
        html += '<div class="tr tr5 irow"><span class="num" style="font-family:inherit;font-weight:700">' + (i + 1) + '</span><span>' + C.par[i] + '</span>' +
          '<span style="color:var(--muted)">' + C.si[i] + '</span><span>' + tm[i] + '</span></div>';
      }
      html += '<div class="tr tr5 tsum"><span>' + hf[1] + '</span><span>' + p + '</span><span></span><span>' + fmtM(m) + '</span></div></div>';
    });
    $('i-halves').innerHTML = html;
  }

  /* ---------- lifecycle ---------- */
  setInterval(function () { flush(); }, 15000);
  setInterval(function () { if (tab === 'lb' && !document.hidden && profile) loadLB(false); }, REFRESH * 1000);
  window.addEventListener('online', function () { flush(); if (tab === 'lb') loadLB(false); });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { flush(); if (tab === 'lb') loadLB(false); }
  });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* abaikan */ }); });
  }

  if (profile && profile.id && profile.nama) showMain();
  else showLogin();
})();
