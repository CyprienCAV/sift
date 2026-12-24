const RELEASES_LATEST_API = 'https://api.github.com/repos/CyprienCAV/sift/releases/latest';
const RELEASES_PAGE_FALLBACK = 'https://github.com/CyprienCAV/sift/releases';
const DESKTOP_SETUP_FALLBACK =
  'https://github.com/CyprienCAV/sift/releases/latest/download/Sift-Desktop-Setup.exe';

function parseSemver(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0];
  const parts = cleaned.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length === 0 || parts.some((n) => Number.isNaN(n) || n < 0)) {
    return null;
  }
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

/**
 * Compare deux versions semver : renvoie >0 si `a > b`, <0 si `a < b`, 0 si égales.
 */
export function compareSemver(a, b) {
  const va = parseSemver(a);
  const vb = parseSemver(b);
  if (!va || !vb) return 0;
  for (let i = 0; i < 3; i += 1) {
    if (va[i] !== vb[i]) return va[i] - vb[i];
  }
  return 0;
}

/**
 * Interroge GitHub Releases pour vérifier si une version plus récente de Sift est disponible.
 * Échoue proprement et silencieusement après timeout court si hors-ligne.
 */
export async function checkForAppUpdate(currentVersion = '3.0.0', { timeoutMs = 4500 } = {}) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const response = await fetch(RELEASES_LATEST_API, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
      },
      signal: controller?.signal,
    });

    if (!response.ok) {
      return {
        status: 'error',
        currentVersion,
        latestVersion: null,
        releaseUrl: RELEASES_PAGE_FALLBACK,
        downloadUrl: DESKTOP_SETUP_FALLBACK,
        checkedAt: new Date().toISOString(),
      };
    }

    const payload = await response.json();
    const rawTag = String(payload?.tag_name || '').trim();
    const latestVersion = rawTag.replace(/^v/i, '');
    const releaseUrl =
      typeof payload?.html_url === 'string' && payload.html_url.startsWith('https://')
        ? payload.html_url
        : RELEASES_PAGE_FALLBACK;

    const assets = Array.isArray(payload?.assets) ? payload.assets : [];
    const desktopAsset = assets.find(
      (asset) =>
        typeof asset?.name === 'string' &&
        asset.name.toLowerCase().endsWith('.exe') &&
        asset.name.toLowerCase().includes('desktop'),
    );
    const downloadUrl =
      typeof desktopAsset?.browser_download_url === 'string' &&
      desktopAsset.browser_download_url.startsWith('https://')
        ? desktopAsset.browser_download_url
        : DESKTOP_SETUP_FALLBACK;

    const isNewer = Boolean(latestVersion) && compareSemver(latestVersion, currentVersion) > 0;

    return {
      status: isNewer ? 'update_available' : 'up_to_date',
      currentVersion,
      latestVersion: latestVersion || currentVersion,
      releaseUrl,
      downloadUrl,
      checkedAt: new Date().toISOString(),
    };
  } catch {
    return {
      status: 'error',
      currentVersion,
      latestVersion: null,
      releaseUrl: RELEASES_PAGE_FALLBACK,
      downloadUrl: DESKTOP_SETUP_FALLBACK,
      checkedAt: new Date().toISOString(),
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
