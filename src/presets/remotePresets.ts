/**
 * Remote Preset Contracts & PostgREST Operations.
 * Sector 487 (Stage 11 Administrator System Preset Management).
 */

import type { Preset } from './format';
import type { SystemSubfolder } from './builtin';
import { getRemoteConfig, isRemoteConfigured, type RemoteConfig } from '../config/remoteConfig';

export { getRemoteConfig, isRemoteConfigured };
export type { RemoteConfig };

export interface RemotePresetRecord {
  id: string;
  name: string;
  subfolder: SystemSubfolder;
  preset_data: Preset;
  sort_order: number;
  tags: string[];
  updated_at: string;
  is_deleted?: boolean;
}

export interface CachedSystemPresets {
  version: number;
  syncedAt: number;
  etag?: string;
  presets: RemotePresetRecord[];
}

/** Named columns for public reads. Never `*`: `updated_by` is hidden from public roles in the database. */
export const REMOTE_PRESET_SELECT_COLUMNS = 'id,name,subfolder,preset_data,sort_order,tags,updated_at';

export const CACHED_SYSTEM_PRESETS_KEY = 'mv.cachedSystemPresets';
export const CACHED_SYSTEM_PRESETS_VERSION = 1;

/**
 * Validate and normalize a subfolder to a known SystemSubfolder.
 */
export function normalizeSubfolder(val: unknown): SystemSubfolder {
  if (val === 'showcase' || val === 'flagship' || val === 'classics') {
    return val;
  }
  return 'classics';
}

/**
 * Safely serialize a remote preset record to a JSON string.
 */
export function serializePresetRecord(record: RemotePresetRecord): string {
  return JSON.stringify(record);
}

/**
 * Safely deserialize a JSON string into a RemotePresetRecord.
 */
export function deserializePresetRecord(raw: string): RemotePresetRecord | null {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.id !== 'string') {
      return null;
    }
    return {
      id: parsed.id,
      name: typeof parsed.name === 'string' ? parsed.name : parsed.id,
      subfolder: normalizeSubfolder(parsed.subfolder),
      preset_data: parsed.preset_data as Preset,
      sort_order: typeof parsed.sort_order === 'number' ? parsed.sort_order : 0,
      tags: Array.isArray(parsed.tags) ? parsed.tags.map(String) : [],
      updated_at: typeof parsed.updated_at === 'string' ? parsed.updated_at : new Date().toISOString(),
      ...(parsed.is_deleted !== undefined ? { is_deleted: Boolean(parsed.is_deleted) } : {}),
    };
  } catch {
    return null;
  }
}

function getSafeStorage(customStorage?: Storage): Storage | null {
  if (customStorage) return customStorage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

/**
 * Load cached system presets from storage (localStorage or test mock).
 * Returns null if not found, corrupted, or incompatible version.
 */
export function loadCachedPresets(storage?: Storage): CachedSystemPresets | null {
  const store = getSafeStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(CACHED_SYSTEM_PRESETS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.version !== CACHED_SYSTEM_PRESETS_VERSION ||
      !Array.isArray(parsed.presets)
    ) {
      return null;
    }
    return parsed as CachedSystemPresets;
  } catch (err) {
    console.warn('Failed to load cached system presets:', err);
    return null;
  }
}

/**
 * Save remote system presets into local cache for instant offline startup.
 */
export function saveCachedPresets(
  presets: RemotePresetRecord[],
  storage?: Storage,
  etag?: string,
): boolean {
  const store = getSafeStorage(storage);
  if (!store) return false;
  try {
    const cached: CachedSystemPresets = {
      version: CACHED_SYSTEM_PRESETS_VERSION,
      syncedAt: Date.now(),
      ...(etag ? { etag } : {}),
      presets,
    };
    store.setItem(CACHED_SYSTEM_PRESETS_KEY, JSON.stringify(cached));
    return true;
  } catch (err) {
    console.warn('Failed to save cached system presets:', err);
    return false;
  }
}

/**
 * Clear cached system presets from local storage.
 */
export function clearCachedPresets(storage?: Storage): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.removeItem(CACHED_SYSTEM_PRESETS_KEY);
  } catch {
    // Ignore storage clear errors
  }
}

/** Result of one fetch of the active system preset list. `ok` is true only when the server answered with a valid list, even an empty one. */
export interface RemotePresetsFetchResult {
  ok: boolean;
  records: RemotePresetRecord[];
}

