import { useState } from 'react';
import { Cloud, CloudOff, Copy, RefreshCw } from 'lucide-react';
import { computeMasteryCounts } from '../services/storage';
import type { DriveSyncConflict, SyncStatus } from '../types';

interface GoogleDriveSyncCardProps {
  clientId: string;
  autoSyncAfterDrill: boolean;
  lastSyncedAt: string | null;
  isConnected: boolean;
  syncStatus: SyncStatus;
  conflict: DriveSyncConflict | null;
  onClientIdChange: (value: string) => void;
  onAutoSyncChange: (enabled: boolean) => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onSyncNow: () => void;
  onResolveConflict: (choice: 'local' | 'remote' | 'merge') => void;
  onDismissConflict: () => void;
}

export function GoogleDriveSyncCard({
  clientId,
  autoSyncAfterDrill,
  lastSyncedAt,
  isConnected,
  syncStatus,
  conflict,
  onClientIdChange,
  onAutoSyncChange,
  onConnect,
  onDisconnect,
  onSyncNow,
  onResolveConflict,
  onDismissConflict,
}: GoogleDriveSyncCardProps) {
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : '';

  const copyOrigin = async () => {
    try {
      await navigator.clipboard.writeText(origin);
      setCopiedOrigin(true);
      window.setTimeout(() => setCopiedOrigin(false), 1800);
    } catch {
      // Clipboard may be blocked in some contexts
    }
  };

  const formattedLastSync = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : 'Never synced';

  return (
    <section
      className="rounded-2xl border border-white/8 bg-[#16181D] p-5 sm:p-6"
      aria-label="Google Drive Sync Settings"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#F3F1ED]">
            Google Drive Sync
          </h2>
          <p className="mt-0.5 text-xs text-[#9A9CA3]">
            Stores <span className="font-mono">guitar-progress.json</span> in your hidden Drive{' '}
            <span className="font-mono">appDataFolder</span> using only the least-privilege{' '}
            <span className="font-mono">drive.appdata</span> scope.
          </p>
        </div>

        <div className="text-xs text-[#9A9CA3] tabular-nums sm:text-right">
          <div>{isConnected ? 'Connected' : 'Not connected'}</div>
          <div className="text-[11px] text-[#6E717A]">Last synced: {formattedLastSync}</div>
        </div>
      </div>

      {/* Client ID input */}
      <div className="mt-5 space-y-3">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-[#F3F1ED]">
            Google OAuth Client ID
          </span>
          <input
            type="text"
            value={clientId}
            onChange={(e) => onClientIdChange(e.target.value)}
            placeholder="1234567890-abcdef.apps.googleusercontent.com"
            spellCheck={false}
            autoComplete="off"
            className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#111317] px-3.5 font-mono text-xs text-[#F3F1ED] placeholder:text-[#6E717A]"
          />
        </label>

        <div className="flex flex-col gap-2 rounded-xl bg-[#111317] px-3.5 py-2.5 text-xs text-[#9A9CA3] sm:flex-row sm:items-center sm:justify-between">
          <span className="truncate">
            Authorized JS origin:{' '}
            <span className="font-mono text-[#F3F1ED]">{origin}</span>
          </span>
          <button
            type="button"
            onClick={copyOrigin}
            className="inline-flex min-h-[32px] items-center gap-1.5 self-start rounded-lg px-2.5 text-xs font-medium text-[#E59A3D] hover:bg-[#E59A3D]/10 sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Copy className="h-3 w-3" aria-hidden="true" />
            <span>{copiedOrigin ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {!isConnected ? (
            <button
              type="button"
              onClick={onConnect}
              disabled={!clientId.trim() || syncStatus.state === 'syncing'}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#E59A3D] px-4 py-2 text-sm font-semibold text-[#0E0F12] transition-colors hover:bg-[#F0AD56] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              <Cloud className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Connect Google Drive</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onSyncNow}
                disabled={syncStatus.state === 'syncing'}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#E59A3D] px-4 py-2 text-sm font-semibold text-[#0E0F12] transition-colors hover:bg-[#F0AD56] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`h-4 w-4 shrink-0 ${syncStatus.state === 'syncing' ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{syncStatus.state === 'syncing' ? 'Syncing…' : 'Sync Now'}</span>
              </button>
              <button
                type="button"
                onClick={onDisconnect}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#1D2026] px-4 py-2 text-sm font-medium text-[#9A9CA3] transition-colors hover:text-[#F3F1ED] cursor-pointer"
              >
                <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Disconnect</span>
              </button>
            </>
          )}
        </div>

        <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-3 border-t border-white/8 pt-3">
          <span className="text-xs text-[#9A9CA3]">
            Auto-sync after drill (when connected)
          </span>
          <input
            type="checkbox"
            checked={autoSyncAfterDrill}
            onChange={(e) => onAutoSyncChange(e.target.checked)}
            className="h-4 w-4 accent-[#E59A3D] cursor-pointer"
          />
        </label>

        {/* Sync status message */}
        {syncStatus.message && (
          <p
            className={`text-xs ${
              syncStatus.state === 'error'
                ? 'text-[#E06C65]'
                : syncStatus.state === 'success'
                  ? 'text-[#4FB37B]'
                  : 'text-[#9A9CA3]'
            }`}
            role="status"
          >
            {syncStatus.message}
          </p>
        )}

        <p className="text-[11px] leading-relaxed text-[#6E717A]">
          Access tokens stay strictly in memory for this session and are never stored in browser
          storage. You can always use offline JSON export/import below without a Google account.
        </p>
      </div>

      {/* Conflict Resolution Modal */}
      {conflict && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-xs sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-conflict-title"
          onClick={onDismissConflict}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/12 bg-[#16181D] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="drive-conflict-title" className="text-lg font-semibold text-[#F3F1ED]">
              Sync Conflict Detected
            </h3>
            <p className="mt-1.5 text-sm text-[#9A9CA3]">
              Both this device and Google Drive have changes. Choose how to reconcile them:
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-white/8 bg-[#111317] p-3">
                <div className="font-semibold text-[#F3F1ED]">This Device</div>
                <div className="mt-1.5 text-[#9A9CA3] tabular-nums">
                  {conflict.localStore.drills.length} drills
                </div>
                <div className="text-[#9A9CA3] tabular-nums">
                  {computeMasteryCounts(conflict.localStore.checklist).checked} checks
                </div>
                <div className="mt-1 text-[11px] text-[#6E717A]">
                  {new Date(conflict.localStore.updatedAt).toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-white/8 bg-[#111317] p-3">
                <div className="font-semibold text-[#F3F1ED]">Google Drive</div>
                <div className="mt-1.5 text-[#9A9CA3] tabular-nums">
                  {conflict.remoteStore.drills.length} drills
                </div>
                <div className="text-[#9A9CA3] tabular-nums">
                  {computeMasteryCounts(conflict.remoteStore.checklist).checked} checks
                </div>
                <div className="mt-1 text-[11px] text-[#6E717A]">
                  {new Date(conflict.remoteStore.updatedAt).toLocaleString()}
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => onResolveConflict('merge')}
                className="min-h-[44px] w-full rounded-xl bg-[#E59A3D] px-4 py-2 text-sm font-semibold text-[#0E0F12] hover:bg-[#F0AD56] cursor-pointer"
              >
                Merge Both (recommended)
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onResolveConflict('local')}
                  className="min-h-[44px] rounded-xl border border-white/12 bg-[#1D2026] px-3 py-2 text-xs font-medium text-[#F3F1ED] hover:bg-[#262A32] cursor-pointer"
                >
                  Keep Local &amp; Push
                </button>
                <button
                  type="button"
                  onClick={() => onResolveConflict('remote')}
                  className="min-h-[44px] rounded-xl border border-white/12 bg-[#1D2026] px-3 py-2 text-xs font-medium text-[#F3F1ED] hover:bg-[#262A32] cursor-pointer"
                >
                  Use Drive Version
                </button>
              </div>
              <button
                type="button"
                onClick={onDismissConflict}
                className="min-h-[40px] w-full rounded-lg text-xs text-[#9A9CA3] hover:text-[#F3F1ED] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
