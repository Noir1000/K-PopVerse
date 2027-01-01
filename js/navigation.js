/**
 * KPOPVERSE ARCHIVE — Unified Hash Routing & Global Search
 * Satu fungsi renderGroup() untuk baik klik langsung maupun URL hash
 * agar 35 foto member SELALU tampil di semua jalur navigasi.
 */
window.KPOPVERSE_NAV = (function () {
  let currentGroupId = 'lesserafim';

  function getCurrentGroupId() {
    return currentGroupId;
  }

  function setBottomNavActive(tab) {
    document.querySelectorAll('#bottomNav .bnav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.bnav === tab);
    });
  }

  function goDirectory() {
    showLobby(true);
    setBottomNavActive('groups');
    setTimeout(() => {
      document.getElementById('directory')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  }

  function closeAllOverlays(exceptId) {
    try { if (exceptId !== 'searchOverlay') closeSearch(); } catch (_) {}
    try { if (exceptId !== 'commentsOverlay' && window.KPOPVERSE_COMMENTS && window.KPOPVERSE_COMMENTS.closeComments) window.KPOPVERSE_COMMENTS.closeComments(); } catch (_) {}
    try { if (exceptId !== 'lyricsOverlay' && window.KPOPVERSE_LYRICS && window.KPOPVERSE_LYRICS.closeLyrics) window.KPOPVERSE_LYRICS.closeLyrics(); } catch (_) {}
    try { if (exceptId !== 'albumOverlay' && window.KPOPVERSE_COLLECTION && window.KPOPVERSE_COLLECTION.closeAlbums) window.KPOPVERSE_COLLECTION.closeAlbums(); } catch (_) {}
    try { if (exceptId !== 'collectionOverlay' && window.KPOPVERSE_COLLECTION && window.KPOPVERSE_COLLECTION.closeCollection) window.KPOPVERSE_COLLECTION.closeCollection(); } catch (_) {}
    try { if (window.KPOPVERSE_COLLECTION && window.KPOPVERSE_COLLECTION.closeSlotUploadModal) window.KPOPVERSE_COLLECTION.closeSlotUploadModal(); } catch (_) {}
    try { if (window.KPOPVERSE_COLLECTION && window.KPOPVERSE_COLLECTION.closePcViewer) window.KPOPVERSE_COLLECTION.closePcViewer(); } catch (_) {}
    try { if (window.KPOPVERSE_MEMBERS_UI && window.KPOPVERSE_MEMBERS_UI.closeMemberDetail) window.KPOPVERSE_MEMBERS_UI.closeMemberDetail(); } catch (_) {}
    try { if (exceptId !== 'ownerDashboardOverlay' && window.KPOPVERSE_DASHBOARD && window.KPOPVERSE_DASHBOARD.closeDashboard) window.KPOPVERSE_DASHBOARD.closeDashboard(); } catch (_) {}
    if (!exceptId) {
      document.querySelectorAll('.modal-overlay.open, .collection-overlay.open, .lyrics-overlay.open').forEach((el) => {
        el.classList.remove('open');
        el.setAttribute('aria-hidden', 'true');
      });
      document.body.style.overflow = '';
      document.body.classList.remove('hide-bnav');
    }
  }

  function showLobby(pushHash) {
    closeAllOverlays();
    const lobby = document.getElementById('lobby');
    const groupPage = document.getElementById('groupPage');
    if (groupPage) groupPage.classList.remove('show');
    if (window.KPOPVERSE_SPOTIFY && window.KPOPVERSE_SPOTIFY.clearGroupTrack) window.KPOPVERSE_SPOTIFY.clearGroupTrack();
    if (lobby) lobby.classList.add('show');
    if (pushHash !== false) {
      try {
        if (location.protocol === 'http:' || location.protocol === 'https:') {
          if (location.pathname !== '/' || location.hash) {
            window.history.pushState(null, '', '/');
          }
        } else if (location.hash) {
          location.hash = '';
        }
      } catch (_err) {
        try { location.hash = ''; } catch (__e) {}
      }
    }
    if (document.body) document.body.dataset.activeGroup = '';
    setBottomNavActive('lobby');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  const OFFICIAL_CONCERT_LINKS = {
    lesserafim: 'https://weverse.io/lesserafim/notice',
    illit: 'https://illit-official.jp/schedule',
    newjeans: 'https://weverse.io/newjeans/notice',
    babymonster: 'https://ygfamily.com/en/artists/babymonster/concert',
    aespa: 'https://weverse.io/aespa/notice',
    twice: 'https://twice.jype.com/',
    ive: 'https://www.livenation.com/search?q=IVE',
    itzy: 'https://itzy.jype.com/'
  };

  function renderConcerts2027(g) {
    const box = document.getElementById('groupConcertList');
    const cnt = document.getElementById('concertCount');
    if (!box) return;
    const list = (g && Array.isArray(g.concerts2027)) ? g.concerts2027 : [];
    if (cnt) cnt.textContent = list.length ? (list.length > 1 ? `${list.length} JADWAL · GESER →` : '1 JADWAL 2027') : 'BELUM DIUMUMKAN';
    if (!list.length) {
      const liveUrl = OFFICIAL_CONCERT_LINKS[g.id] || '';
      box.innerHTML = `<div class="concert-empty">Belum ada jadwal konser solo 2027 resmi yang diumumkan untuk ${escapeHtml(g.name)} per Januari 2027.${liveUrl ? ` <a class="concert-live-link" href="${escapeHtml(liveUrl)}" target="_blank" rel="noopener noreferrer">Cek jadwal resmi ↗</a>` : ''}</div>`;
      return;
    }
    box.innerHTML = list.map((c) => `
      <article class="concert-card">
        <div class="concert-date">${escapeHtml(c.date)}</div>
        <div class="concert-info">
          <strong>${escapeHtml(c.city)}</strong>
          <span>${escapeHtml(c.venue)}</span>
        </div>
        <span class="concert-tour-badge">${escapeHtml(c.tour)}</span>
      </article>
    `).join('');
  }

  function openGroup(id, pushHash) {
    closeAllOverlays();
    const g = window.KPOPVERSE_GROUPS.find((x) => x.id === id);
    if (!g) {
      showLobby(false);
      return;
    }
    currentGroupId = g.id;
    if (document.body) document.body.dataset.activeGroup = g.id;

    document.getElementById('groupName').textContent = g.name;
    document.getElementById('groupAgency').textContent = g.agency;
    document.getElementById('groupGen').textContent = g.gen;
    document.getElementById('groupDebut').textContent = g.debutDate;
    document.getElementById('groupFandom').textContent = g.fandom;
    document.getElementById('groupStatus').textContent = g.owned ? 'Koleksi tersedia' : 'Belum diisi';
    document.getElementById('groupSub').textContent = `${g.agency} · ${g.gen.toUpperCase()} · ${g.fandom}`;
    document.getElementById('detailTitle').textContent = g.headline;
    document.getElementById('detailDescription').textContent = g.description;

    const hero = document.getElementById('groupHero');
    const heroImg = document.getElementById('groupHeroImg');
    if (heroImg && g.photo) {
      heroImg.src = g.photo;
      heroImg.alt = `${g.name} — full member photo`;
    }
    hero.style.setProperty('--glow', g.glow);
    hero.style.setProperty('--accent', g.color);

    // Render seluruh foto member terverifikasi melalui satu jalur tunggal
    window.KPOPVERSE_MEMBERS_UI.renderMemberGrid(g);
    renderConcerts2027(g);
    if (window.KPOPVERSE_SPOTIFY && window.KPOPVERSE_SPOTIFY.loadGroupTrack) window.KPOPVERSE_SPOTIFY.loadGroupTrack(g);

    if (pushHash !== false) {
      try {
        if (location.protocol === 'http:' || location.protocol === 'https:') {
          const targetPath = `/group/${g.id}`;
          if (location.pathname !== targetPath || location.hash) {
            window.history.pushState({ groupId: g.id }, '', targetPath);
          }
        } else if (location.hash !== `#group/${g.id}`) {
          location.hash = `group/${g.id}`;
        }
      } catch (_err) {
        try { location.hash = `group/${g.id}`; } catch (__e) {}
      }
    }

    document.getElementById('lobby').classList.remove('show');
    document.getElementById('groupPage').classList.add('show');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function handleHash() {
    const path = location.pathname || '';
    const pathMatch = path.match(/^\/group\/([a-z0-9_-]+)\/?$/i);
    if (pathMatch && pathMatch[1]) {
      openGroup(pathMatch[1].toLowerCase(), false);
      return;
    }
    const h = location.hash || '';
    if (h.startsWith('#group/')) {
      const gid = h.slice(7).toLowerCase();
      openGroup(gid, true);
      return;
    }
    showLobby(false);
  }

  function openSearch() {
    closeAllOverlays('searchOverlay');
    setBottomNavActive('search');
    const overlay = document.getElementById('searchOverlay');
    const input = document.getElementById('globalSearchInput');
    if (!overlay) return;
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    renderSearchResults(input ? input.value : '');
    setTimeout(() => input && input.focus(), 60);
  }

  function closeSearch() {
    const overlay = document.getElementById('searchOverlay');
    if (!overlay) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function escapeHtml(v) {
    return String(v || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function renderSearchResults(rawQuery) {
    const container = document.getElementById('globalSearchResults');
    if (!container) return;
    const q = String(rawQuery || '').trim().toLowerCase();

    const matches = [];
    // Groups
    window.KPOPVERSE_GROUPS.forEach((g) => {
      if (!q || `${g.name} ${g.agency} ${g.fandom} ${g.gen}`.toLowerCase().includes(q)) {
        matches.push({
          type: 'GROUP',
          title: g.name,
          sub: `${g.agency} · ${g.gen} · ${g.fandom}`,
          photo: g.photo,
          action: () => { closeSearch(); openGroup(g.id); }
        });
      }
    });
    // 35 Members
    window.KPOPVERSE_MEMBERS_UI.getAllMembers().forEach((m) => {
      if (!q || `${m.name} ${m.real} ${m.groupName} ${m.nationality}`.toLowerCase().includes(q)) {
        matches.push({
          type: 'MEMBER',
          title: m.name,
          sub: `${m.groupName} · ${m.real} · ${m.status}`,
          photo: m.photo,
          action: () => {
            closeSearch();
            openGroup(m.groupId);
            window.KPOPVERSE_MEMBERS_UI.openMemberDetail(m.groupId, m.name);
          }
        });
      }
    });
    // Albums
    Object.keys(window.KPOPVERSE_ALBUMS).forEach((gName) => {
      const g = window.KPOPVERSE_GROUPS.find((x) => x.name === gName);
      window.KPOPVERSE_ALBUMS[gName].forEach((a) => {
        if (q && `${a.title} ${gName} ${a.type} ${a.year}`.toLowerCase().includes(q)) {
          matches.push({
            type: 'ALBUM',
            title: a.title,
            sub: `${gName} · ${a.type} (${a.year})`,
            photo: g ? g.photo : '',
            action: () => {
              closeSearch();
              if (g) openGroup(g.id);
              window.KPOPVERSE_COLLECTION.openAlbums(g ? g.id : 'lesserafim');
            }
          });
        }
      });
    });
    // Public collection items
    window.KPOPVERSE_COLLECTION.loadPublicItems().forEach((item) => {
      if (q && `${item.name} ${item.group} ${item.member} ${item.era} ${item.category}`.toLowerCase().includes(q)) {
        matches.push({
          type: item.category.toUpperCase(),
          title: item.name,
          sub: `${item.group}${item.member ? ' · ' + item.member : ''} · ${item.status}`,
          photo: item.photoUrl || '',
          action: () => {
            closeSearch();
            window.KPOPVERSE_COLLECTION.openCollection(item.category === 'Photocard' ? 'photocard' : 'merch');
          }
        });
      }
    });

    const limited = q ? matches.slice(0, 30) : matches.slice(0, 12);
    if (!limited.length) {
      container.innerHTML = `<div class="empty-state">Tidak ditemukan hasil untuk "${escapeHtml(rawQuery)}".</div>`;
      return;
    }
    container.innerHTML = limited.map((m, idx) => `
      <article class="search-result-card" data-sr-idx="${idx}" role="button" tabindex="0">
        ${m.photo ? `<img src="${escapeHtml(m.photo)}" alt="${escapeHtml(m.title)}" loading="lazy" />` : ''}
        <div>
          <div class="sr-badge">${escapeHtml(m.type)}</div>
          <strong>${escapeHtml(m.title)}</strong>
          <span>${escapeHtml(m.sub)}</span>
        </div>
      </article>
    `).join('');

    container.querySelectorAll('.search-result-card').forEach((card) => {
      const idx = Number(card.dataset.srIdx);
      const item = limited[idx];
      if (!item) return;
      card.addEventListener('click', item.action);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          item.action();
        }
      });
    });
  }

  function init() {
    window.addEventListener('hashchange', handleHash);
    window.addEventListener('popstate', handleHash);
    document.getElementById('searchOpenBtn')?.addEventListener('click', openSearch);
    document.getElementById('globalSearchInput')?.addEventListener('input', (e) => {
      renderSearchResults(e.target.value);
    });
    document.getElementById('randomBtn')?.addEventListener('click', () => {
      const g = window.KPOPVERSE_GROUPS[Math.floor(Math.random() * window.KPOPVERSE_GROUPS.length)];
      openGroup(g.id);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeSearch();
        window.KPOPVERSE_MEMBERS_UI.closeMemberDetail();
        window.KPOPVERSE_COLLECTION.closeAlbums();
        window.KPOPVERSE_COLLECTION.closeSlotUploadModal();
        window.KPOPVERSE_COLLECTION.closePcViewer();
        window.KPOPVERSE_COMMENTS && window.KPOPVERSE_COMMENTS.closeComments();
        window.KPOPVERSE_LYRICS && window.KPOPVERSE_LYRICS.closeLyrics();
        window.KPOPVERSE_COLLECTION.closeCollection();
        window.KPOPVERSE_DASHBOARD.closeDashboard();
      }
    });
    handleHash();
  }

  return { init, openGroup, showLobby, goDirectory, setBottomNavActive, closeAllOverlays, openSearch, closeSearch, getCurrentGroupId };
})();
