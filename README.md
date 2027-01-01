# KPOPVERSE ARCHIVE

Website arsip koleksi K-Pop berbasis web statis (**HTML5, CSS3, ES6+ JavaScript, Supabase, dan Vercel**) tanpa proses build (`npm install` / Node.js runtime).

> Proyek hobi independen (*fan archive*). Semua merek dagang, logo grup, lagu, dan foto resmi merupakan hak milik masing-masing agensi dan kreator terkait.

## Fitur Utama

- **8 Girl Group & 46 Member** — LE SSERAFIM, ILLIT, NewJeans, BABYMONSTER, aespa, TWICE, IVE, dan ITZY, lengkap dengan foto resmi, logo SVG, serta profil dan biografi singkat tiap member.
- **Tema Dinamis per Grup** — Palet warna dan aksen halaman otomatis menyesuaikan identitas visual grup yang sedang dibuka.
- **Photocard Binder (`S`, `SS`, `SSS`, `SSS+`)** — Binder eksklusif terpisah per grup dengan emblem binder interaktif, bingkai metallic chrome (`TIER S 80` / `SS 90` / `SSS 100` / `SSS+ 120`), dan stempel logo grup yang mengikuti identitas warna tiap grup.
- **Lobby Minimalis & Pemutar Audio** — Dilengkapi jam dan tanggal real-time di header, navigasi bawah (*bottom navbar*) responsif dengan penutupan overlay otomatis saat berpindah tab, serta piringan vinyl interaktif (`NewJeans - Ditto`) dengan opsi *auto-play* dan *pause* di halaman lobby.
- **Auto Lirik Multi-Sumber** — Sistem pencarian lirik berlapis (`lrclib.net` exact match → `lrclib.net` search terfilter → `api.lyrics.ovh` fallback) dan opsi **Tempel Lirik Manual** dengan konversi otomatis Hangul ke romanisasi Latin (Hangul dalam tanda kurung). Lirik hanya mulai berjalan real-time ketika tombol **Play** ditekan.
- **Jadwal Konser 2027 (Swipeable)** — Carousel jadwal konser horizontal yang ringkas untuk perangkat mobile, hanya memuat jadwal resmi yang sudah diumumkan.
- **Tautan Sosial Media Resmi** — Ikon SVG bersih menuju kanal resmi member/grup (Instagram, Weverse, TikTok, X).
- **Albums & Releases** — Katalog album resmi lengkap dengan cover, tahun rilis, dan tautan Spotify.
- **Pencarian Global & Komentar Publik** — Pencarian cepat grup/member/album serta halaman komentar terbuka untuk pengunjung.
- **Mode Publik vs Pemilik (`OWNER`)** — Pengunjung hanya dapat menjelajahi arsip dan berkomentar, sedangkan pengelolaan data koleksi dilindungi melalui autentikasi Supabase dan kebijakan Row Level Security (RLS).
- **Optimasi SEO & Clean URLs** — Routing bersih tanpa tanda `#` (`/group/<nama-grup>`) didukung rewrite Vercel (`/group/:path*`), revalidasi cache otomatis (`must-revalidate`), metadata Open Graph, Twitter Card, JSON-LD structured data, `robots.txt`, dan `sitemap.xml`.

## Teknologi

- **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES6+)
- **Backend / Database:** Supabase (PostgreSQL, Storage, Auth, RLS)
- **Hosting:** Vercel (Static Site)

## Struktur Proyek

```text
KPOPVERSE/
├── index.html
├── robots.txt
├── sitemap.xml
├── manifest.webmanifest
├── vercel.json
├── README.md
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
│   ├── comments.js
│   ├── lyrics.js
│   └── app.js
├── assets/
│   ├── audio/
│   ├── icons/
│   └── images/
│       ├── albums/
│       ├── groups/
│       ├── members/
│       └── photocards/
└── sql/
    └── rls_verification.sql
```
