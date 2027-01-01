/**
 * KPOPVERSE ARCHIVE — Swipeable 3x3 Photocard Binder & Collection Engine
 * Menggunakan IndexedDB (kapasitas besar, bebas error kuota 5MB localStorage di Android)
 * + kompresi gambar otomatis + upload ke Supabase Storage bila bucket tersedia.
 *
 * Revisi Total:
 * - Photocard tampil sebagai BINDER 9-slot (3x3) yang bisa DI-SWIPE kiri/kanan.
 * - Pemilik cukup ketuk slot kosong (+) → pilih foto → langsung masuk ke slot tersebut.
 * - Ketuk slot terisi → tampil detail photocard + ganti foto / edit / hapus (khusus Owner).
 */
window.KPOPVERSE_COLLECTION = (function () {
  const DB_NAME = 'kpopverse_archive_db';
  const DB_VER = 1;
  const STORE_ITEMS = 'items';
  const STORE_META = 'meta';
  const STORE_PRIVATE = 'private_tx';
  const SLOTS_PER_PAGE = 9;
  const DEFAULT_PAGES = 2;

  let dbPromise = null;
  let itemsCache = [];
  let privateCache = [];
  let binderPages = DEFAULT_PAGES;
  let currentPage = 0;
  let mode = 'photocard';
  let statusFilter = 'All';
  let selectedGroupFilter = 'all';
  let activeSlotContext = null; // { group, page, slot, existingId }
  let pendingSlotFile = null;
  let pendingSlotDataUrl = '';
  let pendingSlotBlob = null;
  let pendingSlotPromise = null;
  let activeTouchStartX = 0;
  let activeTouchDeltaX = 0;

  function escapeHtml(v) {
    return String(v || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  /* ---------------- IndexedDB Persistence ---------------- */
  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB tidak didukung browser ini.'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_ITEMS)) {
          db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_PRIVATE)) {
          db.createObjectStore(STORE_PRIVATE, { keyPath: 'itemId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function idbGetAll(storeName) {
    try {
      const db = await openDB();
      return await new Promise((resolve) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });
    } catch (_) {
      return [];
    }
  }

  async function idbPut(storeName, value) {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).put(value);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbDelete(storeName, key) {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).delete(key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }

  async function hydrateFromStorage() {
    itemsCache = await idbGetAll(STORE_ITEMS);
    itemsCache.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    privateCache = await idbGetAll(STORE_PRIVATE);
    const metaRows = await idbGetAll(STORE_META);
    const pageRow = metaRows.find((r) => r.key === 'binder_pages');
    if (pageRow && Number(pageRow.value) >= 1) {
      binderPages = Number(pageRow.value);
    }
    // Migrasi otomatis bila sebelumnya ada item lama di localStorage
    try {
      const old = JSON.parse(localStorage.getItem('kpopverse_collection_v2') || '[]');
      if (Array.isArray(old) && old.length > 0) {
        for (const it of old) {
          if (!itemsCache.some((x) => x.id === it.id)) {
            await idbPut(STORE_ITEMS, it);
            itemsCache.push(it);
          }
        }
        localStorage.removeItem('kpopverse_collection_v2');
      }
    } catch (_) {}
  }

  function loadPublicItems() {
    return itemsCache.slice();
  }

  function loadPrivateTx() {
    if (!window.KPOPVERSE_SB || !window.KPOPVERSE_SB.isOwner()) return [];
    return privateCache.slice();
  }

  function getStats() {
    const items = itemsCache;
    return {
      totalGroups: window.KPOPVERSE_GROUPS.length,
      totalAlbums: items.filter((i) => i.category === 'Album').length,
      totalPhotocards: items.filter((i) => i.category === 'Photocard').length,
      totalItems: items.length,
      totalWishlist: items.filter((i) => i.status === 'Wishlist').length,
      recent: items.slice(0, 6)
    };
  }

  /* ---------------- Albums Overlay ---------------- */
  function openAlbums(groupId) {
    const gid = groupId || (window.KPOPVERSE_NAV && window.KPOPVERSE_NAV.getCurrentGroupId()) || 'lesserafim';
    const g = window.KPOPVERSE_GROUPS.find((x) => x.id === gid) || window.KPOPVERSE_GROUPS[0];
    const overlay = document.getElementById('albumOverlay');
    const titleEl = document.getElementById('albumGroupTitle');
    const listEl = document.getElementById('albumList');
    if (!overlay || !titleEl || !listEl) return;

    titleEl.textContent = `${g.name} — Releases`;
    const official = window.KPOPVERSE_ALBUMS[g.name] || [];
    const customAlbums = itemsCache.filter(
      (i) => i.category === 'Album' && i.group === g.name && i.isPublic !== false
    );

    const officialHtml = official.map((a) => `
      <article class="album-row">
        <div class="album-row-main">
          ${a.cover ? `<img class="album-cover-thumb" src="${escapeHtml(a.cover)}" alt="${escapeHtml(a.title)}" loading="lazy" />` : ''}
          <div>
            <b>${escapeHtml(a.title)}</b>
            <small>${escapeHtml(a.type)} · ${escapeHtml(a.year)}</small>
          </div>
        </div>
        <a href="${escapeHtml(a.spotify)}" target="_blank" rel="noopener noreferrer">LISTEN ↗</a>
      </article>
    `).join('');

    const customHtml = customAlbums.map((a) => `
      <article class="album-row">
        <div>
          <b>${escapeHtml(a.name)}</b>
          <small>${escapeHtml(a.era || a.category)} · ${escapeHtml(a.status)}</small>
        </div>
        <span class="status-badge ${a.status.toLowerCase()}">${escapeHtml(a.status.toUpperCase())}</span>
      </article>
    `).join('');

    listEl.innerHTML = officialHtml + customHtml || '<div class="empty-state">Belum ada rilisan terdaftar.</div>';
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeAlbums() {
    const overlay = document.getElementById('albumOverlay');
    if (!overlay) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  /* ---------------- Binder & Collection Overlay ---------------- */
  function fillGroupSelects() {
    const gOpts = '<option value="all">Semua Grup</option>' +
      window.KPOPVERSE_GROUPS.map((g) => `<option value="${escapeHtml(g.name)}">${escapeHtml(g.name)}</option>`).join('');
    const gf = document.getElementById('collectionGroupFilter');
    if (gf) {
      gf.innerHTML = gOpts;
      gf.value = selectedGroupFilter;
    }

    const slotGroup = document.getElementById('slotGroup');
    if (slotGroup) {
      slotGroup.innerHTML = window.KPOPVERSE_GROUPS
        .map((g) => `<option value="${escapeHtml(g.name)}">${escapeHtml(g.name)}</option>`)
        .join('');
    }
    const itemGroup = document.getElementById('itemGroup');
    if (itemGroup) {
      itemGroup.innerHTML = window.KPOPVERSE_GROUPS
        .map((g) => `<option value="${escapeHtml(g.name)}">${escapeHtml(g.name)}</option>`)
        .join('');
    }
  }

  function getBinderPhotocards() {
    const isOwner = window.KPOPVERSE_SB && window.KPOPVERSE_SB.isOwner();
    return itemsCache.filter((x) => {
      if (mode === 'photocard' ? x.category !== 'Photocard' : x.category === 'Photocard') return false;
      if (!isOwner && x.isPublic === false) return false;
      if (selectedGroupFilter !== 'all' && x.group !== selectedGroupFilter) return false;
      if (statusFilter !== 'All' && x.status !== statusFilter) return false;
      return true;
    });
  }

  function ensureEnoughPages(cards) {
    let maxPage = binderPages - 1;
    cards.forEach((c) => {
      if (typeof c.binderPage === 'number' && c.binderPage > maxPage) {
        maxPage = c.binderPage;
      }
    });
    if (maxPage + 1 > binderPages) {
      binderPages = maxPage + 1;
    }
  }

  const TIER_MAP = {
    standard: 'S', S: 'S',
    holo: 'SS', SS: 'SS',
    gold: 'SSS', SSS: 'SSS',
    prism: 'SSS+', 'SSS+': 'SSS+'
  };
  function normTier(val) {
    return TIER_MAP[val] || 'SS';
  }
  function tierSlug(val) {
    const t = normTier(val);
    return t === 'SSS+' ? 'sssp' : t.toLowerCase();
  }
  function groupIdByName(name) {
    const g = (window.KPOPVERSE_GROUPS || []).find((x) => x.name.toLowerCase() === String(name || '').toLowerCase());
    return g ? g.id : 'lesserafim';
  }

  function tierScore(style) {
    const t = normTier(style);
    if (t === 'SSS+') return '120';
    if (t === 'SSS') return '100';
    if (t === 'SS') return '90';
    return '80';
  }

  function buildMechaFrameSvg(tierLabel, scoreText, slug) {
    const uid = `mf_${slug}_${Math.random().toString(36).slice(2, 7)}`;
    return `
      <svg class="tcg-mecha-svg" viewBox="0 0 200 280" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}_metal" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>
            <stop offset="28%" stop-color="var(--grp-accent, #cbd5e1)"/>
            <stop offset="55%" stop-color="#1e222b"/>
            <stop offset="78%" stop-color="var(--grp-accent-2, #94a3b8)"/>
            <stop offset="100%" stop-color="#f8fafc" stop-opacity="0.95"/>
          </linearGradient>
        </defs>
        <!-- Outer chamfered metallic rail -->
        <polygon points="14,3 186,3 197,14 197,266 186,277 14,277 3,266 3,14"
          fill="none" stroke="url(#${uid}_metal)" stroke-width="5.5"/>
        <!-- Inner obsidian rail -->
        <polygon points="19,10 181,10 190,19 190,261 181,270 19,270 10,261 10,19"
          fill="none" stroke="#090a0f" stroke-width="4.5"/>
        <!-- Crisp inner hairline accent -->
        <polygon points="22,14 178,14 186,22 186,258 178,266 22,266 14,258 14,22"
          fill="none" stroke="var(--grp-accent, #e2e8f0)" stroke-opacity="0.65" stroke-width="1.2"/>
        <!-- Top-left angular rank shield -->
        <polygon points="4,4 86,4 68,36 4,36" fill="#090a0f" stroke="url(#${uid}_metal)" stroke-width="2.2"/>
        <!-- Top-right angular power badge -->
        <polygon points="134,4 196,4 196,29 144,29" fill="#090a0f" stroke="url(#${uid}_metal)" stroke-width="2.2"/>
        <!-- Bottom angular corner armor plates -->
        <polygon points="4,244 26,276 4,276" fill="#090a0f" stroke="url(#${uid}_metal)" stroke-width="2"/>
        <polygon points="196,244 174,276 196,276" fill="#090a0f" stroke="url(#${uid}_metal)" stroke-width="2"/>
        <!-- Side 4-point diamond stars -->
        <path d="M10 112 L13.5 122 L17 112 L13.5 102 Z" fill="#0b0c12" stroke="#f8fafc" stroke-width="1.2"/>
        <path d="M183 112 L186.5 122 L190 112 L186.5 102 Z" fill="#0b0c12" stroke="#f8fafc" stroke-width="1.2"/>
      </svg>
      <div class="tcg-rank-shield">
        <span class="tcg-tier-kicker">TIER</span>
        <strong class="tcg-tier-val">${escapeHtml(tierLabel)} <i>✦</i></strong>
      </div>
      <div class="tcg-score-badge">✦ ${escapeHtml(scoreText)}</div>
    `;
  }

  function openCollection(newMode) {
    mode = newMode || 'photocard';
    statusFilter = 'All';
    currentPage = 0;

    const gid = (window.KPOPVERSE_NAV && window.KPOPVERSE_NAV.getCurrentGroupId()) || 'lesserafim';
    const group = window.KPOPVERSE_GROUPS.find((g) => g.id === gid) || window.KPOPVERSE_GROUPS[0];
    selectedGroupFilter = group ? group.name : 'all';

    fillGroupSelects();
    const isOwner = window.KPOPVERSE_SB && window.KPOPVERSE_SB.isOwner();

    const overlayEl = document.getElementById('collectionOverlay');
    if (overlayEl) overlayEl.dataset.groupTheme = group.id;
    document.body.classList.add('hide-bnav');
    document.getElementById('collectionEyebrow').textContent = `${group.name} / BINDER EKSKLUSIF`;
    document.getElementById('collectionTitle').textContent =
      mode === 'photocard' ? `${group.name} Binder` : `${group.name} Merch & Album`;
    document.getElementById('collectionSubtitle').textContent =
      mode === 'photocard'
        ? 'Geser kiri/kanan untuk membalik halaman binder 9-slot.'
        : 'Koleksi album fisik, merchandise resmi, dan wishlist.';

    const binderSection = document.getElementById('binderView');
    const listSection = document.getElementById('merchListView');
    const merchForm = document.getElementById('collectionForm');
    const addPageBtn = document.getElementById('binderAddPageBtn');
    const hint = document.getElementById('collectionPrivacyHint');

    if (binderSection) binderSection.hidden = false;
    if (listSection) listSection.hidden = true;
    if (addPageBtn) addPageBtn.hidden = !isOwner;
    if (hint) {
      hint.textContent = isOwner
        ? (mode === 'photocard'
            ? 'Mode Pemilik aktif: Ketuk slot kosong (+) untuk mengunggah foto photocard. Geser kiri/kanan untuk pindah halaman binder.'
            : 'Mode Pemilik aktif: Ketuk slot kosong (+) untuk mengunggah foto Album, Merch, atau Wishlist. Geser kiri/kanan untuk pindah halaman binder.')
        : 'Mode Pengunjung: Geser layar kiri/kanan untuk melihat halaman binder. Ketuk item untuk melihat detail.';
    }

    const overlay = document.getElementById('collectionOverlay');
    if (overlay) {
      overlay.classList.add('open');
      overlay.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
    }
    setStatusFilter('All');
  }

  function closeCollection() {
    const overlay = document.getElementById('collectionOverlay');
    if (!overlay) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    document.body.classList.remove('hide-bnav');
  }

  function setStatusFilter(f) {
    statusFilter = f;
    ['Owned', 'Wishlist', 'Trade', 'All'].forEach((x) => {
      const btn = document.getElementById('tab' + x);
      if (btn) btn.classList.toggle('active', x === f);
    });
    currentPage = 0;
    renderBinder();
  }

  /* ---------------- 3x3 Swipeable Binder Render ---------------- */
  function renderBinder() {
    const track = document.getElementById('binderTrack');
    const indicator = document.getElementById('binderPageIndicator');
    const dots = document.getElementById('binderDots');
    const prevBtn = document.getElementById('binderPrevBtn');
    const nextBtn = document.getElementById('binderNextBtn');
    if (!track) return;

    const isOwner = window.KPOPVERSE_SB && window.KPOPVERSE_SB.isOwner();
    const cards = getBinderPhotocards();
    ensureEnoughPages(cards);

    // Map kartu ke slot exact (page, slot)
    const slotMap = {};
    const unslotted = [];
    cards.forEach((c) => {
      if (typeof c.binderPage === 'number' && typeof c.binderSlot === 'number') {
        const key = `${c.binderPage}_${c.binderSlot}`;
        if (!slotMap[key]) slotMap[key] = c;
        else unslotted.push(c);
      } else {
        unslotted.push(c);
      }
    });
    // Auto-place kartu lama yang belum punya posisi slot
    let cursor = 0;
    unslotted.forEach((c) => {
      while (slotMap[`${Math.floor(cursor / SLOTS_PER_PAGE)}_${cursor % SLOTS_PER_PAGE}`]) cursor++;
      const p = Math.floor(cursor / SLOTS_PER_PAGE);
      const s = cursor % SLOTS_PER_PAGE;
      slotMap[`${p}_${s}`] = c;
      if (p + 1 > binderPages) binderPages = p + 1;
      cursor++;
    });

    if (currentPage >= binderPages) currentPage = binderPages - 1;
    if (currentPage < 0) currentPage = 0;

    let pagesHtml = '';
    for (let p = 0; p < binderPages; p++) {
      let slotsHtml = '';
      for (let s = 0; s < SLOTS_PER_PAGE; s++) {
        const card = slotMap[`${p}_${s}`];
        if (card) {
          const tierLabel = normTier(card.frameStyle);
          const tSlug = tierSlug(card.frameStyle);
          const frameCls = 'tier-' + tSlug;
          const gidCard = groupIdByName(card.group);
          const scoreTxt = tierScore(card.frameStyle);
          slotsHtml += `
            <button class="binder-slot filled mecha-card ${frameCls}" type="button"
              data-card-id="${escapeHtml(card.id)}"
              data-group-theme="${escapeHtml(gidCard)}"
              aria-label="Lihat ${escapeHtml(card.name)}">
              <div class="tcg-art mecha-art">
                ${card.photoUrl
                  ? `<img src="${escapeHtml(card.photoUrl)}" alt="${escapeHtml(card.name)}" loading="lazy" />`
                  : `<div class="slot-no-photo"><span>${escapeHtml(card.name)}</span></div>`
                }
                <span class="slot-gloss" aria-hidden="true"></span>
                <i class="slot-status-dot ${card.status.toLowerCase()}" title="${escapeHtml(card.status)}"></i>
              </div>
              ${buildMechaFrameSvg(tierLabel, scoreTxt, tSlug)}
              <div class="tcg-bottom mecha-bottom">
                <img class="tcg-group-logo-mini" src="/assets/icons/logos/${escapeHtml(gidCard)}.svg" alt="" loading="lazy" />
                <strong>${escapeHtml(card.member || card.name)}</strong>
              </div>
            </button>
          `;
        } else if (isOwner) {
          slotsHtml += `
            <button class="binder-slot empty is-owner" type="button"
              data-page="${p}" data-slot="${s}"
              aria-label="Tambah photocard di halaman ${p + 1} slot ${s + 1}">
              <span class="slot-plus">+</span>
              <span class="slot-hint">Upload</span>
              <small>${s + 1}</small>
            </button>
          `;
        } else {
          slotsHtml += `
            <div class="binder-slot empty readonly" aria-hidden="true">
              <small>${s + 1}</small>
            </div>
          `;
        }
      }
      pagesHtml += `
        <section class="binder-page" aria-label="Halaman binder ${p + 1}">
          <div class="binder-rings" aria-hidden="true"><span></span><span></span><span></span></div>
          <div class="binder-grid">${slotsHtml}</div>
          <div class="binder-page-foot">HALAMAN ${p + 1} · ${selectedGroupFilter === 'all' ? 'SEMUA GRUP' : escapeHtml(selectedGroupFilter)}</div>
        </section>
      `;
    }

    track.innerHTML = pagesHtml;
    track.style.transform = `translateX(-${currentPage * 100}%)`;

    if (indicator) {
      indicator.textContent = `HALAMAN ${currentPage + 1} / ${binderPages}`;
    }
    if (dots) {
      dots.innerHTML = Array.from({ length: binderPages }, (_, idx) => `
        <button class="binder-dot ${idx === currentPage ? 'active' : ''}" type="button" data-goto="${idx}" aria-label="Ke halaman ${idx + 1}"></button>
      `).join('');
      dots.querySelectorAll('.binder-dot').forEach((d) => {
        d.addEventListener('click', () => goToPage(Number(d.dataset.goto)));
      });
    }
    if (prevBtn) prevBtn.disabled = currentPage === 0;
    if (nextBtn) nextBtn.disabled = currentPage >= binderPages - 1;

    // Bind slot klik
    track.querySelectorAll('.binder-slot.filled').forEach((btn) => {
      btn.addEventListener('click', () => openPcViewer(btn.dataset.cardId));
    });
    track.querySelectorAll('.binder-slot.empty.is-owner').forEach((btn) => {
      btn.addEventListener('click', () => {
        openSlotUploadModal(Number(btn.dataset.page), Number(btn.dataset.slot), null);
      });
    });
  }

  function goToPage(idx) {
    if (idx < 0 || idx >= binderPages) return;
    currentPage = idx;
    const track = document.getElementById('binderTrack');
    if (track) track.style.transform = `translateX(-${currentPage * 100}%)`;
    const indicator = document.getElementById('binderPageIndicator');
    if (indicator) indicator.textContent = `HALAMAN ${currentPage + 1} / ${binderPages}`;
    document.querySelectorAll('.binder-dot').forEach((d, i) => {
      d.classList.toggle('active', i === currentPage);
    });
    const prevBtn = document.getElementById('binderPrevBtn');
    const nextBtn = document.getElementById('binderNextBtn');
    if (prevBtn) prevBtn.disabled = currentPage === 0;
    if (nextBtn) nextBtn.disabled = currentPage >= binderPages - 1;
  }

  async function addBinderPage() {
    if (!window.KPOPVERSE_SB || !window.KPOPVERSE_SB.isOwner()) return;
    binderPages += 1;
    await idbPut(STORE_META, { key: 'binder_pages', value: binderPages });
    currentPage = binderPages - 1;
    renderBinder();
    window.KPOPVERSE_UI.showToast(`Halaman binder ${binderPages} ditambahkan.`);
  }

  /* ---------------- Quick Slot Upload / Edit Modal ---------------- */
  function openSlotUploadModal(page, slot, existingId) {
    if (!window.KPOPVERSE_SB || !window.KPOPVERSE_SB.isOwner()) {
      window.KPOPVERSE_UI.showToast('Login sebagai OWNER untuk mengunggah photocard.');
      return;
    }
    const existing = existingId ? itemsCache.find((x) => x.id === existingId) : null;
    const priv = existing ? privateCache.find((t) => t.itemId === existing.id) : null;
    activeSlotContext = { page, slot, existingId: existing ? existing.id : null };
    pendingSlotFile = null;
    pendingSlotDataUrl = '';
    pendingSlotBlob = null;
    pendingSlotPromise = null;

    const overlay = document.getElementById('slotModal');
    const form = document.getElementById('slotUploadForm');
    const preview = document.getElementById('slotPreviewImg');
    const title = document.getElementById('slotModalTitle');
    if (!overlay || !form) return;

    form.reset();
    if (title) {
      title.textContent = existing
        ? (mode === 'photocard' ? 'Edit Photocard' : 'Edit Item Binder')
        : `Upload ke Hal. ${page + 1} · Slot ${slot + 1}`;
    }

    const activeGroup = window.KPOPVERSE_GROUPS.find(
      (g) => g.id === (window.KPOPVERSE_NAV && window.KPOPVERSE_NAV.getCurrentGroupId())
    );
    document.getElementById('slotGroup').value = existing
      ? existing.group
      : (selectedGroupFilter !== 'all' ? selectedGroupFilter : (activeGroup ? activeGroup.name : 'LE SSERAFIM'));
    document.getElementById('slotName').value = existing ? existing.name : '';
    document.getElementById('slotMember').value = existing ? (existing.member || '') : '';
    document.getElementById('slotEra').value = existing ? (existing.era || '') : '';
    document.getElementById('slotStatus').value = existing ? existing.status : 'Owned';
    document.getElementById('slotPcType').value = existing ? (existing.pcType || '') : '';
    document.getElementById('slotCondition').value = existing ? (existing.condition || 'Mint') : 'Mint';
    const sf = document.getElementById('slotFrame');
    if (sf) sf.value = existing ? normTier(existing.frameStyle) : 'SS';
    document.getElementById('slotPrice').value = priv ? (priv.price || '') : '';
    document.getElementById('slotNote').value = priv ? (priv.note || '') : '';
    document.getElementById('slotPublic').checked = existing ? existing.isPublic !== false : true;

    if (preview) {
      if (existing && existing.photoUrl) {
        preview.src = existing.photoUrl;
        preview.hidden = false;
      } else {
        preview.src = '';
        preview.hidden = true;
      }
    }

    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
  }

  function closeSlotUploadModal() {
    const overlay = document.getElementById('slotModal');
    if (!overlay) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    activeSlotContext = null;
    pendingSlotFile = null;
    pendingSlotDataUrl = '';
    pendingSlotBlob = null;
    pendingSlotPromise = null;
  }

  async function saveSlotForm(e) {
    e.preventDefault();
    if (!activeSlotContext || !window.KPOPVERSE_SB.isOwner()) return;

    const btn = document.getElementById('slotSubmitBtn');
    const origText = btn ? btn.textContent : 'SIMPAN';
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'MEMPROSES FOTO...';
    }

    try {
      const existing = activeSlotContext.existingId
        ? itemsCache.find((x) => x.id === activeSlotContext.existingId)
        : null;

      let photoUrl = existing ? (existing.photoUrl || '') : '';
      const fileInput = document.getElementById('slotPhotoInput');
      let storedToCloud = false;

      const previewEl = document.getElementById('slotPreviewImg');
      const sourceFile = pendingSlotFile || (fileInput && fileInput.files && fileInput.files[0]) || null;

      if (pendingSlotPromise) {
        try { await pendingSlotPromise; } catch (_) {}
      }

      if (pendingSlotDataUrl) {
        if (pendingSlotBlob) {
          const cloudUrl = await window.KPOPVERSE_SB.uploadImageBlob(pendingSlotBlob, 'photocards');
          if (cloudUrl) {
            photoUrl = cloudUrl;
            storedToCloud = true;
          } else {
            photoUrl = pendingSlotDataUrl;
          }
        } else {
          photoUrl = pendingSlotDataUrl;
        }
      } else if (sourceFile) {
        const { blob, dataUrl } = await window.KPOPVERSE_SB.compressImage(sourceFile, 900, 0.82);
        if (blob) {
          const cloudUrl = await window.KPOPVERSE_SB.uploadImageBlob(blob, 'photocards');
          if (cloudUrl) {
            photoUrl = cloudUrl;
            storedToCloud = true;
          } else if (dataUrl) {
            photoUrl = dataUrl;
          }
        } else if (dataUrl) {
          photoUrl = dataUrl;
        }
      }

      // Fallback langsung dari gambar preview yang sudah tampil di layar Android
      if (!photoUrl && previewEl && !previewEl.hidden && previewEl.naturalWidth > 0) {
        const fallback = await window.KPOPVERSE_SB.compressFromElement(previewEl, 900, 0.82);
        if (fallback && fallback.dataUrl) {
          photoUrl = fallback.dataUrl;
        }
      }

      if (!photoUrl) {
        window.KPOPVERSE_UI.showToast('Pilih foto photocard terlebih dahulu.');
        return;
      }

      const nameVal = document.getElementById('slotName').value.trim() ||
        `${document.getElementById('slotMember').value.trim() || 'Photocard'} #${activeSlotContext.slot + 1}`;
      const id = existing ? existing.id : 'pc_' + Date.now();

      const record = {
        id,
        name: nameVal,
        group: document.getElementById('slotGroup').value,
        category: existing ? existing.category : (mode === 'photocard' ? 'Photocard' : 'Wishlist'),
        status: document.getElementById('slotStatus').value,
        member: document.getElementById('slotMember').value.trim(),
        era: document.getElementById('slotEra').value.trim(),
        pcType: document.getElementById('slotPcType').value.trim(),
        condition: document.getElementById('slotCondition').value,
        frameStyle: (document.getElementById('slotFrame') && document.getElementById('slotFrame').value) || 'SS',
        photoUrl,
        isPublic: document.getElementById('slotPublic').checked,
        binderPage: existing ? existing.binderPage : activeSlotContext.page,
        binderSlot: existing ? existing.binderSlot : activeSlotContext.slot,
        createdAt: existing ? existing.createdAt : new Date().toISOString()
      };

      await idbPut(STORE_ITEMS, record);
      const idx = itemsCache.findIndex((x) => x.id === id);
      if (idx >= 0) itemsCache[idx] = record;
      else itemsCache.unshift(record);

      const price = document.getElementById('slotPrice').value.trim();
      const note = document.getElementById('slotNote').value.trim();
      if (price || note) {
        const tx = { itemId: id, itemName: nameVal, price, note, createdAt: new Date().toISOString() };
        await idbPut(STORE_PRIVATE, tx);
        const tIdx = privateCache.findIndex((t) => t.itemId === id);
        if (tIdx >= 0) privateCache[tIdx] = tx;
        else privateCache.unshift(tx);
      }

      closeSlotUploadModal();
      renderBinder();
      window.KPOPVERSE_UI.showToast(
        storedToCloud
          ? 'Photocard tersimpan ke Supabase & binder!'
          : 'Photocard tersimpan di binder perangkat ini!'
      );
    } catch (err) {
      console.error('Save slot error:', err);
      window.KPOPVERSE_UI.showToast('Gagal menyimpan foto: ' + (err.message || 'Coba foto lain.'));
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origText;
      }
    }
  }

  /* ---------------- Photocard Detail Viewer Modal ---------------- */
  function openPcViewer(id) {
    const card = itemsCache.find((x) => x.id === id);
    if (!card) return;
    const isOwner = window.KPOPVERSE_SB && window.KPOPVERSE_SB.isOwner();
    const priv = isOwner ? privateCache.find((t) => t.itemId === card.id) : null;

    const overlay = document.getElementById('pcViewerModal');
    const body = document.getElementById('pcViewerBody');
    if (!overlay || !body) return;

    body.innerHTML = `
      <div class="pc-viewer-card">
        <div class="pc-viewer-image-wrap tier-${tierSlug(card.frameStyle)}" data-group-theme="${escapeHtml(groupIdByName(card.group))}">
          <div class="pc-viewer-tier-head">
            <img class="tcg-group-logo" src="./assets/icons/logos/${escapeHtml(groupIdByName(card.group))}.svg" alt="${escapeHtml(card.group || '')}" />
            <span class="tcg-rarity rarity-${tierSlug(card.frameStyle)}">${escapeHtml(normTier(card.frameStyle))}</span>
          </div>
          ${card.photoUrl ? `<img src="${escapeHtml(card.photoUrl)}" alt="${escapeHtml(card.name)}" />` : ''}
        </div>
        <div class="pc-viewer-info">
          <div class="eyebrow">${escapeHtml(card.group)} · PHOTOCARD</div>
          <h3>${escapeHtml(card.name)}</h3>
          <div class="member-facts-grid" style="margin-top:14px">
            <div class="member-fact"><small>Member</small><strong>${escapeHtml(card.member || '—')}</strong></div>
            <div class="member-fact"><small>Era / Album</small><strong>${escapeHtml(card.era || '—')}</strong></div>
            <div class="member-fact"><small>Jenis PC</small><strong>${escapeHtml(card.pcType || '—')}</strong></div>
            <div class="member-fact"><small>Kondisi</small><strong>${escapeHtml(card.condition || 'Mint')}</strong></div>
            <div class="member-fact"><small>Status</small><strong><span class="status-badge ${card.status.toLowerCase()}">${escapeHtml(card.status.toUpperCase())}</span></strong></div>
            <div class="member-fact"><small>Posisi Binder</small><strong>Hal. ${(card.binderPage || 0) + 1} · Slot ${(card.binderSlot || 0) + 1}</strong></div>
          </div>
          ${isOwner && priv ? `
            <div class="detail-note" style="margin-top:12px">
              <strong>Data Privat Pemilik:</strong><br>
              Harga beli: ${priv.price ? 'Rp ' + escapeHtml(priv.price) : '—'}<br>
              Catatan: ${escapeHtml(priv.note || '—')}
            </div>
          ` : ''}
          ${isOwner ? `
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:18px">
              <button class="btn" type="button" id="pcEditBtn">EDIT / GANTI FOTO</button>
              <button class="btn secondary" type="button" id="pcCycleBtn">UBAH STATUS</button>
              <button class="btn danger" type="button" id="pcDeleteBtn">HAPUS</button>
            </div>
          ` : ''}
        </div>
      </div>
    `;

    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');

    if (isOwner) {
      document.getElementById('pcEditBtn')?.addEventListener('click', () => {
        closePcViewer();
        openSlotUploadModal(card.binderPage || 0, card.binderSlot || 0, card.id);
      });
      document.getElementById('pcCycleBtn')?.addEventListener('click', async () => {
        await cycleStatus(card.id);
        openPcViewer(card.id);
      });
      document.getElementById('pcDeleteBtn')?.addEventListener('click', async () => {
        await deleteItem(card.id);
        closePcViewer();
      });
    }
  }

  function closePcViewer() {
    const overlay = document.getElementById('pcViewerModal');
    if (!overlay) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
  }

  /* ---------------- Albums / Merch List View ---------------- */
  function renderMerchList() {
    const grid = document.getElementById('collectionGrid');
    if (!grid) return;
    const isOwner = window.KPOPVERSE_SB && window.KPOPVERSE_SB.isOwner();
    const q = (document.getElementById('collectionSearch')?.value || '').trim().toLowerCase();

    const items = itemsCache
      .filter((x) => x.category !== 'Photocard')
      .filter((x) => isOwner || x.isPublic !== false)
      .filter((x) => statusFilter === 'All' || x.status === statusFilter)
      .filter((x) => selectedGroupFilter === 'all' || x.group === selectedGroupFilter)
      .filter((x) => `${x.name || ''} ${x.group || ''} ${x.era || ''}`.toLowerCase().includes(q));

    if (!items.length) {
      grid.innerHTML = `<div class="empty-state">${
        isOwner ? 'Belum ada item di kategori ini.' : 'Belum ada item publik di kategori ini.'
      }</div>`;
      return;
    }

    grid.innerHTML = items.map((x) => `
      <article class="collection-item">
        ${x.photoUrl ? `<img class="collection-thumb" src="${escapeHtml(x.photoUrl)}" alt="${escapeHtml(x.name)}" loading="lazy" />` : ''}
        <span class="item-type">${escapeHtml(x.category.toUpperCase())} · ${escapeHtml(x.status.toUpperCase())}</span>
        <h3>${escapeHtml(x.name)}</h3>
        <p>${escapeHtml(x.group)}${x.era ? ' · ' + escapeHtml(x.era) : ''}</p>
        ${x.description ? `<p>${escapeHtml(x.description)}</p>` : ''}
        ${isOwner ? `
          <div class="item-actions">
            <button class="mini-btn" type="button" data-action="cycle" data-id="${escapeHtml(x.id)}">UBAH STATUS</button>
            <button class="mini-btn danger" type="button" data-action="delete" data-id="${escapeHtml(x.id)}">HAPUS</button>
          </div>
        ` : ''}
      </article>
    `).join('');

    if (isOwner) {
      grid.querySelectorAll('[data-action="cycle"]').forEach((btn) => {
        btn.addEventListener('click', () => cycleStatus(btn.dataset.id));
      });
      grid.querySelectorAll('[data-action="delete"]').forEach((btn) => {
        btn.addEventListener('click', () => deleteItem(btn.dataset.id));
      });
    }
  }

  async function cycleStatus(id) {
    if (!window.KPOPVERSE_SB || !window.KPOPVERSE_SB.isOwner()) return;
    const x = itemsCache.find((i) => i.id === id);
    if (!x) return;
    x.status = x.status === 'Owned' ? 'Wishlist' : x.status === 'Wishlist' ? 'Trade' : 'Owned';
    await idbPut(STORE_ITEMS, x);
    if (mode === 'photocard') renderBinder();
    else renderMerchList();
    window.KPOPVERSE_UI.showToast(`Status diubah ke ${x.status}.`);
  }

  async function deleteItem(id) {
    if (!window.KPOPVERSE_SB || !window.KPOPVERSE_SB.isOwner()) return;
    await idbDelete(STORE_ITEMS, id);
    await idbDelete(STORE_PRIVATE, id).catch(() => {});
    itemsCache = itemsCache.filter((x) => x.id !== id);
    privateCache = privateCache.filter((t) => t.itemId !== id);
    if (mode === 'photocard') renderBinder();
    else renderMerchList();
    window.KPOPVERSE_UI.showToast('Item dihapus dari koleksi.');
  }

  /* ---------------- Swipe Gesture Setup ---------------- */
  function bindSwipeGestures() {
    const viewport = document.getElementById('binderViewport');
    if (!viewport) return;

    viewport.addEventListener('touchstart', (e) => {
      if (!e.touches || !e.touches.length) return;
      activeTouchStartX = e.touches[0].clientX;
      activeTouchDeltaX = 0;
    }, { passive: true });

    viewport.addEventListener('touchmove', (e) => {
      if (!e.touches || !e.touches.length) return;
      activeTouchDeltaX = e.touches[0].clientX - activeTouchStartX;
    }, { passive: true });

    viewport.addEventListener('touchend', () => {
      const threshold = 48;
      if (activeTouchDeltaX < -threshold) {
        goToPage(currentPage + 1);
      } else if (activeTouchDeltaX > threshold) {
        goToPage(currentPage - 1);
      }
      activeTouchStartX = 0;
      activeTouchDeltaX = 0;
    }, { passive: true });
  }

  function init() {
    hydrateFromStorage();
    bindSwipeGestures();

    document.getElementById('binderPrevBtn')?.addEventListener('click', () => goToPage(currentPage - 1));
    document.getElementById('binderNextBtn')?.addEventListener('click', () => goToPage(currentPage + 1));
    document.getElementById('binderAddPageBtn')?.addEventListener('click', addBinderPage);

    document.getElementById('collectionGroupFilter')?.addEventListener('change', (e) => {
      selectedGroupFilter = e.target.value;
      currentPage = 0;
      const overlayEl = document.getElementById('collectionOverlay');
      if (selectedGroupFilter === 'all') {
        if (overlayEl) overlayEl.dataset.groupTheme = '';
        document.getElementById('collectionEyebrow').textContent = 'SEMUA GRUP / PERSONAL ARCHIVE';
        document.getElementById('collectionTitle').textContent = mode === 'photocard' ? 'All Photocard Binder' : 'All Albums & Merch';
      } else {
        const gObj = window.KPOPVERSE_GROUPS.find((x) => x.name === selectedGroupFilter);
        if (overlayEl) overlayEl.dataset.groupTheme = gObj ? gObj.id : '';
        document.getElementById('collectionEyebrow').textContent = `${selectedGroupFilter} / BINDER EKSKLUSIF`;
        document.getElementById('collectionTitle').textContent = mode === 'photocard' ? `${selectedGroupFilter} Binder` : `${selectedGroupFilter} Merch & Album`;
      }
      renderBinder();
    });

    document.getElementById('collectionSearch')?.addEventListener('input', () => {
      if (mode !== 'photocard') renderMerchList();
    });

    document.getElementById('slotPhotoInput')?.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      const preview = document.getElementById('slotPreviewImg');
      if (!file || !preview) return;
      pendingSlotFile = file;
      pendingSlotDataUrl = '';
      pendingSlotBlob = null;
      const url = URL.createObjectURL(file);
      preview.src = url;
      preview.hidden = false;
      // Langsung kompres di latar belakang begitu user memilih foto di HP
      pendingSlotPromise = window.KPOPVERSE_SB.compressImage(file, 900, 0.82).then((res) => {
        if (res && res.dataUrl) {
          pendingSlotDataUrl = res.dataUrl;
          pendingSlotBlob = res.blob || null;
        }
      }).catch(() => {});
    });

    document.getElementById('slotUploadForm')?.addEventListener('submit', saveSlotForm);

    document.getElementById('collectionForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!window.KPOPVERSE_SB.isOwner()) {
        window.KPOPVERSE_UI.showToast('Login sebagai OWNER terlebih dahulu.');
        return;
      }
      try {
        let photoUrl = '';
        const fileInput = document.getElementById('itemPhoto');
        if (fileInput && fileInput.files && fileInput.files[0]) {
          const { blob, dataUrl } = await window.KPOPVERSE_SB.compressImage(fileInput.files[0], 900, 0.82);
          const cloudUrl = blob ? await window.KPOPVERSE_SB.uploadImageBlob(blob, 'merch') : null;
          photoUrl = cloudUrl || dataUrl;
        }
        const id = 'item_' + Date.now();
        const record = {
          id,
          name: document.getElementById('itemName').value.trim(),
          group: document.getElementById('itemGroup').value,
          category: document.getElementById('itemCategory').value,
          status: document.getElementById('itemStatus').value,
          era: document.getElementById('itemEra').value.trim(),
          description: document.getElementById('itemDesc').value.trim(),
          photoUrl,
          isPublic: document.getElementById('itemPublic').checked,
          createdAt: new Date().toISOString()
        };
        await idbPut(STORE_ITEMS, record);
        itemsCache.unshift(record);
        const price = document.getElementById('itemPrice').value.trim();
        const note = document.getElementById('itemNote').value.trim();
        if (price || note) {
          const tx = { itemId: id, itemName: record.name, price, note, createdAt: new Date().toISOString() };
          await idbPut(STORE_PRIVATE, tx);
          privateCache.unshift(tx);
        }
        e.target.reset();
        document.getElementById('itemCategory').value = 'Album';
        document.getElementById('itemPublic').checked = true;
        renderMerchList();
        window.KPOPVERSE_UI.showToast('Koleksi berhasil disimpan!');
      } catch (err) {
        window.KPOPVERSE_UI.showToast('Gagal menyimpan: ' + (err.message || 'coba lagi.'));
      }
    });
  }

  return {
    init,
    openAlbums,
    closeAlbums,
    openCollection,
    closeCollection,
    setStatusFilter,
    renderBinder,
    renderMerchList,
    closeSlotUploadModal,
    closePcViewer,
    loadPublicItems,
    loadPrivateTx,
    getStats
  };
})();
