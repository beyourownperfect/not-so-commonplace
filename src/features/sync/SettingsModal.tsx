import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Cloud, Download, FileArchive, Github, Smartphone, Sparkles, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../../audio/engine';
import { formatShortDate } from '../../lib/text';
import { useAppStore } from '../../store/useAppStore';
import {
  downloadJsonBackup,
  downloadMarkdownVaultZip,
  importVaultJson,
  syncWithGitHub,
} from './backup';

export function SettingsModal() {
  const open = useAppStore((s) => s.settingsModalOpen);
  const setOpen = useAppStore((s) => s.setSettingsModalOpen);
  const settings = useAppStore((s) => s.settings);
  const updateGitHubSync = useAppStore((s) => s.updateGitHubSync);
  const refresh = useAppStore((s) => s.refresh);
  const notify = useAppStore((s) => s.notify);
  const setSyncWizardOpen = useAppStore((s) => s.setSyncWizardOpen);
  const booksCount = useAppStore((s) => s.books.length);
  const cardsCount = useAppStore((s) => s.cards.filter((c) => c.status !== 'trash').length);
  const themesCount = useAppStore((s) => s.themes.length);

  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [githubExpanded, setGithubExpanded] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<{
    prompt: () => Promise<void>;
  } | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as unknown as { prompt: () => Promise<void> });
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleImportJson = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    try {
      const text = await files[0].text();
      const res = await importVaultJson(text);
      await refresh();
      audioEngine.play('celebrate');
      notify(`Merged ${res.books} books & ${res.cards} cards safely!`, 'joy');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Invalid backup JSON file.', 'warn');
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  };

  const handleGitHubSync = async () => {
    setSyncing(true);
    setSyncStatus('Talking to GitHub…');
    try {
      const res = await syncWithGitHub(settings.githubSync);
      updateGitHubSync({ lastSyncedAt: res.syncedAt });
      await refresh();
      audioEngine.play('celebrate');
      setSyncStatus(res.message);
      notify('Synced.', 'joy');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed.';
      setSyncStatus(msg);
      notify(msg, 'warn');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            className="fixed inset-x-4 top-[6vh] z-50 mx-auto max-h-[88vh] max-w-xl overflow-y-auto rounded-2xl border border-border bg-paper p-6 shadow-2xl space-y-6"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-hand text-3xl text-ink">Backup and sync</h2>
                <p className="font-serif text-[15px] text-ink-soft">
                  Your quotes live in <strong>this browser</strong>. Clearing its data deletes them, so export a copy or turn on sync.
                </p>
                <p className="mt-1 font-sans text-[14px] text-ink-muted">
                  This browser currently holds {booksCount} book{booksCount === 1 ? '' : 's'}, {cardsCount} highlight{cardsCount === 1 ? '' : 's'}, {themesCount} theme{themesCount === 1 ? '' : 's'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full p-2 text-ink-muted hover:bg-accent-soft hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Install App (PWA) prompt when supported */}
            {installPrompt && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-accent/35 bg-accent-soft px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <Smartphone className="h-4 w-4 text-accent" />
                  <span className="font-serif text-[15px] text-ink">
                    Install as an offline app on this device
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void installPrompt.prompt();
                    setInstallPrompt(null);
                  }}
                  className="shrink-0 rounded-full bg-accent px-3.5 py-1.5 font-sans text-[15px] font-medium text-paper"
                >
                  Install
                </button>
              </div>
            )}

            {/* One-click Local Backups */}
            <div className="space-y-3 rounded-xl border border-border bg-card p-4">
              <p className="font-sans text-[14px] font-medium text-ink-muted">
                Keep a copy
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => void downloadJsonBackup()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-paper px-3 py-2.5 font-sans text-[15px] text-ink-soft hover:border-accent/50 hover:text-ink"
                >
                  <Download className="h-3.5 w-3.5" /> Save a backup
                </button>
                <button
                  type="button"
                  onClick={() => void downloadMarkdownVaultZip()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-paper px-3 py-2.5 font-sans text-[15px] text-ink-soft hover:border-accent/50 hover:text-ink"
                >
                  <FileArchive className="h-3.5 w-3.5" /> Save as Markdown
                </button>
                <button
                  type="button"
                  onClick={() => importRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-paper px-3 py-2.5 font-sans text-[15px] text-ink-soft hover:border-accent/50 hover:text-ink"
                >
                  <Upload className="h-3.5 w-3.5" /> Restore a backup
                </button>
                <input
                  ref={importRef}
                  type="file"
                  accept=".json"
                  onChange={(e) => void handleImportJson(e.target.files)}
                  className="hidden"
                />
              </div>
            </div>

            {/* Private GitHub Repo Sync (calm collapsible accordion) */}
            <div className="rounded-xl border border-border bg-card">
              <button
                type="button"
                onClick={() => setGithubExpanded((v) => !v)}
                className="flex w-full items-center justify-between gap-2 p-4 text-left"
              >
                <div className="flex items-center gap-2">
                  <Github className="h-3.5 w-3.5 text-ink-muted" />
                  <span className="font-sans text-[14px] font-medium text-ink-soft">
                    Sync through a private GitHub repository
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {settings.githubSync.lastSyncedAt && (
                    <span className="font-sans text-[14px] text-emerald-700 dark:text-emerald-400">
                      Synced {formatShortDate(settings.githubSync.lastSyncedAt)}
                    </span>
                  )}
                  <ChevronDown
                    className={`h-4 w-4 text-ink-muted transition-transform ${
                      githubExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </div>
              </button>

              {githubExpanded && (
                <div className="space-y-3 border-t border-border/70 px-4 pb-4 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        setSyncWizardOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-3.5 py-1.5 font-sans text-[15px] font-medium text-accent hover:bg-accent hover:text-paper"
                    >
                      <Sparkles className="h-3.5 w-3.5" /> Set it up step by step
                    </button>

                    <label className="inline-flex items-center gap-2 font-sans text-[15px] text-ink-soft">
                      <input
                        type="checkbox"
                        checked={settings.githubSync.autoSync}
                        onChange={(e) => updateGitHubSync({ autoSync: e.target.checked })}
                        className="h-4 w-4 accent-[#B5321A]"
                      />
                      Sync by itself
                    </label>
                  </div>

                  <p className="font-serif text-[14px] leading-relaxed text-ink-soft">
                    Your vault is saved to a <strong>private</strong> repository of yours, so every device can share it. The token stays in this browser.
                  </p>

                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={settings.githubSync.owner}
                      onChange={(e) => updateGitHubSync({ owner: e.target.value })}
                      placeholder="GitHub username"
                      className="rounded-lg border border-border bg-paper px-3 py-2 font-sans text-[15px] text-ink focus:border-accent focus:outline-none"
                    />
                    <input
                      type="text"
                      value={settings.githubSync.repo}
                      onChange={(e) => updateGitHubSync({ repo: e.target.value })}
                      placeholder="Private repo name"
                      className="rounded-lg border border-border bg-paper px-3 py-2 font-sans text-[15px] text-ink focus:border-accent focus:outline-none"
                    />
                    <input
                      type="text"
                      value={settings.githubSync.branch}
                      onChange={(e) => updateGitHubSync({ branch: e.target.value })}
                      placeholder="Branch (main)"
                      className="rounded-lg border border-border bg-paper px-3 py-2 font-sans text-[15px] text-ink focus:border-accent focus:outline-none"
                    />
                    <input
                      type="text"
                      value={settings.githubSync.folder}
                      onChange={(e) => updateGitHubSync({ folder: e.target.value })}
                      placeholder="Folder (vault)"
                      className="rounded-lg border border-border bg-paper px-3 py-2 font-sans text-[15px] text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                  <input
                    type="password"
                    value={settings.githubSync.token}
                    onChange={(e) => updateGitHubSync({ token: e.target.value })}
                    placeholder="Fine-grained PAT (Contents: Read & Write on that private repo)"
                    className="w-full rounded-lg border border-border bg-paper px-3 py-2 font-sans text-[15px] text-ink focus:border-accent focus:outline-none"
                  />

                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => void handleGitHubSync()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent py-2.5 font-sans text-[15px] font-medium text-paper transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    <Cloud className="h-4 w-4" />
                    {syncing ? 'Syncing…' : 'Sync now'}
                  </button>

                  {syncStatus && (
                    <p className="rounded-lg bg-accent-soft px-3 py-2 font-note text-base text-accent">
                      {syncStatus}
                    </p>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
