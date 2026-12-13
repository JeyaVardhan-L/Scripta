import { memo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { describeDueDate } from '@core/dates';
import type { Item } from '@core/types';
import { isOverdue, TYPE_META } from '../lib/format';

interface ItemRowProps {
  item: Item;
  selected: boolean;
  onToggleDone: (id: string) => void;
  onSelect: (id: string) => void;
  nowMs: number;
}

export const ItemRow = memo(function ItemRow({
  item,
  selected,
  onToggleDone,
  onSelect,
  nowMs,
}: ItemRowProps) {
  const reduced = useReducedMotion();
  const meta = TYPE_META[item.type];
  const now = new Date(nowMs);
  const overdue = isOverdue(item.due_date, item.status, now);
  const done = item.status === 'done';
  const dueText = item.due_date ? describeDueDate(item.due_date, now) : null;

  return (
    <motion.div
      layout={reduced ? false : 'position'}
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className={`ib-item-row ${done ? 'is-done' : ''} ${selected ? 'is-selected' : ''}`}
      style={{ '--row-accent': `var(${meta.cssVar})` } as React.CSSProperties}
    >
      <span className="ib-row-stripe" aria-hidden="true" />

      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={done ? `Mark "${item.text}" open` : `Mark "${item.text}" done`}
        className={`ib-check-btn ${done ? 'is-checked' : ''}`}
        onClick={(e) => {
          e.stopPropagation();
          onToggleDone(item.id);
        }}
      >
        <motion.svg
          width="12"
          height="12"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          initial={false}
          animate={{ scale: done ? 1 : 0.4, opacity: done ? 1 : 0 }}
          transition={
            reduced
              ? { duration: 0.01 }
              : { type: 'spring', stiffness: 450, damping: 24 }
          }
        >
          <path
            d="M3.2 8.4L6.4 11.6L12.8 4.8"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </motion.svg>
      </button>

      <button
        type="button"
        className="ib-row-body"
        onClick={() => onSelect(item.id)}
      >
        <span className="ib-row-text">{item.text}</span>
        <span className="ib-row-meta">
          <span className="ib-row-type mono" style={{ color: `var(${meta.cssVar})` }}>
            {meta.short}
          </span>
          {item.person && <span className="ib-row-person">{item.person}</span>}
          {dueText && (
            <span className={`ib-row-due mono ${overdue ? 'is-overdue' : ''}`}>
              {dueText}
            </span>
          )}
          {item.count > 1 && (
            <span className="ib-count-badge mono" title={`Mentioned ${item.count} times`}>
              ×{item.count}
            </span>
          )}
        </span>
      </button>
    </motion.div>
  );
});
