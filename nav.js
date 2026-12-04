(() => {
  'use strict';

  const STORAGE_STARS_KEY = 'little-big-math-stars';
  const STORAGE_PROGRESS_KEY = 'little-big-math-progress';
  const STORAGE_SYNC_CODE_KEY = 'little-big-math-sync-code';
  const STORAGE_SYNC_TIME_KEY = 'little-big-math-sync-time';
  const SYNC_API_URL = '/api/progress';
  const SYNC_CODE_REGEX = /^[A-Z0-9][A-Z0-9-]{2,30}[A-Z0-9]$/;
  const CODE_WORDS = [
    'SUNNY', 'PANDA', 'OTTER', 'KOALA', 'TIGER', 'MAPLE', 'ACORN', 'CLOUD',
    'COMET', 'STAR', 'RIVER', 'ROBIN', 'BEAR', 'LUNA', 'BERRY', 'MANGO',
    'PEACH', 'ZEBRA', 'GECKO', 'CORAL'
  ];
  const AVATARS = [
    '🐼', '🦊', '🐱', '🐶', '🐰', '🦁', '🐯', '🐻',
    '🐨', '🐸', '🦄', '🦖', '🐙', '🐧', '🦋', '🚀'
  ];
  const CODE_WORD_AVATARS = {
    PANDA: '🐼', TIGER: '🐯', BEAR: '🐻', KOALA: '🐨', OTTER: '🦦',
    ROBIN: '🐦', ZEBRA: '🦓', GECKO: '🦎', SUNNY: '☀️', STAR: '🌟',
    COMET: '🚀', LUNA: '🌙', CLOUD: '☁️', MAPLE: '🍁', BERRY: '🍓',
    MANGO: '🥭', PEACH: '🍑', CORAL: '🐙', RIVER: '🐸', ACORN: '🐿️'
  };

  const ADVENTURES = [
    { href: 'index.html', label: '🏠 Home: All Adventures', short: 'Home' },
    { href: 'word-problems.html', label: '📖 Word Problems & Logic', short: 'Word Problems' },
    { href: 'brackets.html', label: '🧅 Brackets & Order Lab', short: 'Brackets & Order' },
    { href: 'combinations.html', label: '🍔 Mix & Match: Combinations', short: 'Combinations' },
    { href: 'multiply-divide.html', label: '🧮 Multiply, Divide & Remainders', short: 'Multiply & Divide' },
    { href: 'area-perimeter.html', label: '📐 Area & Perimeter Studio', short: 'Area & Perimeter' },
    { href: 'fractions.html', label: '🍰 Fractions & Decimals Lab', short: 'Fractions & Decimals' },
    { href: 'geometry.html', label: '🔷 Shape Detective', short: 'Shape Detective' },
    { href: 'measurement.html', label: '🕒 Time, Calendar, Money & Scales', short: 'Measurement' },
    { href: 'data-coding.html', label: '🤖 Data, Compass & Robot Coding', short: 'Data & Coding' },
    { href: 'probability.html', label: '🎲 Chance Lab', short: 'Chance Lab' }
  ];

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ---------- LocalStorage Progress Store ----------
  let internalStarWrite = false;
  let cloudStarDelta = 0;
  let onProgressUpdated = () => {};

  function getTotalStars() {
    try {
      return Math.max(0, Number(localStorage.getItem(STORAGE_STARS_KEY)) || 0);
    } catch (_) {
      return 0;
    }
  }

  function setTotalStarsInternal(nextStars, adjustDelta = false) {
    const clean = Math.max(0, Math.floor(Number(nextStars) || 0));
    const prev = getTotalStars();
    if (adjustDelta && clean > prev) {
      cloudStarDelta += clean - prev;
    } else if (!adjustDelta) {
      cloudStarDelta = 0;
    }
    internalStarWrite = true;
    try {
      localStorage.setItem(STORAGE_STARS_KEY, String(clean));
    } catch (_) {}
    internalStarWrite = false;
    updateStarIndicators(clean);
  }

  function updateStarIndicators(stars) {
    const starCountEl = document.getElementById('star-count');
    if (starCountEl) starCountEl.textContent = stars.toLocaleString('en-US');
    const progressFillEl = document.getElementById('progress-fill');
    const progressTrackEl = document.querySelector('.progress-track');
    if (progressFillEl) {
      const progress = stars && stars % 10 === 0 ? 10 : stars % 10;
      progressFillEl.style.width = `${progress * 10}%`;
      if (progressTrackEl) {
        progressTrackEl.setAttribute('aria-label', `${progress} of 10 stars toward a celebration`);
      }
    }
  }

  function loadProgress() {
    const fallback = { topics: {}, lastVisited: null, preferredLevel: null };
    try {
      const raw = localStorage.getItem(STORAGE_PROGRESS_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return fallback;
      parsed.topics = parsed.topics && typeof parsed.topics === 'object' ? parsed.topics : {};
      return parsed;
    } catch (_) {
      return fallback;
    }
  }

  function saveProgress(data) {
    try {
      localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(data));
    } catch (_) {}
  }

  function getTopicRecord(data, pageFile, topicKey) {
    const id = `${pageFile}#${topicKey}`;
    return data.topics[id] || { solved: 0, levels: { easy: 0, medium: 0, large: 0 }, lastSolvedAt: null };
  }

  function recordSolve(pageFile, topicKey, level = 'easy') {
    if (!pageFile || !topicKey) return null;
    const data = loadProgress();
    const id = `${pageFile}#${topicKey}`;
    const existing = data.topics[id] || { solved: 0, levels: { easy: 0, medium: 0, large: 0 }, lastSolvedAt: null };
    existing.solved = (Number(existing.solved) || 0) + 1;
    existing.levels = existing.levels || { easy: 0, medium: 0, large: 0 };
    if (level && Object.hasOwn(existing.levels, level)) {
      existing.levels[level] = (Number(existing.levels[level]) || 0) + 1;
    }
    existing.lastSolvedAt = Date.now();
    data.topics[id] = existing;
    saveProgress(data);
    return existing;
  }

  function recordVisit(pageFile, topicKey, topicTitle, topicIcon) {
    if (!pageFile || !topicKey) return;
    const data = loadProgress();
    const adv = ADVENTURES.find(a => a.href.toLowerCase() === pageFile.toLowerCase());
    data.lastVisited = {
      href: `${pageFile}#${topicKey}`,
      pageFile,
      topicKey,
      topicTitle: topicTitle || topicKey,
      topicIcon: topicIcon || '✦',
      adventureTitle: adv ? adv.short : pageFile,
      timestamp: Date.now()
    };
    saveProgress(data);
  }

  function resetAllProgress() {
    cloudStarDelta = 0;
    try {
      localStorage.removeItem(STORAGE_PROGRESS_KEY);
      localStorage.removeItem(STORAGE_STARS_KEY);
    } catch (_) {}
  }

  // ---------- Cloud Sync (Cloudflare Pages Function + Workers KV) ----------
  function normalizeSyncCode(raw) {
    return String(raw == null ? '' : raw).trim().toUpperCase().replace(/\s+/g, '-');
  }

  function isValidSyncCode(code) {
    return SYNC_CODE_REGEX.test(code);
  }

  function generateFriendlyCode() {
    const word = CODE_WORDS[Math.floor(Math.random() * CODE_WORDS.length)];
    const digits = Math.floor(1000 + Math.random() * 9000);
    return `${word}-${digits}`;
  }

  function getSyncCode() {
    try {
      const code = normalizeSyncCode(localStorage.getItem(STORAGE_SYNC_CODE_KEY) || '');
      return isValidSyncCode(code) ? code : '';
    } catch (_) {
      return '';
    }
  }

  function setSyncCode(code) {
    try {
      const clean = normalizeSyncCode(code);
      if (clean && isValidSyncCode(clean)) {
        localStorage.setItem(STORAGE_SYNC_CODE_KEY, clean);
      } else {
        localStorage.removeItem(STORAGE_SYNC_CODE_KEY);
        localStorage.removeItem(STORAGE_SYNC_TIME_KEY);
      }
    } catch (_) {}
  }

  function getLastSyncedAt() {
    try {
      return Number(localStorage.getItem(STORAGE_SYNC_TIME_KEY)) || 0;
    } catch (_) {
      return 0;
    }
  }

  function setLastSyncedAt(ts) {
    try {
      if (ts) localStorage.setItem(STORAGE_SYNC_TIME_KEY, String(ts));
      else localStorage.removeItem(STORAGE_SYNC_TIME_KEY);
    } catch (_) {}
  }

  function avatarForCode(code) {
    const word = String(code || '').split('-')[0].toUpperCase();
    return CODE_WORD_AVATARS[word] || '🐼';
  }

  function getAvatar() {
    const prog = loadProgress();
    if (prog && typeof prog.avatar === 'string' && prog.avatar.trim()) {
      return prog.avatar.trim();
    }
    const code = getSyncCode();
    return code ? avatarForCode(code) : '';
  }

  function setAvatar(emoji) {
    const clean = String(emoji || '').trim().slice(0, 12);
    if (!clean) return;
    const prog = loadProgress();
    prog.avatar = clean;
    prog.avatarUpdatedAt = Date.now();
    saveProgress(prog);
    updateSyncPillButtons();
    scheduleCloudSync();
  }

  function exportLocalPayload() {
    const prog = loadProgress();
    return {
      stars: getTotalStars(),
      avatar: typeof prog.avatar === 'string' ? prog.avatar : '',
      avatarUpdatedAt: Number(prog.avatarUpdatedAt) || 0,
      topics: prog.topics || {},
      lastVisited: prog.lastVisited || null,
      updatedAt: Date.now()
    };
  }

  function mergeClientProgress(localPayload, remotePayload) {
    const a = localPayload || { stars: 0, avatar: '', avatarUpdatedAt: 0, topics: {}, lastVisited: null };
    const b = remotePayload || { stars: 0, avatar: '', avatarUpdatedAt: 0, topics: {}, lastVisited: null };
    const topics = {};
    const keys = new Set([...Object.keys(a.topics || {}), ...Object.keys(b.topics || {})]);

    keys.forEach(id => {
      if (!/^[a-z0-9-]+\.html#[A-Za-z0-9_-]+$/.test(id)) return;
      const ta = a.topics && a.topics[id];
      const tb = b.topics && b.topics[id];
      if (ta && tb) {
        const easy = Math.max(Number(ta.levels && ta.levels.easy) || 0, Number(tb.levels && tb.levels.easy) || 0);
        const medium = Math.max(Number(ta.levels && ta.levels.medium) || 0, Number(tb.levels && tb.levels.medium) || 0);
        const large = Math.max(Number(ta.levels && ta.levels.large) || 0, Number(tb.levels && tb.levels.large) || 0);
        const solved = Math.max(Number(ta.solved) || 0, Number(tb.solved) || 0, easy + medium + large);
        const lastSolvedAt = Math.max(Number(ta.lastSolvedAt) || 0, Number(tb.lastSolvedAt) || 0) || null;
        topics[id] = { solved, levels: { easy, medium, large }, lastSolvedAt };
      } else {
        const src = ta || tb;
        const easy = Math.max(0, Number(src.levels && src.levels.easy) || 0);
        const medium = Math.max(0, Number(src.levels && src.levels.medium) || 0);
        const large = Math.max(0, Number(src.levels && src.levels.large) || 0);
        const solved = Math.max(Number(src.solved) || 0, easy + medium + large);
        topics[id] = { solved, levels: { easy, medium, large }, lastSolvedAt: Number(src.lastSolvedAt) || null };
      }
    });

    const topicSum = Object.values(topics).reduce((sum, t) => sum + t.solved, 0);
    const stars = Math.max(Number(a.stars) || 0, Number(b.stars) || 0, topicSum);

    let lastVisited = a.lastVisited || null;
    if (b.lastVisited && (!lastVisited || (Number(b.lastVisited.timestamp) || 0) >= (Number(lastVisited.timestamp) || 0))) {
      lastVisited = b.lastVisited;
    }

    let avatar = a.avatar || '';
    let avatarUpdatedAt = Number(a.avatarUpdatedAt) || 0;
    if (b.avatar && (!avatar || (Number(b.avatarUpdatedAt) || 0) >= avatarUpdatedAt)) {
      avatar = b.avatar;
      avatarUpdatedAt = Number(b.avatarUpdatedAt) || Date.now();
    }

    return { stars, avatar, avatarUpdatedAt, topics, lastVisited, updatedAt: Date.now() };
  }

  function applyCloudPayload(payload, replace = false) {
    if (!payload || typeof payload !== 'object') return;
    const current = exportLocalPayload();
    const next = replace ? mergeClientProgress({ stars: 0, avatar: '', avatarUpdatedAt: 0, topics: {}, lastVisited: null }, payload) : mergeClientProgress(current, payload);
    const localProg = loadProgress();
    localProg.topics = next.topics;
    if (next.avatar) {
      localProg.avatar = next.avatar;
      localProg.avatarUpdatedAt = next.avatarUpdatedAt || Date.now();
    }
    if (next.lastVisited) localProg.lastVisited = next.lastVisited;
    saveProgress(localProg);
    setTotalStarsInternal(next.stars, !replace);
    updateSyncPillButtons();
    onProgressUpdated();
  }

  let syncState = 'idle'; // 'idle' | 'syncing' | 'synced' | 'offline'
  let syncTimer = null;

  function updateSyncPillButtons() {
    const code = getSyncCode();
    const avatar = getAvatar();
    document.querySelectorAll('[data-sync-trigger]').forEach(btn => {
      btn.classList.toggle('is-synced', Boolean(code));
      btn.classList.toggle('is-syncing', syncState === 'syncing');
      if (code) {
        btn.innerHTML =
          `<span class="stars-avatar" aria-hidden="true">${escapeHtml(avatar || '🐼')}</span>` +
          `<span>${escapeHtml(code)}</span>` +
          `<span class="sync-dot" aria-hidden="true"></span>`;
        btn.title = `Signed in with Secret Pass ${code}. Click to change your avatar or copy your pass.`;
      } else {
        btn.innerHTML =
          `<span class="stars-avatar" aria-hidden="true">${escapeHtml(avatar || '🔑')}</span>` +
          `<span>Keep my stars</span>`;
        btn.title = 'Pick an avatar and get a Secret Pass to save your stars across devices';
      }
    });
  }

  function mountStarsSyncButton() {
    const starsEl = document.querySelector('.topbar .stars');
    if (!starsEl || document.getElementById('stars-sync-btn')) return;
    const dock = document.createElement('div');
    dock.className = 'stars-dock';
    starsEl.parentNode.insertBefore(dock, starsEl);
    dock.appendChild(starsEl);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'stars-sync-btn';
    btn.className = 'stars-login-btn';
    btn.setAttribute('data-sync-trigger', '');
    btn.addEventListener('click', openSyncModal);
    dock.appendChild(btn);
    updateSyncPillButtons();
  }

  async function apiRequest(method, url, body) {
    const opts = {
      method,
      headers: { Accept: 'application/json' }
    };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const resp = await fetch(url, opts);
    let json = null;
    try {
      json = await resp.json();
    } catch (_) {}
    if (!resp.ok) {
      const msg =
        (json && json.error) ||
        (resp.status === 404 || resp.status === 503
          ? 'Secret Passes only work online when hosted on Cloudflare. You can still save a backup file under Grown-up tools below!'
          : `Oops! Couldn’t save right now (error ${resp.status}).`);
      const err = new Error(msg);
      err.status = resp.status;
      throw err;
    }
    return json;
  }

  async function checkCloudCode(code) {
    return apiRequest('GET', `${SYNC_API_URL}?code=${encodeURIComponent(code)}`);
  }

  async function pushAndMergeCloud(code, mode = 'merge') {
    syncState = 'syncing';
    updateSyncPillButtons();
    try {
      const res = await apiRequest('PUT', SYNC_API_URL, {
        code,
        mode,
        data: exportLocalPayload()
      });
      if (res && res.data) {
        applyCloudPayload(res.data, mode === 'replace');
      }
      setLastSyncedAt(Date.now());
      syncState = 'synced';
      updateSyncPillButtons();
      return res;
    } catch (err) {
      syncState = 'offline';
      updateSyncPillButtons();
      throw err;
    }
  }

  async function deleteCloudProgress(code) {
    if (!code) return;
    try {
      await apiRequest('DELETE', `${SYNC_API_URL}?code=${encodeURIComponent(code)}`);
    } catch (_) {}
  }

  function scheduleCloudSync() {
    const code = getSyncCode();
    if (!code) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      pushAndMergeCloud(code, 'merge').catch(() => {});
    }, 600);
  }

  // ---------- Sync Modal UI (Kid-Friendly Secret Pass) ----------
  let syncModalEl = null;

  function formatSyncTime(ts) {
    if (!ts) return 'Ready to save your stars!';
    try {
      return `Stars saved at ${new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
    } catch (_) {
      return 'Stars saved!';
    }
  }

  function ensureSyncModal() {
    if (syncModalEl) return syncModalEl;
    const backdrop = document.createElement('div');
    backdrop.id = 'sync-modal';
    backdrop.className = 'sync-modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'sync-modal-title');
    backdrop.hidden = true;
    backdrop.innerHTML = `
      <div class="sync-modal-card">
        <div class="sync-modal-header">
          <h2 id="sync-modal-title">🌟 Keep Your Stars Everywhere!</h2>
          <button type="button" class="sync-close-btn" id="sync-close-btn" aria-label="Close">×</button>
        </div>
        <div id="sync-modal-body"></div>
        <div class="sync-status-msg" id="sync-status-msg" role="status" aria-live="polite" hidden></div>
        <details class="sync-backup-details">
          <summary>🛠️ Grown-up tools: Save or load a backup file</summary>
          <div class="sync-backup-actions">
            <button type="button" class="nav-pill-btn" id="sync-export-btn">⬇️ Download backup (.json)</button>
            <button type="button" class="nav-pill-btn" id="sync-import-btn">⬆️ Load backup (.json)</button>
            <input type="file" id="sync-import-file" accept="application/json,.json" hidden>
          </div>
        </details>
      </div>
    `;
    document.body.appendChild(backdrop);

    backdrop.addEventListener('click', e => {
      if (e.target === backdrop) closeSyncModal();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !backdrop.hidden) closeSyncModal();
    });
    backdrop.querySelector('#sync-close-btn').addEventListener('click', closeSyncModal);

    // Offline JSON export / import
    backdrop.querySelector('#sync-export-btn').addEventListener('click', () => {
      const payload = {
        app: 'little-big-math',
        version: 1,
        exportedAt: new Date().toISOString(),
        ...exportLocalPayload()
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `little-big-math-progress-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setModalStatus('Backup file downloaded!', 'ok');
    });

    const fileInput = backdrop.querySelector('#sync-import-file');
    backdrop.querySelector('#sync-import-btn').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || ''));
          if (!parsed || typeof parsed !== 'object' || (typeof parsed.stars !== 'number' && !parsed.topics)) {
            throw new Error('That file does not look like a Little Big Math backup.');
          }
          applyCloudPayload(parsed, false);
          scheduleCloudSync();
          setModalStatus(`Yay! Loaded your stars — total: ★ ${getTotalStars().toLocaleString('en-US')}.`, 'ok');
          renderSyncModalBody();
        } catch (err) {
          setModalStatus(err.message || 'Could not read that backup file.', 'err');
        }
      };
      reader.readAsText(file);
    });

    syncModalEl = backdrop;
    return backdrop;
  }

  function setModalStatus(text, kind = 'info') {
    const el = document.getElementById('sync-status-msg');
    if (!el) return;
    if (!text) {
      el.hidden = true;
      el.textContent = '';
      return;
    }
    el.hidden = false;
    el.className = `sync-status-msg is-${kind}`;
    el.textContent = text;
  }

  function buildAvatarPickerHtml(currentAvatar) {
    return `
      <div class="avatar-picker-wrap">
        <p class="avatar-picker-label">Pick your math buddy:</p>
        <div class="avatar-picker" role="group" aria-label="Choose your avatar">
          ${AVATARS.map(
            emoji =>
              `<button type="button" class="avatar-btn" data-avatar="${emoji}" aria-pressed="${String(
                emoji === currentAvatar
              )}" aria-label="Choose ${emoji}">${emoji}</button>`
          ).join('')}
        </div>
      </div>
    `;
  }

  function wireAvatarPicker(container) {
    const picker = container.querySelector('.avatar-picker');
    if (!picker) return;
    picker.addEventListener('click', e => {
      const btn = e.target.closest('.avatar-btn[data-avatar]');
      if (!btn) return;
      const chosen = btn.dataset.avatar;
      setAvatar(chosen);
      picker.querySelectorAll('.avatar-btn').forEach(b => {
        b.setAttribute('aria-pressed', String(b.dataset.avatar === chosen));
      });
      const heroEl = container.querySelector('#sync-avatar-hero');
      if (heroEl) heroEl.textContent = chosen;
    });
  }

  function renderSyncModalBody(pendingNewCode = '') {
    const body = document.getElementById('sync-modal-body');
    if (!body) return;
    const code = getSyncCode();
    const activeAvatar = getAvatar();

    if (code) {
      const displayAvatar = activeAvatar || avatarForCode(code);
      body.innerHTML = `
        <p class="sync-intro">You’re signed in! Every star you earn is saved safely with your <strong>Secret Pass</strong>:</p>
        <div class="sync-code-display">
          <div class="sync-code-left">
            <span class="sync-avatar-hero" id="sync-avatar-hero" aria-hidden="true">${escapeHtml(displayAvatar)}</span>
            <code id="sync-code-value">${escapeHtml(code)}</code>
          </div>
          <button type="button" class="primary" id="sync-copy-btn">📋 Copy pass</button>
        </div>
        ${buildAvatarPickerHtml(displayAvatar)}
        <p class="sync-tip">💡 Type this same Secret Pass on your iPad, tablet, or computer to share all your stars!</p>
        <p class="sync-meta-line">${escapeHtml(formatSyncTime(getLastSyncedAt()))}</p>
        <div class="sync-connected-actions">
          <button type="button" class="nav-pill-btn" id="sync-now-btn">🔄 Check for new stars</button>
          <button type="button" class="reset-progress-btn" id="sync-disconnect-btn">👋 Sign out here</button>
        </div>
      `;

      wireAvatarPicker(body);

      body.querySelector('#sync-copy-btn').addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(code);
          setModalStatus(`Copied ${code}! Keep it somewhere safe or type it on another device.`, 'ok');
        } catch (_) {
          setModalStatus(`Your Secret Pass is ${code}. Write it down so you don’t forget!`, 'info');
        }
      });

      body.querySelector('#sync-now-btn').addEventListener('click', async () => {
        setModalStatus('Checking for new stars…', 'info');
        try {
          await pushAndMergeCloud(code, 'merge');
          setModalStatus(`All caught up! You have ★ ${getTotalStars().toLocaleString('en-US')} stars.`, 'ok');
          renderSyncModalBody();
        } catch (err) {
          setModalStatus(err.message, 'err');
        }
      });

      body.querySelector('#sync-disconnect-btn').addEventListener('click', () => {
        setSyncCode('');
        syncState = 'idle';
        updateSyncPillButtons();
        setModalStatus('Signed out on this device. Don’t worry—your stars are still safe!', 'info');
        renderSyncModalBody();
      });
      return;
    }

    body.innerHTML = `
      <ol class="sync-steps" aria-label="How Secret Passes work">
        <li><span class="sync-step-badge" aria-hidden="true">1</span><span><strong>Pick a buddy &amp; get a Secret Pass</strong> like <b>PANDA-4829</b> (no password!)</span></li>
        <li><span class="sync-step-badge" aria-hidden="true">2</span><span><strong>Write it down</strong> or ask a grown-up to save it</span></li>
        <li><span class="sync-step-badge" aria-hidden="true">3</span><span><strong>Type it on any device</strong> so your iPad &amp; computer share your stars!</span></li>
      </ol>
      ${buildAvatarPickerHtml(activeAvatar)}
      <div class="sync-create-box">
        <button type="button" class="primary sync-full-btn" id="sync-create-btn">✨ Make My Secret Pass</button>
      </div>
      <div class="sync-divider"><span>Already have a Secret Pass?</span></div>
      <form id="sync-connect-form" class="sync-connect-form">
        <input id="sync-code-input" type="text" autocomplete="off" spellcheck="false" placeholder="e.g. PANDA-4829" value="${escapeHtml(pendingNewCode)}" aria-label="Your Secret Pass">
        <button type="submit" class="primary">🚀 Load My Stars</button>
      </form>
      ${
        pendingNewCode
          ? `<div class="sync-create-custom-wrap"><button type="button" class="nav-pill-btn" id="sync-create-custom-btn">✨ Start a brand-new pass called <strong>${escapeHtml(pendingNewCode)}</strong></button></div>`
          : ''
      }
    `;

    wireAvatarPicker(body);

    body.querySelector('#sync-create-btn').addEventListener('click', async () => {
      const newCode = generateFriendlyCode();
      if (!getAvatar()) setAvatar(avatarForCode(newCode));
      setModalStatus(`Making your Secret Pass ${newCode}…`, 'info');
      try {
        await pushAndMergeCloud(newCode, 'merge');
        setSyncCode(newCode);
        updateSyncPillButtons();
        setModalStatus(`Woohoo! Your Secret Pass is ${newCode} — write it down or tap Copy!`, 'ok');
        renderSyncModalBody();
      } catch (err) {
        setModalStatus(err.message, 'err');
      }
    });

    const customBtn = body.querySelector('#sync-create-custom-btn');
    if (customBtn) {
      customBtn.addEventListener('click', async () => {
        if (!getAvatar()) setAvatar(avatarForCode(pendingNewCode));
        setModalStatus(`Making your Secret Pass ${pendingNewCode}…`, 'info');
        try {
          await pushAndMergeCloud(pendingNewCode, 'merge');
          setSyncCode(pendingNewCode);
          updateSyncPillButtons();
          setModalStatus(`Woohoo! Your Secret Pass ${pendingNewCode} is ready!`, 'ok');
          renderSyncModalBody();
        } catch (err) {
          setModalStatus(err.message, 'err');
        }
      });
    }

    body.querySelector('#sync-connect-form').addEventListener('submit', async e => {
      e.preventDefault();
      const input = body.querySelector('#sync-code-input');
      const codeVal = normalizeSyncCode(input.value);
      if (!isValidSyncCode(codeVal)) {
        setModalStatus('A Secret Pass uses letters and numbers like PANDA-4829 (at least 4 characters).', 'err');
        input.focus();
        return;
      }
      setModalStatus(`Looking for ${codeVal}…`, 'info');
      try {
        const lookup = await checkCloudCode(codeVal);
        if (!lookup || !lookup.exists) {
          setModalStatus(`We didn’t find "${codeVal}" yet! Check the spelling, or tap below to start a brand-new pass with it.`, 'info');
          renderSyncModalBody(codeVal);
          return;
        }
        await pushAndMergeCloud(codeVal, 'merge');
        setSyncCode(codeVal);
        updateSyncPillButtons();
        setModalStatus(`Welcome back! Loaded ★ ${getTotalStars().toLocaleString('en-US')} stars from ${codeVal}.`, 'ok');
        renderSyncModalBody();
      } catch (err) {
        setModalStatus(err.message, 'err');
      }
    });
  }

  function openSyncModal() {
    const modal = ensureSyncModal();
    setModalStatus('');
    renderSyncModalBody();
    modal.hidden = false;
    const focusTarget = modal.querySelector('#sync-code-input, #sync-copy-btn, #sync-close-btn');
    if (focusTarget) focusTarget.focus();
  }

  function closeSyncModal() {
    if (syncModalEl) syncModalEl.hidden = true;
  }

  window.MathProgress = {
    loadProgress,
    saveProgress,
    getTotalStars,
    getTopicRecord,
    recordSolve,
    recordVisit,
    resetAllProgress,
    getSyncCode,
    openSyncModal,
    syncNow: () => {
      const code = getSyncCode();
      return code ? pushAndMergeCloud(code, 'merge') : Promise.resolve(null);
    }
  };

  const currentFile = (location.pathname.split('/').pop() || 'index.html').toLowerCase();

  // Place the kid-friendly Secret Pass button right beside the stars earned on every page
  mountStarsSyncButton();

  // ---------- PWA Service Worker Registration & Install Prompt ----------
  let deferredInstallPrompt = null;
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // =========================================================================
  // HOME PAGE (index.html): Render Per-Topic & Per-Adventure Progress
  // =========================================================================
  const adventuresContainer = document.querySelector('.adventures');
  if (adventuresContainer) {
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      deferredInstallPrompt = e;
      renderHomeProgress();
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      renderHomeProgress();
    });

    function renderHomeProgress() {
      const data = loadProgress();
      const totalStars = getTotalStars();
      const allChipLinks = Array.from(adventuresContainer.querySelectorAll('.chips a[href]'));
      const totalTopicsCount = allChipLinks.length;
      let solvedTopicsCount = 0;

      // 1. Annotate every topic chip with its star count
      allChipLinks.forEach(link => {
        const href = link.getAttribute('href') || '';
        const rec = data.topics[href];
        const count = rec && rec.solved > 0 ? rec.solved : 0;
        if (count > 0) solvedTopicsCount++;

        link.classList.toggle('chip-solved', count > 0);
        let badge = link.querySelector('.chip-star-badge');
        if (count > 0) {
          if (!badge) {
            badge = document.createElement('span');
            badge.className = 'chip-star-badge';
            link.appendChild(badge);
          }
          badge.textContent = `★ ${count}`;
          badge.setAttribute('aria-label', `${count} ${count === 1 ? 'star' : 'stars'} earned in this topic`);
        } else if (badge) {
          badge.remove();
        }
      });

      // 2. Annotate each Adventure card with topics explored & stars earned
      Array.from(adventuresContainer.querySelectorAll('.adventure')).forEach(card => {
        const chipLinks = Array.from(card.querySelectorAll('.chips a[href]'));
        const totalInAdv = chipLinks.length;
        let solvedInAdv = 0;
        let starsInAdv = 0;

        chipLinks.forEach(link => {
          const href = link.getAttribute('href') || '';
          const rec = data.topics[href];
          if (rec && rec.solved > 0) {
            solvedInAdv++;
            starsInAdv += rec.solved;
          }
        });

        const textWrap = card.querySelector('.adventure-text strong');
        if (textWrap) {
          let pill = textWrap.querySelector('.adventure-progress-pill');
          if (!pill) {
            pill = document.createElement('span');
            pill.className = 'adventure-progress-pill';
            textWrap.appendChild(pill);
          }
          const isComplete = totalInAdv > 0 && solvedInAdv === totalInAdv;
          pill.classList.toggle('is-complete', isComplete);
          pill.classList.toggle('has-progress', solvedInAdv > 0);
          pill.innerHTML =
            `${isComplete ? '✓ ' : ''}${solvedInAdv}/${totalInAdv} topics` +
            (starsInAdv > 0 ? ` · ★ ${starsInAdv}` : '');
        }
      });

      // 3. Render or update the Home Progress Dashboard banner
      let dashboard = document.getElementById('home-progress-dashboard');
      if (!dashboard) {
        dashboard = document.createElement('section');
        dashboard.id = 'home-progress-dashboard';
        dashboard.className = 'home-progress-dashboard';
        dashboard.setAttribute('aria-label', 'Your learning progress');
        adventuresContainer.insertAdjacentElement('beforebegin', dashboard);
      }

      const pct = totalTopicsCount > 0 ? Math.round((solvedTopicsCount / totalTopicsCount) * 100) : 0;
      const lv = data.lastVisited;
      const safeHref = lv && typeof lv.href === 'string' && /^[a-z0-9-]+\.html(?:#[A-Za-z0-9_-]+)?$/.test(lv.href) ? lv.href : '';
      const resumeHtml = safeHref
        ? `<a class="resume-btn" href="${escapeHtml(safeHref)}">` +
          `<span aria-hidden="true">${escapeHtml(lv.topicIcon)}</span> ` +
          `<span>Continue <strong>${escapeHtml(lv.topicTitle)}</strong> <small>(${escapeHtml(lv.adventureTitle)})</small></span> ` +
          `<span aria-hidden="true">→</span>` +
          `</a>`
        : '';

      const installHtml = deferredInstallPrompt
        ? `<button type="button" class="nav-pill-btn" id="pwa-install-btn">📲 Install app</button>`
        : '';

      dashboard.innerHTML = `
        <div class="dashboard-stats">
          <div class="dashboard-stat-main">
            <span class="dashboard-badge-icon" aria-hidden="true">🏆</span>
            <div>
              <strong>${solvedTopicsCount} of ${totalTopicsCount} topics explored (${pct}%)</strong>
              <span>Total stars earned: <b>★ ${totalStars.toLocaleString('en-US')}</b> · Solve problems in any topic to earn stars!</span>
            </div>
          </div>
          <div class="dashboard-bar-wrap" aria-label="${solvedTopicsCount} of ${totalTopicsCount} topics explored">
            <div class="dashboard-bar-fill" style="width:${pct}%"></div>
          </div>
        </div>
        <div class="dashboard-actions">
          ${resumeHtml}
          ${installHtml}
          ${
            totalStars > 0 || solvedTopicsCount > 0
              ? `<button type="button" class="reset-progress-btn" id="reset-progress-btn">Reset progress</button>`
              : ''
          }
        </div>
      `;

      const installBtn = document.getElementById('pwa-install-btn');
      if (installBtn && deferredInstallPrompt) {
        installBtn.addEventListener('click', async () => {
          const promptEvt = deferredInstallPrompt;
          deferredInstallPrompt = null;
          promptEvt.prompt();
          try {
            await promptEvt.userChoice;
          } catch (_) {}
          renderHomeProgress();
        });
      }

      let resetModalEl = document.getElementById('reset-modal');
      function closeResetModal() {
        if (resetModalEl) resetModalEl.hidden = true;
      }
      function openResetModal() {
        if (!resetModalEl) {
          resetModalEl = document.createElement('div');
          resetModalEl.id = 'reset-modal';
          resetModalEl.className = 'sync-modal-backdrop';
          resetModalEl.setAttribute('role', 'dialog');
          resetModalEl.setAttribute('aria-modal', 'true');
          resetModalEl.setAttribute('aria-labelledby', 'reset-modal-title');
          resetModalEl.hidden = true;
          document.body.appendChild(resetModalEl);
          resetModalEl.addEventListener('click', e => {
            if (e.target === resetModalEl) closeResetModal();
          });
          document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && resetModalEl && !resetModalEl.hidden) closeResetModal();
          });
        }

        const activeCode = getSyncCode();
        const starCount = getTotalStars();
        const starText = `${starCount.toLocaleString('en-US')} ${starCount === 1 ? 'star' : 'stars'}`;
        const cloudNote = activeCode
          ? `<p class="reset-modal-note">☁️ This will also clear the saved stars for your Secret Pass <strong>${escapeHtml(activeCode)}</strong>.</p>`
          : '';

        resetModalEl.innerHTML = `
          <div class="sync-modal-card reset-modal-card">
            <div class="sync-modal-header">
              <h2 id="reset-modal-title">🌱 Start fresh?</h2>
              <button type="button" class="sync-close-btn" id="reset-close-btn" aria-label="Close">×</button>
            </div>
            <p class="sync-intro">This will clear your <strong>★ ${escapeHtml(starText)}</strong> and topic badges back to 0 so you can begin again.</p>
            ${cloudNote}
            <div class="reset-modal-actions">
              <button type="button" class="primary" id="reset-cancel-btn">Keep my stars</button>
              <button type="button" class="danger-btn" id="reset-confirm-btn">Yes, start fresh</button>
            </div>
          </div>
        `;

        resetModalEl.querySelector('#reset-close-btn').addEventListener('click', closeResetModal);
        resetModalEl.querySelector('#reset-cancel-btn').addEventListener('click', closeResetModal);
        resetModalEl.querySelector('#reset-confirm-btn').addEventListener('click', () => {
          closeResetModal();
          resetAllProgress();
          updateStarIndicators(0);
          if (activeCode) {
            deleteCloudProgress(activeCode);
          }
          renderHomeProgress();
        });

        resetModalEl.hidden = false;
        const cancelBtn = resetModalEl.querySelector('#reset-cancel-btn');
        if (cancelBtn) cancelBtn.focus();
      }

      const resetBtn = document.getElementById('reset-progress-btn');
      if (resetBtn) {
        resetBtn.addEventListener('click', openResetModal);
      }
    }

    onProgressUpdated = renderHomeProgress;
    renderHomeProgress();

    // Auto-sync on home load if a sync code is active
    const initialCode = getSyncCode();
    if (initialCode) {
      pushAndMergeCloud(initialCode, 'merge').catch(() => {});
    }
    return;
  }

  // =========================================================================
  // ADVENTURE PAGES: Streamlined Navigation + Per-Topic Progress Tracking
  // =========================================================================
  const practice = document.querySelector('.practice');
  const topicGroups = document.querySelector('.topic-groups');
  const sectionHeading = practice ? practice.querySelector('.section-heading') : null;
  const workspace = document.querySelector('.workspace');
  if (!practice || !topicGroups || !workspace) return;

  const topicButtons = Array.from(topicGroups.querySelectorAll('.topic[data-topic]'));
  if (!topicButtons.length) return;

  const reducedMotion = () =>
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const smoothScrollTo = el => {
    if (!el || typeof el.scrollIntoView !== 'function') return;
    el.scrollIntoView({
      behavior: reducedMotion() ? 'instant' : 'smooth',
      block: 'start'
    });
  };

  // 1. Enhance topbar with a quick Adventure Switcher
  const topbarRight = document.querySelector('.topbar-right');
  if (topbarRight && !topbarRight.querySelector('.adventure-switcher')) {
    const switcher = document.createElement('select');
    switcher.className = 'adventure-switcher';
    switcher.setAttribute('aria-label', 'Switch adventure');
    ADVENTURES.forEach(adv => {
      const opt = document.createElement('option');
      opt.value = adv.href;
      opt.textContent = adv.label;
      if (adv.href.toLowerCase() === currentFile) opt.selected = true;
      switcher.appendChild(opt);
    });
    switcher.addEventListener('change', () => {
      if (switcher.value) location.href = switcher.value;
    });
    topbarRight.insertBefore(switcher, topbarRight.firstChild);
  }

  // 2. Build metadata for each topic button & group
  const groupsMeta = Array.from(topicGroups.querySelectorAll('.topic-group')).map(groupEl => {
    const titleEl = groupEl.querySelector('.topic-group-title');
    const smallEl = titleEl ? titleEl.querySelector('small') : null;
    let groupTitle = titleEl ? titleEl.textContent : 'Topics';
    if (smallEl) {
      groupTitle = groupTitle.replace(smallEl.textContent, '').trim();
    }
    const items = Array.from(groupEl.querySelectorAll('.topic[data-topic]')).map(btn => {
      const key = btn.dataset.topic;
      const iconEl = btn.querySelector('.topic-icon');
      const strongEl = btn.querySelector('strong');
      const icon = iconEl ? iconEl.textContent.trim() : '✦';
      const name = strongEl ? strongEl.textContent.trim() : key;
      return { key, icon, name, btn, groupTitle };
    });
    return { groupTitle, items };
  });

  const flatTopics = groupsMeta.flatMap(g => g.items);

  // 3. Create the Workspace Navigation Bar right above .workspace
  const navBar = document.createElement('nav');
  navBar.className = 'workspace-nav';
  navBar.setAttribute('aria-label', 'Topic navigation');

  const escAttr = str =>
    String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const optionsHtml = groupsMeta
    .map(
      g =>
        `<optgroup label="${escAttr(g.groupTitle)}">` +
        g.items
          .map(
            item =>
              `<option value="${escAttr(item.key)}" data-base-label="${escAttr(`${item.icon} ${item.name}`)}">${escAttr(item.icon)} ${escAttr(item.name)}</option>`
          )
          .join('') +
        `</optgroup>`
    )
    .join('');

  const stripHtml = flatTopics
    .map(
      item =>
        `<button type="button" class="strip-chip" data-strip-topic="${escAttr(item.key)}">` +
        `<span aria-hidden="true">${escAttr(item.icon)}</span> <span class="strip-chip-name">${escAttr(item.name)}</span>` +
        `<span class="strip-chip-stars" hidden></span>` +
        `</button>`
    )
    .join('');

  navBar.innerHTML = `
    <div class="workspace-nav-top">
      <button type="button" class="back-to-topics-btn" id="toggle-topics-btn" aria-expanded="true">
        <span class="back-to-topics-icon" aria-hidden="true">⊞</span>
        <span id="toggle-topics-label">All topics</span>
        <span class="topic-count-badge" id="adventure-topic-progress-badge">${flatTopics.length}</span>
      </button>
      <div class="quick-topic-picker">
        <label for="quick-topic-select" class="sr-only">Current topic</label>
        <select id="quick-topic-select" class="quick-topic-select" aria-label="Jump to topic">
          ${optionsHtml}
        </select>
      </div>
      <div class="workspace-nav-actions">
        <button type="button" class="nav-pill-btn" id="prev-topic-btn" aria-label="Previous topic" title="Previous topic">‹ Prev</button>
        <button type="button" class="nav-pill-btn" id="next-topic-btn" aria-label="Next topic" title="Next topic">Next ›</button>
        <button type="button" class="nav-pill-btn surprise-pill" id="workspace-mix-btn" title="Pick a random topic">🎲 Surprise me</button>
      </div>
    </div>
    <div class="quick-topic-strip" id="quick-topic-strip" role="list" aria-label="Quick topic switcher">
      ${stripHtml}
    </div>
  `;

  topicGroups.insertAdjacentElement('afterend', navBar);

  // 4. Add inline "← All topics" + per-topic star badge inside .problem-card .card-top
  const problemCardTop = workspace.querySelector('.problem-card .card-top');
  let inlineTopicStarsEl = null;
  if (problemCardTop) {
    const captionEl = problemCardTop.querySelector('#topic-caption');
    if (captionEl) {
      const leftWrap = document.createElement('div');
      leftWrap.className = 'card-top-left';
      const inlineBackBtn = document.createElement('button');
      inlineBackBtn.type = 'button';
      inlineBackBtn.className = 'inline-topics-btn';
      inlineBackBtn.innerHTML = '← All topics';
      inlineBackBtn.title = 'Show all topics in this adventure';
      inlineBackBtn.addEventListener('click', () => setTopicsOpen(true, true));

      inlineTopicStarsEl = document.createElement('span');
      inlineTopicStarsEl.className = 'current-topic-stars';
      inlineTopicStarsEl.id = 'current-topic-stars';

      captionEl.parentNode.insertBefore(leftWrap, captionEl);
      leftWrap.appendChild(inlineBackBtn);
      leftWrap.appendChild(captionEl);
      leftWrap.appendChild(inlineTopicStarsEl);
    }
  }

  const solidControls = document.querySelector('#solid-explorer .shape-controls');
  if (solidControls) {
    const inlineSolidBack = document.createElement('button');
    inlineSolidBack.type = 'button';
    inlineSolidBack.className = 'inline-topics-btn';
    inlineSolidBack.innerHTML = '← All topics';
    inlineSolidBack.addEventListener('click', () => setTopicsOpen(true, true));
    solidControls.insertBefore(inlineSolidBack, solidControls.firstChild);
  }

  // Add "Back to problem ↓" button in .section-heading when topics are expanded
  if (sectionHeading) {
    const rightGroup = document.createElement('div');
    rightGroup.className = 'section-heading-actions';
    const existingMix = sectionHeading.querySelector('#mix-button');
    const closeHeadingBtn = document.createElement('button');
    closeHeadingBtn.type = 'button';
    closeHeadingBtn.className = 'jump-workspace-btn';
    closeHeadingBtn.innerHTML = 'Back to problem ↓';
    closeHeadingBtn.addEventListener('click', () => setTopicsOpen(false, true));
    if (existingMix) {
      sectionHeading.insertBefore(rightGroup, existingMix);
      rightGroup.appendChild(existingMix);
    } else {
      sectionHeading.appendChild(rightGroup);
    }
    rightGroup.appendChild(closeHeadingBtn);
  }

  const toggleBtn = document.getElementById('toggle-topics-btn');
  const toggleLabel = document.getElementById('toggle-topics-label');
  const advProgressBadge = document.getElementById('adventure-topic-progress-badge');
  const quickSelect = document.getElementById('quick-topic-select');
  const quickStrip = document.getElementById('quick-topic-strip');
  const prevTopicBtn = document.getElementById('prev-topic-btn');
  const nextTopicBtn = document.getElementById('next-topic-btn');
  const workspaceMixBtn = document.getElementById('workspace-mix-btn');

  function getActiveTopicKey() {
    const pressed = topicButtons.find(b => b.getAttribute('aria-pressed') === 'true');
    if (pressed) return pressed.dataset.topic;
    const hash = decodeURIComponent(location.hash.slice(1));
    if (hash && flatTopics.some(t => t.key === hash)) return hash;
    return flatTopics[0].key;
  }

  function getActiveDifficulty() {
    const diffSelect = document.getElementById('difficulty');
    return diffSelect ? diffSelect.value : 'easy';
  }

  function renderAdventureProgressBadges() {
    const data = loadProgress();
    const activeKey = getActiveTopicKey();
    let solvedInAdventure = 0;

    flatTopics.forEach(item => {
      const rec = getTopicRecord(data, currentFile, item.key);
      const count = rec.solved || 0;
      if (count > 0) solvedInAdventure++;

      // 1. Badge on .topic card in .topic-groups
      item.btn.classList.toggle('topic-solved', count > 0);
      let cardBadge = item.btn.querySelector('.topic-star-badge');
      if (count > 0) {
        if (!cardBadge) {
          cardBadge = document.createElement('span');
          cardBadge.className = 'topic-star-badge';
          item.btn.appendChild(cardBadge);
        }
        cardBadge.textContent = `★ ${count}`;
        cardBadge.setAttribute('aria-label', `${count} stars earned in ${item.name}`);
      } else if (cardBadge) {
        cardBadge.remove();
      }

      // 2. Badge on .strip-chip in .quick-topic-strip
      if (quickStrip) {
        const chip = quickStrip.querySelector(`[data-strip-topic="${item.key}"]`);
        if (chip) {
          chip.classList.toggle('strip-chip-solved', count > 0);
          const starSpan = chip.querySelector('.strip-chip-stars');
          if (starSpan) {
            if (count > 0) {
              starSpan.hidden = false;
              starSpan.textContent = `★${count}`;
            } else {
              starSpan.hidden = true;
              starSpan.textContent = '';
            }
          }
        }
      }

      // 3. Option text in <select id="quick-topic-select">
      if (quickSelect) {
        const opt = quickSelect.querySelector(`option[value="${item.key}"]`);
        if (opt) {
          const base = opt.getAttribute('data-base-label') || `${item.icon} ${item.name}`;
          opt.textContent = count > 0 ? `${base} (★ ${count})` : base;
        }
      }
    });

    // 4. Update "All topics" button badge (e.g. "4/16 ✓")
    if (advProgressBadge) {
      advProgressBadge.textContent =
        solvedInAdventure > 0 ? `${solvedInAdventure}/${flatTopics.length} ✓` : `${flatTopics.length}`;
    }

    // 5. Update inline current topic star counter inside .problem-card
    if (inlineTopicStarsEl) {
      const activeRec = getTopicRecord(data, currentFile, activeKey);
      const c = activeRec.solved || 0;
      inlineTopicStarsEl.textContent = c > 0 ? `★ ${c} earned here` : '☆ 0 earned here';
      inlineTopicStarsEl.classList.toggle('has-earned', c > 0);
    }
  }

  function syncActiveTopicUI() {
    const activeKey = getActiveTopicKey();
    const activeMeta = flatTopics.find(t => t.key === activeKey);
    if (activeMeta) {
      recordVisit(currentFile, activeKey, activeMeta.name, activeMeta.icon);
    }
    if (quickSelect && quickSelect.value !== activeKey) {
      quickSelect.value = activeKey;
    }
    if (quickStrip) {
      quickStrip.querySelectorAll('.strip-chip').forEach(chip => {
        const isCurrent = chip.dataset.stripTopic === activeKey;
        chip.setAttribute('aria-pressed', String(isCurrent));
        if (isCurrent && typeof chip.scrollIntoView === 'function') {
          chip.scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'center' });
        }
      });
    }
    renderAdventureProgressBadges();
  }

  function setTopicsOpen(open, shouldScroll = false) {
    practice.classList.toggle('topics-collapsed', !open);
    document.body.classList.toggle('topics-collapsed-body', !open);
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-expanded', String(open));
      toggleBtn.classList.toggle('is-open', open);
    }
    if (toggleLabel) {
      toggleLabel.textContent = open ? 'Hide topic grid' : 'All topics';
    }
    if (shouldScroll) {
      if (open) {
        smoothScrollTo(sectionHeading || topicGroups);
      } else {
        smoothScrollTo(navBar);
      }
    }
  }

  let suppressTopicClickScroll = false;

  function activateTopicByKey(key, collapseAfter = true, scrollAfter = false) {
    const target = flatTopics.find(t => t.key === key);
    if (!target) return;
    suppressTopicClickScroll = !scrollAfter;
    target.btn.click();
    suppressTopicClickScroll = false;
    syncActiveTopicUI();
    if (collapseAfter) {
      setTopicsOpen(false, scrollAfter);
    }
  }

  // Intercept star increments when any adventure script saves to 'little-big-math-stars'
  let trackedStars = getTotalStars();
  try {
    const origSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === STORAGE_STARS_KEY && !internalStarWrite) {
        const rawNext = Number(value) || 0;
        const adjusted = cloudStarDelta > 0 ? rawNext + cloudStarDelta : rawNext;
        origSetItem.call(this, key, String(adjusted));
        if (adjusted !== rawNext) {
          updateStarIndicators(adjusted);
        }
        if (adjusted > trackedStars) {
          trackedStars = adjusted;
          const activeKey = getActiveTopicKey();
          recordSolve(currentFile, activeKey, getActiveDifficulty());
          renderAdventureProgressBadges();
          scheduleCloudSync();
        } else {
          trackedStars = adjusted;
        }
        return;
      }
      origSetItem.call(this, key, value);
      if (key === STORAGE_STARS_KEY && internalStarWrite) {
        trackedStars = Number(value) || 0;
      }
    };
  } catch (_) {}

  // Clear aria-invalid when the learner edits or changes an answer field
  const answerFieldsEl = document.getElementById('answer-fields');
  if (answerFieldsEl) {
    const clearInvalid = e => {
      const target = e.target;
      if (target && target.getAttribute && target.getAttribute('aria-invalid') === 'true') {
        target.setAttribute('aria-invalid', 'false');
      }
      const field = target && target.closest ? target.closest('.choice-field[aria-invalid="true"]') : null;
      if (field) field.setAttribute('aria-invalid', 'false');
    };
    answerFieldsEl.addEventListener('input', clearInvalid);
    answerFieldsEl.addEventListener('change', clearInvalid);
  }

  // Event listeners
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      const currentlyOpen = !practice.classList.contains('topics-collapsed');
      setTopicsOpen(!currentlyOpen, true);
    });
  }

  if (quickSelect) {
    quickSelect.addEventListener('change', () => {
      activateTopicByKey(quickSelect.value, true, false);
    });
  }

  if (quickStrip) {
    quickStrip.addEventListener('click', e => {
      const chip = e.target.closest('[data-strip-topic]');
      if (!chip) return;
      activateTopicByKey(chip.dataset.stripTopic, true, false);
    });
  }

  if (prevTopicBtn) {
    prevTopicBtn.addEventListener('click', () => {
      const activeKey = getActiveTopicKey();
      const idx = flatTopics.findIndex(t => t.key === activeKey);
      const prevIdx = (idx - 1 + flatTopics.length) % flatTopics.length;
      activateTopicByKey(flatTopics[prevIdx].key, true, false);
    });
  }

  if (nextTopicBtn) {
    nextTopicBtn.addEventListener('click', () => {
      const activeKey = getActiveTopicKey();
      const idx = flatTopics.findIndex(t => t.key === activeKey);
      const nextIdx = (idx + 1) % flatTopics.length;
      activateTopicByKey(flatTopics[nextIdx].key, true, false);
    });
  }

  if (workspaceMixBtn) {
    workspaceMixBtn.addEventListener('click', () => {
      const origMix = document.getElementById('mix-button');
      if (origMix) origMix.click();
      setTimeout(() => {
        syncActiveTopicUI();
        setTopicsOpen(false, false);
      }, 0);
    });
  }

  topicButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const shouldScroll = !suppressTopicClickScroll;
      setTimeout(() => {
        syncActiveTopicUI();
        setTopicsOpen(false, shouldScroll);
      }, 0);
    });
  });

  const observer = new MutationObserver(() => syncActiveTopicUI());
  topicButtons.forEach(btn =>
    observer.observe(btn, { attributes: true, attributeFilter: ['aria-pressed'] })
  );
  window.addEventListener('hashchange', () => {
    setTimeout(() => {
      syncActiveTopicUI();
      if (location.hash.length > 1) setTopicsOpen(false, false);
    }, 0);
  });

  onProgressUpdated = renderAdventureProgressBadges;
  syncActiveTopicUI();
  const hasInitialHash = location.hash.length > 1;
  setTopicsOpen(!hasInitialHash, false);

  const initialCode = getSyncCode();
  if (initialCode) {
    pushAndMergeCloud(initialCode, 'merge').catch(() => {});
  }
})();
