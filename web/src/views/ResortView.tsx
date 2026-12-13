import { useRef, useState, type ChangeEvent } from 'react';
import { Sieve } from '@lucasmarkes/hairline/react';
import type { ResortPlan } from '@core/resort';
import { describeDueDate } from '@core/dates';
import { Guide } from '../components/Guide';
import { applyResort, copyForAi, downloadForAi, previewResort } from '../data/store';
import { TYPE_META } from '../lib/format';

const RESORT_GUIDE_STEPS = [
  'Use this when sorting went wrong, duplicates built up, or you want to change how thoughts are grouped and linked.',
  'Step 01: Click Download file for AI (or Copy for AI) to export your transcripts, current items, and instructions.',
  'Give that file or copied JSON to any capable chat AI (Claude, ChatGPT, or Gemini) and ask it to follow the instructions inside.',
  'Step 02: Paste the AI’s JSON answer into the box (or click Import file for a .json or .txt file), then click Preview.',
  'Step 03: Review the new items, links, and items marked for Trash, then click Apply. Nothing changes until you apply, and replaced items move to Trash so you can restore them.',
] as const;

export function ResortView() {
  const [answerText, setAnswerText] = useState('');
  const [plan, setPlan] = useState<ResortPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [appliedMessage, setAppliedMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const runPreview = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setError('Paste the JSON answer from your AI or import a .json/.txt file first.');
      setPlan(null);
      return;
    }
    try {
      const next = previewResort(trimmed);
      setPlan(next);
      setError(null);
      setAppliedMessage(null);
    } catch (e) {
      setPlan(null);
      setError((e as Error).message);
    }
  };

  const handleCopy = async () => {
    try {
      await copyForAi();
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setError('Could not copy to clipboard. Use "Download file for AI" instead.');
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setAnswerText(text);
      runPreview(text);
    } catch {
      setError('Could not read the selected file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleApply = () => {
    if (!plan) return;
    const addedCount = plan.items.length;
    const trashedCount = plan.trashIds.length;
    applyResort(plan);
    setPlan(null);
    setAnswerText('');
    setError(null);
    setAppliedMessage(
      `Applied re-sort: ${addedCount} new ${addedCount === 1 ? 'item' : 'items'} added and ${trashedCount} replaced ${trashedCount === 1 ? 'item' : 'items'} moved to Trash.`,
    );
  };

  const now = new Date();
  const hasDraft = answerText.trim().length > 0;

  return (
    <div className="ib-page-container ib-narrow-page">
      <header className="ib-page-header">
        <div className="ib-resort-intro">
          <div className="ib-resort-intro-copy">
            <h1 className="ib-page-title">Re-sort with a bigger model</h1>
            <p className="ib-page-sub">
              Export your transcripts and current items as a JSON file, run it through an AI model to merge duplicates,
              fix transcription errors, and link related items, then import the result. Replaced items move to Trash.
            </p>
          </div>
          <div
            className="ib-hairline-figure ib-resort-figure"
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
            <Sieve play intensity={0.6} aria-label="Sifting notes into order" />
          </div>
        </div>
      </header>

      <Guide view="resort" title="How this works" steps={RESORT_GUIDE_STEPS} className="ib-guide-spaced" />

      <section className="ib-resort-step" aria-label="Export for AI">
        <div className="ib-step-heading">
          <span className="ib-step-num mono">01</span>
          <span className="label">Export bundle</span>
        </div>
        <div className="ib-resort-actions">
          <button
            type="button"
            className={`ib-btn ${!plan && !hasDraft ? 'ib-btn-tally' : ''}`}
            onClick={downloadForAi}
          >
            Download file for AI
          </button>
          <button type="button" className="ib-btn ib-btn-ghost" onClick={() => void handleCopy()}>
            {copied ? 'Copied' : 'Copy for AI'}
          </button>
        </div>
      </section>

      <section className="ib-resort-step" aria-label="Import AI response">
        <div className="ib-resort-step-head">
          <label htmlFor="ib-resort-textarea" className="ib-step-heading">
            <span className="ib-step-num mono">02</span>
            <span className="label">Paste or import the answer</span>
          </label>
          <div className="ib-import-file-wrap">
            <input
              ref={fileRef}
              type="file"
              accept=".json,.txt,application/json,text/plain"
              onChange={(e) => void handleFileChange(e)}
              className="ib-sr-only"
              id="ib-resort-file"
            />
            <button type="button" className="ib-btn ib-btn-ghost ib-btn-xs" onClick={() => fileRef.current?.click()}>
              Import file
            </button>
          </div>
        </div>

        <textarea
          id="ib-resort-textarea"
          rows={9}
          value={answerText}
          onChange={(e) => {
            setAnswerText(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Paste the AI's answer here (raw JSON or a markdown ```json code block)..."
          className="ib-resort-textarea mono"
          spellCheck={false}
        />

        <div className="ib-resort-actions">
          <button
            type="button"
            className={`ib-btn ${!plan && hasDraft ? 'ib-btn-tally' : ''}`}
            onClick={() => runPreview(answerText)}
          >
            Preview
          </button>
          {answerText && (
            <button
              type="button"
              className="ib-btn ib-btn-ghost"
              onClick={() => {
                setAnswerText('');
                setPlan(null);
                setError(null);
              }}
            >
              Clear
            </button>
          )}
        </div>

        {error && (
          <div role="alert" className="ib-pair-error">
            <span className="ib-tally-dot" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {appliedMessage && (
          <div role="status" className="ib-success-banner">
            {appliedMessage}
          </div>
        )}
      </section>

      {plan && (
        <section className="ib-resort-preview" aria-label="Re-sort preview">
          <div className="ib-preview-head">
            <div>
              <div className="ib-step-heading">
                <span className="ib-step-num mono">03</span>
                <span className="label">Preview plan</span>
              </div>
              <div className="ib-preview-stats">
                <span className="is-ok">
                  <span className="mono">+{plan.items.length}</span> new {plan.items.length === 1 ? 'item' : 'items'}
                </span>
                <span className="is-warn">
                  <span className="mono">{plan.trashIds.length}</span> to trash
                </span>
                <span>
                  <span className="mono">{plan.links.length}</span> {plan.links.length === 1 ? 'link' : 'links'}
                </span>
              </div>
            </div>

            <div className="ib-resort-actions">
              <button type="button" className="ib-btn ib-btn-ghost" onClick={() => setPlan(null)}>
                Cancel
              </button>
              <button type="button" className="ib-btn ib-btn-tally" onClick={handleApply}>
                Apply ({plan.items.length})
              </button>
            </div>
          </div>

          {plan.warnings.length > 0 && (
            <ul className="ib-preview-warnings">
              {plan.warnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          )}

          <div className="ib-rows-stack ib-preview-rows">
            {plan.items.map((item) => {
              const meta = TYPE_META[item.type];
              return (
                <div
                  key={item.id}
                  className="ib-item-row is-preview"
                  style={{ '--row-accent': `var(${meta.cssVar})` } as React.CSSProperties}
                >
                  <span className="ib-row-stripe" aria-hidden="true" />
                  <div className="ib-row-body is-static">
                    <span className="ib-row-text">{item.text}</span>
                    <span className="ib-row-meta">
                      <span className="ib-row-type" style={{ color: `var(${meta.cssVar})` }}>
                        {meta.label}
                      </span>
                      {item.person && <span className="ib-row-person">{item.person}</span>}
                      {item.due_date && <span className="ib-row-due mono">{describeDueDate(item.due_date, now)}</span>}
                      {item.status === 'done' && <span className="ib-muted-meta">Done</span>}
                      {item.count > 1 && <span className="ib-count-badge mono">×{item.count}</span>}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
