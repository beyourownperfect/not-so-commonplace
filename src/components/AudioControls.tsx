import { Bird, Moon, Sun, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { audioEngine } from '../audio/engine';
import type { SoundPack } from '../db/schema';
import { useAppStore } from '../store/useAppStore';

export function AudioControls() {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const [open, setOpen] = useState(false);

  const toggleBirds = () => {
    const next = !settings.birdsEnabled;
    updateSettings({ birdsEnabled: next });
    if (next) audioEngine.play('chink');
  };

  return (
    <div className="relative flex items-center gap-1.5">
      {/* Quick birdsong ambience button */}
      <button
        type="button"
        onClick={toggleBirds}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-sans text-xs transition-all ${
          settings.birdsEnabled
            ? 'border-emerald-700/35 bg-emerald-700/12 text-emerald-800 dark:border-emerald-400/35 dark:text-emerald-300'
            : 'border-border bg-card/70 text-ink-soft hover:border-accent/40 hover:text-ink'
        }`}
        title={settings.birdsEnabled ? 'Pause birdsong' : 'Play calm birdsong ambience'}
      >
        <Bird className={`h-3.5 w-3.5 ${settings.birdsEnabled ? 'animate-pulse' : ''}`} />
        <span className="hidden xl:inline">{settings.birdsEnabled ? 'Birds on' : 'Birds'}</span>
      </button>

      {/* Sound mixer popover toggle */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="rounded-full border border-border bg-card/70 p-1.5 text-ink-soft transition-colors hover:border-accent/40 hover:text-ink"
        title="Sound & ambience settings"
      >
        {settings.soundPack === 'silent' ? (
          <VolumeX className="h-3.5 w-3.5" />
        ) : (
          <Volume2 className="h-3.5 w-3.5" />
        )}
      </button>

      {/* Daylight / Candlelight toggle */}
      <button
        type="button"
        onClick={() =>
          updateSettings({ themeMode: settings.themeMode === 'light' ? 'dark' : 'light' })
        }
        className="rounded-full border border-border bg-card/70 p-1.5 text-ink-soft transition-colors hover:border-accent/40 hover:text-ink"
        title={settings.themeMode === 'light' ? 'Evening candlelight mode' : 'Morning paper mode'}
      >
        {settings.themeMode === 'light' ? (
          <Moon className="h-3.5 w-3.5" />
        ) : (
          <Sun className="h-3.5 w-3.5" />
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-11 z-40 w-64 rounded-2xl border border-border bg-card p-4 shadow-card-hover space-y-4">
            <div>
              <p className="font-hand text-xl text-ink">Quiet Soundscape</p>
              <label className="mt-2 flex items-center justify-between font-sans text-[11px] text-ink-soft">
                <span>Slow birds & breeze</span>
                <span>{Math.round(settings.birdsVolume * 100)}%</span>
              </label>
              <input
                type="range"
                min={0}
                max={0.8}
                step={0.02}
                value={settings.birdsVolume}
                onChange={(e) => updateSettings({ birdsVolume: Number(e.target.value) })}
                className="mt-1 w-full accent-[#9e5a42]"
              />
            </div>

            <div className="border-t border-border pt-3">
              <p className="mb-2 font-sans text-[11px] font-medium uppercase tracking-[0.12em] text-ink-muted">
                Interaction Sounds
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(['cozy', 'wood', 'silent'] as SoundPack[]).map((pack) => (
                  <button
                    key={pack}
                    type="button"
                    onClick={() => {
                      updateSettings({ soundPack: pack });
                      if (pack !== 'silent') window.setTimeout(() => audioEngine.play('chink'), 40);
                    }}
                    className={`rounded-lg border px-2 py-1.5 font-sans text-[11px] capitalize transition-colors ${
                      settings.soundPack === pack
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-border text-ink-soft hover:border-accent/40'
                    }`}
                  >
                    {pack === 'cozy' ? 'Cozy' : pack === 'wood' ? 'Wood' : 'Silent'}
                  </button>
                ))}
              </div>
              {settings.soundPack !== 'silent' && (
                <>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.sfxVolume}
                    onChange={(e) => updateSettings({ sfxVolume: Number(e.target.value) })}
                    className="mt-3 w-full accent-[#9e5a42]"
                  />
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => audioEngine.play('plop')}
                      className="rounded-lg border border-border py-1 font-note text-sm text-ink-soft hover:border-accent/40 hover:text-accent"
                    >
                      Plop
                    </button>
                    <button
                      type="button"
                      onClick={() => audioEngine.play('chink')}
                      className="rounded-lg border border-border py-1 font-note text-sm text-ink-soft hover:border-accent/40 hover:text-accent"
                    >
                      Chink ✨
                    </button>
                    <button
                      type="button"
                      onClick={() => audioEngine.play('oink')}
                      className="rounded-lg border border-border py-1 font-note text-sm text-ink-soft hover:border-accent/40 hover:text-accent"
                    >
                      Oink 🐷
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
