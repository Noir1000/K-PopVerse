# KPOPVERSE ARCHIVE — Static Ready (Hasil Audit & Perbaikan)

Website arsip koleksi K-Pop pribadi yang sudah diaudit, diperbaiki, dan dioptimalkan untuk deployment statis di **Vercel** tanpa `npm install`, `npm run build`, atau Node.js runtime.

## Ringkasan Masalah Lama & Perbaikan

1. **Bug 30 foto member berubah jadi huruf inisial (`openGroupFromHash`)**
   - Sebelumnya, fungsi `openGroupFromHash()` hanya berisi mapping foto untuk LE SSERAFIM (5 member). Saat halaman dibuka lewat URL hash (`#group/babymonster`, refresh halaman, atau klik link **Featured**), 30 member lainnya jatuh kembali ke inisial (`R`, `P`, `A`, `A`, dll).
   - **Perbaikan:** Navigasi disatukan ke satu fungsi tunggal (`KPOPVERSE_NAV.openGroup()`), dan **seluruh 35 foto resmi member** diunduh, divalidasi, dioptimalkan, dan disimpan secara lokal di `assets/images/members/*.jpg` (~2,2 MB total, turun drastis dari ~55 MB file eksternal).
2. **Bug `app.js` membengkak 1,05 MB**
   - 6 foto grup sebelumnya di-encode sebagai base64 di dalam `js/app.js`.
   - **Perbaikan:** Diekstrak menjadi file gambar asli di `assets/images/groups/*.jpg` (~756 KB total) sehingga JavaScript kini ringan dan mudah dikelola.
3. **Bug modal `Albums & Releases` rusak (`null` reference)**
   - `#albumOverlay`, `#albumGroupTitle`, dan `#albumList` sebelumnya tidak ada di `index.html`.
   - **Perbaikan:** Modal rilis album ditambahkan dan berfungsi untuk semua 6 grup.
4. **Bug tag HTML tidak tertutup pada bagian `#soundtrack`**
   - **Perbaikan:** Struktur grid `.soundtrack-copy`, `.vinyl-stage`, dan `.spotify-player` diperbaiki sehingga tata letak desktop dan mobile rapi.
5. **Keamanan & pemisahan mode Publik vs Pemilik**
   - Input Spotify & form tambah koleksi sebelumnya terbuka bagi pengunjung umum.
   - **Perbaikan:**
     - Pengunjung hanya dapat mendengarkan Spotify, mencari, dan melihat koleksi publik.
     - Tombol **OWNER** di sudut kanan atas membuka **Owner Dashboard** khusus pemilik (Supabase Auth + verifikasi tabel `site_owners`).
     - Tidak ada `service_role` key atau password yang ditanam di JavaScript.
6. **Fitur tambahan yang disempurnakan**
   - **Member Profile Details modal** lengkap untuk seluruh 35 member (foto, stage name, real name, birthday, nationality, position, group, agency, status keanggotaan terbaru per Desember 2026).
   - **Filter `Gen 3`** ditambahkan agar TWICE muncul sesuai generasinya.
   - **Global Search** untuk mencari grup, member, album, dan koleksi publik.
   - **Filter Photocard Binder** (Group, Member, Era, Status).

## Struktur Folder

```text
KPOPVERSE/
├── index.html
├── css/
│   ├── style.css
│   ├── responsive.css
│   └── animation.css
├── js/
│   ├── supabase.js
│   ├── groups.js
│   ├── members.js
│   ├── collection.js
│   ├── spotify.js
│   ├── dashboard.js
│   ├── navigation.js
│   └── app.js
├── assets/
│   └── images/
│       ├── groups/      (6 foto cover grup)
│       ├── members/     (35 foto resmi member)
│       ├── albums/
│       └── photocards/
├── sql/
│   └── rls_verification.sql
├── vercel.json
└── README.md
```

## Cara Deploy ke Vercel dari Android

1. Unduh file **`KPOPVERSE_ARCHIVE_FINAL.zip`**.
2. Ekstrak file ZIP menggunakan File Manager Android (atau aplikasi **ZArchiver**) hingga muncul folder `KPOPVERSE`.
3. Upload isi folder `KPOPVERSE` ke repository **GitHub** baru (atau gunakan upload langsung melalui dashboard Vercel di browser mode desktop).
   - Di GitHub mobile / browser Chrome mode desktop: **Create new repository** → **uploading an existing file** → upload seluruh file & folder di dalam `KPOPVERSE` (pastikan `index.html` berada tepat di root repository).
4. Buka [vercel.com](https://vercel.com), login, lalu pilih **Add New → Project**.
5. Pilih repository GitHub tersebut dengan pengaturan:
   - **Framework Preset:** `Other`
   - **Build Command:** *(kosongkan)*
   - **Output Directory:** `.` (root)
6. Tekan **Deploy**.

## Status Pengujian

- **Selesai dibuat & berhasil diuji secara lokal (headless browser / HTTP server statis):**
  - 35/35 foto member terverifikasi HTTP 200, non-broken, dan sesuai dengan nama masing-masing.
  - 6/6 foto grup termuat dari `assets/images/groups/`.
  - Navigasi Lobby ↔ Group Page (baik klik kartu maupun URL hash `#group/...`) berfungsi.
  - Modal Member Profile Details, Albums & Releases, Global Search, Photocard Binder, dan Owner Dashboard terbuka & tertutup dengan benar.
  - Layout responsif tanpa horizontal overflow di 360px, 375px, 390px, 430px, tablet, dan desktop.
- **Belum dapat diuji langsung karena membutuhkan akun/kredensial Supabase Anda:**
  - Login aktual Owner menggunakan email & password di Supabase Auth.
  - Policy RLS pada database Supabase Anda (gunakan `sql/rls_verification.sql` untuk memverifikasi).
  - Upload foto langsung ke bucket Supabase Storage `collection-photos` (jika bucket belum dibuat atau kebijakan belum aktif, website otomatis memakai fallback preview lokal).
  - Sinkronisasi koleksi antarperangkat saat Owner sudah login ke Supabase.