/**
 * Query the PostgREST endpoint for the active system presets and say whether the answer can be trusted.
 * `ok: false` (not configured, network error, HTTP error, malformed body) means "unknown", so callers must keep what they have.
 * `ok: true` with no records means the server really has none.
 */
export async function fetchRemotePresetsResult(
  config: RemoteConfig = getRemoteConfig(),
  fetchFn: typeof fetch = fetch,
): Promise<RemotePresetsFetchResult> {
  if (!config.supabaseUrl || !config.anonKey) {
    console.info('Using local/cached system presets (remote not configured).');
    return { ok: false, records: [] };
  }

  const baseUrl = config.supabaseUrl.replace(/\/+$/, '');
  const url = `${baseUrl}/rest/v1/system_presets?select=${REMOTE_PRESET_SELECT_COLUMNS}&is_deleted=eq.false&order=sort_order.asc,updated_at.desc`;

  try {
    const response = await fetchFn(url, {
      method: 'GET',
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.anonKey}`,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      console.warn(`Remote presets fetch failed: ${response.status} ${response.statusText}`);
      return { ok: false, records: [] };
    }

    const data = await response.json();
    if (!Array.isArray(data)) {
      return { ok: false, records: [] };
    }

    const records = data
      .filter((item: unknown): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        id: String(item['id'] ?? ''),
        name: String(item['name'] || item['id'] || ''),
        subfolder: normalizeSubfolder(item['subfolder']),
        preset_data: item['preset_data'] as Preset,
        sort_order: typeof item['sort_order'] === 'number' ? item['sort_order'] : 0,
        tags: Array.isArray(item['tags']) ? (item['tags'] as unknown[]).map(String) : [],
        updated_at: typeof item['updated_at'] === 'string' ? item['updated_at'] : new Date().toISOString(),
      }));
    return { ok: true, records };
  } catch {
    console.info('Using local/cached system presets (network/offline fallback).');
    return { ok: false, records: [] };
  }
}

/**
 * Asynchronously query PostgREST endpoint for active system presets.
 * Returns empty array and logs informational message on network or configuration failure.
 */
export async function fetchRemotePresets(
  config: RemoteConfig = getRemoteConfig(),
  fetchFn: typeof fetch = fetch,
): Promise<RemotePresetRecord[]> {
  return (await fetchRemotePresetsResult(config, fetchFn)).records;
}

/** Same-origin Worker proxy for system preset writes. The only write path: the Worker checks Cloudflare Access and holds the service key. */
export const ADMIN_PRESETS_PROXY_PATH = '/admin/api/presets';

/** Same-origin proxy write: the Worker holds the service key and checks the Access cookie. */
async function proxyPresetWrite(
  url: string,
  method: 'POST' | 'PATCH',
  body: unknown,
  fetchFn: typeof fetch,
): Promise<{ success: boolean; error?: string }> {
  try {
    const response = await fetchFn(url, {
      method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      return { success: false, error: errText || `HTTP ${response.status}: ${response.statusText}` };
    }

    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Upsert a system preset record through the Worker's `/admin/api/presets` proxy.
 * The client never talks to the database for writes and holds no token.
 */
export async function upsertRemotePreset(
  preset: RemotePresetRecord,
  fetchFn: typeof fetch = fetch,
): Promise<{ success: boolean; error?: string }> {
  const payload = {
    id: preset.id,
    name: preset.name,
    subfolder: normalizeSubfolder(preset.subfolder),
    preset_data: preset.preset_data,
    sort_order: preset.sort_order,
    tags: preset.tags,
    is_deleted: false,
    updated_at: new Date().toISOString(),
  };
  return proxyPresetWrite(ADMIN_PRESETS_PROXY_PATH, 'POST', payload, fetchFn);
}

/**
 * Soft-delete a system preset (`is_deleted = true`) through the Worker's `/admin/api/presets` proxy.
 */
export async function softDeleteRemotePreset(
  id: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ success: boolean; error?: string }> {
  const payload = {
    is_deleted: true,
    updated_at: new Date().toISOString(),
  };
  return proxyPresetWrite(
    `${ADMIN_PRESETS_PROXY_PATH}?id=${encodeURIComponent(id)}`,
    'PATCH',
    payload,
    fetchFn,
  );
}
