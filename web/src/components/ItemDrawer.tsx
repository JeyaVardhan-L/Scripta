import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { describeDueDate, formatDateTime } from '@core/dates';
import type { EdgeKind } from '@core/graph';
import { ITEM_TYPES, type Item, type ItemType } from '@core/types';
import type { VaultState } from '@core/vault';
import { graphOf, relatedFor, sourcesFor, trashItem, updateItem } from '../data/store';
import { isOverdue, TYPE_META } from '../lib/format';

interface ItemDrawerProps {
  item: Item | null;
  state: VaultState;
  onClose: () => void;
  onSelectItem: (id: string) => void;
  nowMs: number;
}

const EDGE_LABELS: Record<EdgeKind, string> = {
  related: 'Related',
  together: 'Same capture',
  person: 'Person',
  similar: 'Similar',
};

export function ItemDrawer({ item, state, onClose, onSelectItem, nowMs }: ItemDrawerProps) {
  const reduced = useReducedMotion();
  const drawerRef = useRef<HTMLElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  const [textDraft, setTextDraft] = useState(item?.text ?? '');
  const [personDraft, setPersonDraft] = useState(item?.person ?? '');
  const [dueDraft, setDueDraft] = useState(item?.due_date ?? '');
  const [expandedSources, setExpandedSources] = useState<Set<string>>(() => new Set());

  const itemId = item?.id ?? null;

  useEffect(() => {
    setTextDraft(item?.text ?? '');
    setPersonDraft(item?.person ?? '');
    setDueDraft(item?.due_date ?? '');
    setExpandedSources(new Set());
  }, [itemId, item?.text, item?.person, item?.due_date]);

  const resizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(() => {
    resizeTextarea();
  }, [textDraft, itemId, resizeTextarea]);

  const commitDrafts = useCallback(() => {
    if (!item) return;
    const nextText = textDraft.trim();
    const nextPerson = personDraft.trim() || null;
    const nextDue = dueDraft.trim() || null;

    const patch: { text?: string; person?: string | null; due_date?: string | null } = {};
    if (nextText && nextText !== item.text) patch.text = nextText;
    if (nextPerson !== item.person) patch.person = nextPerson;
    if (nextDue !== item.due_date) patch.due_date = nextDue;

    if (Object.keys(patch).length > 0) {
      updateItem(item.id, patch);
    }
  }, [item, textDraft, personDraft, dueDraft]);

  const handleClose = useCallback(() => {
    commitDrafts();
    onClose();
  }, [commitDrafts, onClose]);

  // Focus management & Esc + Tab trap
  useEffect(() => {
    if (!itemId) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        openerRef.current?.focus?.();
        openerRef.current = null;
      }
      return;
    }

    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      openerRef.current = document.activeElement as HTMLElement | null;
    }

    const raf = requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
        return;
      }
      if (e.key !== 'Tab' || !drawerRef.current) return;
      const focusables = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null);

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) return;

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [itemId, handleClose]);

  const sources = useMemo(
    () => (item ? sourcesFor(state, item.id) : []),
    [state, item],
  );

  const related = useMemo(
    () => (item ? relatedFor(state, item.id) : []),
    [state, item],
  );

  const neighbours = useMemo(() => {
    if (!item) return [];
    const g = graphOf(state);
    const nodeById = new Map(g.nodes.map((n) => [n.id, n]));
    const relatedIds = new Set(related.map((r) => r.id));
    const list: { id: string; label: string; kind: 'item' | 'person' | 'capture'; type: ItemType | null; edgeKind: EdgeKind }[] = [];
    for (const e of g.edges) {
      const otherId = e.source === item.id ? e.target : e.target === item.id ? e.source : null;
      if (!otherId) continue;
      if (e.kind === 'related' && relatedIds.has(otherId)) continue;
      const node = nodeById.get(otherId);
      if (!node) continue;
      list.push({
        id: node.id,
        label: node.label,
        kind: node.kind,
        type: node.type,
        edgeKind: e.kind,
      });
    }
    return list;
  }, [state, item, related]);

  const toggleSourceExpanded = (key: string) => {
    setExpandedSources((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const now = new Date(nowMs);
  const overdue = item ? isOverdue(dueDraft || null, item.status, now) : false;

  return (
    <AnimatePresence>
      {item && (
        <div className="ib-drawer-root">
          <motion.div
            className="ib-drawer-backdrop"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0.01 : 0.2 }}
            onClick={handleClose}
          />

          <motion.aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Edit item"
            className="ib-drawer-panel"
            initial={reduced ? { opacity: 0 } : { x: '100%' }}
            animate={reduced ? { opacity: 1 } : { x: 0 }}
            exit={reduced ? { opacity: 0 } : { x: '100%' }}
            transition={
              reduced
                ? { duration: 0.01 }
                : { type: 'spring', stiffness: 320, damping: 32, mass: 0.9 }
            }
          >
            <div className="ib-drawer-top">
              <div className="ib-drawer-top-left">
                <button
                  type="button"
                  className={`ib-status-pill ${item.status === 'done' ? 'is-done' : ''}`}
                  onClick={() => updateItem(item.id, { status: item.status === 'done' ? 'open' : 'done' })}
                >
                  <span className="ib-status-dot" aria-hidden="true" />
                  <span>{item.status === 'done' ? 'Done' : 'Open'}</span>
                </button>
                {item.count > 1 && (
                  <span className="ib-count-badge mono">×{item.count}</span>
                )}
              </div>

              <div className="ib-drawer-top-right">
                <button
                  type="button"
                  className="ib-btn ib-btn-ghost is-danger-text"
                  onClick={() => {
                    trashItem(item.id);
                    onClose();
                  }}
                >
                  Move to trash
                </button>
                <button
                  ref={closeBtnRef}
                  type="button"
                  className="ib-icon-btn"
                  onClick={handleClose}
                  aria-label="Close drawer"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="ib-drawer-scroll" data-lenis-prevent>
              <div className="ib-drawer-section">
                <div className="label ib-drawer-label">Type</div>
                <div className="ib-type-chips" role="radiogroup" aria-label="Item type">
                  {ITEM_TYPES.map((t) => {
                    const meta = TYPE_META[t];
                    const active = item.type === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`ib-chip ${active ? 'is-active' : ''}`}
                        style={{ '--chip-color': `var(${meta.cssVar})` } as React.CSSProperties}
                        onClick={() => {
                          if (item.type !== t) updateItem(item.id, { type: t });
                        }}
                      >
                        <span className="ib-chip-dot" aria-hidden="true" />
                        <span>{meta.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="ib-drawer-section">
                <label htmlFor="ib-drawer-text" className="label ib-drawer-label">
                  Note
                </label>
                <textarea
                  ref={textareaRef}
                  id="ib-drawer-text"
                  rows={2}
                  value={textDraft}
                  onChange={(e) => setTextDraft(e.target.value)}
                  onBlur={() => {
                    const next = textDraft.trim();
                    if (!next) {
                      setTextDraft(item.text);
                      return;
                    }
                    if (next !== item.text) updateItem(item.id, { text: next });
                  }}
                  className="ib-drawer-textarea"
                  placeholder="Write item text..."
                />
              </div>

              <div className="ib-drawer-fields">
                <div className="ib-field">
                  <label htmlFor="ib-drawer-person" className="label ib-drawer-label">
                    Person
                  </label>
                  <input
                    id="ib-drawer-person"
                    type="text"
                    value={personDraft}
                    onChange={(e) => setPersonDraft(e.target.value)}
                    onBlur={() => {
                      const next = personDraft.trim() || null;
                      if (next !== item.person) updateItem(item.id, { person: next });
                    }}
                    placeholder="None"
                    className="ib-field-input"
                  />
                </div>

                <div className="ib-field">
                  <div className="ib-field-head">
                    <label htmlFor="ib-drawer-due" className="label ib-drawer-label">
                      Due date
                    </label>
                    {dueDraft && (
                      <span className={`mono ib-due-hint ${overdue ? 'is-overdue' : ''}`}>
                        {describeDueDate(dueDraft, now)}
                      </span>
                    )}
                  </div>
                  <div className="ib-date-row">
                    <input
                      id="ib-drawer-due"
                      type="date"
                      value={dueDraft}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDueDraft(val);
                        const next = val.trim() || null;
                        if (next !== item.due_date) updateItem(item.id, { due_date: next });
                      }}
                      onBlur={() => {
                        const next = dueDraft.trim() || null;
                        if (next !== item.due_date) updateItem(item.id, { due_date: next });
                      }}
                      className="ib-field-input mono"
                    />
                    {dueDraft && (
                      <button
                        type="button"
                        className="ib-btn ib-btn-ghost ib-btn-xs"
                        onClick={() => {
                          setDueDraft('');
                          updateItem(item.id, { due_date: null });
                        }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="ib-drawer-timestamps">
                <span>
                  Created <span className="mono">{formatDateTime(item.created_at)}</span>
                </span>
                <span>
                  Last seen <span className="mono">{formatDateTime(item.last_seen_at)}</span>
                </span>
              </div>

              <section className="ib-drawer-section">
                <div className="ib-drawer-section-head">
                  <span className="label">What you said</span>
                  <span className="ib-muted-meta mono">{sources.length}</span>
                </div>
                {sources.length === 0 ? (
                  <p className="ib-muted-copy">No recorded transcript excerpts attached to this item.</p>
                ) : (
                  <div className="ib-sources-list">
                    {sources.map((src, i) => {
                      const key = `${src.capture_id}-${i}`;
                      const isExpanded = expandedSources.has(key);
                      const fullTranscript = src.capture?.transcript?.trim() ?? '';
                      return (
                        <div key={key} className="ib-source-card">
                          <div className="ib-source-time mono">
                            {src.capture ? formatDateTime(src.capture.created_at) : formatDateTime(src.created_at)}
                          </div>
                          <blockquote className="ib-source-quote">“{src.excerpt}”</blockquote>
                          {fullTranscript && fullTranscript !== src.excerpt && (
                            <div className="ib-source-expand">
                              <button
                                type="button"
                                className="ib-text-link"
                                aria-expanded={isExpanded}
                                onClick={() => toggleSourceExpanded(key)}
                              >
                                {isExpanded ? 'Hide full transcript' : 'Full transcript'}
                              </button>
                              {isExpanded && (
                                <p className="ib-source-full">{fullTranscript}</p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {related.length > 0 && (
                <section className="ib-drawer-section">
                  <div className="ib-drawer-section-head">
                    <span className="label">Related items</span>
                    <span className="ib-muted-meta mono">{related.length}</span>
                  </div>
                  <div className="ib-linked-list">
                    {related.map((rel) => {
                      const meta = TYPE_META[rel.type];
                      return (
                        <button
                          key={rel.id}
                          type="button"
                          className="ib-linked-row"
                          onClick={() => {
                            commitDrafts();
                            onSelectItem(rel.id);
                          }}
                        >
                          <span
                            className="ib-linked-dot"
                            style={{ backgroundColor: `var(${meta.cssVar})` }}
                            aria-hidden="true"
                          />
                          <span className="ib-linked-text">{rel.text}</span>
                          <span className="ib-linked-kind" style={{ color: `var(${meta.cssVar})` }}>
                            {meta.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {neighbours.length > 0 && (
                <section className="ib-drawer-section">
                  <div className="ib-drawer-section-head">
                    <span className="label">Graph neighbours</span>
                    <span className="ib-muted-meta mono">{neighbours.length}</span>
                  </div>
                  <div className="ib-linked-list">
                    {neighbours.map((nb) => {
                      const color = nb.type ? `var(${TYPE_META[nb.type].cssVar})` : 'var(--ink)';
                      if (nb.kind === 'person') {
                        return (
                          <div key={`${nb.id}-${nb.edgeKind}`} className="ib-linked-row is-static">
                            <span className="ib-person-ring" aria-hidden="true" />
                            <span className="ib-linked-text">{nb.label}</span>
                            <span className="ib-linked-kind">{EDGE_LABELS[nb.edgeKind]}</span>
                          </div>
                        );
                      }
                      return (
                        <button
                          key={`${nb.id}-${nb.edgeKind}`}
                          type="button"
                          className="ib-linked-row"
                          onClick={() => {
                            commitDrafts();
                            onSelectItem(nb.id);
                          }}
                        >
                          <span
                            className="ib-linked-dot"
                            style={{ backgroundColor: color }}
                            aria-hidden="true"
                          />
                          <span className="ib-linked-text">{nb.label}</span>
                          <span className="ib-linked-kind">{EDGE_LABELS[nb.edgeKind]}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
