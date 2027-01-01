import type { ProgressStore } from '../types';
import { exportStoreToJson, validateAndNormalizeStore } from './storage';

const DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const BACKUP_FILE_NAME = 'guitar-progress.json';
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsGlobal {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (resp: GisTokenResponse) => void;
        error_callback?: (err: { type?: string; message?: string }) => void;
      }) => GisTokenClient;
      revoke: (token: string, done?: () => void) => void;
    };
  };
}

// Strict memory-only token storage (never saved to localStorage/sessionStorage)
let memoryAccessToken: string | null = null;
let memoryTokenExpiry = 0;
let cachedFileId: string | null = null;
let gisLoadPromise: Promise<void> | null = null;

export function hasActiveDriveToken(): boolean {
  return Boolean(memoryAccessToken && Date.now() < memoryTokenExpiry - 15000);
}

export function clearDriveSession(): void {
  const token = memoryAccessToken;
  memoryAccessToken = null;
  memoryTokenExpiry = 0;
  cachedFileId = null;
  const g = (window as unknown as { google?: GoogleAccountsGlobal }).google;
  if (token && g?.accounts?.oauth2?.revoke) {
    try {
      g.accounts.oauth2.revoke(token);
    } catch {
      // ignore revoke errors
    }
  }
}

export function loadGisScript(): Promise<void> {
  if (gisLoadPromise) return gisLoadPromise;
  const g = (window as unknown as { google?: GoogleAccountsGlobal }).google;
  if (g?.accounts?.oauth2) {
    gisLoadPromise = Promise.resolve();
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gisLoadPromise = null;
          reject(new Error('Could not load Google Identity Services. Check your connection.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(
        new Error('Could not load Google Identity Services script. You may be offline or blocked.')
      );
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function requestDriveAccessToken(
  clientId: string,
  options?: { prompt?: '' | 'consent' }
): Promise<string> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    throw new Error('Paste your Google OAuth Client ID first.');
  }

  await loadGisScript();
  const g = (window as unknown as { google?: GoogleAccountsGlobal }).google;
  if (!g?.accounts?.oauth2) {
    throw new Error('Google Identity Services did not initialize properly.');
  }

  return new Promise<string>((resolve, reject) => {
    try {
      const tokenClient = g.accounts!.oauth2!.initTokenClient({
        client_id: trimmed,
        scope: DRIVE_APPDATA_SCOPE,
        callback: (resp: GisTokenResponse) => {
          if (resp.error || !resp.access_token) {
            reject(
              new Error(
                resp.error_description ||
                  resp.error ||
                  'Google Drive authorization was declined.'
              )
            );
            return;
          }
          memoryAccessToken = resp.access_token;
          const expiresInSec = typeof resp.expires_in === 'number' ? resp.expires_in : 3500;
          memoryTokenExpiry = Date.now() + expiresInSec * 1000;
          resolve(resp.access_token);
        },
        error_callback: (err) => {
          reject(
            new Error(
              err?.message ||
                'Authorization popup was closed or blocked. Allow pop-ups and try again.'
            )
          );
        },
      });

      tokenClient.requestAccessToken({ prompt: options?.prompt ?? '' });
    } catch (err) {
      reject(
        err instanceof Error
          ? err
          : new Error('Unable to start Google Drive authorization.')
      );
    }
  });
}

async function getValidToken(clientId: string): Promise<string> {
  if (hasActiveDriveToken() && memoryAccessToken) {
    return memoryAccessToken;
  }
  return requestDriveAccessToken(clientId, { prompt: '' });
}

interface DriveFileSummary {
  id: string;
  name: string;
  modifiedTime?: string;
}

export async function findRemoteBackupFile(
  accessToken: string
): Promise<DriveFileSummary | null> {
  const query = encodeURIComponent(`name = '${BACKUP_FILE_NAME}' and trashed = false`);
  const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,name,modifiedTime)&pageSize=5&q=${query}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401) {
    memoryAccessToken = null;
    memoryTokenExpiry = 0;
    throw new Error('Your Google session expired. Click Connect Google Drive to sign in again.');
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Drive search failed (${res.status}): ${text || res.statusText}`);
  }

  const data = (await res.json()) as { files?: DriveFileSummary[] };
  const file = data.files?.[0] ?? null;
  cachedFileId = file?.id ?? null;
  return file;
}

export async function readRemoteBackup(
  accessToken: string,
  fileId: string
): Promise<ProgressStore | null> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    throw new Error(`Could not download backup from Drive (${res.status}).`);
  }

  const json = await res.json();
  return validateAndNormalizeStore(json);
}

export async function uploadRemoteBackup(
  accessToken: string,
  store: ProgressStore,
  existingFileId?: string | null
): Promise<string> {
  const payload = exportStoreToJson(store);
  const fileId = existingFileId ?? cachedFileId;

  if (fileId) {
    const res = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: payload,
      }
    );
    if (!res.ok) {
      throw new Error(`Drive update failed (${res.status}).`);
    }
    cachedFileId = fileId;
    return fileId;
  }

  // Create new file inside appDataFolder using multipart/related
  const boundary = `fretpulse_${Math.random().toString(36).slice(2)}`;
  const metadata = JSON.stringify({
    name: BACKUP_FILE_NAME,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
  });

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadata}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${payload}\r\n` +
    `--${boundary}--`;

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  if (!res.ok) {
    throw new Error(`Drive upload failed (${res.status}).`);
  }

  const created = (await res.json()) as { id: string };
  cachedFileId = created.id;
  return created.id;
}

