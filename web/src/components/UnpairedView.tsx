import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { Settle } from '@lucasmarkes/hairline/react';
import { motion, useReducedMotion } from 'motion/react';
import { pair } from '../data/store';
import type { ThemeMode } from '../lib/theme';
import { Logo } from './Logo';

interface UnpairedViewProps {
  storeError: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

const STEPS = [
  {
    num: '01',
    title: 'Set up sync on the phone',
    detail: 'Open Idea Bucket on your phone and connect your encrypted GitHub vault in Settings, then Sync.',
  },
  {
    num: '02',
    title: 'Copy the pairing link once',
    detail: 'In Settings, then Sync, tap Copy link and send or paste it to this computer.',
  },
  {
    num: '03',
    title: 'Stays in sync',
    detail: 'This browser stays paired in local storage and pulls or pushes changes whenever it is online.',
  },
] as const;

export function UnpairedView({ storeError, theme, onToggleTheme }: UnpairedViewProps) {
  const [input, setInput] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const reduced = useReducedMotion();

  const displayedError = localError ?? storeError;

  const submit = () => {
    const trimmed = input.trim();
    if (!trimmed) {
      setLocalError('Paste your pairing link or pairing code first.');
      return;
    }
    try {
      setLocalError(null);
      pair(trimmed);
    } catch (e) {
      setLocalError(`That pairing link is not valid: ${(e as Error).message}`);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="ib-unpaired-shell">
      <header className="ib-unpaired-header">
        <div className="ib-unpaired-brand">
          <Logo size={24} />
          <span className="ib-wordmark">Idea Bucket</span>
        </div>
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
      </header>

      <main className="ib-unpaired-main">
        <div className="ib-unpaired-hero-grid">
          <motion.section
            className="ib-hero"
            initial={reduced ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="ib-hero-mark">
              <Logo size={72} />
            </div>

            <h1 className="ib-masthead-giant">Idea Bucket</h1>

            <p className="ib-hero-lead">
              Your voice notes from the phone, sorted, searchable and connected. End-to-end encrypted.
            </p>

            <form className="ib-pair-box" onSubmit={handleSubmit} noValidate>
              <label htmlFor="ib-pair-input" className="label ib-pair-label">
                Pair this browser
              </label>
              <div className="ib-pair-row">
                <textarea
                  id="ib-pair-input"
                  rows={2}
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Paste the pairing link from the app (Settings, Sync, Copy link)"
                  className="ib-pair-input mono"
                  spellCheck={false}
                  autoComplete="off"
                  aria-invalid={displayedError ? 'true' : undefined}
                  aria-describedby={displayedError ? 'ib-pair-error' : 'ib-pair-note'}
                />
                <button type="submit" className="ib-btn ib-btn-tally ib-pair-submit">
                  Pair
                </button>
              </div>
              {displayedError && (
                <div id="ib-pair-error" role="alert" className="ib-pair-error">
                  <span className="ib-tally-dot" aria-hidden="true" />
                  <span>{displayedError}</span>
                </div>
              )}
              <p id="ib-pair-note" className="ib-pair-security">
                The encryption key is in the part of the link after <code>#</code>, which browsers never send to a server.
              </p>
            </form>
          </motion.section>

          <div
            className="ib-hairline-figure ib-unpaired-figure"
            style={
              {
                '--hairline-plate': 'var(--bg)',
                '--hairline-hi': 'var(--ink)',
                '--hairline-edge': 'var(--muted)',
                '--hairline-mid': 'var(--faint)',
                '--hairline-lo': 'var(--line)',
              } as React.CSSProperties
            }
          >
            <Settle play intensity={0.6} theme={theme} aria-label="Loose notes settling into order" />
          </div>
        </div>

        <section className="ib-steps" aria-label="How pairing works">
          {STEPS.map((step, i) => (
            <motion.div
              key={step.num}
              className="ib-step-item"
              initial={reduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 + i * 0.06, duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="ib-step-num mono">{step.num}</div>
              <div className="ib-step-copy">
                <h2 className="ib-step-title">{step.title}</h2>
                <p className="ib-step-detail">{step.detail}</p>
              </div>
            </motion.div>
          ))}
        </section>
      </main>
    </div>
  );
}
