# Golf Tournament Region 2026

Scorecard per pemain dan leaderboard **System 36** untuk turnamen golf antar region.
**Noble Hills by Bukit Barisan Country Club · Sabtu, 05 Desember 2026**

> Aplikasi ini adalah **pemantau skor internal Region NS**. Hasil resmi tetap dari kartu skor dan *Designated Electronic Scorer* Komite.

- Pemain mengetik nama, memilih **Men / Ladies**, lalu memilih hole awal. Tidak perlu mendaftar.
- Setiap hole menampilkan gambar GPS, Par, S.I., dan jarak Tee B. Setelah isi stroke, tekan **Simpan & Lanjut**.
- **Kartu Saya** menampilkan Gross, poin S36, HCP of the Day, dan POIN Net Stableford. Tap salah satu hole untuk mengoreksi skornya.
- **Leaderboard** dipisah Men / Ladies, diurutkan dari **POIN Net Stableford tertinggi**, dengan tanda Best Point 1–3 dan Harapan 1–2. Kalau poin seri, dipakai count back. Leaderboard ter-update otomatis setiap 30 detik.
- Skor maksimal per hole = **Double Par**.
- Aplikasi tetap jalan saat sinyal lemah. Skor disimpan dulu di HP, lalu terkirim otomatis begitu sinyal kembali.
- Bisa dipasang di layar utama **Android dan iPhone** seperti aplikasi biasa (PWA).

---

## Isi folder

| File | Fungsi |
|---|---|
| `index.html` | Tampilan aplikasi |
| `app.js` | Logika aplikasi |
| `scoring.js` | Data lapangan + rumus System 36 + countback |
| `config.js` | **Tempat mengisi URL API** |
| `sw.js` | Service worker (mode offline) |
| `manifest.webmanifest`, `icons/` | Ikon dan pengaturan aplikasi HP |
| `holes/` | 18 gambar hole |
| `apps-script/Code.gs` | Backend (Google Apps Script) |
| `vercel.json` | Pengaturan cache Vercel |

---

## Langkah pasang

### 1. Backend: Google Sheet + Apps Script
1. Buat **Google Sheet** baru, beri nama misalnya `Golf Tournament Region 2026 – Data`.
2. Buka menu **Extensions → Apps Script**. Hapus isi `Code.gs` bawaan, lalu tempel seluruh isi file `apps-script/Code.gs`. Simpan.
3. Pilih fungsi **`setup`** di toolbar, lalu klik **Run**. Izinkan akses (Review permissions → pilih akun → Advanced → Go to … → Allow).
   Setelah itu akan terbentuk sheet **Scores** dan **Log**.
4. Klik **Deploy → New deployment**, lalu pilih tipe **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Klik **Deploy**, lalu salin **Web app URL** (yang berakhiran `/exec`).

### 2. Isi URL ke aplikasi
Buka `config.js` dan isi:
```js
API_URL: 'https://script.google.com/macros/s/XXXX/exec',
```
Kalau `API_URL` dikosongkan, aplikasi berjalan dalam **mode demo**: skor hanya tersimpan di HP itu sendiri.

### 3. GitHub
1. Buat repository baru, misalnya `golf-tournament-region-2026`.
2. Upload **semua isi folder ini** lewat tombol *Add file → Upload files*, termasuk folder `icons/`, `holes/`, dan `apps-script/`. Lalu klik Commit.

### 4. Vercel
1. Buka Vercel, pilih **Add New → Project**, lalu pilih repo tadi dan klik **Import**.
2. Framework Preset: **Other**. Build Command: dikosongkan. Output Directory: dikosongkan (root).
3. Klik **Deploy**. Hasilnya berupa link seperti `https://golf-tournament-region-2026.vercel.app`.
   Link ini bisa dijadikan QR code untuk dibagikan ke peserta.

### 5. Pasang di HP peserta
- **Android (Chrome):** buka link, tekan menu **⋮**, lalu pilih **Install app** atau **Tambahkan ke layar utama**.
- **iPhone (Safari):** buka link, tekan tombol **Share** (kotak dengan panah), lalu pilih **Add to Home Screen**.

Ikon "Golf Region 2026" akan muncul di layar utama. Pastikan aplikasi dibuka minimal sekali saat ada sinyal (misalnya di clubhouse) supaya gambar 18 hole tersimpan di HP.

---

## Panitia (admin)
- Buka `https://<link-vercel>/?admin=1`, masuk dengan nama apa saja, lalu buka tab **Leaderboard**.
- Masukkan PIN di kotak **Mode Admin**. **PIN default: `2026`.**
  Untuk mengganti PIN: buka Apps Script, lalu **Project Settings → Script Properties → ADMIN_PIN**.
- Admin bisa **Ganti nama** (misalnya memperbaiki salah ketik) dan **Hapus** (misalnya data ganda).
- Pemain yang belum mengisi satu hole pun tidak tampil di leaderboard. Jadi panitia atau layar TV bisa login dengan nama apa saja tanpa ikut tampil.
- Semua data bisa dicek langsung di Google Sheet. Sheet **Log** mencatat setiap penyimpanan skor.

## Aturan perhitungan (sesuai Ketentuan Pertandingan 6th SIPEF Golf Tournament)
1. **Poin System 36 per hole** (dari gross, maks. Double Par): Par atau lebih baik = 2 · Bogey = 1 · Double bogey+ = 0.
2. **HCP of the Day = 36 − total poin S36.**
3. HCP dibagi ke tiap hole sesuai **Stroke Index**. Contoh: HCP 10 berarti hole S.I. 1–10 mendapat 1 pukulan. HCP 20 berarti semua hole mendapat 1 pukulan, ditambah 1 lagi untuk S.I. 1–2.
4. **Net per hole** = gross − pukulan handicap, lalu diubah ke **Standard Net Stableford**: net double bogey+ = 0 · net bogey = 1 · net par = 2 · net birdie = 3 · net eagle = 4 · net albatross = 5.
5. **Juara = total POIN Stableford tertinggi.** Leaderboard menandai Best Point 1–3 dan Harapan 1–2 untuk Men dan Ladies.
6. **Seri:** count back poin di back nine: hole 10–18 → 13–18 → 16–18 → 18. Kalau masih sama, ditandai **T** dan diputuskan Komite.

HCP dan POIN baru tampil setelah 18 hole selesai.

## Nama sama
Kalau pemain mengetik nama yang sudah dipakai di kategori yang sama, aplikasi akan bertanya **"Apakah itu Anda?"**
- Pilih **Ya** kalau pemain pindah HP. Kartunya langsung dilanjutkan.
- Pilih **Bukan** kalau memang orang lain dengan nama sama. Tambahkan inisial agar berbeda, misalnya "Budi S." dan "Budi H.".

## Uji coba sebelum hari H (disarankan 2–3 Des)
1. Coba dengan 3–4 HP (Android dan iPhone), isi beberapa hole, lalu cek leaderboard.
2. Coba matikan data seluler, simpan 2 hole, nyalakan lagi, lalu pastikan status kembali "Tersinkron".
3. Setelah uji coba selesai, **hapus baris data uji** di sheet **Scores** (baris 2 ke bawah). Baris judul jangan dihapus.

## Kalau ada perubahan
- **Mengubah file aplikasi** (html/js/gambar): upload ulang ke GitHub dan Vercel akan deploy otomatis. Naikkan juga `VERSION` di `sw.js` (misalnya `gtr26-v2`) supaya HP mengambil versi baru.
- **Mengubah Code.gs:** buka **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**. URL-nya tetap sama.
