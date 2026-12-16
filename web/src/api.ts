import type { Bucket, DeviceHistory, DeviceSummary } from './types';

/** Base URL of the API, fixed at build time (see .env.example). */
export const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(
  /\/$/,
  '',
);

export function apiUrl(path: string): string {
  return `${API_URL}${path}`;
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(apiUrl(path));
  if (!res.ok) {
    throw new Error(`GET ${path} failed: ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as T;
}

export function fetchDevices(): Promise<DeviceSummary[]> {
  return getJson<DeviceSummary[]>('/devices');
}

export function fetchHistory(
  deviceId: string,
  bucket: Bucket,
): Promise<DeviceHistory> {
  // No from/to: the API defaults to the last hour.
  const query = new URLSearchParams({ bucket });
  return getJson<DeviceHistory>(
    `/devices/${encodeURIComponent(deviceId)}/readings?${query}`,
  );
}

/** URL for EventSource: GET /readings/stream (Server-Sent Events). */
export const STREAM_URL = apiUrl('/readings/stream');
