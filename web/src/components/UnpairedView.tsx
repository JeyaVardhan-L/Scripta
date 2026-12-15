import { useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react';
import { Settle } from '@lucasmarkes/hairline/react';
import { motion, useReducedMotion } from 'motion/react';
import { APP_NAME, DESCRIPTION, SLOGAN } from '@core/brand';
import { pair } from '../data/store';
import type { ThemeMode } from '../lib/theme';
import { Guide } from './Guide';
import { Logo } from './Logo';

interface UnpairedViewProps {
  storeError: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

const HOW_IT_WORKS_STEPS = [
  {
    num: '01',
    title: 'Record on your phone',
    detail:
      'One tap in the app, on the home-screen widget or from the Quick Settings tile. Stops on its own when you go quiet.',
  },
  {
    num: '02',
    title: 'Transcribed on the device',
    detail: 'Whisper turns your voice into text right on the phone. Audio is never uploaded anywhere.',
  },
  {
    num: '03',
    title: 'Sorted with your model',
    detail:
      'An AI model of your choice with your own key files each thought into task, call, delegate, idea, learn or remember, with the person and date.',
  },
] as const;

const PRIVACY_ITEMS = [
  {
    title: 'Key stays in the Android keystore',
    detail:
      'Your AI API key lives on the phone in Android hardware-backed secure storage and is never synced or exported.',
  },
  {
    title: 'Audio never leaves the phone',
    detail: 'Recording and Whisper speech transcription happen locally on your device.',
  },
  {
    title: 'Only text goes to your AI provider',
    detail: 'Only the transcript text is sent to the AI model and provider you chose.',
  },
  {
    title: 'End-to-end encrypted sync',
    detail:
      'Notes are encrypted with XChaCha20-Poly1305 before leaving the device, then stored in a hidden app folder of your own Google Drive (or a private GitHub repository you own).',
  },
  {
    title: 'Key stays in the link fragment',
    detail:
      'The vault key reaches this computer only inside the pairing link’s # fragment, which browsers never send to a server.',
  },
] as const;

const PAIRING_STEPS = [
  `Install ${APP_NAME} on your Android phone (Download for Android above) and record a first thought.`,
  'On the phone open Settings → Sync and tap "Sign in with Google". Your notes are kept encrypted in a hidden folder of your Google Drive. (Prefer GitHub? The app has a GitHub option under "Use a GitHub repository instead".)',
  'Tap "Copy link" (or scan the QR code) and open that link on this computer, or paste it in the box here and press Pair. This browser remembers the pairing.',
  'If you use Google Drive, press "Sign in with Google" at the top and pick the same account as on your phone.',
  'Nothing else to do: phone and computer sync whenever they are online.',
] as const;

const RELEASES_URL = 'https://github.com/JeyaVardhan-L/Scripta/releases/latest';
const REPO_URL = 'https://github.com/JeyaVardhan-L/Scripta';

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
          <span className="ib-wordmark">{APP_NAME}</span>
        </div>

        <div className="ib-unpaired-header-right">
          <nav className="ib-unpaired-nav" aria-label="Landing sections">
            <a href="#how" className="ib-unpaired-nav-link">
              How it works
            </a>
            <a href="#privacy" className="ib-unpaired-nav-link">
              Privacy
            </a>
            <a href="#setup" className="ib-unpaired-nav-link">
              Set up
            </a>
            <a href="features.html" className="ib-unpaired-nav-link">
              All features
            </a>
          </nav>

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
        </div>
      </header>

      <main className="ib-unpaired-main">
        <div className="ib-unpaired-hero-grid">
          <motion.section
            className="ib-hero"
            initial={reduced ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            <h1 className="ib-masthead-giant">{SLOGAN}</h1>

            <p className="ib-hero-lead">{DESCRIPTION}</p>

            <div className="ib-hero-actions">
              <a className="ib-btn ib-btn-tally ib-hero-btn" href={RELEASES_URL}>
                Download for Android
              </a>
              <a className="ib-btn ib-hero-btn" href="#setup">
                Pair this computer
              </a>
            </div>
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
              } as CSSProperties
            }
          >
            <Settle play intensity={0.6} theme={theme} aria-label="Loose notes settling into order" />
          </div>
        </div>

        <section id="how" className="ib-landing-section" aria-labelledby="ib-how-heading">
          <h2 id="ib-how-heading" className="ib-landing-h2">
            How it works
          </h2>
          <p className="ib-landing-lead">One tap to record. Your phone does the writing and the sorting.</p>
          <div className="ib-steps">
            {HOW_IT_WORKS_STEPS.map((step, i) => (
              <motion.div
                key={step.num}
                className="ib-step-item"
                initial={reduced ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.06 + i * 0.05, duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="ib-step-num mono">{step.num}</div>
                <div className="ib-step-copy">
                  <h3 className="ib-step-title">{step.title}</h3>
                  <p className="ib-step-detail">{step.detail}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        <section id="privacy" className="ib-landing-section" aria-labelledby="ib-privacy-heading">
          <div className="ib-landing-split">
            <div>
              <h2 id="ib-privacy-heading" className="ib-landing-h2">
                Privacy
              </h2>
              <p className="ib-landing-intro">
                Your phone records and transcribes locally, your own key talks to your chosen model, and sync passes
                through your own Google Drive, encrypted.
              </p>
            </div>
            <ul className="ib-privacy-list">
              {PRIVACY_ITEMS.map((item) => (
                <li key={item.title} className="ib-privacy-item">
                  <h3 className="ib-privacy-title">{item.title}</h3>
                  <p className="ib-privacy-detail">{item.detail}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="setup" className="ib-landing-section" aria-labelledby="ib-setup-heading">
          <h2 id="ib-setup-heading" className="ib-landing-h2">
            Set up
          </h2>

          <div className="ib-setup-grid">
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
                The encryption key is in the part of the link after <code>#</code>, which browsers never send to a
                server.
              </p>
            </form>

            <Guide view="pairing" title="How to set this up" steps={PAIRING_STEPS} />
          </div>
        </section>
      </main>

      <footer className="ib-unpaired-footer">
        <div className="ib-unpaired-footer-brand">
          <span className="ib-wordmark">{APP_NAME}</span>
          <span className="ib-muted-copy">{SLOGAN}</span>
        </div>
        <div className="ib-unpaired-footer-links">
          <a href="features.html" className="ib-text-link">
            All features
          </a>
          <a href="privacy.html" className="ib-text-link">
            Privacy policy
          </a>
          <a href={REPO_URL} className="ib-text-link">
            GitHub
          </a>
        </div>
      </footer>
    </div>
  );
}
