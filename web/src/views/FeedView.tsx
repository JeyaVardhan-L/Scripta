import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { describeDueDate, localDateString, startOfLocalDay, startOfLocalWeek } from '@core/dates';
import { ITEM_TYPES, type Item, type ItemType } from '@core/types';
import type { VaultState } from '@core/vault';
import { Guide } from '../components/Guide';
import { ItemRow } from '../components/ItemRow';
import { liveItems, sourcesFor, toggleDone } from '../data/store';
import { endOfLocalWeekMs, formatCaptureTime, formatDuration, isOverdue, TYPE_META } from '../lib/format';

export type ViewSlice = 'all' | 'today' | 'week' | 'recurring' | 'person';
export type StatusFilter = 'open' | 'done' | 'all';

interface FeedViewProps {
  state: VaultState;
  viewSlice: ViewSlice;
  onChangeViewSlice: (slice: ViewSlice) => void;
  selectedItemId: string | null;
  onSelectItem: (id: string) => void;
  drawerOpen: boolean;
  lastSyncAt: number | null;
  nowMs: number;
}

const VIEW_TITLES: Record<ViewSlice, string> = {
  today: 'Today',
  all: 'All notes',
  week: 'This week',
  recurring: 'Recurring',
  person: 'By person',
};

const FEED_GUIDE_STEPS = [
  'The lead story at the top highlights your most frequently mentioned open item. Click its headline to open details, or click Mark done to finish it.',
  'Use the search bar (press / anywhere to focus, Escape to clear), view tabs (All, Today, This week, Recurring, By person), status buttons (Open, Done, All), and type chips to narrow the list.',
  'Click an item’s checkbox to mark it done or reopen it, or click the text to edit the note, person, due date, and type, see what you said, or move it to Trash.',
  'Latest captures on the right shows recent voice recordings and what each one became; click Show what was said to read the full transcript.',
  'Changes save locally right away and sync back to your phone automatically (or click Sync now in the top bar).',
] as const;

const VIEW_CHIPS: { id: ViewSlice; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This week' },
  { id: 'recurring', label: 'Recurring' },
  { id: 'person', label: 'By person' },
];

const STATUS_OPTIONS: { id: StatusFilter; label: string }[] = [
  { id: 'open', label: 'Open' },
  { id: 'done', label: 'Done' },
  { id: 'all', label: 'All' },
];

