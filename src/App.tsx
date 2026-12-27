import {
  BookOpen,
  Home,
  Inbox,
  LayoutPanelLeft,
  Menu,
  Network,
  Image as Picture,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { audioEngine } from './audio/engine';
import { AudioControls } from './components/AudioControls';
import { PwaUpdatePrompt } from './components/PwaUpdatePrompt';
import { SourceBacktracker } from './components/SourceBacktracker';
import { ToastStack } from './components/ToastStack';
import { KnowledgeGraphView } from './features/graph/KnowledgeGraphView';
import { HomeView } from './features/home/HomeView';
import { EpubReaderModal } from './features/import/EpubReaderModal';
import { ImportModal } from './features/import/ImportModal';
import { LibraryView } from './features/library/LibraryView';
import { PrintModal } from './features/print/PrintModal';
import { ShuffleView } from './features/shuffle/ShuffleView';
import { SortingDeskView } from './features/sorting-desk/SortingDeskView';
import { SettingsModal } from './features/sync/SettingsModal';
import { SyncWizardModal } from './features/sync/SyncWizardModal';
import { TabletopView } from './features/tabletop/TabletopView';
import { ThemesView } from './features/themes/ThemesView';
import { TrashView } from './features/trash/TrashView';
import { useAddress } from './lib/useAddress';
import { useAppStore, type NavTab } from './store/useAppStore';

const NAV: { id: NavTab; label: string; icon: LucideIcon }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'desk', label: 'Desk', icon: Inbox },
  { id: 'themes', label: 'Covers', icon: Picture },
  { id: 'library', label: 'Books', icon: BookOpen },
  { id: 'graph', label: 'Graph', icon: Network },
  { id: 'tabletop', label: 'Tabletop', icon: LayoutPanelLeft },
];

const SYNC_LINE: Record<string, string> = {
  syncing: 'Syncing now',
  synced: 'Synced',
  offline: 'Offline. Changes wait here',
  error: 'The last sync failed',
};

