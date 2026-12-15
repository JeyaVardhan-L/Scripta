import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { APP_NAME } from '@core/brand';
import type { SyncPhase } from '../data/store';
import { formatRelativeSync } from '../lib/format';
import type { ThemeMode } from '../lib/theme';
import { Logo } from './Logo';

export type NavTab = 'today' | 'all' | 'graph' | 'trash' | 'resort';

interface TopBarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  phase: SyncPhase;
  lastSyncAt: number | null;
  error: string | null;
  onSyncNow: () => void;
  /** Drive pairing: the click that opens Google's sign-in popup */
  onSignIn: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onRequestUnpair: () => void;
  onOpenGuide: () => void;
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

function syncErrorNextStep(msg: string | null): string {
  const m = msg ?? '';
  if (/google|drive/i.test(m))
    return 'Press Sync now to try again. If it keeps failing, unpair and pair again from the phone.';
  if (/\b(401|403)\b|token|bad credentials/i.test(m)) {
    return 'Your GitHub token has expired or was revoked. Make a new one on the phone in Settings → Sync, then pair again.';
  }
  if (/\b404\b/.test(m)) {
    return 'The data repository was not found. Check it still exists on GitHub.';
  }
  return 'Check your connection. Sync retries on its own.';
}

export function TopBar({
  activeTab,
  onSelectTab,
  phase,
  lastSyncAt,
  error,
  onSyncNow,
  onSignIn,
  theme,
  onToggleTheme,
  onRequestUnpair,
  onOpenGuide,
  trashCount,
  nowMs,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [errorOpen, setErrorOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const syncWrapRef = useRef<HTMLDivElement>(null);
  const syncBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (phase !== 'error') setErrorOpen(false);
  }, [phase]);

  useEffect(() => {
    if (!errorOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setErrorOpen(false);
        syncBtnRef.current?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (syncWrapRef.current && !syncWrapRef.current.contains(e.target as Node)) {
        setErrorOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [errorOpen]);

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
      ? 'Syncing'
      : phase === 'offline'
        ? 'Offline'
        : phase === 'error'
          ? 'Sync error'
          : formatRelativeSync(lastSyncAt, nowMs);

  const syncTooltip = phase === 'error' && error ? error : syncLabel;
  const showErrorPopover = phase === 'error' && errorOpen;

  return (
    <>
      <header className="ib-topbar">
        <div className="ib-topbar-inner">
          <button
            type="button"
            className="ib-brand-btn"
            onClick={() => onSelectTab('today')}
            aria-label={`${APP_NAME} home`}
          >
            <Logo size={24} />
            <span className="ib-wordmark">{APP_NAME}</span>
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
                  {item.id === 'trash' && trashCount > 0 && <span className="ib-nav-count mono">{trashCount}</span>}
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
            {phase === 'signin' ? (
              <button
                type="button"
                className="ib-btn ib-btn-tally"
                onClick={onSignIn}
                title={error ?? 'Your notes are in Google Drive. Sign in with the same account as your phone.'}
              >
                Sign in with Google
              </button>
            ) : phase === 'error' ? (
              <div ref={syncWrapRef} style={{ position: 'relative' }}>
                <button
                  ref={syncBtnRef}
                  type="button"
                  className="ib-sync-pill is-error"
                  aria-label={`${syncLabel}. Show details`}
                  aria-expanded={showErrorPopover}
                  aria-haspopup="dialog"
                  onClick={() => setErrorOpen((v) => !v)}
                  style={{ background: 'transparent', cursor: 'pointer' }}
                >
                  <span className="ib-sync-dot" aria-hidden="true" />
                  <span className="ib-sync-label">{syncLabel}</span>
                </button>
                {showErrorPopover && (
                  <div
                    role="dialog"
                    aria-label="Sync error details"
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 8px)',
                      right: 0,
                      width: 'min(320px, calc(100vw - 32px))',
                      padding: '12px 14px',
                      background: 'var(--panel)',
                      border: '1px solid var(--line-strong)',
                      borderRadius: 'var(--r-sm)',
                      color: 'var(--ink)',
                      fontSize: '13px',
                      lineHeight: 1.45,
                      zIndex: 40,
                      whiteSpace: 'normal',
                      boxShadow: 'none',
                    }}
                  >
                    {error && (
                      <p style={{ margin: '0 0 8px', color: 'var(--danger)', wordBreak: 'break-word' }}>{error}</p>
                    )}
                    <p style={{ margin: 0, color: 'var(--muted)' }}>{syncErrorNextStep(error)}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className={`ib-sync-pill is-${phase}`} title={syncTooltip} aria-label={syncTooltip} role="status">
                <span className="ib-sync-dot" aria-hidden="true" />
                <span className="ib-sync-label">{syncLabel}</span>
              </div>
            )}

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

            <button type="button" className="ib-text-link ib-topbar-link" onClick={onOpenGuide}>
              Guide
            </button>

            <a href="features.html" className="ib-text-link ib-topbar-link">
              About
            </a>

            <button
              type="button"
              className="ib-icon-btn"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                </svg>
              ) : (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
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
              <span>{item.short}</span>
              {item.id === 'trash' && trashCount > 0 && <span className="ib-nav-mobile-badge mono">{trashCount}</span>}
              {active && <span className="ib-nav-mobile-line" aria-hidden="true" />}
            </button>
          );
        })}
      </nav>
    </>
  );
}