export function FeedView({
  state,
  viewSlice,
  onChangeViewSlice,
  selectedItemId,
  onSelectItem,
  drawerOpen,
  lastSyncAt,
  nowMs,
}: FeedViewProps) {
  void lastSyncAt;
  const [query, setQuery] = useState('');
  const [selectedTypes, setSelectedTypes] = useState<Set<ItemType>>(() => new Set());
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('open');
  const [expandedCaptures, setExpandedCaptures] = useState<Set<string>>(() => new Set());
  const searchRef = useRef<HTMLInputElement>(null);
  const reduced = useReducedMotion();

  // Keyboard shortcut "/" to focus search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || drawerOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const allLive = useMemo(() => liveItems(state), [state]);

  // Lead story: most recurring open item across live items
  const leadItem = useMemo(() => {
    const open = allLive.filter((i) => i.status === 'open');
    if (open.length === 0) return null;
    const sorted = [...open].sort((a, b) => b.count - a.count || b.last_seen_at - a.last_seen_at);
    return sorted[0] ?? null;
  }, [allLive]);

  const leadExcerpt = useMemo(() => {
    if (!leadItem) return null;
    const srcs = sourcesFor(state, leadItem.id);
    return srcs[0] ?? null;
  }, [state, leadItem]);

  const filteredItems = useMemo(() => {
    const now = new Date(nowMs);
    const todayStr = localDateString(now);
    const todayStart = startOfLocalDay(nowMs);
    const weekStart = startOfLocalWeek(nowMs);
    const weekEnd = endOfLocalWeekMs(weekStart);
    const weekStartStr = localDateString(new Date(weekStart));
    const weekEndStr = localDateString(new Date(weekEnd));
    const q = query.trim().toLowerCase();

    const matches = allLive.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (selectedTypes.size > 0 && !selectedTypes.has(item.type)) return false;

      if (q) {
        const hitText = item.text.toLowerCase().includes(q);
        const hitPerson = (item.person ?? '').toLowerCase().includes(q);
        if (!hitText && !hitPerson) return false;
      }

      if (viewSlice === 'today') {
        const dueTodayOrOverdue =
          item.due_date === todayStr || (item.status === 'open' && item.due_date !== null && item.due_date < todayStr);
        const touchedToday = item.last_seen_at >= todayStart || item.created_at >= todayStart;
        if (!dueTodayOrOverdue && !touchedToday) return false;
      } else if (viewSlice === 'week') {
        const dueInWeek = item.due_date !== null && item.due_date >= weekStartStr && item.due_date <= weekEndStr;
        const overdue = item.status === 'open' && item.due_date !== null && item.due_date < todayStr;
        const touchedInWeek = item.last_seen_at >= weekStart || item.created_at >= weekStart;
        if (!dueInWeek && !overdue && !touchedInWeek) return false;
      } else if (viewSlice === 'recurring') {
        if (item.count <= 1) return false;
      }

      return true;
    });

    if (viewSlice === 'recurring') {
      matches.sort((a, b) => b.count - a.count || b.last_seen_at - a.last_seen_at);
    } else {
      matches.sort((a, b) => {
        if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
        return b.last_seen_at - a.last_seen_at;
      });
    }

    return matches;
  }, [allLive, nowMs, query, selectedTypes, statusFilter, viewSlice]);

  const showLead = leadItem !== null && query.trim() === '' && selectedTypes.size === 0 && statusFilter !== 'done';

  const listItems = useMemo(
    () => (showLead && leadItem ? filteredItems.filter((item) => item.id !== leadItem.id) : filteredItems),
    [filteredItems, showLead, leadItem],
  );

  const sections = useMemo(() => {
    if (viewSlice === 'person') {
      const map = new Map<string, Item[]>();
      for (const item of listItems) {
        const key = item.person?.trim() || 'Unassigned';
        const arr = map.get(key);
        if (arr) arr.push(item);
        else map.set(key, [item]);
      }
      const keys = [...map.keys()].sort((a, b) => {
        if (a === 'Unassigned') return 1;
        if (b === 'Unassigned') return -1;
        return a.localeCompare(b);
      });
      return keys.map((k) => ({
        key: `person:${k}`,
        title: k,
        items: map.get(k) ?? [],
        accentColor: undefined as string | undefined,
      }));
    }

    const byType = new Map<ItemType, Item[]>();
    for (const item of listItems) {
      const arr = byType.get(item.type);
      if (arr) arr.push(item);
      else byType.set(item.type, [item]);
    }
    return ITEM_TYPES.flatMap((t) => {
      const list = byType.get(t);
      if (!list || list.length === 0) return [];
      const meta = TYPE_META[t];
      return [
        {
          key: `type:${t}`,
          title: meta.plural,
          items: list,
          accentColor: `var(${meta.cssVar})`,
        },
      ];
    });
  }, [listItems, viewSlice]);

  const itemsByCapture = useMemo(() => {
    const liveById = new Map(allLive.map((it) => [it.id, it]));
    const map = new Map<string, Item[]>();
    const seen = new Map<string, Set<string>>();
    for (const src of state.sources) {
      const item = liveById.get(src.item_id);
      if (!item) continue;
      let ids = seen.get(src.capture_id);
      if (!ids) {
        ids = new Set();
        seen.set(src.capture_id, ids);
      }
      if (ids.has(item.id)) continue;
      ids.add(item.id);
      const list = map.get(src.capture_id);
      if (list) list.push(item);
      else map.set(src.capture_id, [item]);
    }
    return map;
  }, [allLive, state.sources]);

  const captures = useMemo(
    () =>
      [...state.captures]
        .filter((c) => c.transcript && c.transcript.trim().length > 0)
        .sort((a, b) => b.created_at - a.created_at)
        .slice(0, 30),
    [state.captures],
  );

  const toggleTypeChip = useCallback((t: ItemType) => {
    setSelectedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  }, []);

  const handleToggleDone = useCallback((id: string) => {
    toggleDone(id);
  }, []);

  const toggleCapture = useCallback((id: string) => {
    setExpandedCaptures((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const now = new Date(nowMs);

  return (
    <div className="ib-page-container">
      <header className="ib-feed-header">
        <h1 className="ib-page-title">{VIEW_TITLES[viewSlice]}</h1>
        <Guide view="feed" title="How this works" steps={FEED_GUIDE_STEPS} />
      </header>

      <div className="ib-front-grid">
        <div className="ib-feature-col">
          {showLead && leadItem && (
            <motion.article
              className="ib-lead-story"
              initial={reduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              style={{ '--lead-accent': `var(${TYPE_META[leadItem.type].cssVar})` } as React.CSSProperties}
            >
              <button type="button" className="ib-lead-headline-btn" onClick={() => onSelectItem(leadItem.id)}>
                <h2 className="ib-lead-headline">{leadItem.text}</h2>
              </button>

              <div className="ib-lead-meta">
                <span className="ib-lead-type" style={{ color: `var(${TYPE_META[leadItem.type].cssVar})` }}>
                  {TYPE_META[leadItem.type].label}
                </span>
                {leadItem.count > 1 && <span className="ib-lead-count mono">×{leadItem.count}</span>}
                {leadItem.person && <span className="ib-lead-person">{leadItem.person}</span>}
                {leadItem.due_date && (
                  <span
                    className={`ib-lead-due mono ${isOverdue(leadItem.due_date, leadItem.status, now) ? 'is-overdue' : ''}`}
                  >
                    {describeDueDate(leadItem.due_date, now)}
                  </span>
                )}
                <button type="button" className="ib-lead-done-btn" onClick={() => toggleDone(leadItem.id)}>
                  Mark done
                </button>
              </div>

              {leadExcerpt && (
                <div className="ib-lead-excerpt">
                  <span className="label">What you said</span>
                  <p className="ib-lead-quote">“{leadExcerpt.excerpt}”</p>
                </div>
              )}
            </motion.article>
          )}

          <div className="ib-controls-bar">
            <div className="ib-search-wrap">
              <svg
                className="ib-search-icon"
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="M21 21l-4.35-4.35" />
              </svg>
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    if (query) setQuery('');
                    else searchRef.current?.blur();
                  }
                }}
                placeholder="Filter notes or people..."
                aria-label="Filter notes or people"
                className="ib-search-input"
              />
              {query ? (
                <button
                  type="button"
                  className="ib-search-clear"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                >
                  Clear
                </button>
              ) : (
                <kbd className="ib-kbd mono" aria-hidden="true">
                  /
                </kbd>
              )}
            </div>

            <div className="ib-filters-row">
              <div className="ib-chip-group" role="tablist" aria-label="View filter">
                {VIEW_CHIPS.map((vc) => {
                  const active = viewSlice === vc.id;
                  return (
                    <button
                      key={vc.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`ib-chip ${active ? 'is-active' : ''}`}
                      onClick={() => onChangeViewSlice(vc.id)}
                    >
                      {vc.label}
                    </button>
                  );
                })}
              </div>

              <div className="ib-status-segmented" role="group" aria-label="Status filter">
                {STATUS_OPTIONS.map((opt) => {
                  const active = statusFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      className={`ib-seg-btn ${active ? 'is-active' : ''}`}
                      onClick={() => setStatusFilter(opt.id)}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="ib-type-filter-row" role="group" aria-label="Filter by type">
              {ITEM_TYPES.map((t) => {
                const meta = TYPE_META[t];
                const active = selectedTypes.has(t);
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={active}
                    className={`ib-chip ib-chip-sm ${active ? 'is-active' : ''}`}
                    style={{ '--chip-color': `var(${meta.cssVar})` } as React.CSSProperties}
                    onClick={() => toggleTypeChip(t)}
                  >
                    <span>{meta.label}</span>
                  </button>
                );
              })}
              {selectedTypes.size > 0 && (
                <button type="button" className="ib-text-link" onClick={() => setSelectedTypes(new Set())}>
                  Clear types
                </button>
              )}
            </div>
          </div>

          {sections.length === 0 ? (
            filteredItems.length === 0 ? (
              <div className="ib-empty-state">
                <div className="label">No matching items</div>
                <p className="ib-empty-copy">
                  {allLive.length === 0
                    ? 'Your vault is empty. Record a voice note on your phone and sync to see it here.'
                    : 'Nothing matches the current filters. Try widening the view or clearing search.'}
                </p>
                {(query || selectedTypes.size > 0 || statusFilter !== 'open' || viewSlice !== 'all') && (
                  <button
                    type="button"
                    className="ib-btn ib-btn-ghost"
                    onClick={() => {
                      setQuery('');
                      setSelectedTypes(new Set());
                      setStatusFilter('open');
                      onChangeViewSlice('all');
                    }}
                  >
                    Reset filters
                  </button>
                )}
              </div>
            ) : null
          ) : (
            <div className="ib-sections-list">
              {sections.map((sec) => (
                <section key={sec.key} className="ib-section-group" aria-label={sec.title}>
                  <header className="ib-section-header">
                    <div className="ib-section-title-wrap">
                      <h2 className="ib-section-title">{sec.title}</h2>
                      <span className="ib-section-count mono">{sec.items.length}</span>
                    </div>
                  </header>
                  <div className="ib-rows-stack">
                    <AnimatePresence initial={false}>
                      {sec.items.map((item) => (
                        <ItemRow
                          key={item.id}
                          item={item}
                          selected={selectedItemId === item.id}
                          onToggleDone={handleToggleDone}
                          onSelect={onSelectItem}
                          nowMs={nowMs}
                        />
                      ))}
                    </AnimatePresence>
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>

        <aside className="ib-rail-col" aria-label="Latest voice captures">
          <div className="ib-rail-head">
            <span className="label">Latest captures</span>
            <span className="mono ib-rail-count">{captures.length}</span>
          </div>

          {captures.length === 0 ? (
            <p className="ib-muted-copy">No transcribed recordings yet.</p>
          ) : (
            <div className="ib-rail-list">
              {captures.map((cap) => {
                const dur = formatDuration(cap.duration_ms);
                const expanded = expandedCaptures.has(cap.id);
                const produced = itemsByCapture.get(cap.id) ?? [];
                const topRow = (
                  <div className="ib-rail-item-top">
                    <span className="mono">{formatCaptureTime(cap.created_at, nowMs)}</span>
                    <span className="ib-rail-item-right">
                      {dur && <span className="mono">{dur}</span>}
                      {cap.status !== 'processed' && (
                        <span className={`ib-cap-status is-${cap.status}`}>
                          {cap.status.charAt(0).toUpperCase() + cap.status.slice(1)}
                        </span>
                      )}
                    </span>
                  </div>
                );

                if (produced.length === 0) {
                  return (
                    <button
                      key={cap.id}
                      type="button"
                      className={`ib-rail-item ${expanded ? 'is-expanded' : ''}`}
                      aria-expanded={expanded}
                      onClick={() => toggleCapture(cap.id)}
                    >
                      {topRow}
                      <p className={`ib-rail-transcript ${expanded ? 'is-full' : ''}`}>{cap.transcript}</p>
                    </button>
                  );
                }

                const visible = produced.slice(0, 3);
                const extra = produced.length - visible.length;
                return (
                  <div key={cap.id} className="ib-rail-item" style={{ cursor: 'default' }}>
                    {topRow}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {visible.map((it) => (
                        <div
                          key={it.id}
                          style={{
                            fontFamily: 'var(--serif)',
                            fontSize: '15px',
                            lineHeight: 1.45,
                            color: 'var(--ink)',
                          }}
                        >
                          {it.text}
                        </div>
                      ))}
                      {extra > 0 && <div className="ib-muted-meta">+{extra} more</div>}
                    </div>
                    <button
                      type="button"
                      className="ib-text-link"
                      style={{ alignSelf: 'flex-start' }}
                      aria-expanded={expanded}
                      onClick={() => toggleCapture(cap.id)}
                    >
                      {expanded ? 'Hide what was said' : 'Show what was said'}
                    </button>
                    {expanded && <p className="ib-rail-transcript is-full">{cap.transcript}</p>}
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
