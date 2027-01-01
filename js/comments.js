/**
 * KPOPVERSE ARCHIVE — Guestbook / Komentar Pengunjung
 * Pengunjung dapat meninggalkan komentar & memilih grup favorit.
 * Pemilik (login OWNER) dapat menghapus komentar spam.
 * Tersimpan lokal di browser; dapat dihubungkan ke tabel Supabase `comments` untuk sinkronisasi global.
 */
window.KPOPVERSE_COMMENTS = (function () {
  const STORAGE_KEY = 'kpopverse_comments_v1';

  const SEED_COMMENTS = [
    {
      id: 'seed_1',
      name: 'Rey (Owner)',
      group: 'LE SSERAFIM',
      text: 'Selamat datang di KPOPVERSE ARCHIVE! Silakan tinggalkan rekomendasi lagu atau bias favoritmu di sini.',
      createdAt: '2026-12-31T08:00:00Z'
    }
  ];

  function escapeHtml(v) {
    return String(v || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function loadComments() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (Array.isArray(raw) && raw.length > 0) return raw;
      return SEED_COMMENTS.slice();
    } catch (_) {
      return SEED_COMMENTS.slice();
    }
  }

  function saveComments(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (_) {}
  }

  function formatDate(iso) {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (_) {
      return '';
    }
  }

  function openComments() {
    window.KPOPVERSE_NAV && window.KPOPVERSE_NAV.closeAllOverlays && window.KPOPVERSE_NAV.closeAllOverlays('commentsOverlay');
    window.KPOPVERSE_NAV && window.KPOPVERSE_NAV.setBottomNavActive && window.KPOPVERSE_NAV.setBottomNavActive('comments');
    const overlay = document.getElementById('commentsOverlay');
    if (!overlay) return;
    fillGroupSelect();
    renderComments();
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeComments() {
    const overlay = document.getElementById('commentsOverlay');
    if (!overlay) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function fillGroupSelect() {
    const sel = document.getElementById('commentGroup');
    if (!sel || sel.options.length > 1) return;
    const opts = '<option value="Umum">Umum</option>' +
      window.KPOPVERSE_GROUPS.map((g) => `<option value="${escapeHtml(g.name)}">${escapeHtml(g.name)}</option>`).join('');
    sel.innerHTML = opts;
  }

  function renderComments() {
    const listEl = document.getElementById('commentsList');
    const countEl = document.getElementById('commentCountLabel');
    if (!listEl) return;
    const comments = loadComments();
    const isOwner = window.KPOPVERSE_SB && window.KPOPVERSE_SB.isOwner();
    if (countEl) countEl.textContent = `${comments.length} KOMENTAR`;

    listEl.innerHTML = comments.map((c) => `
      <article class="comment-card">
        <div class="comment-head">
          <div>
            <strong>${escapeHtml(c.name)}</strong>
            <span class="comment-tag">${escapeHtml(c.group || 'Umum')}</span>
          </div>
          <small>${escapeHtml(formatDate(c.createdAt))}</small>
        </div>
        <p>${escapeHtml(c.text)}</p>
        ${isOwner ? `<button class="mini-btn danger" type="button" data-del-comment="${escapeHtml(c.id)}">HAPUS</button>` : ''}
      </article>
    `).join('');

    if (isOwner) {
      listEl.querySelectorAll('[data-del-comment]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const next = loadComments().filter((x) => x.id !== btn.dataset.delComment);
          saveComments(next);
          renderComments();
          window.KPOPVERSE_UI.showToast('Komentar dihapus.');
        });
      });
    }
  }

  function init() {
    document.getElementById('commentsOpenBtn')?.addEventListener('click', openComments);
    const form = document.getElementById('commentForm');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const nameEl = document.getElementById('commentName');
        const groupEl = document.getElementById('commentGroup');
        const textEl = document.getElementById('commentText');
        const name = nameEl ? nameEl.value.trim() : '';
        const group = groupEl ? groupEl.value : 'Umum';
        const text = textEl ? textEl.value.trim() : '';
        if (!name || !text) {
          window.KPOPVERSE_UI && window.KPOPVERSE_UI.showToast('Isi nama dan komentar terlebih dahulu.');
          return;
        }
        const list = loadComments();
        list.unshift({
          id: 'c_' + Date.now(),
          name,
          group,
          text,
          createdAt: new Date().toISOString()
        });
        saveComments(list);
        form.reset();
        renderComments();
        window.KPOPVERSE_UI && window.KPOPVERSE_UI.showToast('Komentar berhasil dikirim!');
      });
    }
  }

  return { init, openComments, closeComments, renderComments };
})();
