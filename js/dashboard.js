/**
 * KPOPVERSE ARCHIVE — Owner Dashboard (Supabase Auth + site_owners Verification)
 * Dibuka melalui tombol OWNER di sudut kanan atas navigasi.
 */
window.KPOPVERSE_DASHBOARD = (function () {
  function escapeHtml(v) {
    return String(v || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function updateOwnerButton() {
    const btn = document.getElementById('ownerLoginBtn');
    if (!btn) return;
    const isOwner = window.KPOPVERSE_SB && window.KPOPVERSE_SB.isOwner();
    btn.classList.toggle('is-owner', isOwner);
    btn.textContent = isOwner ? 'DASHBOARD' : 'OWNER';
  }

  function openDashboard() {
    const overlay = document.getElementById('ownerDashboardOverlay');
    if (!overlay) return;
    renderDashboard();
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeDashboard() {
    const overlay = document.getElementById('ownerDashboardOverlay');
    if (!overlay) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function renderDashboard() {
    const container = document.getElementById('ownerDashboardBody');
    if (!container) return;
    const isOwner = window.KPOPVERSE_SB && window.KPOPVERSE_SB.isOwner();

    if (!isOwner) {
      container.innerHTML = `
        <div class="owner-auth-box">
          <div class="eyebrow">OWNER AUTHENTICATION</div>
          <h3 style="margin:8px 0 6px">Masuk sebagai Pemilik</h3>
          <p style="font-size:12px;color:var(--muted);line-height:1.6;margin:0">
            Autentikasi menggunakan <strong>Supabase Auth</strong> dan diverifikasi terhadap tabel <code>site_owners</code>. Tidak ada password yang disimpan di JavaScript.
          </p>
          <form id="ownerAuthForm">
            <label for="dashEmail">EMAIL PEMILIK</label>
            <input class="dash-input" id="dashEmail" type="email" autocomplete="username" placeholder="email@domain.com" required />
            <label for="dashPassword">PASSWORD</label>
            <input class="dash-input" id="dashPassword" type="password" autocomplete="current-password" placeholder="Password akun Supabase" required />
            <button class="btn" type="submit" style="width:100%;margin-top:16px">LOGIN PEMILIK</button>
          </form>
          <p class="owner-status-msg" id="ownerAuthMsg" aria-live="polite"></p>
        </div>
      `;
      const form = document.getElementById('ownerAuthForm');
      if (form) {
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const msg = document.getElementById('ownerAuthMsg');
          msg.textContent = 'Memeriksa kredensial Supabase...';
          const email = document.getElementById('dashEmail').value;
          const password = document.getElementById('dashPassword').value;
          const res = await window.KPOPVERSE_SB.signInOwner(email, password);
          msg.textContent = res.message;
          if (res.ok) {
            updateOwnerButton();
            renderDashboard();
          }
        });
      }
      return;
    }

    const stats = window.KPOPVERSE_COLLECTION.getStats();
    const txs = window.KPOPVERSE_COLLECTION.loadPrivateTx();
    const user = window.KPOPVERSE_SB.getUser();
    const currentSpotify = window.KPOPVERSE_SPOTIFY.getCurrentLink();

    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px">
        <div style="font-size:12px;color:var(--muted)">Login sebagai <strong style="color:var(--text)">${escapeHtml(user?.email || 'Owner')}</strong></div>
        <button class="btn danger" type="button" id="dashLogoutBtn">LOGOUT</button>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><small>Total Grup</small><strong>${stats.totalGroups}</strong></div>
        <div class="kpi-card"><small>Total Album</small><strong>${stats.totalAlbums}</strong></div>
        <div class="kpi-card"><small>Total Photocard</small><strong>${stats.totalPhotocards}</strong></div>
        <div class="kpi-card"><small>Total Koleksi</small><strong>${stats.totalItems}</strong></div>
        <div class="kpi-card"><small>Wishlist</small><strong>${stats.totalWishlist}</strong></div>
        <div class="kpi-card"><small>Transaksi Privat</small><strong>${txs.length}</strong></div>
      </div>

      <div class="detail-intro" style="padding:20px 0;border-top:1px solid var(--line)">
        <div>
          <div class="eyebrow">PERSONAL SOUNDTRACK</div>
          <h3 style="margin:6px 0 8px">Atur Lagu Spotify Homepage</h3>
          <p style="font-size:12px">Tempel link lagu, album, atau playlist Spotify. Pengunjung hanya bisa mendengarkan.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
            <input class="dash-input" id="dashSpotifyInput" type="url" value="${escapeHtml(currentSpotify)}" placeholder="https://open.spotify.com/track/..." style="flex:1;min-width:200px" />
            <button class="btn" type="button" id="dashSaveSpotifyBtn">SIMPAN LAGU</button>
          </div>
          <p class="owner-status-msg" id="dashSpotifyMsg" aria-live="polite"></p>
        </div>
        <div>
          <div class="eyebrow">QUICK ACTIONS</div>
          <h3 style="margin:6px 0 8px">Kelola Arsip</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
            <button class="btn secondary" type="button" id="dashOpenPhotocards">KELOLA PHOTOCARD</button>
            <button class="btn secondary" type="button" id="dashOpenAlbums">KELOLA ALBUM & MERCH</button>
          </div>
        </div>
      </div>

      <div class="detail-section" style="padding:20px 0">
        <div class="eyebrow">RECENT ACTIVITY</div>
        <h3 style="margin:6px 0 12px">Aktivitas Koleksi Terbaru</h3>
        <div class="activity-list">
          ${stats.recent.length
            ? stats.recent.map((r) => `
              <div class="activity-item">
                <div><strong>${escapeHtml(r.name)}</strong><br><small>${escapeHtml(r.group)} · ${escapeHtml(r.category)}</small></div>
                <span class="status-badge ${r.status.toLowerCase()}">${escapeHtml(r.status.toUpperCase())}</span>
              </div>
            `).join('')
            : '<div class="empty-state">Belum ada aktivitas koleksi.</div>'
          }
        </div>
      </div>

      <div class="detail-section" style="padding:20px 0">
        <div class="eyebrow">OWNER ONLY / PRIVATE</div>
        <h3 style="margin:6px 0 12px">Catatan & Harga Pembelian Privat</h3>
        <div class="activity-list">
          ${txs.length
            ? txs.map((t) => `
              <div class="activity-item">
                <div><strong>${escapeHtml(t.itemName)}</strong><br><small>${escapeHtml(t.note || 'Tanpa catatan')}</small></div>
                <strong style="color:var(--accent)">${t.price ? 'Rp ' + escapeHtml(t.price) : '—'}</strong>
              </div>
            `).join('')
            : '<div class="empty-state">Belum ada catatan transaksi privat.</div>'
          }
        </div>
      </div>
    `;

    document.getElementById('dashLogoutBtn')?.addEventListener('click', async () => {
      await window.KPOPVERSE_SB.signOutOwner();
      updateOwnerButton();
      renderDashboard();
      window.KPOPVERSE_UI.showToast('Anda sudah logout.');
    });

    document.getElementById('dashSaveSpotifyBtn')?.addEventListener('click', async () => {
      const val = document.getElementById('dashSpotifyInput').value.trim();
      const msg = document.getElementById('dashSpotifyMsg');
      msg.textContent = 'Menyimpan ke Supabase...';
      const res = await window.KPOPVERSE_SPOTIFY.saveOwnerTrack(val);
      msg.textContent = res.message;
    });

    document.getElementById('dashOpenPhotocards')?.addEventListener('click', () => {
      closeDashboard();
      window.KPOPVERSE_COLLECTION.openCollection('photocard');
    });

    document.getElementById('dashOpenAlbums')?.addEventListener('click', () => {
      closeDashboard();
      window.KPOPVERSE_COLLECTION.openCollection('merch');
    });
  }

  function init() {
    const btn = document.getElementById('ownerLoginBtn');
    if (btn) btn.addEventListener('click', openDashboard);
    updateOwnerButton();
  }

  return { init, openDashboard, closeDashboard, updateOwnerButton };
})();
