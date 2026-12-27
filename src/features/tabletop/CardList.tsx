import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { FormattedQuote } from '../../components/FormattedQuote';
import { isOwnThought, sourceLine } from '../../lib/vault';
import type { Entry } from './boardItems';

interface CardListProps {
  entries: Entry[];
  onMove: (from: string, to: string) => void;
  onAside: (entry: Entry) => void;
  /** Goes to the card's place in the chapter. */
  onOpen: (itemId: string) => void;
}

/** The chapter's cards in order, small enough to see the whole argument at once. */
export function CardList({ entries, onMove, onAside, onOpen }: CardListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) onMove(String(active.id), String(over.id));
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={entries.map((e) => e.item.id)} strategy={verticalListSortingStrategy}>
        <ol className="flex flex-col gap-2">
          {entries.map((entry, i) => (
            <SmallCard
              key={entry.item.id}
              entry={entry}
              before={entries[i - 1]?.item.id}
              after={entries[i + 1]?.item.id}
              onMove={onMove}
              onAside={onAside}
              onOpen={onOpen}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}

function SmallCard({
  entry,
  before,
  after,
  onMove,
  onAside,
  onOpen,
}: Omit<CardListProps, 'entries'> & { entry: Entry; before?: string; after?: string }) {
  const { item, card } = entry;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });
  const icon = 'flex h-11 w-11 items-center justify-center disabled:opacity-30';
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`${card.stockColor === 'cream' ? 'bg-white' : `stock-${card.stockColor}`} relative flex items-stretch ${isDragging ? 'z-10 shadow-2xl' : ''}`}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label="Move this card"
        className="flex w-10 shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
      >
        <GripVertical aria-hidden="true" className="h-5 w-5" />
      </button>
      <div className="min-w-0 flex-1 pt-2.5">
        <button type="button" onClick={() => onOpen(item.id)} className="block w-full text-left">
          <span className="line-clamp-2 font-hand text-[16px] leading-[1.35]">
            <FormattedQuote text={card.text} />
          </span>
          <span className="mt-0.5 block truncate text-[14px]">
            {isOwnThought(card) ? 'My own thought' : sourceLine(card)}
          </span>
        </button>
        <button type="button" onClick={() => onAside(entry)} className="btn-text text-[14px]">
          Set aside
        </button>
      </div>
      <div className="flex shrink-0 flex-col justify-center">
        <button type="button" aria-label="Move earlier" disabled={!before} onClick={() => before && onMove(item.id, before)} className={icon}>
          <ArrowUp aria-hidden="true" className="h-5 w-5" />
        </button>
        <button type="button" aria-label="Move later" disabled={!after} onClick={() => after && onMove(item.id, after)} className={icon}>
          <ArrowDown aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>
    </li>
  );
}
