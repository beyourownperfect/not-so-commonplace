import type { NavTab, Place } from '../store/useAppStore';

export interface Route {
  tab: NavTab;
  place: Place;
}

const NAMES: Record<NavTab, string> = {
  home: '',
  desk: 'desk',
  themes: 'covers',
  library: 'books',
  graph: 'graph',
  tabletop: 'tabletop',
  shuffle: 'quote',
  trash: 'trash',
};

/** Page addresses live after the #, so GitHub Pages serves them without any setup. */
export function formatRoute({ tab, place }: Route): string {
  if (tab === 'library' && place.author) return `#/authors/${encodeURIComponent(place.author)}`;
  const id =
    tab === 'themes' || tab === 'graph'
      ? place.theme
      : tab === 'library'
        ? place.book
        : tab === 'tabletop'
          ? place.board
          : null;
  return `#/${NAMES[tab]}${id ? `/${encodeURIComponent(id)}` : ''}`;
}

export function parseRoute(hash: string): Route {
  const [name = '', raw = ''] = hash.replace(/^#\/?/, '').split('/');
  let id = '';
  try {
    id = decodeURIComponent(raw);
  } catch {
    // A mangled address opens the section without an item
  }
  if (name === 'authors') return { tab: 'library', place: { author: id || null } };
  const tab = (Object.keys(NAMES) as NavTab[]).find((t) => NAMES[t] === name) ?? 'home';
  if (tab === 'themes') return { tab, place: { theme: id || null } };
  if (tab === 'library') return { tab, place: { book: id || null } };
  if (tab === 'graph') return { tab, place: { theme: id || null } };
  if (tab === 'tabletop') return { tab, place: { board: id || null } };
  return { tab, place: {} };
}
