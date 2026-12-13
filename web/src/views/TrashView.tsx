import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { StripeAccent } from '../components/Logo';
import { emptyTrash, restoreItem, trashedItems } from '../data/store';
import type { VaultState } from '@core/vault';
import { formatRelativePast, TYPE_META } from '../lib/format';

interface TrashViewProps {
  state: VaultState;
  nowMs: number;
}

export function TrashView({ state, nowMs }: TrashViewProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const reduced = useReducedMotion();

  const items = useMemo(() => trashedItems(state), [state]);

  return (
    <div className="ib-page-container ib-narrow-page">
      <header className="ib-page-header">
        <div>
          <div className="ib-section-title-wrap">
            <StripeAccent />
            <span className="label">TRASH · {items.length}</span>
          </div>
          <h1 className="ib-page-title">Deleted items</h1>
          <p className="ib-page-sub">
            Items moved to trash stay here until you restore them or permanently purge them across devices.
          </p>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            className="ib-btn ib-btn-tally"
            onClick={() => setConfirmOpen(true)}
          >
            Empty trash ({items.length})
          </button>
        )}
      </header>

      {items.length === 0 ? (
        <div className="ib-empty-state">
          <div className="label">TRASH IS EMPTY</div>
          <p className="ib-empty-copy">Nothing in the bin right now.</p>
        </div>
      ) : (
        <div className="ib-rows-stack ib-trash-list">
          <AnimatePresence initial={false}>
            {items.map((item) => {
              const meta = TYPE_META[item.type];
              return (
                <motion.div
                  key={item.id}
                  layout={reduced ? false : 'position'}
                  initial={reduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, x: -12 }}
                  transition={{ duration: 0.2 }}
                  className="ib-item-row ib-trash-row"
                  style={{ '--row-accent': `var(${meta.cssVar})` } as React.CSSProperties}
                >
                  <span className="ib-row-stripe" aria-hidden="true" />
                  <div className="ib-trash-content">
                    <div className="ib-row-text">{item.text}</div>
                    <div className="ib-row-meta">
                      <span className="ib-row-type mono" style={{ color: `var(${meta.cssVar})` }}>
                        {meta.short}
                      </span>
                      {item.person && <span className="ib-row-person">{item.person}</span>}
                      {item.deleted_at && (
                        <span className="mono ib-muted-meta">
                          trashed {formatRelativePast(item.deleted_at, nowMs)}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="ib-btn ib-btn-ghost ib-btn-xs"
                    onClick={() => restoreItem(item.id)}
                  >
                    Restore
                  </button>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={`Empty ${items.length} ${items.length === 1 ? 'item' : 'items'} permanently?`}
        body="This permanently removes these items and creates tombstones so they will not reappear on any paired device."
        confirmLabel="Empty trash"
        danger
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          emptyTrash();
          setConfirmOpen(false);
        }}
      />
    </div>
  );
}
