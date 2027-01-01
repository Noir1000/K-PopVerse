/**
 * KPOPVERSE ARCHIVE — Application Bootstrap, Live Clock & Lobby MP3 Vinyl
 */
window.KPOPVERSE_UI = (function () {
  let toastTimer = null;

  function showToast(message) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.style.display = 'none';
    }, 2800);
  }

  return { showToast };
})();

let __kpopClockTimer = null;
function startLiveClock() {
  const el = document.getElementById('liveClock');
  if (!el) return;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tick = () => {
    const now = new Date();
    const d = now.getDate();
    const mo = months[now.getMonth()];
    const y = now.getFullYear();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    el.textContent = `${d} ${mo} ${y} · ${hh}:${mm}:${ss}`;
  };
  tick();
  if (__kpopClockTimer) clearInterval(__kpopClockTimer);
  __kpopClockTimer = setInterval(tick, 1000);
}

function initLobbyVinylAudio() {
  const disc = document.getElementById('vinylDisc');
  const audio = document.getElementById('lobbyAudio');
  const status = document.getElementById('vinylStatus');
  const hint = document.getElementById('vinylHint');
  if (!disc || !audio) return;

  // Ensure root-absolute path on clean /group/:id routes so audio never 404s
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    const desiredSrc = '/assets/audio/ditto.mp3';
    if (!audio.getAttribute('src') || audio.getAttribute('src').startsWith('./')) {
      audio.setAttribute('src', desiredSrc);
    }
  }
  audio.preload = 'auto';
  audio.volume = 1.0;
  audio.muted = false;

  const setPlayingUI = (playing) => {
    disc.classList.toggle('playing', playing);
    if (status) status.textContent = playing ? 'PLAYING · DITTO' : 'TAP TO PLAY · DITTO';
    if (hint) hint.textContent = playing ? 'Ketuk piringan untuk menjeda' : 'Ketuk piringan untuk putar / jeda';
  };

  window.KPOPVERSE_LOBBY_AUDIO = {
    pause: () => {
      if (!audio.paused) audio.pause();
      setPlayingUI(false);
    }
  };

  disc.addEventListener('click', async () => {
    if (audio.paused) {
      try {
        if (audio.readyState === 0) audio.load();
        await audio.play();
        setPlayingUI(true);
      } catch (err) {
        const code = audio.error ? audio.error.code : 0;
        const msg = code === 4
          ? 'Format/lokasi /assets/audio/ditto.mp3 belum siap. Coba kontrol audio di bawah.'
          : (code === 2
              ? 'Koneksi terputus saat memuat Ditto MP3.'
              : 'Audio ditahan browser — gunakan tombol play di bawah piringan.');
        audio.controls = true;
        audio.classList.add('audio-fallback-visible');
        window.KPOPVERSE_UI.showToast(msg);
        setPlayingUI(false);
      }
    } else {
      audio.pause();
      setPlayingUI(false);
    }
  });

  audio.addEventListener('play', () => setPlayingUI(true));
  audio.addEventListener('pause', () => setPlayingUI(false));
  audio.addEventListener('ended', () => setPlayingUI(false));
  audio.addEventListener('error', () => {
    if (status) status.textContent = 'AUDIO UNAVAILABLE';
    if (hint) hint.textContent = 'Pastikan assets/audio/ditto.mp3 sudah terunggah';
  });
}

let __kpopBooted = false;
async function bootKpopverse() {
  if (__kpopBooted) return;
  __kpopBooted = true;

  startLiveClock();
  initLobbyVinylAudio();

  const safeInit = (label, fn) => {
    try {
      if (typeof fn === 'function') fn();
    } catch (e) {
      console.error(`[KPOPVERSE] Init error (${label}):`, e);
    }
  };

  safeInit('groups', () => window.KPOPVERSE_GROUPS_UI && window.KPOPVERSE_GROUPS_UI.init());
  safeInit('collection', () => window.KPOPVERSE_COLLECTION && window.KPOPVERSE_COLLECTION.init());
  safeInit('nav', () => window.KPOPVERSE_NAV && window.KPOPVERSE_NAV.init());
  safeInit('spotify', () => window.KPOPVERSE_SPOTIFY && window.KPOPVERSE_SPOTIFY.init());
  safeInit('dashboard', () => window.KPOPVERSE_DASHBOARD && window.KPOPVERSE_DASHBOARD.init());
  safeInit('comments', () => window.KPOPVERSE_COMMENTS && window.KPOPVERSE_COMMENTS.init());
  safeInit('lyrics', () => window.KPOPVERSE_LYRICS && window.KPOPVERSE_LYRICS.init());

  // Rotating hero group logo overlay (every 6 seconds)
  const heroSlides = document.querySelectorAll('#heroLogoRotator .hero-logo-slide');
  if (heroSlides.length > 1) {
    let slideIdx = 0;
    setInterval(() => {
      heroSlides[slideIdx].classList.remove('active');
      slideIdx = (slideIdx + 1) % heroSlides.length;
      heroSlides[slideIdx].classList.add('active');
    }, 6000);
  }

  if (window.KPOPVERSE_SB) {
    try {
      await window.KPOPVERSE_SB.checkOwnerSession();
      window.KPOPVERSE_DASHBOARD && window.KPOPVERSE_DASHBOARD.updateOwnerButton();
    } catch (_) {}
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootKpopverse);
} else {
  bootKpopverse();
}
