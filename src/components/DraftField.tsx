import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';

type Shared = Pick<
  InputHTMLAttributes<HTMLElement>,
  'id' | 'className' | 'aria-label'
>;

interface DraftFieldProps extends Shared {
  value: string;
  /** `from` is the text the reader started typing over. */
  onSave: (next: string, from: string) => void;
  /** One line when 0, otherwise a text area with this many rows. */
  rows?: number;
  maxLength?: number;
  /** An empty value is dropped instead of saved. */
  required?: boolean;
}

const PAUSE_MS = 800;

/**
 * A text field that keeps typing on screen and saves after a pause, on leaving the field, and
 * when its screen closes, so Back never loses words. It saves only what the reader typed.
 * Give it a `key` that names the record it edits.
 */
export function DraftField({ value, onSave, rows = 0, required, ...rest }: DraftFieldProps) {
  const [draft, setDraft] = useState(value);
  const state = useRef({ draft: value, saved: value, dirty: false, onSave, required });
  state.current.onSave = onSave;
  state.current.required = required;
  const timer = useRef<number>();

  const flush = () => {
    window.clearTimeout(timer.current);
    const s = state.current;
    if (!s.dirty) return;
    if (s.required && !s.draft.trim()) return;
    s.dirty = false;
    if (s.draft === s.saved) return;
    const from = s.saved;
    s.saved = s.draft;
    s.onSave(s.draft, from);
  };

  useEffect(() => {
    if (state.current.dirty) return;
    state.current.saved = value;
    state.current.draft = value;
    setDraft(value);
  }, [value]);

  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      flush();
    };
  }, []);

  const shared = {
    ...rest,
    value: draft,
    onChange: (e: { target: { value: string } }) => {
      state.current.draft = e.target.value;
      state.current.dirty = true;
      setDraft(e.target.value);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, PAUSE_MS);
    },
    onBlur: () => {
      if (required && !state.current.draft.trim()) {
        state.current.dirty = false;
        state.current.draft = value;
        setDraft(value);
      }
      flush();
    },
  };
  return rows > 0 ? <textarea rows={rows} {...shared} /> : <input type="text" {...shared} />;
}
