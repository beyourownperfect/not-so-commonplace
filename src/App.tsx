import {
  BookOpen,
  Cloud,
  Inbox,
  Layers,
  LayoutPanelLeft,
  Network,
  Plus,
  Shuffle,
  Trash2,
} from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { audioEngine } from './audio/engine';
import { AudioControls } from './components/AudioControls';
import { PwaUpdatePrompt } from './components/PwaUpdatePrompt';
import { SourceBacktracker } from './components/SourceBacktracker';
import { ToastStack } from './components/ToastStack';
import { KnowledgeGraphView } from './features/graph/KnowledgeGraphView';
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
import { useAppStore, type NavTab } from './store/useAppStore';

const NAV_ITEMS: { id: NavTab; label: string; icon: ReactNode }[] = [
  { id: 'desk', label: 'Desk', icon: <Inbox className="h-3.5 w-3.5" /> },
  { id: 'themes', label: 'Themes', icon: <Layers className="h-3.5 w-3.5" /> },
  { id: 'library', label: 'Library', icon: <BookOpen className="h-3.5 w-3.5" /> },
  { id: 'shuffle', label: 'Shuffle', icon: <Shuffle className="h-3.5 w-3.5" /> },
  { id: 'tabletop', label: 'Tabletop', icon: <LayoutPanelLeft className="h-3.5 w-3.5" /> },
  { id: 'graph', label: 'Graph', icon: <Network className="h-3.5 w-3.5" /> },
  { id: 'trash', label: 'Trash', icon: <Trash2 className="h-3.5 w-3.5" /> },
];

export default function App() {
  const init = useAppStore((s) => s.init);
  const initialized = useAppStore((s) => s.initialized);
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const cards = useAppStore((s) => s.cards);
  const books = useAppStore((s) => s.books);
  const setImportModalOpen = useAppStore((s) => s.setImportModalOpen);
  const setSettingsModalOpen = useAppStore((s) => s.setSettingsModalOpen);
  const syncWizardOpen = useAppStore((s) => s.syncWizardOpen);
  const setSyncWizardOpen = useAppStore((s) => s.setSyncWizardOpen);
  const syncState = useAppStore((s) => s.syncState);
  const syncMessage = useAppStore((s) => s.syncMessage);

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

  const hiddenBookIds = new Set(books.filter((b) => b.hidden).map((b) => b.id));
  const inboxCount = cards.filter((c) => c.status === 'inbox' && !hiddenBookIds.has(c.bookId)).length;
  const trashCount = cards.filter((c) => c.status === 'trash').length;

  const syncDotClass =
    syncState === 'syncing'
      ? 'bg-amber-500 animate-pulse'
      : syncState === 'synced'
        ? 'bg-emerald-600 dark:bg-emerald-400'
        : syncState === 'offline'
          ? 'bg-amber-500'
          : syncState === 'error'
            ? 'bg-rose-600'
            : '';

  return (
    <div className="min-h-screen flex flex-col">
      {/* Calm, minimalist top study bar */}
      <header className="print:hidden sticky top-0 z-30 border-b border-border bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-3 sm:px-6 lg:flex-nowrap">
          <button
            type="button"
            onClick={() => setActiveTab('desk')}
            className="flex shrink-0 items-baseline gap-2.5 text-left"
          >
            <span className="hand-underline whitespace-nowrap font-hand text-[28px] font-semibold tracking-wide text-ink sm:text-3xl">
              Not So Commonplace
            </span>
          </button>

          <nav className="order-3 flex w-full items-center justify-center gap-0.5 overflow-x-auto pb-0.5 lg:order-2 lg:w-auto lg:overflow-visible lg:pb-0">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              const badge =
                item.id === 'desk' ? inboxCount : item.id === 'trash' ? trashCount : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 font-sans text-xs transition-all xl:px-3 ${
                    active
                      ? 'bg-accent text-paper shadow-sm'
                      : 'text-ink-soft hover:bg-card hover:text-ink'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {badge > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-medium ${
                        active ? 'bg-paper/25 text-paper' : 'bg-accent-soft text-accent'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="order-2 flex shrink-0 items-center gap-1.5 lg:order-3">
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-full bg-accent px-3.5 py-1.5 font-sans text-xs font-medium text-paper transition-opacity hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Add</span>
            </button>
            <button
              type="button"
              aria-label="Backup & sync"
              onClick={() => setSettingsModalOpen(true)}
              className="relative rounded-full border border-border bg-card/70 p-1.5 text-ink-soft transition-colors hover:border-accent/40 hover:text-ink"
              title={syncMessage || 'Backup & Private GitHub Sync'}
            >
              <Cloud className="h-3.5 w-3.5" />
              {syncDotClass && (
                <span
                  className={`absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full ring-2 ring-paper ${syncDotClass}`}
                />
              )}
            </button>
            <AudioControls />
          </div>
        </div>
      </header>

      {/* Main serene workspace */}
      <main className="print:hidden mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6">
        {!initialized ? (
          <div className="py-24 text-center font-hand text-2xl text-ink-muted">
            Setting up your reading desk…
          </div>
        ) : (
          <>
            {activeTab === 'desk' && <SortingDeskView />}
            {activeTab === 'themes' && <ThemesView />}
            {activeTab === 'library' && <LibraryView />}
            {activeTab === 'shuffle' && <ShuffleView />}
            {activeTab === 'tabletop' && <TabletopView />}
            {activeTab === 'graph' && <KnowledgeGraphView />}
            {activeTab === 'trash' && <TrashView />}
          </>
        )}
      </main>

      <footer className="print:hidden mx-auto w-full max-w-6xl px-6 py-6 text-center font-serif text-xs italic text-ink-muted">
        Inspired by Robert Greene &amp; Ryan Holiday · Stored locally in this browser —{' '}
        <button
          type="button"
          onClick={() => setSettingsModalOpen(true)}
          className="underline decoration-border underline-offset-2 transition-colors hover:text-accent"
        >
          export or sync across devices
        </button>
      </footer>

      {/* Global overlays & drawers */}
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
