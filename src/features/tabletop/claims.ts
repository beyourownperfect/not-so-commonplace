const KEY = 'commonplace_chapter_claims_v1';

function readAll(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

/**
 * This device's own copy of each chapter's claim. A device on an older version of the app does not
 * know the field and drops it when it saves the board, so a board that comes back without one
 * (undefined, where a claim the reader cleared is '') gets it back from here.
 */
export const recallClaim = (boardId: string): string | undefined => readAll()[boardId];

export function rememberClaim(boardId: string, claim: string): void {
  const all = readAll();
  if (all[boardId] === claim) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...all, [boardId]: claim }));
  } catch {
    // No room or no access: the claim is still in the vault
  }
}
