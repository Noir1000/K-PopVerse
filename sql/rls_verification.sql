-- =====================================================================
-- KPOPVERSE ARCHIVE — Referensi Verifikasi RLS (NON-DESTRUKTIF)
-- JANGAN jalankan DROP TABLE atau menghapus data lama.
-- Jalankan query di bawah ini satu per satu di SQL Editor Supabase
-- untuk memastikan seluruh tabel & policy keamanan aktif.
-- =====================================================================

-- 1. Cek tabel yang sudah ada & status RLS
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- 2. Cek policy aktif
SELECT tablename, policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- 3. Pastikan site_owners hanya bisa dibaca oleh pemilik yang login
ALTER TABLE IF EXISTS public.site_owners ENABLE ROW LEVEL SECURITY;

-- 4. Pastikan site_settings publik untuk READ, hanya owner untuk WRITE
ALTER TABLE IF EXISTS public.site_settings ENABLE ROW LEVEL SECURITY;

-- 5. Pastikan data privat terlindungi (tidak terbuka ke anon)
ALTER TABLE IF EXISTS public.private_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.collection_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.collection_photos ENABLE ROW LEVEL SECURITY;
