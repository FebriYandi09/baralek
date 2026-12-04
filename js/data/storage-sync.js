import {
  DEFAULT_CONFIG,
  DEFAULT_WISHES,
  STORAGE_CONFIG_KEY,
  STORAGE_WISHES_KEY,
  STORAGE_GUESTS_KEY
} from './default-config.js';

function mergeConfig(raw) {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_CONFIG);
  }
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    loveStory: Array.isArray(raw.loveStory) ? raw.loveStory : [...DEFAULT_CONFIG.loveStory],
    gallery: Array.isArray(raw.gallery) ? raw.gallery : [...DEFAULT_CONFIG.gallery],
    banks: Array.isArray(raw.banks) ? raw.banks : [...DEFAULT_CONFIG.banks]
  };
}

function readLocalJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeLocalJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

async function fetchJsonSafe(url) {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    const text = await res.text();
    if (!ct.includes('application/json') && !text.trim().startsWith('{') && !text.trim().startsWith('[')) {
      return null;
    }
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Loads data with priority:
 * 1. PHP backend (`./api.php?action=load`) when running on Laragon / PHP server
 * 2. Static `./data/*.json` (for GitHub Pages / static deploy) + `localStorage`
 */
export async function loadInitialData() {
  const apiRes = await fetchJsonSafe('./api.php?action=load');
  if (apiRes && apiRes.ok && apiRes.serverMode) {
    const localCfg = readLocalJson(STORAGE_CONFIG_KEY);
    const localWishes = readLocalJson(STORAGE_WISHES_KEY);
    const localGuests = readLocalJson(STORAGE_GUESTS_KEY);

    const config = apiRes.config
      ? mergeConfig(apiRes.config)
      : localCfg
      ? mergeConfig(localCfg)
      : structuredClone(DEFAULT_CONFIG);

    const wishes = Array.isArray(apiRes.wishes) && apiRes.wishes.length
      ? apiRes.wishes
      : Array.isArray(localWishes) && localWishes.length
      ? localWishes
      : [...DEFAULT_WISHES];

    const guests = Array.isArray(apiRes.guests)
      ? apiRes.guests
      : Array.isArray(localGuests)
      ? localGuests
      : [];

    // Mirror server state into localStorage for instant cross-tab reads
    if (apiRes.config) writeLocalJson(STORAGE_CONFIG_KEY, config);
    if (apiRes.wishes) writeLocalJson(STORAGE_WISHES_KEY, wishes);
    if (apiRes.guests) writeLocalJson(STORAGE_GUESTS_KEY, guests);

    return { serverMode: true, config, wishes, guests };
  }

  // Static mode (GitHub Pages / Node static server)
  const staticCfg = await fetchJsonSafe('./data/config.json');
  const staticWishes = await fetchJsonSafe('./data/wishes.json');
  const localCfg = readLocalJson(STORAGE_CONFIG_KEY);
  const localWishes = readLocalJson(STORAGE_WISHES_KEY);
  const localGuests = readLocalJson(STORAGE_GUESTS_KEY);

  let config;
  if (staticCfg && localCfg) {
    const staticTs = Number(staticCfg.updatedAt || 0);
    const localTs = Number(localCfg.updatedAt || 0);
    if (staticTs >= localTs && staticTs > 0) {
      config = mergeConfig(staticCfg);
      writeLocalJson(STORAGE_CONFIG_KEY, config);
    } else {
      config = mergeConfig(localCfg);
    }
  } else if (localCfg) {
    config = mergeConfig(localCfg);
  } else if (staticCfg) {
    config = mergeConfig(staticCfg);
  } else {
    config = structuredClone(DEFAULT_CONFIG);
  }

  const wishes = Array.isArray(localWishes) && localWishes.length
    ? localWishes
    : Array.isArray(staticWishes) && staticWishes.length
    ? staticWishes
    : [...DEFAULT_WISHES];

  const guests = Array.isArray(localGuests) ? localGuests : [];

  return { serverMode: false, config, wishes, guests };
}

export async function persistConfig(config, serverMode) {
  const payload = { ...config, updatedAt: config.updatedAt || Date.now() };
  const okLocal = writeLocalJson(STORAGE_CONFIG_KEY, payload);
  if (serverMode) {
    try {
      const res = await fetch('./api.php?action=save_config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      return Boolean(json?.ok);
    } catch {
      return okLocal;
    }
  }
  return okLocal;
}

export async function persistWishes(wishes, serverMode) {
  writeLocalJson(STORAGE_WISHES_KEY, wishes);
  if (serverMode) {
    try {
      await fetch('./api.php?action=save_wishes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(wishes)
      });
    } catch {
      // Ignore network errors; localStorage already saved
    }
  }
}

export async function persistGuests(guests, serverMode) {
  writeLocalJson(STORAGE_GUESTS_KEY, guests);
  if (serverMode) {
    try {
      await fetch('./api.php?action=save_guests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(guests)
      });
    } catch {
      // Ignore network errors
    }
  }
}

export async function uploadAudioToServer(file) {
  try {
    const fd = new FormData();
    fd.append('audio', file);
    const res = await fetch('./api.php?action=upload_audio', {
      method: 'POST',
      body: fd
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (json && json.ok && json.url) {
      return { url: json.url, title: json.title };
    }
  } catch {
    // Fallback to IndexedDB only
  }
  return null;
}

export async function clearAudioOnServer() {
  try {
    await fetch('./api.php?action=clear_audio', { method: 'POST' });
  } catch {
    // Ignore errors
  }
}

export async function resetServerAll() {
  localStorage.removeItem(STORAGE_CONFIG_KEY);
  try {
    await fetch('./api.php?action=reset_all', { method: 'POST' });
  } catch {
    // Ignore errors
  }
}