export default function App() {
  const init = useAppStore((s) => s.init);
  const initialized = useAppStore((s) => s.initialized);
  const activeTab = useAppStore((s) => s.activeTab);
  const go = useAppStore((s) => s.go);
  const pageTitle = usePageTitle();
  useAddress(initialized);
  const syncWizardOpen = useAppStore((s) => s.syncWizardOpen);
  const setSyncWizardOpen = useAppStore((s) => s.setSyncWizardOpen);

  useEffect(() => {
    let cleanupSync: (() => void) | undefined;
    void init().then((fn) => {
      cleanupSync = fn;
    });

    const unlock = () => audioEngine.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      cleanupSync?.();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [init]);

  useEffect(() => {
    document.title = pageTitle;
  }, [pageTitle]);

  return (
    <div className="flex min-h-screen flex-col pb-[var(--tabbar)]">
      <Header />
      <main className="flex-1 print:hidden">
        {!initialized ? (
          <p className="wrap py-24 font-hand text-[26px]">Opening your commonplace book…</p>
        ) : (
          <>
            {activeTab === 'home' && <HomeView />}
            {activeTab === 'desk' && <SortingDeskView />}
            {activeTab === 'themes' && <ThemesView />}
            {activeTab === 'library' && <LibraryView />}
            {activeTab === 'graph' && <KnowledgeGraphView />}
            {activeTab === 'tabletop' && <TabletopView />}
            {activeTab === 'shuffle' && <ShuffleView />}
            {activeTab === 'trash' && <TrashView />}
          </>
        )}
      </main>

      {/* Phones and small tablets: every section stays in reach of a thumb */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid h-[var(--tabbar)] grid-cols-6 border-t-2 border-ink bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
      >
        {NAV.map(({ id, label, icon: Icon }) => {
          const on = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={on ? 'page' : undefined}
              onClick={() => go(id)}
              className={`flex min-w-0 flex-col items-center justify-center gap-0.5 text-[12px] ${
                on ? 'bg-ink font-bold text-paper' : 'font-semibold'
              }`}
            >
              <Icon aria-hidden="true" className="h-5 w-5" />
              {label}
            </button>
          );
        })}
      </nav>

      <ImportModal />
      <SettingsModal />
      <SyncWizardModal open={syncWizardOpen} onClose={() => setSyncWizardOpen(false)} />
      <PrintModal />
      <SourceBacktracker />
      <EpubReaderModal />
      <ToastStack />
      <PwaUpdatePrompt />
    </div>
  );
}

function usePageTitle(): string {
  const tab = useAppStore((s) => s.activeTab);
  const name = NAV.find((n) => n.id === tab)?.label ?? (tab === 'trash' ? 'Trash' : 'A quote again');
  return tab === 'home' ? 'Not So Commonplace' : `${name} | Not So Commonplace`;
}

function Header() {
  const activeTab = useAppStore((s) => s.activeTab);
  const go = useAppStore((s) => s.go);
  const openImport = useAppStore((s) => s.setImportModalOpen);
  const openSettings = useAppStore((s) => s.setSettingsModalOpen);
  const syncState = useAppStore((s) => s.syncState);
  const syncMessage = useAppStore((s) => s.syncMessage);
  const trashed = useAppStore((s) => s.cards.filter((c) => c.status === 'trash').length);
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      menu.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const ground =
    activeTab === 'home' ? 'on-color bg-dawn' : activeTab === 'graph' ? 'bg-pine text-white' : 'bg-paper';
  const add = activeTab === 'graph' ? 'btn-sun' : 'btn-dark';
  const pick = (work: () => void) => () => {
    setOpen(false);
    work();
  };
  const row = 'flex min-h-[48px] w-full items-center justify-between gap-4 px-5 text-left text-base font-semibold hover:bg-accent-soft';
  const syncLine = SYNC_LINE[syncState];

  return (
    <header className={`relative z-20 print:hidden ${ground}`}>
      <div className="wrap flex min-h-[64px] items-center justify-between gap-x-6 sm:min-h-[84px]">
        <button type="button" onClick={() => go('home')} className="whitespace-nowrap text-left font-hand text-[20px] sm:text-[25px]">
          Not So Commonplace
        </button>
        <div className="flex items-center gap-2 lg:gap-6">
          <nav aria-label="Main" className="hidden gap-6 lg:flex">
            {NAV.map((n) => (
              <button
                key={n.id}
                type="button"
                aria-current={activeTab === n.id ? 'page' : undefined}
                onClick={() => go(n.id)}
                className={`min-h-[44px] text-base underline-offset-8 hover:underline ${
                  activeTab === n.id ? 'font-bold' : 'font-medium'
                }`}
              >
                {n.label}
              </button>
            ))}
          </nav>
          <button type="button" onClick={() => openImport(true)} className={`${add} !min-h-[44px] !px-4 sm:!px-5`}>
            <span>
              Add<span className="hidden sm:inline"> a book</span>
            </span>
          </button>
          <div ref={menu} className="relative">
            <button
              type="button"
              aria-expanded={open}
              aria-label="More"
              onClick={() => setOpen((v) => !v)}
              className="relative flex h-11 w-11 items-center justify-center"
            >
              {open ? <X aria-hidden="true" className="h-6 w-6" /> : <Menu aria-hidden="true" className="h-6 w-6" />}
              {(syncState === 'error' || syncState === 'offline') && !open && (
                <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-brick ring-2 ring-white" />
              )}
            </button>
            {open && (
              <div className="absolute right-0 top-[52px] w-[290px] border-2 border-ink bg-card py-2 text-ink shadow-card-hover">
                <button type="button" onClick={pick(() => go('shuffle'))} className={row}>
                  See a quote again
                </button>
                <button type="button" onClick={pick(() => openSettings(true))} className={row}>
                  <span className="flex flex-col py-2">
                    Backup and sync
                    {syncLine && (
                      <span className="text-[14px] font-normal" title={syncMessage ?? undefined}>
                        {syncLine}
                      </span>
                    )}
                  </span>
                </button>
                <button type="button" onClick={pick(() => go('trash'))} className={row}>
                  Trash {trashed > 0 && <span className="font-normal">{trashed}</span>}
                </button>
                <div className="mt-2 border-t-2 border-ink px-5 pb-3 pt-4">
                  <AudioControls />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
