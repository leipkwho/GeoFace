/**
 * Resolves API URLs for both same-origin web preview and packaged Tauri desktop builds.
 * When VITE_API_BASE_URL is unset, returns relative paths (e.g. "/v1/client/meta").
 */
const RAW_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

function sanitizeBaseUrl(url: string): string {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export const API_BASE_URL = sanitizeBaseUrl(RAW_BASE);

export function resolveApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}
