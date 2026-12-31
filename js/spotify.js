/**
 * KPOPVERSE ARCHIVE — Personal Soundtrack (Spotify Embed + Spinning Vinyl)
 * Pengunjung hanya dapat mendengarkan. Hanya pemilik yang dapat mengubah melalui Owner Dashboard.
 */
window.KPOPVERSE_SPOTIFY = (function () {
  const SETTING_KEY = 'homepage_spotify_link';
  const LOCAL_FALLBACK_KEY = 'kpopverse_spotify_track_v2';
  let currentLink = '';

  function parseSpotify(value) {
    try {
      const u = new URL(String(value || '').trim());
      if (u.hostname !== 'open.spotify.com' && u.hostname !== 'play.spotify.com') return null;
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts[0] === 'intl-id' || parts[0] === 'intl-en') parts.shift();
      const type = parts[0];
      const id = parts[1];
      if (!['track', 'album', 'playlist', 'episode'].includes(type)) return null;
      if (!id || !/^[A-Za-z0-9]+$/.test(id)) return null;
      return `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`;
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
    if (!frame || !player || !disc || !status || !message) return false;

    const embed = parseSpotify(value);
    if (!embed) {
      currentLink = '';
      frame.src = '';
      player.hidden = true;
      disc.classList.remove('playing');
      status.textContent = 'WAITING FOR A TRACK';
      message.textContent = 'Belum ada soundtrack yang dipilih. Pemilik dapat mengaturnya melalui tombol OWNER.';
      return false;
    }
    currentLink = value.trim();
    frame.src = embed;
    frame.height = '152';
    player.hidden = false;
    disc.classList.add('playing');
    status.textContent = 'PERSONAL SOUNDTRACK';
    message.textContent = 'Lagu pilihan pemilik KPOPVERSE. Tekan Play di pemutar Spotify.';
    return true;
  }

  async function loadPublicTrack() {
    let link = null;
    if (window.KPOPVERSE_SB) {
      link = await window.KPOPVERSE_SB.getSetting(SETTING_KEY);
    }
    if (!link) {
      try { link = localStorage.getItem(LOCAL_FALLBACK_KEY); } catch (_) {}
    }
    if (link && parseSpotify(link)) {
      applyTrack(link);
    } else {
      applyTrack('');
    }
  }

  async function saveOwnerTrack(value) {
    if (!parseSpotify(value)) {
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

  return { init, parseSpotify, applyTrack, saveOwnerTrack, getCurrentLink };
})();
