/**
 * KPOPVERSE ARCHIVE — Supabase Client, Auth, Storage & Image Compressor
 * Menggunakan satu instance client Supabase dengan publishable/anon key.
 * JANGAN PERNAH meletakkan service_role key di kode frontend!
 */
window.KPOPVERSE_CONFIG = {
  SUPABASE_URL: 'https://rvfkwusxlwxcztyhtlzd.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_nHQWNibNMXrqm0njt-B9ew_chJScFp8',
  STORAGE_BUCKET: 'collection-photos'
};

window.KPOPVERSE_SB = (function () {
  let client = null;
  let ownerSession = null;
  let ownerVerified = false;

  function getClient() {
    if (client) return client;
    if (!window.supabase || !window.KPOPVERSE_CONFIG.SUPABASE_URL || !window.KPOPVERSE_CONFIG.SUPABASE_PUBLISHABLE_KEY) {
      return null;
    }
    try {
      client = window.supabase.createClient(
        window.KPOPVERSE_CONFIG.SUPABASE_URL,
        window.KPOPVERSE_CONFIG.SUPABASE_PUBLISHABLE_KEY
      );
      return client;
    } catch (err) {
      console.warn('Supabase init skipped:', err);
      return null;
    }
  }

  /**
   * Kompres foto dari smartphone Android (sering 3–8 MB) menjadi JPEG ringan (~40–120 KB)
   * sebelum diunggah ke Supabase Storage atau disimpan di IndexedDB.
   */
  function drawSourceToJpeg(source, srcW, srcH, maxDim, quality) {
    let w = srcW || 800;
    let h = srcH || 1000;
    if (w > maxDim || h > maxDim) {
      if (w >= h) {
        h = Math.max(1, Math.round((h * maxDim) / w));
        w = maxDim;
      } else {
        w = Math.max(1, Math.round((w * maxDim) / h));
        h = maxDim;
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(source, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    return new Promise((resolve) => {
      try {
        canvas.toBlob(
          (blob) => resolve({ blob: blob || null, dataUrl }),
          'image/jpeg',
          quality
        );
      } catch (_) {
        resolve({ blob: null, dataUrl });
      }
    });
  }

  function compressFromElement(imgEl, maxDim = 900, quality = 0.82) {
    if (!imgEl || !imgEl.naturalWidth) {
      return Promise.resolve({ blob: null, dataUrl: '' });
    }
    try {
      return drawSourceToJpeg(imgEl, imgEl.naturalWidth, imgEl.naturalHeight, maxDim, quality);
    } catch (_) {
      return Promise.resolve({ blob: null, dataUrl: '' });
    }
  }

  async function compressImage(file, maxDim = 900, quality = 0.82) {
    if (!file) return { blob: null, dataUrl: '' };

    // 1. Paling cepat & stabil di Chrome Android modern
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file);
        const res = await drawSourceToJpeg(bitmap, bitmap.width, bitmap.height, maxDim, quality);
        if (bitmap.close) bitmap.close();
        if (res && res.dataUrl && res.dataUrl.startsWith('data:image/')) return res;
      } catch (_) {}
    }

    // 2. Fallback via ObjectURL + Image element (jauh lebih ringan dari FileReader)
    try {
      const objUrl = URL.createObjectURL(file);
      const res = await new Promise((resolve) => {
        const img = new Image();
        img.onload = async () => {
          const out = await drawSourceToJpeg(img, img.naturalWidth || img.width, img.naturalHeight || img.height, maxDim, quality);
          URL.revokeObjectURL(objUrl);
          resolve(out);
        };
        img.onerror = () => {
          URL.revokeObjectURL(objUrl);
          resolve({ blob: null, dataUrl: '' });
        };
        img.src = objUrl;
      });
      if (res && res.dataUrl && res.dataUrl.startsWith('data:image/')) return res;
    } catch (_) {}

    // 3. Fallback terakhir via FileReader mentah
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ blob: null, dataUrl: typeof reader.result === 'string' ? reader.result : '' });
      reader.onerror = () => resolve({ blob: null, dataUrl: '' });
      reader.readAsDataURL(file);
    });
  }

  async function checkOwnerSession() {
    const sb = getClient();
    if (!sb) {
      ownerSession = null;
      ownerVerified = false;
      return { isOwner: false, user: null, offline: true };
    }
    try {
      const { data: { session } } = await sb.auth.getSession();
      if (!session || !session.user) {
        ownerSession = null;
        ownerVerified = false;
        return { isOwner: false, user: null, offline: false };
      }
      const { data: ownerRow, error } = await sb
        .from('site_owners')
        .select('user_id')
        .eq('user_id', session.user.id)
        .maybeSingle();
      if (error || !ownerRow) {
        ownerSession = null;
        ownerVerified = false;
        return { isOwner: false, user: null, offline: false };
      }
      ownerSession = session;
      ownerVerified = true;
      return { isOwner: true, user: session.user, offline: false };
    } catch (err) {
      console.warn('Owner session check failed:', err);
      return { isOwner: false, user: null, offline: true };
    }
  }

  async function signInOwner(email, password) {
    const sb = getClient();
    if (!sb) {
      return { ok: false, message: 'Koneksi Supabase tidak tersedia. Periksa koneksi internet Anda.' };
    }
    const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data?.user) {
      const detail = error && error.message ? ' (' + error.message + ')' : '';
      return { ok: false, message: 'Login gagal. Periksa email dan password pemilik.' + detail };
    }
    const { data: ownerRow, error: ownerErr } = await sb
      .from('site_owners')
      .select('user_id')
      .eq('user_id', data.user.id)
      .maybeSingle();
    if (ownerErr) {
      await sb.auth.signOut();
      ownerSession = null;
      ownerVerified = false;
      return { ok: false, message: 'Gagal memeriksa tabel site_owners: ' + ownerErr.message };
    }
    if (!ownerRow) {
      await sb.auth.signOut();
      ownerSession = null;
      ownerVerified = false;
      return { ok: false, message: 'Akun ini tidak terdaftar sebagai pemilik KPOPVERSE di tabel site_owners.' };
    }
    ownerSession = data.session;
    ownerVerified = true;
    return { ok: true, user: data.user, message: 'Login pemilik berhasil.' };
  }

  async function signOutOwner() {
    const sb = getClient();
    if (sb) {
      try { await sb.auth.signOut(); } catch (_) {}
    }
    ownerSession = null;
    ownerVerified = false;
  }

  function isOwner() {
    return ownerVerified && !!ownerSession;
  }

  function getUser() {
    return ownerSession ? ownerSession.user : null;
  }

  async function getSetting(key) {
    const sb = getClient();
    if (!sb) return null;
    try {
      const { data, error } = await sb
        .from('site_settings')
        .select('setting_value')
        .eq('setting_key', key)
        .maybeSingle();
      if (error || !data) return null;
      return data.setting_value;
    } catch (_) {
      return null;
    }
  }

  async function setSetting(key, value) {
    const sb = getClient();
    if (!sb || !isOwner()) {
      return { ok: false, message: 'Hanya pemilik yang dapat mengubah pengaturan.' };
    }
    const user = getUser();
    const { error } = await sb
      .from('site_settings')
      .upsert(
        {
          setting_key: key,
          setting_value: value,
          updated_at: new Date().toISOString(),
          updated_by: user ? user.id : null
        },
        { onConflict: 'setting_key' }
      );
    if (error) {
      return { ok: false, message: 'Gagal menyimpan ke Supabase: ' + error.message };
    }
    return { ok: true, message: 'Berhasil disimpan untuk semua pengunjung.' };
  }

  async function uploadImageBlob(blob, folder) {
    const sb = getClient();
    if (!sb || !isOwner() || !blob) return null;
    try {
      const path = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error } = await sb.storage
        .from(window.KPOPVERSE_CONFIG.STORAGE_BUCKET)
        .upload(path, blob, {
          contentType: 'image/jpeg',
          cacheControl: '31536000',
          upsert: false
        });
      if (error) {
        console.warn('Storage upload fallback ke penyimpanan lokal:', error.message);
        return null;
      }
      const { data } = sb.storage
        .from(window.KPOPVERSE_CONFIG.STORAGE_BUCKET)
        .getPublicUrl(path);
      return data ? data.publicUrl : null;
    } catch (err) {
      console.warn('Upload error:', err);
      return null;
    }
  }

  return {
    getClient,
    compressImage,
    compressFromElement,
    checkOwnerSession,
    signInOwner,
    signOutOwner,
    isOwner,
    getUser,
    getSetting,
    setSetting,
    uploadImageBlob
  };
})();
