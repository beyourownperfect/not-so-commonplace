import { useEffect } from 'react';
import { useAppStore } from '../store/useAppStore';
import { formatRoute, parseRoute } from './route';

type State = ReturnType<typeof useAppStore.getState>;

const addressOf = (s: State) =>
  formatRoute({
    tab: s.activeTab,
    place: {
      theme: s.selectedThemeFilter,
      book: s.selectedBookFilter,
      author: s.selectedAuthorFilter,
      board: s.activeBoardId,
    },
  });

function openAddress(): void {
  const { tab, place } = parseRoute(window.location.hash);
  useAppStore.setState((s) => ({
    activeTab: tab,
    selectedThemeFilter: place.theme ?? null,
    selectedBookFilter: place.book ?? null,
    selectedAuthorFilter: place.author ?? null,
    activeBoardId: place.board ?? s.activeBoardId,
  }));
}

/**
 * Keeps the address and the screen in step, so Back and Forward move between screens.
 * Starts only once the vault is open: a shared quote arrives in the address and is read first.
 */
export function useAddress(ready: boolean): void {
  useEffect(() => {
    if (!ready) return;
    openAddress();
    let queued = false;
    const push = () => {
      queued = false;
      const next = addressOf(useAppStore.getState());
      const now = window.location.hash || '#/';
      if (next === now) return;
      // The same section with its first item filled in is not a new step for Back
      const refined = next.startsWith(`${now}/`) && parseRoute(now).tab === 'tabletop';
      window.history[refined ? 'replaceState' : 'pushState'](null, '', next);
      if (!refined && parseRoute(now).tab !== parseRoute(next).tab) window.scrollTo({ top: 0 });
      else if (!refined && next.startsWith('#/covers')) window.scrollTo({ top: 0 });
    };
    const stop = useAppStore.subscribe((s, before) => {
      if (queued || addressOf(s) === addressOf(before)) return;
      queued = true;
      queueMicrotask(push);
    });
    window.addEventListener('popstate', openAddress);
    return () => {
      stop();
      window.removeEventListener('popstate', openAddress);
    };
  }, [ready]);
}
