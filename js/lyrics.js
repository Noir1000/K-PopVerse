/**
 * KPOPVERSE ARCHIVE — Auto Lirik / Teleprompter Overlay
 * Fitur:
 * - Paste link Spotify (oEmbed metadata) atau pilih lagu/album dari 8 grup.
 * - Ambil lirik otomatis dari lrclib.net (tanpa API key).
 * - Baris berbahasa Korea (Hangul) otomatis diromanisasi ke abjad Latin
 *   sebagai teks utama, dengan teks Hangul asli ditampilkan di dalam tanda kurung.
 * - Mini pemutar Spotify terintegrasi di dalam layar lirik.
 */
window.KPOPVERSE_LYRICS = (function () {
  const SPEEDS = [0.75, 1, 1.25, 1.5];
  let speedIdx = 1; // 1x default
  let isPlaying = false;
  let rafId = null;
  let lastTs = 0;
  let elapsedSec = 0;
  let totalDurationSec = 180;
  let lines = []; // [{ time: number|null, text: string }]
  let hasTimestamps = false;
  let activeLineIdx = -1;
  let currentSpotifyUrl = '';

  // Revised Romanization of Korean (Unicode Hangul syllable decomposition)
  const INITIALS = ['g','kk','n','d','tt','r','m','b','pp','s','ss','','j','jj','ch','k','t','p','h'];
  const MEDIALS  = ['a','ae','ya','yae','eo','e','yeo','ye','o','wa','wae','oe','yo','u','wo','we','wi','yu','eu','ui','i'];
  const FINALS   = ['','k','k','k','n','n','n','t','l','k','m','l','l','l','p','l','m','p','p','t','t','ng','t','t','k','t','p','t'];
  const HANGUL_RX = /[\uAC00-\uD7A3]/;

  function romanizeHangul(text) {
    let out = '';
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (code >= 0xAC00 && code <= 0xD7A3) {
        const sIndex = code - 0xAC00;
        const lIndex = Math.floor(sIndex / 588);
        const vIndex = Math.floor((sIndex % 588) / 28);
        const tIndex = sIndex % 28;
        out += INITIALS[lIndex] + MEDIALS[vIndex] + FINALS[tIndex];
      } else {
        out += text[i];
      }
    }
    return out.replace(/\s{2,}/g, ' ').trim();
  }

  function escapeHtml(v) {
    return String(v || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function isSpotifyUrl(str) {
    return /^https?:\/\/(open|play)\.spotify\.com\//i.test(String(str || '').trim());
  }

  function buildSpotifyEmbed(url, autoplay) {
    if (window.KPOPVERSE_SPOTIFY && window.KPOPVERSE_SPOTIFY.parseSpotify) {
      return window.KPOPVERSE_SPOTIFY.parseSpotify(url, autoplay);
    }
    try {
      const u = new URL(String(url || '').trim());
      if (u.hostname !== 'open.spotify.com' && u.hostname !== 'play.spotify.com') return null;
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts[0] === 'intl-id' || parts[0] === 'intl-en') parts.shift();
      const type = parts[0];
      const id = parts[1];
      if (!['track', 'album', 'playlist', 'episode'].includes(type)) return null;
      if (!id || !/^[A-Za-z0-9]+$/.test(id)) return null;
      return `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0${autoplay ? '&autoplay=1' : ''}`;
    } catch (_) {
      return null;
    }
  }

  function setMiniPlayer(spotifyUrl, autoplay) {
    const wrap = document.getElementById('lyricsPlayerWrap');
    const frame = document.getElementById('lyricsSpotifyFrame');
    if (!wrap || !frame) return;
    currentSpotifyUrl = spotifyUrl || '';
    const embed = currentSpotifyUrl ? buildSpotifyEmbed(currentSpotifyUrl, autoplay) : null;
    if (!embed) {
      frame.src = '';
      wrap.hidden = true;
      return;
    }
    frame.src = embed;
    wrap.hidden = false;
  }

  function clearMiniPlayer() {
    const wrap = document.getElementById('lyricsPlayerWrap');
    const frame = document.getElementById('lyricsSpotifyFrame');
    if (frame) frame.src = '';
    if (wrap) wrap.hidden = true;
  }

  function parseLrc(lrcText) {
    const out = [];
    const rx = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\](.*)/;
    String(lrcText || '').split(/\r?\n/).forEach((raw) => {
      const m = raw.match(rx);
      if (!m) return;
      const min = Number(m[1]);
      const sec = Number(m[2]);
      const ms = m[3] ? Number(m[3].padEnd(3, '0')) : 0;
      const text = m[4].trim();
      if (text) {
        out.push({ time: min * 60 + sec + ms / 1000, text });
      }
    });
    return out;
  }

  function parsePlain(plainText) {
    return String(plainText || '')
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0)
      .map((text) => ({ time: null, text }));
  }

  function setStatus(msg) {
    const el = document.getElementById('lyricsStatus');
    if (el) el.textContent = msg;
  }

  function setHeader(title, artist, cover) {
    const t = document.getElementById('lyricsSongTitle');
    const a = document.getElementById('lyricsArtistName');
    const img = document.getElementById('lyricsCoverImg');
    if (t) t.textContent = (title || 'AUTO LIRIK').toUpperCase();
    if (a) a.textContent = (artist || 'TEMPEL LINK SPOTIFY ATAU PILIH GRUP').toUpperCase();
    if (img) {
      img.src = cover || './assets/images/groups/newjeans.jpg';
      img.alt = title || 'Cover album';
    }
  }

  function formatLineHtml(rawText) {
    if (HANGUL_RX.test(rawText)) {
      const rom = romanizeHangul(rawText);
      return `<span class="lyrics-rom">${escapeHtml(rom)}</span><span class="lyrics-ko">(${escapeHtml(rawText)})</span>`;
    }
    return `<span class="lyrics-rom">${escapeHtml(rawText)}</span>`;
  }

  function renderLines() {
    const stage = document.getElementById('lyricsLines');
    if (!stage) return;
    if (!lines.length) {
      stage.innerHTML = '<p class="lyrics-empty">Tempel link lagu Spotify atau pilih dari daftar grup/album di atas untuk menampilkan lirik otomatis (abjad Latin + Korea dalam tanda kurung).</p>';
      return;
    }
    stage.innerHTML = lines.map((line, i) => `
      <p class="lyrics-line ${i === activeLineIdx ? 'active' : ''}" data-idx="${i}">${formatLineHtml(line.text)}</p>
    `).join('');
    stage.querySelectorAll('.lyrics-line').forEach((p) => {
      p.addEventListener('click', () => {
        const idx = Number(p.dataset.idx);
        jumpToLine(idx);
      });
    });
  }

  function updateActiveHighlight(idx, doScroll) {
    if (idx === activeLineIdx) return;
    activeLineIdx = idx;
    const stage = document.getElementById('lyricsLines');
    if (!stage) return;
    stage.querySelectorAll('.lyrics-line').forEach((el, i) => {
      el.classList.toggle('active', i === idx);
    });
    if (doScroll && idx >= 0) {
      const target = stage.querySelector(`.lyrics-line[data-idx="${idx}"]`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }

  function jumpToLine(idx) {
    if (!lines[idx]) return;
    if (hasTimestamps && typeof lines[idx].time === 'number') {
      elapsedSec = lines[idx].time;
    } else if (lines.length > 1) {
      elapsedSec = (idx / (lines.length - 1)) * totalDurationSec;
    }
    updateProgressUI();
    updateActiveHighlight(idx, true);
  }

  function updateProgressUI() {
    const fill = document.getElementById('lyricsProgressFill');
    if (!fill) return;
    const pct = totalDurationSec > 0 ? Math.min(100, (elapsedSec / totalDurationSec) * 100) : 0;
    fill.style.width = `${pct}%`;
  }

  function tick(ts) {
    if (!isPlaying) return;
    if (!lastTs) lastTs = ts;
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;
    const speed = SPEEDS[speedIdx];
    elapsedSec += dt * speed;

    if (elapsedSec >= totalDurationSec) {
      elapsedSec = totalDurationSec;
      stopPlayback();
    }
    updateProgressUI();

    if (lines.length) {
      if (hasTimestamps) {
        let nextIdx = 0;
        for (let i = 0; i < lines.length; i++) {
          if (elapsedSec >= lines[i].time) nextIdx = i;
          else break;
        }
        updateActiveHighlight(nextIdx, true);
      } else {
        const scrollBox = document.getElementById('lyricsScrollArea');
        if (scrollBox) {
          const maxScroll = scrollBox.scrollHeight - scrollBox.clientHeight;
          if (maxScroll > 0) {
            scrollBox.scrollTop = (elapsedSec / totalDurationSec) * maxScroll;
          }
        }
        const approxIdx = Math.min(
          lines.length - 1,
          Math.floor((elapsedSec / Math.max(1, totalDurationSec)) * lines.length)
        );
        updateActiveHighlight(approxIdx, false);
      }
    }

    if (isPlaying) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function startPlayback() {
    if (!lines.length) {
      setStatus('Belum ada lirik yang dimuat.');
      return;
    }
    if (elapsedSec >= totalDurationSec) elapsedSec = 0;
    isPlaying = true;
    lastTs = 0;
    updatePlayBtn();
    // Ensure mini Spotify player loads/re-triggers autoplay when pressing play
    if (currentSpotifyUrl) {
      const frame = document.getElementById('lyricsSpotifyFrame');
      if (frame && !frame.src) {
        setMiniPlayer(currentSpotifyUrl, true);
      }
    }
    rafId = requestAnimationFrame(tick);
  }

  function stopPlayback() {
    isPlaying = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    updatePlayBtn();
  }

  function togglePlayback() {
    if (isPlaying) stopPlayback();
    else startPlayback();
  }

  function cycleSpeed() {
    speedIdx = (speedIdx + 1) % SPEEDS.length;
    const btn = document.getElementById('lyricsSpeedBtn');
    if (btn) btn.textContent = `${SPEEDS[speedIdx]}x`;
  }

  function updatePlayBtn() {
    const btn = document.getElementById('lyricsPlayBtn');
    if (!btn) return;
    btn.textContent = isPlaying ? '❚❚' : '▶';
    btn.setAttribute('aria-label', isPlaying ? 'Jeda auto lirik' : 'Mulai auto lirik');
  }

  async function resolveSpotifyMeta(url) {
    try {
      const resp = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`);
      if (!resp.ok) return null;
      const data = await resp.json();
      const rawTitle = String(data.title || '').replace(/\s*\|\s*Spotify$/i, '').trim();
      let title = rawTitle;
      let artist = '';
      if (rawTitle.includes(' - song and lyrics by ')) {
        const parts = rawTitle.split(' - song and lyrics by ');
        title = parts[0].trim();
        artist = parts[1].trim();
      } else if (rawTitle.includes(' - ')) {
        const parts = rawTitle.split(' - ');
        title = parts[0].trim();
        artist = parts.slice(1).join(' - ').trim();
      }
      return { title, artist, cover: data.thumbnail_url || '' };
    } catch (_) {
      return null;
    }
  }

  function findGroupSpotifyUrl(artist, title) {
    const groups = window.KPOPVERSE_GROUPS || [];
    const aLow = String(artist || '').toLowerCase();
    const tLow = String(title || '').toLowerCase();
    for (const g of groups) {
      if (g.topTrack && g.topTrack.url) {
        if (g.name.toLowerCase() === aLow && g.topTrack.title.toLowerCase() === tLow) {
          return g.topTrack.url;
        }
      }
    }
    return '';
  }

  async function fetchLyrics(query, artistHint, titleHint, coverHint, spotifyUrlHint) {
    stopPlayback();
    elapsedSec = 0;
    activeLineIdx = -1;
    lines = [];
    updateProgressUI();

    let title = titleHint || '';
    let artist = artistHint || '';
    let cover = coverHint || '';
    let spotifyUrl = spotifyUrlHint || '';

    const raw = String(query || '').trim();
    if (!raw && !title) {
      setStatus('Masukkan link lagu Spotify atau ketik judul lagu.');
      return;
    }

    setStatus('Mencari metadata & lirik lagu...');
    const stage = document.getElementById('lyricsLines');
    if (stage) stage.innerHTML = '<p class="lyrics-empty">Memuat lirik otomatis...</p>';

    if (isSpotifyUrl(raw)) {
      spotifyUrl = raw;
      const meta = await resolveSpotifyMeta(raw);
      if (meta && meta.title) {
        title = meta.title;
        if (meta.artist) artist = meta.artist;
        if (meta.cover) cover = meta.cover;
      } else {
        setMiniPlayer(spotifyUrl, true);
        setStatus('Link Spotify tidak bisa dibaca otomatis. Coba ketik "Nama Artis - Judul Lagu".');
        renderLines();
        return;
      }
    } else if (!title) {
      if (raw.includes(' - ')) {
        const parts = raw.split(' - ');
        artist = parts[0].trim();
        title = parts.slice(1).join(' - ').trim();
      } else {
        title = raw;
      }
    }

    if (!spotifyUrl) {
      spotifyUrl = findGroupSpotifyUrl(artist, title);
    }
    setMiniPlayer(spotifyUrl, true);
    setHeader(title, artist || 'KPOPVERSE LYRICS', cover);

    try {
      const q = `${artist} ${title}`.trim();
      const resp = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`);
      if (!resp.ok) throw new Error('API lrclib tidak merespons');
      const results = await resp.json();
      if (!Array.isArray(results) || !results.length) {
        setStatus('Lirik belum ditemukan di lrclib.net. Coba tulis judul singkat (mis. "NewJeans Ditto").');
        renderLines();
        return;
      }

      const best = results.find((r) => r.syncedLyrics) || results.find((r) => r.plainLyrics) || results[0];
      totalDurationSec = Number(best.duration) > 30 ? Number(best.duration) : 180;
      const finalTitle = best.trackName || title;
      const finalArtist = best.artistName || artist;
      setHeader(finalTitle, finalArtist, cover);

      if (best.syncedLyrics) {
        lines = parseLrc(best.syncedLyrics);
        hasTimestamps = lines.length > 0;
      }
      if (!lines.length && best.plainLyrics) {
        lines = parsePlain(best.plainLyrics);
        hasTimestamps = false;
      }

      if (!lines.length) {
        setStatus('Lagu ditemukan, tetapi teks lirik kosong.');
        renderLines();
        return;
      }

      renderLines();
      const scrollBox = document.getElementById('lyricsScrollArea');
      if (scrollBox) scrollBox.scrollTop = 0;
      updateActiveHighlight(0, false);
      setStatus(hasTimestamps ? 'Lirik siap (abjad Latin + Korea dalam kurung).' : 'Lirik otomatis siap (scroll halus).');
      const controls = document.getElementById('lyricsInputPanel');
      if (controls) controls.classList.add('collapsed');
      startPlayback();
    } catch (_) {
      setStatus('Gagal terhubung ke layanan lirik. Pastikan koneksi internet aktif.');
      renderLines();
    }
  }

  function populateQuickPicker() {
    const sel = document.getElementById('lyricsQuickSelect');
    if (!sel) return;
    const opts = ['<option value="">Pilih dari lagu populer / album grup...</option>'];

    (window.KPOPVERSE_GROUPS || []).forEach((g) => {
      if (g.topTrack && g.topTrack.title) {
        const val = JSON.stringify({
          artist: g.name,
          title: g.topTrack.title,
          cover: g.photo,
          url: g.topTrack.url || ''
        });
        opts.push(`<option value='${escapeHtml(val)}'>★ ${escapeHtml(g.name)} — ${escapeHtml(g.topTrack.title)}</option>`);
      }
    });

    const albumsObj = window.KPOPVERSE_ALBUMS || {};
    Object.keys(albumsObj).forEach((gName) => {
      const g = (window.KPOPVERSE_GROUPS || []).find((x) => x.name === gName);
      albumsObj[gName].forEach((a) => {
        const val = JSON.stringify({
          artist: gName,
          title: a.title,
          cover: a.cover || (g ? g.photo : ''),
          url: ''
        });
        opts.push(`<option value='${escapeHtml(val)}'>${escapeHtml(gName)} — ${escapeHtml(a.title)} (${escapeHtml(a.year)})</option>`);
      });
    });

    sel.innerHTML = opts.join('');
  }

  function openLyrics(prefill) {
    const overlay = document.getElementById('lyricsOverlay');
    if (!overlay) return;
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    if (prefill && (prefill.url || prefill.title)) {
      const input = document.getElementById('lyricsQueryInput');
      if (input) input.value = prefill.url || `${prefill.artist || ''} - ${prefill.title || ''}`.trim();
      fetchLyrics(prefill.url || '', prefill.artist || '', prefill.title || '', prefill.cover || '', prefill.url || '');
    } else if (!lines.length) {
      const panel = document.getElementById('lyricsInputPanel');
      if (panel) panel.classList.remove('collapsed');
      setHeader('AUTO LIRIK', 'TEMPEL LINK SPOTIFY ATAU PILIH GRUP', './assets/images/groups/newjeans.jpg');
      clearMiniPlayer();
      renderLines();
    }
  }

  function closeLyrics() {
    stopPlayback();
    clearMiniPlayer();
    const overlay = document.getElementById('lyricsOverlay');
    if (!overlay) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function openCurrentGroupLyrics() {
    const gid = window.KPOPVERSE_NAV ? window.KPOPVERSE_NAV.getCurrentGroupId() : 'lesserafim';
    const g = (window.KPOPVERSE_GROUPS || []).find((x) => x.id === gid);
    if (g && g.topTrack) {
      openLyrics({ artist: g.name, title: g.topTrack.title, cover: g.photo, url: g.topTrack.url || '' });
    } else {
      openLyrics();
    }
  }

  function init() {
    populateQuickPicker();
    document.getElementById('lyricsOpenBtn')?.addEventListener('click', () => openLyrics());
    document.getElementById('lyricsCloseBtn')?.addEventListener('click', closeLyrics);
    document.getElementById('lyricsPlayBtn')?.addEventListener('click', togglePlayback);
    document.getElementById('lyricsSpeedBtn')?.addEventListener('click', cycleSpeed);
    document.getElementById('lyricsToggleSearchBtn')?.addEventListener('click', () => {
      document.getElementById('lyricsInputPanel')?.classList.toggle('collapsed');
    });

    document.getElementById('lyricsSearchForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('lyricsQueryInput');
      if (input) fetchLyrics(input.value, '', '', '', '');
    });

    document.getElementById('lyricsQuickSelect')?.addEventListener('change', (e) => {
      const val = e.target.value;
      if (!val) return;
      try {
        const parsed = JSON.parse(val);
        const input = document.getElementById('lyricsQueryInput');
        if (input) input.value = parsed.url || `${parsed.artist} - ${parsed.title}`;
        fetchLyrics(parsed.url || '', parsed.artist, parsed.title, parsed.cover || '', parsed.url || '');
      } catch (_) {}
    });

    document.getElementById('groupTrackLyricsBtn')?.addEventListener('click', openCurrentGroupLyrics);
  }

  return { init, openLyrics, closeLyrics, openCurrentGroupLyrics, fetchLyrics, romanizeHangul };
})();
