const RAW_API_URL = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const RAW_WS_URL = (import.meta.env.VITE_WS_URL || '').trim().replace(/\/+$/, '');

/** Build full API endpoint URL (falls back to relative path on same-origin deploys). */
export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return RAW_API_URL ? `${RAW_API_URL}${normalized}` : normalized;
}

/** Resolve WebSocket signaling URL (VITE_WS_URL -> derived from VITE_API_URL -> current host). */
export function getWebSocketUrl(): string {
  if (RAW_WS_URL) return RAW_WS_URL;
  if (RAW_API_URL) {
    return RAW_API_URL.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
  }
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}`;
}
