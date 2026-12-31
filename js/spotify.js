/**
 * KPOPVERSE ARCHIVE — Personal Soundtrack & Group Top Track (Spotify Embed)
 * Pengunjung dapat memutar lagu pilihan pemilik di beranda maupun lagu terpopuler
 * tiap grup saat membuka profil grup. Untuk full lagu tanpa batas preview 30 detik
 * (jika belum login Spotify di browser), tersedia tombol langsung ke aplikasi Spotify.
 */
window.KPOPVERSE_SPOTIFY = (function () {
  const SETTING_KEY = 'homepage_spotify_link';
  const LOCAL_FALLBACK_KEY = 'kpopverse_spotify_track_v2';
  const DEFAULT_HOME_TRACK = 'https://open.spotify.com/track/0bMoNdAnxNR0OuQbGDovrr';
  let currentLink = '';

  function parseSpotify(value, autoplay) {
    try {
      const u = new URL(String(value || '').trim());
      if (u.hostname !== 'open.spotify.com' && u.hostname !== 'play.spotify.com') return null;
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts[0] === 'intl-id' || parts[0] === 'intl-en') parts.shift();
      const type = parts[0];
      const id = parts[1];
      if (!['track', 'album', 'playlist', 'episode'].includes(type)) return null;
      if (!id || !/^[A-Za-z0-9]+$/.test(id)) return null;
      const autoParam = autoplay ? '&autoplay=1' : '';
      return `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0${autoParam}`;
    } catch (_) {
      return null;
    }
  }

  function applyTrack(value) {
    const frame = document.getElementById('spotifyFrame');
    const player = document.getElementById('spotifyPlayer');
    const disc = document.getElementById('vinylDisc');
    const status = document.getElementById('vinylStatus');
    const message = document.getElementById('spotifyMessage');
    const fullBtn = document.getElementById('spotifyFullLinkBtn');
    if (!frame || !player || !disc || !status || !message) return false;

    const clean = String(value || '').trim() || DEFAULT_HOME_TRACK;
    const embed = parseSpotify(clean, false);
    if (!embed) {
      currentLink = '';
      frame.src = '';
      player.hidden = true;
      if (fullBtn) fullBtn.hidden = true;
      disc.classList.remove('playing');
      status.textContent = 'WAITING FOR A TRACK';
      message.textContent = 'Belum ada soundtrack yang dipilih. Pemilik dapat mengaturnya melalui tombol OWNER.';
      return false;
    }

    currentLink = clean;
    frame.src = embed;
    frame.height = '152';
    player.hidden = false;
    if (fullBtn) {
      fullBtn.href = clean;
      fullBtn.hidden = false;
    }
    disc.classList.add('playing');
    status.textContent = 'PERSONAL SOUNDTRACK';
    message.textContent = 'Tip: Login Spotify di browser ini atau ketuk "Buka Full Lagu di Spotify" agar tidak terpotong preview 30 detik.';
    return true;
  }

  function loadGroupTrack(group) {
    const card = document.getElementById('groupTrackCard');
    const titleEl = document.getElementById('groupTrackTitle');
    const metaEl = document.getElementById('groupTrackMeta');
    const openBtn = document.getElementById('groupTrackOpenBtn');
    const frame = document.getElementById('groupSpotifyFrame');
    if (!card || !frame) return;

    const track = group && group.topTrack;
    if (!track || !track.url) {
      card.hidden = true;
      frame.src = '';
      return;
    }

    const embed = parseSpotify(track.url, true);
    if (!embed) {
      card.hidden = true;
      frame.src = '';
      return;
    }

    if (titleEl) titleEl.textContent = `${group.name} — ${track.title}`;
    if (metaEl) metaEl.textContent = `Lagu terpopuler di Spotify · ${track.streams || 'Most streamed'}`;
    if (openBtn) openBtn.href = track.url;
    frame.src = embed;
    card.hidden = false;
  }

  function clearGroupTrack() {
    const frame = document.getElementById('groupSpotifyFrame');
    if (frame) frame.src = '';
  }

  async function loadPublicTrack() {
    let link = null;
    if (window.KPOPVERSE_SB) {
      link = await window.KPOPVERSE_SB.getSetting(SETTING_KEY);
    }
    if (!link) {
      try { link = localStorage.getItem(LOCAL_FALLBACK_KEY); } catch (_) {}
    }
    if (link && parseSpotify(link, false)) {
      applyTrack(link);
    } else {
      applyTrack(DEFAULT_HOME_TRACK);
    }
  }

  async function saveOwnerTrack(value) {
    if (!parseSpotify(value, false)) {
      return { ok: false, message: 'Link Spotify tidak valid. Gunakan link track, album, atau playlist Spotify.' };
    }
    const res = await window.KPOPVERSE_SB.setSetting(SETTING_KEY, value.trim());
    if (res.ok) {
      try { localStorage.setItem(LOCAL_FALLBACK_KEY, value.trim()); } catch (_) {}
      applyTrack(value.trim());
    }
    return res;
  }

  function getCurrentLink() {
    return currentLink;
  }

  function init() {
    loadPublicTrack();
  }

  return { init, parseSpotify, applyTrack, loadGroupTrack, clearGroupTrack, saveOwnerTrack, getCurrentLink };
})();
