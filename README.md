# Golf Tournament Region 2026

Scorecard per pemain dan leaderboard **System 36** untuk turnamen golf antar region.
**Lapangan Golf Bukit Barisan, Tuntungan · Sabtu, 05 Desember 2026**

- Pemain mengetik nama, memilih **Men / Ladies**, lalu memilih hole awal. Tidak perlu mendaftar.
- Setiap hole menampilkan gambar GPS, Par, S.I., dan jarak Tee B. Setelah isi stroke, tekan **Simpan & Lanjut**.
- **Kartu Saya** menampilkan Gross, Poin, HCP, dan Net. Tap salah satu hole untuk mengoreksi skornya.
- **Leaderboard** dipisah Men / Ladies, diurutkan dari Net terendah. Kalau Net seri, dipakai countback. Leaderboard ter-update otomatis setiap 30 detik.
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

## Aturan perhitungan (System 36)
| Hasil di satu hole | Poin |
|---|---|
| Par atau lebih baik | 2 |
| Bogey (+1) | 1 |
| Double bogey atau lebih | 0 |

- **HCP = 36 − total poin**, **Net = Gross − HCP**. Juara ditentukan dari **Net terendah**.
- HCP dan Net baru tampil setelah 18 hole selesai.
- **Countback** dipakai kalau Net seri: dibandingkan Net di back 9 (hole 10–18), lalu 6 hole terakhir (13–18), 3 hole terakhir (16–18), dan hole 18. Rumusnya: gross bagian tersebut dikurangi ½, ⅓, ⅙, dan 1/18 HCP. Kalau masih sama, posisi ditandai **T** (seri).
- Catatan penting: dengan System 36, pemain yang hanya mencetak par, bogey, dan double bogey akan selalu mendapat Net 72. Net baru turun kalau ada birdie, dan naik kalau ada triple bogey atau lebih. Karena itu countback akan sering dipakai. Sebaiknya aturan ini disampaikan ke peserta sebelum main.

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
