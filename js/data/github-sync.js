const GH_SETTINGS_KEY = 'baralek_gh_sync_v1';

export const DEFAULT_GH_SETTINGS = {
  ownerRepo: 'FebriYandi09/baralek',
  branch: 'main',
  token: ''
};

export function loadGitHubSettings() {
  try {
    const raw = localStorage.getItem(GH_SETTINGS_KEY);
    if (raw) {
      return { ...DEFAULT_GH_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {
    // Ignore storage errors
  }
  return { ...DEFAULT_GH_SETTINGS };
}

export function saveGitHubSettings(settings) {
  try {
    localStorage.setItem(GH_SETTINGS_KEY, JSON.stringify({
      ownerRepo: (settings.ownerRepo || DEFAULT_GH_SETTINGS.ownerRepo).trim(),
      branch: (settings.branch || DEFAULT_GH_SETTINGS.branch).trim() || 'main',
      token: (settings.token || '').trim()
    }));
  } catch {
    // Ignore storage errors
  }
}

export function clearGitHubToken() {
  const current = loadGitHubSettings();
  saveGitHubSettings({ ...current, token: '' });
}

/**
 * UTF-8 and binary-safe Base64 encoder (chunked to avoid call stack overflow on large MP3/images)
 */
export function uint8ToBase64(bytes) {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, slice);
  }
  return btoa(binary);
}

export function textToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  return uint8ToBase64(bytes);
}

function buildApiUrl(ownerRepo, filePath) {
  const cleanRepo = ownerRepo.replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  const cleanPath = filePath.replace(/^\/+/, '');
  return `https://api.github.com/repos/${cleanRepo}/contents/${cleanPath}`;
}

async function fetchExistingSha(apiUrl, branch, token) {
  const res = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    },
    cache: 'no-store'
  });

  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(mapGitHubError(res.status, errBody.message));
  }
  const data = await res.json();
  return data.sha || null;
}

function mapGitHubError(status, message) {
  if (status === 401) {
    return 'Token GitHub tidak valid atau sudah kedaluwarsa (401).';
  }
  if (status === 403) {
    return 'Akses ditolak (403). Pastikan Token memiliki izin "Contents: Read and write" untuk repository ini.';
  }
  if (status === 404) {
    return 'Repository atau branch tidak ditemukan (404). Periksa format "owner/repo" dan nama branch.';
  }
  if (status === 409) {
    return 'Konflik versi file di GitHub (409). Silakan coba klik Publish lagi.';
  }
  return `Gagal menghubungi GitHub (${status}): ${message || 'Kesalahan tidak diketahui'}`;
}

export async function putGitHubFile({ ownerRepo, branch, filePath, token, base64Content, message }) {
  const apiUrl = buildApiUrl(ownerRepo, filePath);

  const attemptPut = async () => {
    const sha = await fetchExistingSha(apiUrl, branch, token);
    const body = {
      message,
      content: base64Content,
      branch
    };
    if (sha) {
      body.sha = sha;
    }

    const res = await fetch(apiUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const err = new Error(mapGitHubError(res.status, errBody.message));
      err.status = res.status;
      throw err;
    }
    return res.json();
  };

  try {
    return await attemptPut();
  } catch (err) {
    if (err.status === 409) {
      return attemptPut();
    }
    throw err;
  }
}

function guessAudioExt(type, name) {
  const fromName = String(name || '').split('.').pop()?.toLowerCase();
  if (['mp3', 'wav', 'ogg', 'm4a', 'aac', 'webm'].includes(fromName)) {
    return fromName;
  }
  if (type?.includes('wav')) return 'wav';
  if (type?.includes('ogg')) return 'ogg';
  if (type?.includes('mp4') || type?.includes('m4a')) return 'm4a';
  return 'mp3';
}

/**
 * Publishes `data/config.json` (and optional custom audio binary to `uploads/custom-backsound.<ext>`)
 * directly to the GitHub repository via GitHub Contents API.
 */
export async function publishToGitHub({
  ownerRepo,
  branch,
  token,
  config,
  audioRecord = null,
  includeAudio = true
}) {
  if (!ownerRepo || !ownerRepo.includes('/')) {
    throw new Error('Format repository harus "owner/repo", misalnya FebriYandi09/baralek.');
  }
  if (!token) {
    throw new Error('Masukkan GitHub Personal Access Token (PAT) terlebih dahulu.');
  }

  const nextConfig = {
    ...config,
    updatedAt: Date.now()
  };

  // Upload custom audio if requested and a binary record exists in IndexedDB
  if (includeAudio && nextConfig.audioMode === 'custom' && audioRecord?.buffer) {
    const ext = guessAudioExt(audioRecord.type, audioRecord.name);
    const audioRepoPath = `uploads/custom-backsound.${ext}`;
    const audioBytes = new Uint8Array(audioRecord.buffer);

    await putGitHubFile({
      ownerRepo,
      branch,
      filePath: audioRepoPath,
      token,
      base64Content: uint8ToBase64(audioBytes),
      message: `chore: update custom backsound (${audioRepoPath})`
    });

    nextConfig.customAudioUrl = `./${audioRepoPath}`;
    nextConfig.customAudioTitle = audioRecord.title || nextConfig.customAudioTitle || 'Audio Custom';
  }

  const jsonString = JSON.stringify(nextConfig, null, 2);
  const result = await putGitHubFile({
    ownerRepo,
    branch,
    filePath: 'data/config.json',
    token,
    base64Content: textToBase64(jsonString),
    message: `chore: update invitation data (${nextConfig.groomNick} & ${nextConfig.brideNick})`
  });

  return {
    updatedConfig: nextConfig,
    commitUrl: result?.commit?.html_url || ''
  };
}
