/**
 * Cloudflare Pages Function: /api/progress
 * Stores and merges Little Big Math learner progress in Workers KV (binding: MATH_PROGRESS).
 *
 * Supported methods:
 *   GET    /api/progress?code=SUNNY-4281   -> Fetch saved progress for a sync code
 *   PUT    /api/progress                   -> Merge (default) or replace progress for a sync code
 *   DELETE /api/progress?code=SUNNY-4281   -> Clear saved progress for a sync code
 *   OPTIONS /api/progress                  -> CORS preflight
 */

const CODE_REGEX = /^[A-Z0-9][A-Z0-9-]{2,30}[A-Z0-9]$/;
const MAX_BODY_BYTES = 64 * 1024;
const MAX_TOPICS = 200;

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}

function normalizeCode(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().replace(/\s+/g, '-');
}

function isValidCode(code) {
  return CODE_REGEX.test(code);
}

function clampInt(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(1000000, Math.floor(num));
}

function sanitizeLastVisited(lv) {
  if (!lv || typeof lv !== 'object') return null;
  const href = typeof lv.href === 'string' && /^[a-z0-9-]+\.html(?:#[A-Za-z0-9_-]+)?$/.test(lv.href) ? lv.href : '';
  if (!href) return null;
  return {
    href,
    pageFile: typeof lv.pageFile === 'string' ? lv.pageFile.slice(0, 60) : '',
    topicKey: typeof lv.topicKey === 'string' ? lv.topicKey.slice(0, 60) : '',
    topicTitle: typeof lv.topicTitle === 'string' ? lv.topicTitle.slice(0, 80) : '',
    topicIcon: typeof lv.topicIcon === 'string' ? lv.topicIcon.slice(0, 12) : '✦',
    adventureTitle: typeof lv.adventureTitle === 'string' ? lv.adventureTitle.slice(0, 80) : '',
    timestamp: clampInt(lv.timestamp)
  };
}

function sanitizeAvatar(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, 12);
}

