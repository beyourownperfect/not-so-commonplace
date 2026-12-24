import type { GitHubSyncConfig } from '../../db/schema';
import { syncWithGitHub } from './backup';

export type SyncState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

const DIRTY_KEY = 'commonplace_sync_dirty_v1';
const DEBOUNCE_MS = 10_000;
const MAX_WAIT_MS = 45_000;

interface SyncCallbacks {
  getConfig: () => GitHubSyncConfig;
  onStatus: (state: SyncState, message?: string, syncedAt?: string) => void;
  onDataPulled: () => Promise<void>;
}

/**
 * Single-flight background sync manager:
 * - Pulls cleanly on boot, tab refocus (> 60s), and reconnect.
 * - Debounces pushes (10s debounce, 45s max-wait) so sorting 20 cards makes 1 Git commit.
 * - Persists a dirty flag so offline edits sync the moment connectivity returns.
 */
class AutoSyncManager {
  private callbacks: SyncCallbacks | null = null;
  private inFlight = false;
  private debounceTimer: number | null = null;
  private maxWaitTimer: number | null = null;
  private lastPullMs = 0;

  private isDirty(): boolean {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(DIRTY_KEY) === 'true';
  }

  private setDirty(dirty: boolean): void {
    if (typeof localStorage === 'undefined') return;
    if (dirty) localStorage.setItem(DIRTY_KEY, 'true');
    else localStorage.removeItem(DIRTY_KEY);
  }

  private isConfigured(cfg: GitHubSyncConfig): boolean {
    return Boolean(cfg.autoSync && cfg.owner.trim() && cfg.repo.trim() && cfg.token.trim());
  }

  public init(callbacks: SyncCallbacks): () => void {
    this.callbacks = callbacks;

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        const elapsed = Date.now() - this.lastPullMs;
        if (elapsed > 60_000 || this.isDirty()) {
          void this.runSync(this.isDirty() ? 'full' : 'pull');
        }
      }
    };

    const handleOnline = () => {
      void this.runSync(this.isDirty() ? 'full' : 'pull');
    };

    const handleOffline = () => {
      const cfg = this.callbacks?.getConfig();
      if (cfg && this.isConfigured(cfg)) {
        this.callbacks?.onStatus('offline', 'Offline — changes queued safely locally.');
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Kick off gentle initial pull (or push if previous offline session left dirty edits)
    const cfg = callbacks.getConfig();
    if (this.isConfigured(cfg)) {
      void this.runSync(this.isDirty() ? 'full' : 'pull');
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      this.clearTimers();
    };
  }

  public schedulePush(): void {
    const cfg = this.callbacks?.getConfig();
    if (!cfg || !this.isConfigured(cfg)) return;

    this.setDirty(true);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.callbacks?.onStatus('offline', 'Offline — changes queued safely locally.');
      return;
    }

    if (this.debounceTimer !== null) window.clearTimeout(this.debounceTimer);
    this.debounceTimer = window.setTimeout(() => {
      this.clearTimers();
      void this.runSync('full');
    }, DEBOUNCE_MS);

    if (this.maxWaitTimer === null) {
      this.maxWaitTimer = window.setTimeout(() => {
        this.clearTimers();
        void this.runSync('full');
      }, MAX_WAIT_MS);
    }
  }

  private clearTimers(): void {
    if (this.debounceTimer !== null) {
      window.clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.maxWaitTimer !== null) {
      window.clearTimeout(this.maxWaitTimer);
      this.maxWaitTimer = null;
    }
  }

  public async runSync(mode: 'pull' | 'full' = 'full'): Promise<void> {
    if (!this.callbacks || this.inFlight) return;
    const cfg = this.callbacks.getConfig();
    if (!cfg.owner.trim() || !cfg.repo.trim() || !cfg.token.trim()) return;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.callbacks.onStatus('offline', 'Offline — changes queued locally.');
      return;
    }

    this.inFlight = true;
    this.callbacks.onStatus('syncing', mode === 'pull' ? 'Checking vault…' : 'Syncing vault…');

    try {
      const res = await syncWithGitHub(cfg, { pullOnly: mode === 'pull' });
      this.lastPullMs = Date.now();
      if (mode === 'full') this.setDirty(false);
      if (res.mergedChanged) {
        await this.callbacks.onDataPulled();
      }
      this.callbacks.onStatus('synced', res.message, res.syncedAt);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed.';
      this.callbacks.onStatus('error', msg);
    } finally {
      this.inFlight = false;
    }
  }
}

export const autoSync = new AutoSyncManager();
