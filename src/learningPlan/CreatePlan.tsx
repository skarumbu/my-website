import React, { useEffect, useRef, useState } from 'react';
import { ApiError, createApi, PlanInput } from './api.ts';
import { searchUrl } from './derive.ts';
import { weeksLabel } from './MilestonePath.tsx';
import { KIND_LABELS } from './PlansHome.tsx';
import type { Milestone, PlanContent, PlanRecord } from './types.ts';
import '../styling/learning-plan.css';

const TOPIC_MAX = 200;
const STARTING_POINT_MAX = 300;
const DURATIONS = ['1 week', '1 month', '3 months'];
const DEPTHS = ['beginner', 'intermediate', 'advanced'];

interface CreatePlanProps {
  api: Pick<ReturnType<typeof createApi>, 'generatePlan' | 'savePlan'>;
  onSaved: (r: PlanRecord) => void;
  onCancel: () => void;
}

// The input travels with its plan, so what is saved is what was generated from.
type Draft = { input: PlanInput; plan: PlanContent };

function errorMessage(e: unknown): string {
  return e instanceof ApiError ? e.message : 'Could not reach the server. Check your connection and try again.';
}

function TextField({ id, label, value, max, placeholder, onChange }: {
  id: string;
  label: string;
  value: string;
  max: number;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="lp2-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        value={value}
        maxLength={max}
        placeholder={placeholder}
        aria-describedby={`${id}-count`}
        onChange={(e) => onChange(e.target.value.slice(0, max))}
      />
      <span id={`${id}-count`} className="lp2-meta lp2-count">{`${value.length} / ${max}`}</span>
    </div>
  );
}

function Segments({ name, legend, options, value, onChange }: {
  name: string;
  legend: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset className="lp2-segments">
      <legend>{legend}</legend>
      {options.map((o) => (
        <label key={o} className="lp2-segment">
          <input type="radio" name={name} value={o} checked={value === o} onChange={() => onChange(o)} />
          <span>{o.charAt(0).toUpperCase() + o.slice(1)}</span>
        </label>
      ))}
    </fieldset>
  );
}

function MilestonePreview({ milestone }: { milestone: Milestone }) {
  const { routine } = milestone;
  return (
    <li className="lp2-panel">
      <h2 className="lp2-panel-title">{milestone.title}</h2>
      <p className="lp2-meta">{weeksLabel(milestone.weeks)}</p>
      <p className="lp2-goal"><strong>You&apos;re done when</strong> {milestone.done_when}</p>
      <h3>Steps</h3>
      <ul>
        {milestone.steps.map((s) => {
          const url = searchUrl(s.source, s.search);
          return (
            <li key={s.id}>
              <span>{s.text}</span>
              {url && (
                <a className="lp2-link" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Find it: ${s.text}`}>
                  Find it
                </a>
              )}
            </li>
          );
        })}
      </ul>
      {routine.blocks.length > 0 && (
        <>
          <h3>{`Routine · ${routine.minutes} min`}</h3>
          <ul>
            {routine.blocks.map((b) => (
              <li key={b.id}>
                <span className="lp2-check-title">{`${b.title} · ${b.minutes} min`}</span>
                <span className="lp2-check-detail">{b.detail}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </li>
  );
}

export function CreatePlan({ api, onSaved, onCancel }: CreatePlanProps) {
  const [topic, setTopic] = useState('');
  const [startingPoint, setStartingPoint] = useState('');
  const [duration, setDuration] = useState('1 month');
  const [depth, setDepth] = useState('beginner');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const previewTitle = useRef<HTMLHeadingElement>(null);

  // The form and its button are gone by now, so keyboard focus needs a new home.
  useEffect(() => {
    if (!generating) previewTitle.current?.focus();
  }, [draft, generating]);

  // No client timeout: generating is slow, and the server sets the limit.
  async function generate(input: PlanInput) {
    setGenerating(true);
    setError(null);
    try {
      const plan = await api.generatePlan(input);
      setDraft({ input, plan });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setGenerating(false);
    }
  }

  async function save(chosen: Draft) {
    setSaving(true);
    setError(null);
    try {
      onSaved(await api.savePlan({ ...chosen.input, plan: chosen.plan }));
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;
    generate({ topic: topic.trim(), duration, depth, starting_point: startingPoint.trim() });
  }

  return (
    <section className="lp2-view lp2-create">
      <button type="button" className="lp2-back" onClick={onCancel} disabled={saving}>
        <span aria-hidden="true">← </span>All plans
      </button>

      {generating && (
        <div className="lp2-panel lp2-waiting" role="status">
          <div className="lp-spinner" aria-hidden="true" />
          <p>Building your plan. This takes about half a minute.</p>
        </div>
      )}

      {!generating && !draft && (
        <form className="lp2-panel lp2-form" onSubmit={submit}>
          <h1 className="lp2-title">New plan</h1>
          <TextField id="lp2-topic" label="Topic" value={topic} max={TOPIC_MAX} onChange={setTopic} />
          <TextField
            id="lp2-starting-point"
            label="What are you following, and where are you? (optional)"
            placeholder="e.g. Khan Academy high school chemistry, finished unit 5"
            value={startingPoint}
            max={STARTING_POINT_MAX}
            onChange={setStartingPoint}
          />
          <Segments name="lp2-duration" legend="Duration" options={DURATIONS} value={duration} onChange={setDuration} />
          <Segments name="lp2-depth" legend="Depth" options={DEPTHS} value={depth} onChange={setDepth} />
          <button type="submit" className="lp2-btn" disabled={!topic.trim()}>Generate plan</button>
        </form>
      )}

      {!generating && draft && (
        <>
          <header>
            <h1 className="lp2-title" ref={previewTitle} tabIndex={-1}>{draft.input.topic}</h1>
            <p className="lp2-date">{KIND_LABELS[draft.plan.kind]}</p>
          </header>
          {draft.plan.overview && <p className="lp2-panel">{draft.plan.overview}</p>}
          <ol className="lp2-preview">
            {draft.plan.milestones.map((m) => <MilestonePreview key={m.id} milestone={m} />)}
          </ol>
        </>
      )}

      {error && <p className="lp-error" role="alert">{error}</p>}

      {!generating && draft && (
        <div className="lp2-view-tools">
          <button type="button" className="lp2-btn" disabled={saving} onClick={() => save(draft)}>
            {saving ? 'Saving…' : 'Save plan'}
          </button>
          <button type="button" className="lp2-btn lp2-btn--quiet" disabled={saving} onClick={() => generate(draft.input)}>
            Regenerate
          </button>
          <button type="button" className="lp2-btn lp2-btn--quiet" disabled={saving} onClick={onCancel}>
            Discard
          </button>
        </div>
      )}
    </section>
  );
}
