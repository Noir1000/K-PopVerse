/**
 * KPOPVERSE ARCHIVE — Auto Lirik / Teleprompter Overlay (Multi-Source)
 * Urutan pencarian lirik akurat (tanpa API key):
 * 1. lrclib.net/api/get (exact artist_name + track_name match)
 * 2. lrclib.net/api/search (strict artist/title scoring, filter remix/live/instrumental)
 * 3. api.lyrics.ovh/v1/<artist>/<title> (database independen cadangan)
 * 4. Tempel Lirik Manual (langsung diromanisasi ke abjad Latin + Hangul dalam kurung)
 */
window.KPOPVERSE_LYRICS = (function () {
  const SPEEDS = [0.75, 1, 1.25, 1.5];
  let speedIdx = 1; // 1x default
  let isPlaying = false;
  let rafId = null;
  let lastTs = 0;
  let elapsedSec = 0;
  let totalDurationSec = 180;
  let previewStartSec = 0;
  let previewMode = false; // default: lirik asli lengkap dari 00:00
  let lines = []; // [{ time: number|null, text: string }]
  let hasTimestamps = false;
  let activeLineIdx = -1;
  let currentSpotifyUrl = '';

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
      if (parts[0] && /^intl-[a-z]{2}(?:-[a-z]{2})?$/i.test(parts[0])) parts.shift();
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
      if (text) out.push({ time: min * 60 + sec + ms / 1000, text });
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

  function pickBestResult(results, artist, title) {
    const aLow = String(artist || '').toLowerCase().trim();
    const tLow = String(title || '').toLowerCase().trim();
    const wantRemix = /remix|live|acoustic|sped up|slowed|instrumental|japanese|english ver/i.test(tLow);

    let best = null;
    let bestScore = -9999;

    results.forEach((r) => {
      if (r.instrumental) return;
      const rTrack = String(r.trackName || '').toLowerCase().trim();
      const rArtist = String(r.artistName || '').toLowerCase().trim();
      let score = 0;

      if (r.syncedLyrics) score += 100;
      else if (r.plainLyrics) score += 25;
      else score -= 500;

      if (tLow && rTrack === tLow) score += 90;
      else if (tLow && rTrack.includes(tLow)) score += 35;

      if (aLow && rArtist === aLow) score += 80;
      else if (aLow && (rArtist.includes(aLow) || aLow.includes(rArtist))) score += 30;

      if (!wantRemix && /\b(remix|live|acoustic|sped up|slowed|instrumental|karaoke|cover|japanese ver|jp ver)\b/i.test(rTrack)) {
        score -= 140;
      }

      if (score > bestScore) {
        bestScore = score;
        best = r;
      }
    });

    return best || results.find((r) => r.syncedLyrics) || results.find((r) => r.plainLyrics) || results[0];
  }

  // Estimasi titik masuk chorus/preview untuk lagu unggulan (bisa disempurnakan dari Supabase nanti)
  const PREVIEW_START_MAP = {
    'le sserafim|antifragile': 48,
    'illit|magnetic': 32,
    'newjeans|omg': 42,
    'newjeans|ditto': 26,
    'babymonster|sheesh': 54,
    'aespa|drama': 45,
    'twice|what is love?': 42,
    'ive|love dive': 40,
    'itzy|wannabe': 46
  };

  const OFFSET_STORAGE_KEY = 'kpopverse_preview_offsets_v1';
  let currentTrackKey = '';

  function readSavedOffsets() {
    try {
      const raw = localStorage.getItem(OFFSET_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function makeTrackKey(artistName, trackTitle) {
    return `${String(artistName || '').trim().toLowerCase()}|${String(trackTitle || '').trim().toLowerCase()}`;
  }

  function saveCurrentPreviewOffset() {
    if (!currentTrackKey) {
      window.KPOPVERSE_UI && window.KPOPVERSE_UI.showToast('Pilih lagu terlebih dahulu.');
      return;
    }
    const sec = Math.max(0, Math.round(elapsedSec));
    const saved = readSavedOffsets();
    saved[currentTrackKey] = sec;
    try {
      localStorage.setItem(OFFSET_STORAGE_KEY, JSON.stringify(saved));
    } catch (_) {}
    previewStartSec = sec;
    window.KPOPVERSE_UI && window.KPOPVERSE_UI.showToast(`Detik preview disimpan: ${sec}s`);
    setStatus(`Detik preview tersimpan (${sec}s) untuk lagu ini.`);
  }

  function lookupPreviewOffset(artistName, trackTitle, parsedLines, durSec) {
    const key = makeTrackKey(artistName, trackTitle);
    currentTrackKey = key;
    const saved = readSavedOffsets();
    if (Object.prototype.hasOwnProperty.call(saved, key) && Number.isFinite(Number(saved[key]))) {
      return Math.max(0, Number(saved[key]));
    }
    if (Object.prototype.hasOwnProperty.call(PREVIEW_START_MAP, key)) {
      return PREVIEW_START_MAP[key];
    }
    return hasTimestamps ? detectPreviewStart(parsedLines, durSec) : Math.floor(durSec * 0.30);
  }

  function detectPreviewStart(lrcLines, duration) {
    if (!lrcLines.length) return 0;
    const minT = Math.max(20, duration * 0.18);
    const maxT = Math.min(duration - 30, duration * 0.58);
    const freq = {};
    lrcLines.forEach((l) => {
      const key = l.text.toLowerCase().replace(/[^a-z0-9\uac00-\ud7a3]+/g, '');
      if (key.length >= 6) freq[key] = (freq[key] || 0) + 1;
    });
    for (let i = 0; i < lrcLines.length; i++) {
      const l = lrcLines[i];
      if (l.time === null || l.time < minT || l.time > maxT) continue;
      const key = l.text.toLowerCase().replace(/[^a-z0-9\uac00-\ud7a3]+/g, '');
      if (key.length >= 6 && freq[key] >= 2) return Math.max(0, Math.floor(l.time));
    }
    return Math.max(0, Math.floor(duration * 0.35));
  }

  function formatSec(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function updateModeButtons() {
    const pBtn = document.getElementById('lyricsModePreviewBtn');
    const fBtn = document.getElementById('lyricsModeFullBtn');
    if (pBtn) pBtn.classList.toggle('active', previewMode);
    if (fBtn) fBtn.classList.toggle('active', !previewMode);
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
      img.src = cover || '/assets/images/groups/newjeans.jpg';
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
      stage.innerHTML = '<p class="lyrics-empty">Tempel link lagu Spotify, pilih dari daftar grup/album, atau gunakan "Tempel Lirik Manual" di atas.</p>';
      return;
    }
    stage.innerHTML = lines.map((line, i) => `
      <p class="lyrics-line ${i === activeLineIdx ? 'active' : ''}" data-idx="${i}">${formatLineHtml(line.text)}</p>
    `).join('');
    stage.querySelectorAll('.lyrics-line').forEach((p) => {
      p.addEventListener('click', () => jumpToLine(Number(p.dataset.idx)));
    });
  }

  function findLineIdxAtTime(sec) {
    if (!lines.length) return -1;
    if (!hasTimestamps) {
      return Math.min(lines.length - 1, Math.floor((sec / Math.max(1, totalDurationSec)) * lines.length));
    }
    let idx = 0;
    for (let i = 0; i < lines.length; i++) {
      if (sec >= lines[i].time) idx = i;
      else break;
    }
    return idx;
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
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function jumpToLine(idx) {
    if (!lines[idx]) return;
    if (hasTimestamps && typeof lines[idx].time === 'number') elapsedSec = lines[idx].time;
    else if (lines.length > 1) elapsedSec = (idx / (lines.length - 1)) * totalDurationSec;
    updateProgressUI();
    updateActiveHighlight(idx, true);
  }

  function nudgeTime(deltaSec) {
    if (!lines.length) return;
    elapsedSec = Math.max(0, Math.min(totalDurationSec, elapsedSec + deltaSec));
    updateProgressUI();
    updateActiveHighlight(findLineIdxAtTime(elapsedSec), true);
  }

  function setMode(isPreview) {
    previewMode = !!isPreview;
    updateModeButtons();
    if (!lines.length) return;
    elapsedSec = previewMode ? previewStartSec : 0;
    updateProgressUI();
    updateActiveHighlight(findLineIdxAtTime(elapsedSec), true);
  }

  function updateProgressUI() {
    const fill = document.getElementById('lyricsProgressFill');
    const timeLabel = document.getElementById('lyricsTimeLabel');
    if (fill) {
      const pct = totalDurationSec > 0 ? Math.min(100, (elapsedSec / totalDurationSec) * 100) : 0;
      fill.style.width = `${pct}%`;
    }
    if (timeLabel) timeLabel.textContent = `${formatSec(elapsedSec)} / ${formatSec(totalDurationSec)}`;
  }

  function tick(ts) {
    if (!isPlaying) return;
    if (!lastTs) lastTs = ts;
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;
    elapsedSec += dt * SPEEDS[speedIdx];
    if (elapsedSec >= totalDurationSec) {
      elapsedSec = totalDurationSec;
      stopPlayback();
    }
    updateProgressUI();
    if (lines.length) {
      const nextIdx = findLineIdxAtTime(elapsedSec);
      if (hasTimestamps) updateActiveHighlight(nextIdx, true);
      else {
        const scrollBox = document.getElementById('lyricsScrollArea');
        if (scrollBox) {
          const maxScroll = scrollBox.scrollHeight - scrollBox.clientHeight;
          if (maxScroll > 0) scrollBox.scrollTop = (elapsedSec / totalDurationSec) * maxScroll;
        }
        updateActiveHighlight(nextIdx, false);
      }
    }
    if (isPlaying) rafId = requestAnimationFrame(tick);
  }

  function startPlayback() {
    if (!lines.length) {
      setStatus('Belum ada lirik yang dimuat.');
      return;
    }
    if (elapsedSec >= totalDurationSec) elapsedSec = previewMode ? previewStartSec : 0;
    isPlaying = true;
    lastTs = 0;
    updatePlayBtn();
    if (currentSpotifyUrl) {
      const frame = document.getElementById('lyricsSpotifyFrame');
      if (frame && !frame.src) setMiniPlayer(currentSpotifyUrl, true);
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

  const KNOWN_SPOTIFY_TRACKS = {
    'newjeans|ditto': 'https://open.spotify.com/track/3r8RuvgbX9s7ammBn07D3W',
    'newjeans|omg': 'https://open.spotify.com/track/65FftemJ1DbbZ45DUfHJXE',
    'le sserafim|antifragile': 'https://open.spotify.com/track/0bMoNdAnxNR0OuQbGDovrr',
    'illit|magnetic': 'https://open.spotify.com/track/1aKvZDoLGkNMxoRYgkckZG',
    'babymonster|sheesh': 'https://open.spotify.com/track/1njlnn8ZKHI77Pe9szIONR',
    'aespa|drama': 'https://open.spotify.com/track/5XWlyfo0kZ8LF7VSyfS4Ew',
    'twice|what is love?': 'https://open.spotify.com/track/3zhbXKFjUDw40pTYyCgt1Y',
    'ive|love dive': 'https://open.spotify.com/track/0Q5VnK2DYzRyfqQRJuUtvi',
    'itzy|wannabe': 'https://open.spotify.com/track/4pspYVQGFHLPEFgQPD1J7e'
  };

  function findGroupSpotifyUrl(artist, title) {
    const aLow = String(artist || '').trim().toLowerCase();
    const tLow = String(title || '').trim().toLowerCase();
    const key = `${aLow}|${tLow}`;
    if (KNOWN_SPOTIFY_TRACKS[key]) return KNOWN_SPOTIFY_TRACKS[key];
    const groups = window.KPOPVERSE_GROUPS || [];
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
    previewStartSec = 0;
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

    setStatus('Mencari lirik asli dari lrclib.net & lyrics.ovh...');
    const stage = document.getElementById('lyricsLines');
    if (stage) stage.innerHTML = '<p class="lyrics-empty">Memuat lirik asli...</p>';

    if (isSpotifyUrl(raw)) {
      spotifyUrl = raw;
      const meta = await resolveSpotifyMeta(raw);
      if (meta && meta.title) {
        title = meta.title;
        if (meta.artist) artist = meta.artist;
        if (meta.cover) cover = meta.cover;
      } else {
        setMiniPlayer(spotifyUrl, true);
        setStatus('Link Spotify tidak bisa dibaca otomatis. Ketik "Nama Artis - Judul Lagu" atau tempel lirik manual.');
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

    if (!spotifyUrl) spotifyUrl = findGroupSpotifyUrl(artist, title);
    setMiniPlayer(spotifyUrl, true);
    setHeader(title, artist || 'KPOPVERSE LYRICS', cover);

    try {
      let sourceLabel = '';
      let chosen = null;

      // 1) Exact match via lrclib.net/api/get
      if (artist && title) {
        try {
          const exactResp = await fetch(
            `https://lrclib.net/api/get?artist_name=${encodeURIComponent(artist)}&track_name=${encodeURIComponent(title)}`
          );
          if (exactResp.ok) {
            const exactData = await exactResp.json();
            if (exactData && (exactData.syncedLyrics || exactData.plainLyrics)) {
              chosen = exactData;
              sourceLabel = 'lrclib.net (exact match)';
            }
          }
        } catch (_) {}
      }

      // 2) Fallback strict search via lrclib.net/api/search
      if (!chosen) {
        try {
          const q = `${artist} ${title}`.trim();
          const resp = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`);
          if (resp.ok) {
            const results = await resp.json();
            if (Array.isArray(results) && results.length) {
              const best = pickBestResult(results, artist, title);
              if (best && (best.syncedLyrics || best.plainLyrics)) {
                chosen = best;
                sourceLabel = 'lrclib.net';
              }
            }
          }
        } catch (_) {}
      }

      // 3) Independent fallback database: lyrics.ovh
      if (!chosen && artist && title) {
        try {
          const ovhResp = await fetch(
            `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`
          );
          if (ovhResp.ok) {
            const ovhData = await ovhResp.json();
            if (ovhData && ovhData.lyrics && ovhData.lyrics.trim()) {
              chosen = { trackName: title, artistName: artist, plainLyrics: ovhData.lyrics, duration: 180 };
              sourceLabel = 'lyrics.ovh';
            }
          }
        } catch (_) {}
      }

      if (!chosen) {
        setStatus('Lirik belum ditemukan di lrclib.net maupun lyrics.ovh. Tekan "Tempel Lirik Manual" untuk menempel lirik langsung.');
        renderLines();
        return;
      }

      totalDurationSec = Number(chosen.duration) > 30 ? Number(chosen.duration) : 180;
      setHeader(chosen.trackName || title, chosen.artistName || artist, cover);

      if (chosen.syncedLyrics) {
        lines = parseLrc(chosen.syncedLyrics);
        hasTimestamps = lines.length > 0;
      }
      if (!lines.length && chosen.plainLyrics) {
        lines = parsePlain(chosen.plainLyrics);
        hasTimestamps = false;
      }

      if (!lines.length) {
        setStatus('Lagu ditemukan, tetapi teks lirik kosong.');
        renderLines();
        return;
      }

      previewStartSec = lookupPreviewOffset(chosen.artistName || artist, chosen.trackName || title, lines, totalDurationSec);
      elapsedSec = previewMode ? previewStartSec : 0;

      renderLines();
      const startIdx = findLineIdxAtTime(elapsedSec);
      updateProgressUI();
      updateActiveHighlight(startIdx, true);
      setStatus(`Sumber: ${sourceLabel} · Tekan ▶ untuk mulai lirik real-time (mode ${previewMode ? 'PREVIEW' : 'FULL'}).`);
      const controls = document.getElementById('lyricsInputPanel');
      if (controls) controls.classList.add('collapsed');
    } catch (_) {
      setStatus('Gagal terhubung ke layanan lirik. Pastikan koneksi internet aktif atau gunakan Tempel Lirik Manual.');
      renderLines();
    }
  }

  function populateQuickPicker() {
    const sel = document.getElementById('lyricsQuickSelect');
    if (!sel) return;
    const opts = ['<option value="">Pilih dari lagu populer / album grup...</option>'];

    (window.KPOPVERSE_GROUPS || []).forEach((g) => {
      if (g.topTrack && g.topTrack.title) {
        const val = JSON.stringify({ artist: g.name, title: g.topTrack.title, cover: g.photo, url: g.topTrack.url || '' });
        opts.push(`<option value='${escapeHtml(val)}'>★ ${escapeHtml(g.name)} — ${escapeHtml(g.topTrack.title)}</option>`);
      }
    });

    const albumsObj = window.KPOPVERSE_ALBUMS || {};
    Object.keys(albumsObj).forEach((gName) => {
      const g = (window.KPOPVERSE_GROUPS || []).find((x) => x.name === gName);
      albumsObj[gName].forEach((a) => {
        const val = JSON.stringify({ artist: gName, title: a.title, cover: a.cover || (g ? g.photo : ''), url: '' });
        opts.push(`<option value='${escapeHtml(val)}'>${escapeHtml(gName)} — ${escapeHtml(a.title)} (${escapeHtml(a.year)})</option>`);
      });
    });

    sel.innerHTML = opts.join('');
  }

  function openLyrics(prefill) {
    window.KPOPVERSE_NAV && window.KPOPVERSE_NAV.closeAllOverlays && window.KPOPVERSE_NAV.closeAllOverlays('lyricsOverlay');
    window.KPOPVERSE_NAV && window.KPOPVERSE_NAV.setBottomNavActive && window.KPOPVERSE_NAV.setBottomNavActive('lyrics');
    const overlay = document.getElementById('lyricsOverlay');
    if (!overlay) return;
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    updateModeButtons();

    if (prefill && (prefill.url || prefill.title)) {
      const input = document.getElementById('lyricsQueryInput');
      if (input) input.value = prefill.url || `${prefill.artist || ''} - ${prefill.title || ''}`.trim();
      fetchLyrics(prefill.url || '', prefill.artist || '', prefill.title || '', prefill.cover || '', prefill.url || '');
    } else if (!lines.length) {
      const panel = document.getElementById('lyricsInputPanel');
      if (panel) panel.classList.remove('collapsed');
      setHeader('AUTO LIRIK', 'TEMPEL LINK SPOTIFY ATAU PILIH GRUP', '/assets/images/groups/newjeans.jpg');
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
    updateModeButtons();
    document.getElementById('lyricsOpenBtn')?.addEventListener('click', () => openLyrics());
    document.getElementById('lyricsCloseBtn')?.addEventListener('click', closeLyrics);
    document.getElementById('lyricsPlayBtn')?.addEventListener('click', togglePlayback);
    document.getElementById('lyricsSpeedBtn')?.addEventListener('click', cycleSpeed);
    document.getElementById('lyricsModePreviewBtn')?.addEventListener('click', () => setMode(true));
    document.getElementById('lyricsModeFullBtn')?.addEventListener('click', () => setMode(false));
    document.getElementById('lyricsBack5Btn')?.addEventListener('click', () => nudgeTime(-5));
    document.getElementById('lyricsFwd5Btn')?.addEventListener('click', () => nudgeTime(5));
    document.getElementById('lyricsToggleSearchBtn')?.addEventListener('click', () => {
      document.getElementById('lyricsInputPanel')?.classList.toggle('collapsed');
    });
    document.getElementById('lyricsPasteToggleBtn')?.addEventListener('click', () => {
      const box = document.getElementById('lyricsPasteBox');
      if (box) box.hidden = !box.hidden;
    });
    document.getElementById('lyricsPasteApplyBtn')?.addEventListener('click', () => {
      const ta = document.getElementById('lyricsPasteInput');
      const txt = ta ? ta.value.trim() : '';
      if (!txt) {
        setStatus('Tempel teks lirik dulu sebelum menekan TAMPILKAN LIRIK.');
        return;
      }
      stopPlayback();
      lines = parsePlain(txt);
      hasTimestamps = false;
      totalDurationSec = Math.max(90, lines.length * 4);
      elapsedSec = 0;
      activeLineIdx = -1;
      renderLines();
      updateProgressUI();
      updateActiveHighlight(0, false);
      setStatus('Lirik manual dimuat (Korea otomatis jadi abjad Latin + tanda kurung).');
      const box = document.getElementById('lyricsPasteBox');
      if (box) box.hidden = true;
      document.getElementById('lyricsInputPanel')?.classList.add('collapsed');
      startPlayback();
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
    document.getElementById('lyricsSaveOffsetBtn')?.addEventListener('click', saveCurrentPreviewOffset);
    document.getElementById('groupTrackLyricsBtn')?.addEventListener('click', openCurrentGroupLyrics);
  }

  return { init, openLyrics, closeLyrics, openCurrentGroupLyrics, fetchLyrics, romanizeHangul, detectPreviewStart };
})();
