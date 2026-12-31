/**
 * KPOPVERSE ARCHIVE — Official lyrics search links
 * Lyrics are opened at the licensed provider instead of copied into this site.
 */
window.KPOPVERSE_LYRICS = (function () {
  function getElement(id) {
    return document.getElementById(id);
  }

  function setStatus(message) {
    const status = getElement('lyricsStatus');
    if (status) status.textContent = message;
  }

  function setHeader(title, artist, cover) {
    const titleEl = getElement('lyricsSongTitle');
    const artistEl = getElement('lyricsArtistName');
    const coverEl = getElement('lyricsCoverImg');
    if (titleEl) titleEl.textContent = title || 'CARI LIRIK RESMI';
    if (artistEl) artistEl.textContent = artist || 'MUSIXMATCH';
    if (coverEl && cover) {
      coverEl.src = cover;
      coverEl.alt = `${title || 'Lagu'} cover`;
    }
  }

  function setProviderSearch(query) {
    const link = getElement('lyricsProviderLink');
    if (!link) return;
    const normalized = String(query || '').trim();
    if (!normalized) {
      link.hidden = true;
      link.removeAttribute('href');
      return;
    }

    const params = new URLSearchParams({
      q: `site:musixmatch.com/lyrics ${normalized} lyrics`
    });
    link.href = `https://www.google.com/search?${params.toString()}`;
    link.hidden = false;
  }

  function setSpotifyLink(value) {
    const link = getElement('lyricsSpotifyLink');
    if (!link) return;
    try {
      const url = new URL(String(value || '').trim());
      const validHost = ['open.spotify.com', 'play.spotify.com'].includes(url.hostname);
      const validPath = /^\/(track|album|playlist|episode)\/[A-Za-z0-9]+\/?$/.test(url.pathname);
      if (!validHost || !validPath) throw new Error('Invalid Spotify URL');
      link.href = url.href;
      link.hidden = false;
    } catch (_) {
      link.hidden = true;
      link.removeAttribute('href');
    }
  }

  function setSearch(query, artist, title, cover) {
    const input = getElement('lyricsQueryInput');
    const value = String(query || '').trim();
    const spotifyUrl = /^https?:\/\/(open|play)\.spotify\.com\//i.test(value);

    if (spotifyUrl) {
      setSpotifyLink(value);
      setProviderSearch('');
      setHeader(title, artist, cover);
      setStatus('Link Spotify siap dibuka. Ketik nama artis dan judul untuk mencari lirik di Musixmatch.');
      return;
    }

    setSpotifyLink('');
    let searchQuery = value;
    if (artist && title) {
      searchQuery = `${artist} ${title}`;
    } else if (value.includes(' - ')) {
      const parts = value.split(' - ');
      artist = parts.shift().trim();
      title = parts.join(' - ').trim();
      searchQuery = `${artist} ${title}`;
    }

    setHeader(title || value, artist || '', cover);
    setProviderSearch(searchQuery);
    setStatus(searchQuery
      ? 'Buka hasil pencarian Musixmatch untuk melihat lirik di sumbernya.'
      : 'Ketik artis dan judul lagu, atau pilih lagu dari daftar grup.');
    if (input && value) input.value = value;
  }

  function populateQuickPicker() {
    const select = getElement('lyricsQuickSelect');
    if (!select) return;
    select.replaceChildren(new Option('Pilih dari lagu populer / album grup...', ''));
    let optionIndex = 0;

    (window.KPOPVERSE_GROUPS || []).forEach((group) => {
      if (group.topTrack && group.topTrack.title) {
        const option = new Option(`★ ${group.name} — ${group.topTrack.title}`, `track-${optionIndex++}`);
        option.dataset.artist = group.name;
        option.dataset.title = group.topTrack.title;
        option.dataset.cover = group.photo || '';
        select.add(option);
      }
    });

    const albums = window.KPOPVERSE_ALBUMS || {};
    Object.keys(albums).forEach((groupName) => {
      const group = (window.KPOPVERSE_GROUPS || []).find((item) => item.name === groupName);
      albums[groupName].forEach((album) => {
        const option = new Option(`${groupName} — ${album.title} (${album.year})`, `album-${optionIndex++}`);
        option.dataset.artist = groupName;
        option.dataset.title = album.title;
        option.dataset.cover = album.cover || (group && group.photo) || '';
        select.add(option);
      });
    });
  }

  function openLyrics(prefill) {
    const overlay = getElement('lyricsOverlay');
    if (!overlay) return;
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    const panel = getElement('lyricsInputPanel');
    if (panel) panel.classList.remove('collapsed');
    if (prefill && (prefill.url || prefill.title)) {
      setSearch(prefill.url || `${prefill.artist || ''} - ${prefill.title || ''}`, prefill.artist, prefill.title, prefill.cover);
    } else {
      setSearch('');
    }
  }

  function closeLyrics() {
    const overlay = getElement('lyricsOverlay');
    if (!overlay) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function openCurrentGroupLyrics() {
    const groupId = window.KPOPVERSE_NAV ? window.KPOPVERSE_NAV.getCurrentGroupId() : '';
    const group = (window.KPOPVERSE_GROUPS || []).find((item) => item.id === groupId);
    if (group && group.topTrack) {
      openLyrics({ artist: group.name, title: group.topTrack.title, cover: group.photo });
    } else {
      openLyrics();
    }
  }

  function init() {
    populateQuickPicker();
    getElement('lyricsOpenBtn')?.addEventListener('click', () => openLyrics());
    getElement('lyricsCloseBtn')?.addEventListener('click', closeLyrics);
    getElement('lyricsToggleSearchBtn')?.addEventListener('click', () => {
      getElement('lyricsInputPanel')?.classList.toggle('collapsed');
    });
    getElement('lyricsSearchForm')?.addEventListener('submit', (event) => {
      event.preventDefault();
      setSearch(getElement('lyricsQueryInput')?.value || '');
    });
    getElement('lyricsQuickSelect')?.addEventListener('change', (event) => {
      const option = event.target.selectedOptions[0];
      if (!option || !option.dataset.title) return;
      setSearch('', option.dataset.artist, option.dataset.title, option.dataset.cover);
      const input = getElement('lyricsQueryInput');
      if (input) input.value = `${option.dataset.artist} - ${option.dataset.title}`;
    });
    getElement('groupTrackLyricsBtn')?.addEventListener('click', openCurrentGroupLyrics);
  }

  return { init, openLyrics, closeLyrics, openCurrentGroupLyrics };
})();
