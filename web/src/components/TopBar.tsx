import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { SyncPhase } from '../data/store';
import { formatRelativeSync } from '../lib/format';
import type { ThemeMode } from '../lib/theme';
import { Logo, StripeAccent } from './Logo';

export type NavTab = 'today' | 'all' | 'graph' | 'trash' | 'resort';

interface TopBarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  phase: SyncPhase;
  lastSyncAt: number | null;
  error: string | null;
  onSyncNow: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onRequestUnpair: () => void;
  trashCount: number;
  nowMs: number;
}

const NAV_ITEMS: { id: NavTab; label: string; short: string }[] = [
  { id: 'today', label: 'Today', short: 'Today' },
  { id: 'all', label: 'All', short: 'All' },
  { id: 'graph', label: 'Graph', short: 'Graph' },
  { id: 'trash', label: 'Trash', short: 'Trash' },
  { id: 'resort', label: 'AI re-sort', short: 'Re-sort' },
];

export function TopBar({
  activeTab,
  onSelectTab,
  phase,
  lastSyncAt,
  error,
  onSyncNow,
  theme,
  onToggleTheme,
  onRequestUnpair,
  trashCount,
  nowMs,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [menuOpen]);

  const syncLabel =
    phase === 'syncing'
      ? 'SYNCING'
      : phase === 'offline'
        ? 'OFFLINE'
        : phase === 'error'
          ? 'SYNC ERROR'
          : formatRelativeSync(lastSyncAt, nowMs);

  const syncTooltip = phase === 'error' && error ? error : syncLabel;

  return (
    <>
      <header className="ib-topbar">
        <div className="ib-topbar-inner">
          <button
            type="button"
            className="ib-brand-btn"
            onClick={() => onSelectTab('today')}
            aria-label="Idea Bucket home"
          >
            <Logo size={24} />
            <span className="ib-wordmark">IDEA BUCKET</span>
            <StripeAccent className="ib-wordmark-stripe" />
          </button>

          <nav className="ib-nav-desktop" aria-label="Primary">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`ib-nav-tab ${active ? 'is-active' : ''}`}
                >
                  <span>{item.label}</span>
                  {item.id === 'trash' && trashCount > 0 && (
                    <span className="ib-nav-count mono">{trashCount}</span>
                  )}
                  {active && (
                    <motion.span
                      layoutId="ib-nav-underline"
                      className="ib-nav-underline"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="ib-topbar-actions">
            <div
              className={`ib-sync-pill is-${phase}`}
              title={syncTooltip}
              aria-label={syncTooltip}
              role="status"
              tabIndex={phase === 'error' && error ? 0 : undefined}
            >
              <span className="ib-sync-dot" aria-hidden="true" />
              <span className="mono">{syncLabel}</span>
              {phase === 'error' && error && (
                <span className="ib-sync-tooltip" role="tooltip">
                  {error}
                </span>
              )}
            </div>

            <button
              type="button"
              className="ib-btn ib-btn-ghost ib-sync-btn"
              onClick={onSyncNow}
              disabled={phase === 'syncing'}
              aria-label="Sync now"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className={phase === 'syncing' ? 'ib-spin' : undefined}
                aria-hidden="true"
              >
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                <path d="M16 16h5v5" />
              </svg>
              <span className="ib-sync-btn-text">Sync now</span>
            </button>

            <button
              type="button"
              className="ib-icon-btn"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>

            <div className="ib-menu-wrap" ref={menuRef}>
              <button
                type="button"
                className="ib-icon-btn"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="More options"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <circle cx="12" cy="5" r="1.75" />
                  <circle cx="12" cy="12" r="1.75" />
                  <circle cx="12" cy="19" r="1.75" />
                </svg>
              </button>
              {menuOpen && (
                <div role="menu" className="ib-menu-dropdown">
                  <button
                    type="button"
                    role="menuitem"
                    className="ib-menu-item is-danger"
                    onClick={() => {
                      setMenuOpen(false);
                      onRequestUnpair();
                    }}
                  >
                    Unpair this browser
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <nav className="ib-nav-mobile" aria-label="Primary">
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`ib-nav-mobile-btn ${active ? 'is-active' : ''}`}
            >
              <span className="mono">{item.short}</span>
              {item.id === 'trash' && trashCount > 0 && (
                <span className="ib-nav-mobile-badge mono">{trashCount}</span>
              )}
              {active && <span className="ib-nav-mobile-line" aria-hidden="true" />}
            </button>
          );
        })}
      </nav>
    </>
  );
}
