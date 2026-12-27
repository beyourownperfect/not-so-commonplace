import { AnimatePresence, motion } from 'framer-motion';
import { Printer, X } from 'lucide-react';
import { useState } from 'react';
import { FormattedQuote } from '../../components/FormattedQuote';
import { authorName } from '../../lib/vault';
import { useAppStore } from '../../store/useAppStore';

type PrintLayout = '4x6' | 'a4-2up';

export function PrintModal() {
  const open = useAppStore((s) => s.printModalOpen);
  const cards = useAppStore((s) => s.printSourceCards) ?? [];
  const title = useAppStore((s) => s.printTitle);
  const themes = useAppStore((s) => s.themes);
  const openPrintModal = useAppStore((s) => s.openPrintModal);

  const [layout, setLayout] = useState<PrintLayout>('4x6');
  const [showRules, setShowRules] = useState(true);
  const [showNotes, setShowNotes] = useState(true);

  const handlePrint = () => {
    window.print();
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => openPrintModal(null)}
            className="print:hidden fixed inset-0 z-[65] bg-black/40 backdrop-blur-[2px]"
          />
          <div className="print-modal-root fixed inset-0 z-[65] flex flex-col bg-paper print:static print:bg-white">
            {/* Print toolbar — hidden on actual paper */}
            <header className="print:hidden flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-6 py-3.5">
              <div>
                <h2 className="font-hand text-2xl text-ink">Print the cards</h2>
                <p className="font-sans text-[14px] text-ink-muted">
                  {title}, {cards.length} card{cards.length === 1 ? '' : 's'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex rounded-full border border-border bg-paper p-0.5 font-sans text-[15px]">
                  <button
                    type="button"
                    onClick={() => setLayout('4x6')}
                    className={`rounded-full px-3 py-1 ${
                      layout === '4x6' ? 'bg-accent text-paper' : 'text-ink-soft'
                    }`}
                  >
                    4 by 6 cards
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayout('a4-2up')}
                    className={`rounded-full px-3 py-1 ${
                      layout === 'a4-2up' ? 'bg-accent text-paper' : 'text-ink-soft'
                    }`}
                  >
                    A4 sheets to cut
                  </button>
                </div>
                <label className="inline-flex items-center gap-1.5 font-sans text-[15px] text-ink-soft">
                  <input
                    type="checkbox"
                    checked={showRules}
                    onChange={(e) => setShowRules(e.target.checked)}
                    className="accent-[#B5321A]"
                  />
                  Ruled lines
                </label>
                <label className="inline-flex items-center gap-1.5 font-sans text-[15px] text-ink-soft">
                  <input
                    type="checkbox"
                    checked={showNotes}
                    onChange={(e) => setShowNotes(e.target.checked)}
                    className="accent-[#B5321A]"
                  />
                  Your words
                </label>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-1.5 font-sans text-[15px] font-medium text-paper"
                >
                  <Printer className="h-3.5 w-3.5" /> Print / Save PDF
                </button>
                <button
                  type="button"
                  aria-label="Close print preview"
                  onClick={() => openPrintModal(null)}
                  className="rounded-full p-2 text-ink-muted hover:bg-accent-soft hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            {/* Preview + printable sheet */}
            <div className="flex-1 overflow-y-auto p-6 print:overflow-visible print:p-0">
              <div
                className={
                  layout === '4x6'
                    ? 'mx-auto flex flex-col items-center gap-6 print:gap-0'
                    : 'mx-auto grid max-w-[820px] grid-cols-1 gap-5 print:grid-cols-2 print:gap-4 print:p-4'
                }
              >
                {cards.map((card, idx) => {
                  const cardThemes = card.themes
                    .map((id) => themes.find((t) => t.id === id)?.name)
                    .filter(Boolean);
                  const loc = card.locator.page
                    ? `p. ${card.locator.page}`
                    : card.locator.chapter ?? '';

                  return (
                    <article
                      key={card.id}
                      className={`print-index-card flex flex-col justify-between border border-[#6e5a44]/40 bg-white text-[#2b2620] ${
                        layout === '4x6'
                          ? 'h-[384px] w-[576px] max-w-full rounded-lg p-6 shadow-md print:h-[4in] print:w-[6in] print:rounded-none print:border-0 print:shadow-none print:break-after-page'
                          : 'min-h-[260px] rounded border-dashed p-5 print:break-inside-avoid'
                      } ${showRules ? 'ruled-surface' : ''}`}
                    >
                      <div className="flex items-center justify-between border-b border-[#c47266]/45 pb-2">
                        <span className="font-note text-[14px] text-[#6f6457]">
                          № {String(idx + 1).padStart(3, '0')}
                        </span>
                        <span className="font-note text-[15px] text-[#52483e]">
                          {cardThemes.join(', ')}
                        </span>
                      </div>

                      <div className="my-auto py-3">
                        <blockquote className="font-serif text-[16.5px] leading-[1.6] text-[#2b2620]">
                          “<FormattedQuote text={card.text} />”
                        </blockquote>
                        {showNotes && card.reflection && (
                          <p className="mt-2.5 border-l-2 border-[#9e5a42]/45 pl-2.5 font-note text-[14.5px] text-[#52483e]">
                            {card.reflection}
                          </p>
                        )}
                      </div>

                      <footer className="flex items-center justify-between border-t border-[#6e5a44]/20 pt-2 font-serif text-[12.5px] text-[#52483e]">
                        <span>
                          {authorName(card.author) && `${authorName(card.author)}, `}<em>{card.bookTitle}</em>
                        </span>
                        <span>{loc}</span>
                      </footer>
                    </article>
                  );
                })}
              </div>
            </div>

            <style>{`
              @media print {
                @page {
                  size: ${layout === '4x6' ? '6in 4in' : 'A4 portrait'};
                  margin: ${layout === '4x6' ? '0' : '10mm'};
                }
                body > #root > div > *:not(.print-modal-root) {
                  display: none !important;
                }
                body::before {
                  display: none !important;
                }
                html, body {
                  background: #fff !important;
                  color: #2b2620 !important;
                  -webkit-print-color-adjust: exact;
                  print-color-adjust: exact;
                }
              }
            `}</style>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
