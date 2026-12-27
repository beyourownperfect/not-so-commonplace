import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronRight, Cloud, ExternalLink, Lock, X } from 'lucide-react';
import { useState } from 'react';
import { audioEngine } from '../../audio/engine';
import { useAppStore } from '../../store/useAppStore';
import { autoSync } from './autoSync';

interface SyncWizardModalProps {
  open: boolean;
  onClose: () => void;
}

export function SyncWizardModal({ open, onClose }: SyncWizardModalProps) {
  const settings = useAppStore((s) => s.settings);
  const updateGitHubSync = useAppStore((s) => s.updateGitHubSync);
  const notify = useAppStore((s) => s.notify);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [testing, setTesting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const cfg = settings.githubSync;

  const handleTestAndEnable = async () => {
    if (!cfg.owner.trim() || !cfg.repo.trim() || !cfg.token.trim()) {
      setErrorMsg('Please fill in your GitHub username, private repo name, and token.');
      return;
    }
    setTesting(true);
    setErrorMsg(null);
    setResultMsg('Connecting gently to your private GitHub vault…');
    try {
      updateGitHubSync({ autoSync: true });
      await autoSync.runSync('full');
      const state = useAppStore.getState();
      if (state.syncState === 'error') {
        throw new Error(state.syncMessage || 'Could not reach repository.');
      }
      audioEngine.play('celebrate');
      setResultMsg(state.syncMessage || 'Connected! Auto-sync is now live.');
      notify('Auto cross-device sync is enabled!', 'joy');
    } catch (err) {
      updateGitHubSync({ autoSync: false });
      setResultMsg(null);
      setErrorMsg(err instanceof Error ? err.message : 'Connection failed.');
    } finally {
      setTesting(false);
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
            onClick={onClose}
            className="fixed inset-0 z-[60] bg-black/35 backdrop-blur-[2px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Private GitHub Vault setup wizard"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            className="fixed inset-x-4 top-[8vh] z-[60] mx-auto max-h-[84vh] max-w-lg overflow-y-auto rounded-2xl border border-border bg-paper p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-hand text-3xl text-ink">2-Minute Vault Setup</h2>
                <p className="font-serif text-[15px] text-ink-soft">
                  Sync highlights silently across every laptop and phone.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close setup wizard"
                onClick={onClose}
                className="rounded-full p-2 text-ink-muted hover:bg-accent-soft hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Quiet 3-step indicator */}
            <div className="flex items-center gap-2 font-sans text-[14px]">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setStep(n as 1 | 2 | 3)}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-full border py-1.5 transition-colors ${
                    step === n
                      ? 'border-accent bg-accent-soft font-medium text-accent'
                      : step > n
                        ? 'border-emerald-700/30 bg-emerald-700/10 text-emerald-800 dark:text-emerald-300'
                        : 'border-border bg-card text-ink-muted'
                  }`}
                >
                  {step > n ? <Check className="h-3 w-3" /> : <span>{n}</span>}
                  <span>{n === 1 ? 'Repo' : n === 2 ? 'Token' : 'Connect'}</span>
                </button>
              ))}
            </div>

            {step === 1 && (
              <div className="space-y-4 rounded-xl border border-border bg-card p-5 font-serif text-[15.5px] leading-relaxed text-ink-soft">
                <p className="flex items-center gap-2 font-medium text-ink">
                  <Lock className="h-4 w-4 text-accent" /> Step 1 — Create a Private Vault Repo
                </p>
                <p>
                  Create a <strong>private</strong> empty GitHub repository to hold your notes as versioned JSON — completely separate from the public app code.
                </p>
                <a
                  href="https://github.com/new?name=not-so-commonplace-vault&visibility=private"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-4 py-2 font-sans text-[15px] font-medium text-accent hover:bg-accent hover:text-paper"
                >
                  Open GitHub New Repo <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <input
                    type="text"
                    value={cfg.owner}
                    onChange={(e) => updateGitHubSync({ owner: e.target.value })}
                    placeholder="GitHub username"
                    className="rounded-lg border border-border bg-paper px-3 py-2 font-sans text-[15px] text-ink focus:border-accent focus:outline-none"
                  />
                  <input
                    type="text"
                    value={cfg.repo}
                    onChange={(e) => updateGitHubSync({ repo: e.target.value })}
                    placeholder="not-so-commonplace-vault"
                    className="rounded-lg border border-border bg-paper px-3 py-2 font-sans text-[15px] text-ink focus:border-accent focus:outline-none"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1 rounded-full bg-accent px-5 py-2 font-sans text-[15px] font-medium text-paper"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4 rounded-xl border border-border bg-card p-5 font-serif text-[15.5px] leading-relaxed text-ink-soft">
                <p className="font-medium text-ink">Step 2 — Create a Minimal Fine-Grained Token</p>
                <ol className="list-decimal space-y-1.5 pl-5 text-[14.5px]">
                  <li>Choose <strong>Only select repositories</strong> → pick <code>{cfg.repo || 'not-so-commonplace-vault'}</code>.</li>
                  <li>Under <strong>Repository permissions → Contents</strong>, select <strong>Read and write</strong>.</li>
                  <li>Generate the token and paste it below. It stays strictly inside this browser’s local storage.</li>
                </ol>
                <a
                  href="https://github.com/settings/personal-access-tokens/new"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-4 py-2 font-sans text-[15px] font-medium text-accent hover:bg-accent hover:text-paper"
                >
                  Open GitHub Token Page <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <input
                  type="password"
                  value={cfg.token}
                  onChange={(e) => updateGitHubSync({ token: e.target.value })}
                  placeholder="github_pat_…"
                  className="w-full rounded-lg border border-border bg-paper px-3 py-2 font-sans text-[15px] text-ink focus:border-accent focus:outline-none"
                />
                <div className="flex justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="rounded-full border border-border px-4 py-2 font-sans text-[15px] text-ink-soft"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-1 rounded-full bg-accent px-5 py-2 font-sans text-[15px] font-medium text-paper"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4 rounded-xl border border-border bg-card p-5">
                <p className="font-serif text-[15.5px] leading-relaxed text-ink-soft">
                  Ready to connect <strong className="text-ink">{cfg.owner || 'your'}/{cfg.repo}</strong>. Auto-sync will pull on open, debounce edits into a single calm commit, and resolve deletions safely using tombstones.
                </p>

                <button
                  type="button"
                  disabled={testing}
                  onClick={() => void handleTestAndEnable()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent py-2.5 font-sans text-[15px] font-medium text-paper hover:opacity-90 disabled:opacity-50"
                >
                  <Cloud className="h-4 w-4" />
                  {testing ? 'Connecting…' : 'Test & Enable Auto-Sync'}
                </button>

                {resultMsg && (
                  <p className="rounded-lg bg-emerald-700/10 px-3 py-2 font-note text-base text-emerald-900 dark:text-emerald-200">
                    {resultMsg}
                  </p>
                )}
                {errorMsg && (
                  <p className="rounded-lg bg-rose-500/10 px-3 py-2 font-note text-base text-rose-800 dark:text-rose-200">
                    {errorMsg}
                  </p>
                )}

                <div className="flex justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="rounded-full border border-border px-4 py-1.5 font-sans text-[15px] text-ink-soft"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-full px-4 py-1.5 font-sans text-[15px] text-ink-soft hover:text-ink"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
