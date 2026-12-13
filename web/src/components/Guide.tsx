import { useEffect, useId, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';

export type GuideView = 'pairing' | 'feed' | 'graph' | 'trash' | 'resort';

interface GuideProps {
  view: GuideView;
  title?: string;
  steps: readonly string[];
  className?: string;
}

const STORAGE_PREFIX = 'scripta.guide.';
const openers = new Map<GuideView, Set<() => void>>();

function readGuideOpen(view: GuideView): boolean {
  try {
    const saved = localStorage.getItem(`${STORAGE_PREFIX}${view}`);
    if (saved === '0') return false;
    if (saved === '1') return true;
  } catch {
    // ignore storage errors
  }
  return true;
}

function writeGuideOpen(view: GuideView, open: boolean): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${view}`, open ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function openGuide(view: GuideView): void {
  writeGuideOpen(view, true);
  const set = openers.get(view);
  if (set) {
    set.forEach((fn) => fn());
  }
}

export function Guide({ view, title = 'How this works', steps, className }: GuideProps) {
  const [open, setOpen] = useState<boolean>(() => readGuideOpen(view));
  const panelId = useId();
  const wrapRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    setOpen(readGuideOpen(view));
  }, [view]);

  useEffect(() => {
    const handleOpen = () => {
      setOpen(true);
      requestAnimationFrame(() => {
        wrapRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
        toggleRef.current?.focus({ preventScroll: true });
      });
    };
    let set = openers.get(view);
    if (!set) {
      set = new Set();
      openers.set(view, set);
    }
    set.add(handleOpen);
    return () => {
      set?.delete(handleOpen);
      if (set && set.size === 0) openers.delete(view);
    };
  }, [view, reduced]);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      writeGuideOpen(view, next);
      return next;
    });
  };

  return (
    <section ref={wrapRef} className={className ? `ib-guide ${className}` : 'ib-guide'} aria-label={title}>
      <button
        ref={toggleRef}
        type="button"
        className="ib-guide-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={handleToggle}
      >
        <span className="ib-guide-title">{title}</span>
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          className={`ib-guide-chevron ${open ? 'is-open' : ''}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <ol id={panelId} className="ib-guide-list">
          {steps.map((step, idx) => (
            <li key={idx} className="ib-guide-step">
              <span className="ib-guide-num mono" aria-hidden="true">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span className="ib-guide-text">{step}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
