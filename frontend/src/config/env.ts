/**
 * Centralized API and WebSocket endpoint configuration.
 *
 * - Reads VITE_API_URL and VITE_WS_URL from Vite environment variables.
 * - Falls back to local development defaults (http://localhost:8000 & ws://localhost:8000/ws).
 * - If only VITE_API_URL is set (e.g. https://pulseradar-api.onrender.com), automatically
 *   derives the WebSocket URL converting https:// -> wss:// and http:// -> ws://.
 */

const DEFAULT_API_URL = "http://localhost:8000";
const DEFAULT_WS_BASE_URL = "ws://localhost:8000";

function trimTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function resolveApiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_URL;
  if (raw && raw.trim()) {
    return trimTrailingSlash(raw);
  }
  return DEFAULT_API_URL;
}

function deriveWsUrlFromApi(apiBaseUrl: string): string {
  if (/^https:\/\//i.test(apiBaseUrl)) {
    return `${apiBaseUrl.replace(/^https:\/\//i, "wss://")}/ws`;
  }
  if (/^http:\/\//i.test(apiBaseUrl)) {
    return `${apiBaseUrl.replace(/^http:\/\//i, "ws://")}/ws`;
  }
  return `${DEFAULT_WS_BASE_URL}/ws`;
}

function resolveWebSocketUrl(apiBaseUrl: string): string {
  const rawWs = import.meta.env.VITE_WS_URL;
  if (rawWs && rawWs.trim()) {
    const cleaned = trimTrailingSlash(rawWs);
    return cleaned.endsWith("/ws") ? cleaned : `${cleaned}/ws`;
  }
  return deriveWsUrlFromApi(apiBaseUrl);
}

export const API_BASE_URL = resolveApiBaseUrl();
export const WS_URL = resolveWebSocketUrl(API_BASE_URL);
export const IS_LOCAL_BACKEND =
  API_BASE_URL.includes("localhost") || API_BASE_URL.includes("127.0.0.1");

export function getWebSocketUrl(): string {
  return WS_URL;
}