export type DriveSyncOutcome =
  | { kind: 'pushed'; syncedAt: string; fileId: string }
  | { kind: 'pulled'; store: ProgressStore; syncedAt: string; fileId: string }
  | { kind: 'up-to-date'; syncedAt: string }
  | { kind: 'conflict'; remoteStore: ProgressStore; fileId: string };

function storesEffectivelyEqual(a: ProgressStore, b: ProgressStore): boolean {
  if (a.drills.length !== b.drills.length) return false;
  const idsA = new Set(a.drills.map((d) => d.id));
  for (const d of b.drills) {
    if (!idsA.has(d.id)) return false;
  }
  return JSON.stringify(a.checklist) === JSON.stringify(b.checklist);
}

export async function performDriveSync(
  clientId: string,
  localStore: ProgressStore
): Promise<DriveSyncOutcome> {
  const token = await getValidToken(clientId);
  const remoteFile = await findRemoteBackupFile(token);

  if (!remoteFile) {
    const fileId = await uploadRemoteBackup(token, localStore, null);
    return { kind: 'pushed', syncedAt: new Date().toISOString(), fileId };
  }

  const remoteStore = await readRemoteBackup(token, remoteFile.id);
  if (!remoteStore) {
    const fileId = await uploadRemoteBackup(token, localStore, remoteFile.id);
    return { kind: 'pushed', syncedAt: new Date().toISOString(), fileId };
  }

  if (storesEffectivelyEqual(localStore, remoteStore)) {
    return { kind: 'up-to-date', syncedAt: new Date().toISOString() };
  }

  const localTime = Date.parse(localStore.updatedAt);
  const remoteTime = Date.parse(remoteStore.updatedAt);
  const lastSyncTime = localStore.settings.lastSyncedAt
    ? Date.parse(localStore.settings.lastSyncedAt)
    : 0;

  // No conflict if one side hasn't changed since last sync
  if (lastSyncTime > 0 && localTime > lastSyncTime && remoteTime <= lastSyncTime) {
    const fileId = await uploadRemoteBackup(token, localStore, remoteFile.id);
    return { kind: 'pushed', syncedAt: new Date().toISOString(), fileId };
  }
  if (lastSyncTime > 0 && remoteTime > lastSyncTime && localTime <= lastSyncTime) {
    return {
      kind: 'pulled',
      store: remoteStore,
      syncedAt: new Date().toISOString(),
      fileId: remoteFile.id,
    };
  }

  // First sync on empty local store? Automatically pull remote cleanly
  if (localStore.drills.length === 0 && remoteStore.drills.length > 0) {
    return {
      kind: 'pulled',
      store: remoteStore,
      syncedAt: new Date().toISOString(),
      fileId: remoteFile.id,
    };
  }

  // First sync on empty remote store? Push local cleanly
  if (remoteStore.drills.length === 0 && localStore.drills.length > 0) {
    const fileId = await uploadRemoteBackup(token, localStore, remoteFile.id);
    return { kind: 'pushed', syncedAt: new Date().toISOString(), fileId };
  }

  // Diverged edits on both devices -> surface explicit conflict resolution modal
  return {
    kind: 'conflict',
    remoteStore,
    fileId: remoteFile.id,
  };
}

export async function pushResolvedStoreToDrive(
  clientId: string,
  store: ProgressStore,
  fileId?: string | null
): Promise<string> {
  const token = await getValidToken(clientId);
  await uploadRemoteBackup(token, store, fileId);
  return new Date().toISOString();
}
