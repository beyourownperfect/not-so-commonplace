import type { ReactNode } from 'react';
import { DraftField } from '../../components/DraftField';
import { FormattedQuote } from '../../components/FormattedQuote';
import type { Card } from '../../db/schema';
import { authorName, isOwnThought, sourceLine } from '../../lib/vault';
import { fieldId, firstWords, type Entry } from './boardItems';

type Save = (next: string, from: string) => void;

interface ChapterSheetProps {
  claim: string;
  intro: string;
  entries: Entry[];
  reading: boolean;
  onReading: (reading: boolean) => void;
  /** Says which card a note was written for, when the cards around it have changed. */
  writtenFor: (itemId: string) => string | undefined;
  onSettle: (itemId: string) => void;
  onIntro: Save;
  onBridge: (itemId: string, next: string, from: string) => void;
  onWords: (cardId: string, next: string, from: string) => void;
  onThought: (cardId: string, next: string, from: string) => void;
  onExport: () => void;
  onPrint: () => void;
  onDelete: () => void;
}

const nameOf = (card: Card) => authorName(card.author) || card.bookTitle;

/** The chapter being written: the reader's words first, each quote under them as support. */
export function ChapterSheet(props: ChapterSheetProps) {
  const { claim, intro, entries, reading, onReading, onExport, onPrint, onDelete } = props;
  return (
    <article className="flex min-w-0 flex-col gap-6 bg-white px-5 py-7 sm:p-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-hand text-[26px]">The chapter</h2>
        {entries.length > 0 && (
          <button type="button" aria-pressed={reading} onClick={() => onReading(!reading)} className="btn-line">
            {reading ? 'Back to writing' : 'Read it through'}
          </button>
        )}
      </div>
      {reading ? <Reading claim={claim} intro={intro} entries={entries} /> : <Writing {...props} />}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 pt-2">
        {entries.length > 0 && (
          <>
            <button type="button" onClick={onExport} className="btn-red">
              Export the chapter
            </button>
            <button type="button" onClick={onPrint} className="btn-line">
              Print the cards, 4 by 6
            </button>
          </>
        )}
        <button type="button" onClick={onDelete} className="btn-text">
          Delete this chapter
        </button>
      </div>
    </article>
  );
}

function Writing({ intro, entries, writtenFor, onSettle, onIntro, onBridge, onWords, onThought }: ChapterSheetProps) {
  return (
    <>
      <Box label="Opening" value={intro} onSave={onIntro} />
      {entries.map(({ item, card }, i) => {
        const next = entries[i + 1]?.card;
        const meant = writtenFor(item.id);
        return (
          <div key={item.id} className="flex flex-col gap-4">
            {isOwnThought(card) ? (
              <Box
                id={fieldId('words', item.id)}
                label="My own thought"
                value={card.text}
                required
                onSave={(text, from) => onThought(card.id, text, from)}
              />
            ) : (
              <>
                <Box
                  id={fieldId('words', item.id)}
                  label="In my words"
                  ask={`What is ${nameOf(card)} telling you? Say it your way.`}
                  value={card.reflection}
                  onSave={(text, from) => onWords(card.id, text, from)}
                />
                <blockquote className={`stock-${card.stockColor} flex flex-col gap-1.5 px-5 py-4`}>
                  <p className="font-hand text-[19px] leading-[1.4]">
                    <FormattedQuote text={card.text} />
                  </p>
                  <footer className="text-[15px]">{sourceLine(card)}</footer>
                </blockquote>
              </>
            )}
            <Box
              id={fieldId('join', item.id)}
              label={next ? 'What carries me to the next' : 'Closing'}
              ask={next && `Why does “${firstWords(next)}” come next? Because, but, or so?`}
              value={item.bridgeNote}
              onSave={(note, from) => onBridge(item.id, note, from)}
            >
              {meant && (
                <div className="flex flex-wrap items-center gap-x-4 bg-blush px-4 text-[15px]">
                  <p className="py-2">{meant}. Does it still fit?</p>
                  <button type="button" onClick={() => onSettle(item.id)} className="btn-text text-[15px]">
                    It fits
                  </button>
                </div>
              )}
            </Box>
          </div>
        );
      })}
    </>
  );
}

/** A labelled place to write. While it is empty it is tinted, and `ask` says what belongs there. */
function Box({
  id,
  label,
  ask,
  value,
  required,
  onSave,
  children,
}: {
  id?: string;
  label: string;
  ask?: string;
  value: string;
  required?: boolean;
  onSave: Save;
  children?: ReactNode;
}) {
  const empty = !value.trim();
  const rows = Math.max(empty ? 2 : 1, value.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 58)), 0));
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex flex-col gap-1 text-[15px] font-semibold">
        {label}
        {empty && ask && <span className="text-base font-normal">{ask}</span>}
        <DraftField
          id={id}
          value={value}
          rows={rows}
          required={required}
          onSave={onSave}
          className={`mt-0.5 block w-full resize-y text-[19px] font-normal leading-[1.6] ${
            empty && ask ? 'bg-blush px-3.5 py-2' : 'border-l-4 border-sun bg-transparent pl-4'
          }`}
        />
      </label>
      {children}
    </div>
  );
}

function Reading({ claim, intro, entries }: Pick<ChapterSheetProps, 'claim' | 'intro' | 'entries'>) {
  const prose = 'whitespace-pre-line text-[19px] leading-[1.65]';
  return (
    <div className="flex flex-col gap-5">
      {claim.trim() && <p className="font-hand text-[24px] leading-[1.35]">{claim}</p>}
      {intro.trim() && <p className={prose}>{intro}</p>}
      {entries.map(({ item, card }) => (
        <div key={item.id} className="flex flex-col gap-5">
          {card.reflection.trim() && <p className={prose}>{card.reflection}</p>}
          {isOwnThought(card) ? (
            <p className={prose}>
              <FormattedQuote text={card.text} />
            </p>
          ) : (
            <blockquote className="flex flex-col gap-1 pl-5 sm:pl-8">
              <p className="font-hand text-[20px] leading-[1.45]">
                <FormattedQuote text={card.text} />
              </p>
              <footer className="text-[15px]">{sourceLine(card)}</footer>
            </blockquote>
          )}
          {item.bridgeNote.trim() && <p className={prose}>{item.bridgeNote}</p>}
        </div>
      ))}
    </div>
  );
}
