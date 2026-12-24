import { Bird, CloudRain, Flame, Moon, Sun, Volume2, VolumeX } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { AMBIENCE_META } from '../audio/ambientPlayer';
import { audioEngine } from '../audio/engine';
import type { AmbienceTrack, SoundPack } from '../db/schema';
import { useAppStore } from '../store/useAppStore';

const TRACK_ICON: Record<Exclude<AmbienceTrack, 'off'>, ReactNode> = {
  birds: <Bird className="h-3.5 w-3.5" />,
  rain: <CloudRain className="h-3.5 w-3.5" />,
  fireplace: <Flame className="h-3.5 w-3.5" />,
};

export function AudioControls() {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const [open, setOpen] = useState(false);

  const activeTrack = settings.ambienceTrack;
  const activeVolume =
    activeTrack === 'off' ? 0 : settings.ambienceVolumes[activeTrack];

  const selectTrack = (track: AmbienceTrack) => {
    updateSettings({
      ambienceTrack: track,
      birdsEnabled: track !== 'off',
    });
    if (track !== 'off') audioEngine.play('plop');
  };

  const quickToggleAmbience = () => {
    if (activeTrack === 'off') {
      selectTrack('birds');
    } else {
      selectTrack('off');
    }
  };

  const setActiveTrackVolume = (val: number) => {
    if (activeTrack === 'off') return;
    updateSettings({
      ambienceVolumes: {
        ...settings.ambienceVolumes,
        [activeTrack]: val,
      },
      birdsVolume: activeTrack === 'birds' ? val : settings.birdsVolume,
    });
  };

  return (
    <div className="relative flex items-center gap-1.5">
      {/* Quick ambience toggle */}
      <button
        type="button"
        onClick={quickToggleAmbience}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 font-sans text-xs transition-all ${
          activeTrack !== 'off'
            ? 'border-emerald-700/35 bg-emerald-700/12 text-emerald-800 dark:border-emerald-400/35 dark:text-emerald-300'
            : 'border-border bg-card/70 text-ink-soft hover:border-accent/40 hover:text-ink'
        }`}
        title={
          activeTrack === 'off'
            ? 'Play Morning Garden Birds'
            : `Playing ${AMBIENCE_META[activeTrack].label} — click to mute`
        }
      >
        <span className={activeTrack !== 'off' ? 'animate-pulse' : ''}>
          {activeTrack === 'off' ? <Bird className="h-3.5 w-3.5" /> : TRACK_ICON[activeTrack]}
        </span>
        <span className="hidden xl:inline">
          {activeTrack === 'off' ? 'Birds' : AMBIENCE_META[activeTrack].shortLabel}
        </span>
      </button>

      {/* Soundscape mixer popover */}
      <button
        type="button"
        aria-label="Soundscape & audio settings"
        onClick={() => setOpen((o) => !o)}
        className="rounded-full border border-border bg-card/70 p-1.5 text-ink-soft transition-colors hover:border-accent/40 hover:text-ink"
        title="Soundscape & interaction sounds"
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
        aria-label={settings.themeMode === 'light' ? 'Switch to evening candlelight' : 'Switch to morning paper'}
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
          <div className="absolute right-0 top-11 z-40 w-72 rounded-2xl border border-border bg-card p-4 shadow-card-hover space-y-4">
            <div>
              <p className="font-hand text-xl text-ink">Quiet Soundscape</p>
              <p className="font-sans text-[10px] text-ink-muted">
                Smooth crossfade · remembers volume per track
              </p>

              <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                {(['off', 'birds', 'rain', 'fireplace'] as AmbienceTrack[]).map((tr) => {
                  const selected = activeTrack === tr;
                  return (
                    <button
                      key={tr}
                      type="button"
                      onClick={() => selectTrack(tr)}
                      className={`flex flex-col items-center gap-1 rounded-xl border py-2 font-sans text-[10px] transition-colors ${
                        selected
                          ? 'border-emerald-700/40 bg-emerald-700/12 text-emerald-800 dark:border-emerald-400/40 dark:text-emerald-300'
                          : 'border-border bg-paper/60 text-ink-soft hover:border-accent/40'
                      }`}
                    >
                      {tr === 'off' ? (
                        <VolumeX className="h-3.5 w-3.5" />
                      ) : (
                        TRACK_ICON[tr]
                      )}
                      <span>{tr === 'off' ? 'Off' : AMBIENCE_META[tr].shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              {activeTrack !== 'off' && (
                <div className="mt-3">
                  <label className="flex items-center justify-between font-sans text-[11px] text-ink-soft">
                    <span>{AMBIENCE_META[activeTrack].label}</span>
                    <span>{Math.round(activeVolume * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min={0.05}
                    max={0.95}
                    step={0.02}
                    value={activeVolume}
                    onChange={(e) => setActiveTrackVolume(Number(e.target.value))}
                    className="mt-1 w-full accent-[#9e5a42]"
                  />
                </div>
              )}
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