function sanitizeProgress(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const topics = {};
  const rawTopics = src.topics && typeof src.topics === 'object' ? src.topics : {};
  let count = 0;

  for (const [id, rec] of Object.entries(rawTopics)) {
    if (count >= MAX_TOPICS) break;
    if (!/^[a-z0-9-]+\.html#[A-Za-z0-9_-]+$/.test(id)) continue;
    if (!rec || typeof rec !== 'object') continue;
    const rawLevels = rec.levels && typeof rec.levels === 'object' ? rec.levels : {};
    const easy = clampInt(rawLevels.easy);
    const medium = clampInt(rawLevels.medium);
    const large = clampInt(rawLevels.large);
    const solved = Math.max(clampInt(rec.solved), easy + medium + large);
    if (solved === 0 && !rec.lastSolvedAt) continue;
    topics[id] = {
      solved,
      levels: { easy, medium, large },
      lastSolvedAt: rec.lastSolvedAt ? clampInt(rec.lastSolvedAt) : null
    };
    count++;
  }

  const topicSum = Object.values(topics).reduce((acc, t) => acc + t.solved, 0);
  const stars = Math.max(clampInt(src.stars), topicSum);

  return {
    stars,
    avatar: sanitizeAvatar(src.avatar),
    avatarUpdatedAt: clampInt(src.avatarUpdatedAt),
    topics,
    lastVisited: sanitizeLastVisited(src.lastVisited),
    updatedAt: clampInt(src.updatedAt) || Date.now()
  };
}

function mergeProgress(existing, incoming) {
  const a = sanitizeProgress(existing);
  const b = sanitizeProgress(incoming);
  const topics = {};
  const keys = new Set([...Object.keys(a.topics), ...Object.keys(b.topics)]);

  for (const id of keys) {
    const ta = a.topics[id];
    const tb = b.topics[id];
    if (ta && tb) {
      const easy = Math.max(ta.levels.easy, tb.levels.easy);
      const medium = Math.max(ta.levels.medium, tb.levels.medium);
      const large = Math.max(ta.levels.large, tb.levels.large);
      const solved = Math.max(ta.solved, tb.solved, easy + medium + large);
      const lastSolvedAt = Math.max(ta.lastSolvedAt || 0, tb.lastSolvedAt || 0) || null;
      topics[id] = { solved, levels: { easy, medium, large }, lastSolvedAt };
    } else {
      topics[id] = ta || tb;
    }
  }

  const topicSum = Object.values(topics).reduce((acc, t) => acc + t.solved, 0);
  const stars = Math.max(a.stars, b.stars, topicSum);

  let lastVisited = a.lastVisited;
  if (b.lastVisited && (!a.lastVisited || (b.lastVisited.timestamp || 0) >= (a.lastVisited.timestamp || 0))) {
    lastVisited = b.lastVisited;
  }

  let avatar = a.avatar || '';
  let avatarUpdatedAt = a.avatarUpdatedAt || 0;
  if (b.avatar && (!avatar || (b.avatarUpdatedAt || 0) >= avatarUpdatedAt)) {
    avatar = b.avatar;
    avatarUpdatedAt = b.avatarUpdatedAt || Date.now();
  }

  return {
    stars,
    avatar,
    avatarUpdatedAt,
    topics,
    lastVisited,
    updatedAt: Date.now()
  };
}

export async function onRequestOptions() {
  return jsonResponse({ ok: true }, 200);
}

export async function onRequestGet({ request, env }) {
  if (!env || !env.MATH_PROGRESS) {
    return jsonResponse({ error: 'Cloud sync is not configured (missing MATH_PROGRESS KV binding).' }, 503);
  }

  const url = new URL(request.url);
  const code = normalizeCode(url.searchParams.get('code') || '');
  if (!isValidCode(code)) {
    return jsonResponse({ error: 'Invalid sync code. Use 4–32 letters, numbers, or hyphens.' }, 400);
  }

  const stored = await env.MATH_PROGRESS.get(`progress:${code}`, { type: 'json' });
  if (!stored) {
    return jsonResponse({ exists: false, code, data: null }, 200);
  }

  return jsonResponse({ exists: true, code, data: sanitizeProgress(stored) }, 200);
}

export async function onRequestPut({ request, env }) {
  if (!env || !env.MATH_PROGRESS) {
    return jsonResponse({ error: 'Cloud sync is not configured (missing MATH_PROGRESS KV binding).' }, 503);
  }

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    return jsonResponse({ error: 'Payload too large.' }, 413);
  }

  let body;
  try {
    body = JSON.parse(text);
  } catch (_) {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }

  const code = normalizeCode(body && body.code);
  if (!isValidCode(code)) {
    return jsonResponse({ error: 'Invalid sync code. Use 4–32 letters, numbers, or hyphens.' }, 400);
  }

  const mode = body && body.mode === 'replace' ? 'replace' : 'merge';
  const incoming = sanitizeProgress(body && body.data);
  const key = `progress:${code}`;

  let nextData = incoming;
  if (mode === 'merge') {
    const existing = await env.MATH_PROGRESS.get(key, { type: 'json' });
    if (existing) {
      nextData = mergeProgress(existing, incoming);
    } else {
      nextData = { ...incoming, updatedAt: Date.now() };
    }
  } else {
    nextData = { ...incoming, updatedAt: Date.now() };
  }

  await env.MATH_PROGRESS.put(key, JSON.stringify(nextData));
  return jsonResponse({ ok: true, code, data: nextData }, 200);
}

export async function onRequestDelete({ request, env }) {
  if (!env || !env.MATH_PROGRESS) {
    return jsonResponse({ error: 'Cloud sync is not configured (missing MATH_PROGRESS KV binding).' }, 503);
  }

  const url = new URL(request.url);
  const code = normalizeCode(url.searchParams.get('code') || '');
  if (!isValidCode(code)) {
    return jsonResponse({ error: 'Invalid sync code.' }, 400);
  }

  await env.MATH_PROGRESS.delete(`progress:${code}`);
  return jsonResponse({ ok: true, code }, 200);
}
