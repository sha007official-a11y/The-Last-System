/**
 * Centralized runtime asset URL resolver for THE LAST SYSTEM.
 *
 * - Local development & Windows release default: '/assets/' (same-origin `public/assets/`)
 * - External production asset hosting: set `VITE_ASSET_BASE_URL`, e.g.
 *   'https://sha007official-a11y.github.io/the-last-system-assets/'
 *
 * Note: External GitHub Pages hosting serves the 11 verified game-asset folders
 * directly at the repository root (no trailing '/assets/' segment).
 * Trailing slashes are normalized automatically.
 */
const RAW_ASSET_BASE_URL = String(import.meta?.env?.VITE_ASSET_BASE_URL ?? '').trim();

function normalizeAssetBaseUrl(raw) {
  if (!raw) return '/assets/';
  return raw.endsWith('/') ? raw : `${raw}/`;
}

export const ASSET_BASE_URL = normalizeAssetBaseUrl(RAW_ASSET_BASE_URL);

/**
 * Resolve a game asset path against the configured `ASSET_BASE_URL`.
 *
 * - Leaves external URLs (`http://`, `https://`, `//`), `data:`, and `blob:` untouched.
 * - Strips a single leading `/assets/`, `assets/`, or `/` prefix to prevent double-prefixing.
 * - Preserves nested paths, spaces, brackets, parentheses, and query/hash fragments.
 *
 * @param {string} assetPath
 * @returns {string}
 */
export function resolveAssetUrl(assetPath) {
  if (typeof assetPath !== 'string') return assetPath;
  const trimmed = assetPath.trim();
  if (!trimmed) return trimmed;

  if (/^(?:https?:)?\/\//i.test(trimmed) || /^(?:data|blob):/i.test(trimmed)) {
    return trimmed;
  }

  let rel = trimmed;
  if (rel.startsWith('/assets/')) {
    rel = rel.slice('/assets/'.length);
  } else if (rel.startsWith('assets/')) {
    rel = rel.slice('assets/'.length);
  } else {
    rel = rel.replace(/^\/+/, '');
  }

  return `${ASSET_BASE_URL}${rel}`;
}
