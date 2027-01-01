/**
 * KPOPVERSE ARCHIVE — Application Bootstrap, Live Clock & Auto-Play Lobby Vinyl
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

  // Root-absolute + cache-buster (?v=2) to bypass stuck 404 cache in non-incognito Chrome
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    audio.setAttribute('src', '/assets/audio/ditto.mp3?v=2');
  }
  audio.preload = 'auto';
  audio.volume = 1.0;
  audio.muted = false;
  audio.loop = true;

  let userPaused = false;
  let unlockAttached = false;

  const setPlayingUI = (playing) => {
    disc.classList.toggle('playing', playing);
    if (status) status.textContent = playing ? 'PLAYING · DITTO' : (userPaused ? 'PAUSED · DITTO' : 'TAP TO PLAY · DITTO');
    if (hint) hint.textContent = playing ? 'Ketuk piringan untuk menjeda musik' : 'Ketuk piringan untuk memutar / menjeda';
  };

  const tryAutoPlay = async () => {
    if (userPaused || !audio.paused) return;
    try {
      if (audio.readyState === 0) audio.load();
      await audio.play();
      setPlayingUI(true);
      detachUnlock();
    } catch (_) {
      // Browser blocked autoplay until first user gesture — attach silent one-time unlock
      if (!unlockAttached) {
        unlockAttached = true;
        document.addEventListener('pointerdown', onFirstGesture, { passive: true });
        document.addEventListener('keydown', onFirstGesture, { passive: true });
      }
      setPlayingUI(false);
    }
  };

  const detachUnlock = () => {
    if (!unlockAttached) return;
    unlockAttached = false;
    document.removeEventListener('pointerdown', onFirstGesture);
    document.removeEventListener('keydown', onFirstGesture);
  };

  const onFirstGesture = (e) => {
    // Don't double-toggle if the user tapped directly on the vinyl disc
    if (e && e.target && disc.contains(e.target)) return;
    detachUnlock();
    if (!userPaused && audio.paused) {
      tryAutoPlay();
    }
  };

  window.KPOPVERSE_LOBBY_AUDIO = {
    pause: () => {
      userPaused = true;
      detachUnlock();
      if (!audio.paused) audio.pause();
      setPlayingUI(false);
    },
    play: () => {
      userPaused = false;
      tryAutoPlay();
    }
  };

  disc.addEventListener('click', async () => {
    detachUnlock();
    if (audio.paused) {
      userPaused = false;
      try {
        if (audio.readyState === 0) audio.load();
        await audio.play();
        setPlayingUI(true);
      } catch (_) {
        audio.controls = true;
        audio.classList.add('audio-fallback-visible');
        window.KPOPVERSE_UI.showToast('Audio belum siap — coba kontrol play di bawah piringan.');
        setPlayingUI(false);
      }
    } else {
      userPaused = true;
      audio.pause();
      setPlayingUI(false);
    }
  });

  audio.addEventListener('play', () => setPlayingUI(true));
  audio.addEventListener('pause', () => setPlayingUI(false));
  audio.addEventListener('ended', () => setPlayingUI(false));
  audio.addEventListener('error', () => {
    if (status) status.textContent = 'AUDIO UNAVAILABLE';
    if (hint) hint.textContent = 'Cek koneksi atau refresh halaman (cache browser)';
  });

  // Attempt autoplay gently right when the lobby opens
  setTimeout(tryAutoPlay, 350);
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
