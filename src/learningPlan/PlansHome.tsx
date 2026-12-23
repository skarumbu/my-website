import React from 'react';
import { localDate, nextStep, primaryAction, progressPct, streak, todaySession, weekPosition } from './derive.ts';
import type { PlanKind, PlanRecord } from './types.ts';
import '../styling/learning-plan.css';

export const KIND_LABELS: Record<PlanKind, string> = {
  practice: 'Daily practice',
  course: 'Course',
  reading: 'Reading',
};

interface PlansHomeProps {
  plans: PlanRecord[];
  loading: boolean;
  error: string | null;
  onOpen: (id: string) => void;
  onNew: () => void;
}

function nextBox(r: PlanRecord, today: string): { label: string | null; text: string } {
  const next = nextStep(r);
  if (next.kind === 'complete') return { label: null, text: 'Complete' };
  const session = r.kind === 'practice' ? todaySession(r, today) : null;
  if (session && session.blocks.length > 0) {
    return {
      label: `Today · ${session.milestone.routine.minutes} min`,
      text: session.blocks.map((b) => b.title).join(', '),
    };
  }
  return next.kind === 'step'
    ? { label: 'Next up', text: next.step.text }
    : { label: 'Check yourself', text: next.milestone.done_when };
}

function whereLine(r: PlanRecord, today: string): string {
  const { week, of } = weekPosition(r, today);
  const parts = [`Week ${week} of ${of}`];
  const session = todaySession(r, today);
  if (session) parts.push(session.milestone.title);
  const days = r.kind === 'practice' && session ? streak(r.practice, today) : 0;
  if (days > 0) parts.push(`${days}-day streak`);
  return parts.join(' · ');
}

function PlanCard({ record, today, onOpen }: { record: PlanRecord; today: string; onOpen: (id: string) => void }) {
  const pct = progressPct(record);
  const next = nextBox(record, today);
  const action = primaryAction(record, today);

  return (
    <li className="lp2-card">
      <div className="lp2-card-head">
        <h2 className="lp2-topic">
          {/* The only way into a plan whose action leaves the site. */}
          <button type="button" className="lp2-topic-btn" onClick={() => onOpen(record.id)}>
            {record.topic}
          </button>
        </h2>
        <span className="lp2-badge">{KIND_LABELS[record.kind]}</span>
      </div>
      <div
        className="lp2-progress"
        role="progressbar"
        aria-label={`${record.topic} progress`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div className="lp2-progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <p className="lp2-where">{whereLine(record, today)}</p>
      <div className="lp2-next">
        {next.label && <span className="lp2-next-label">{next.label}</span>}
        <p className="lp2-next-text">{next.text}</p>
        {action.href ? (
          <a className="lp2-btn" href={action.href} target="_blank" rel="noopener noreferrer">
            {action.label}
          </a>
        ) : (
          <button type="button" className="lp2-btn" onClick={() => onOpen(record.id)}>
            {action.label}
          </button>
        )}
      </div>
    </li>
  );
}

export function PlansHome({ plans, loading, error, onOpen, onNew }: PlansHomeProps) {
  const now = new Date();
  const today = localDate(now);
  const empty = !loading && !error && plans.length === 0;

  return (
    <section className="lp2-home">
      <header className="lp2-home-head">
        <div>
          <p className="lp2-date">
            {now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
          </p>
          <h1 className="lp2-title">Pick up where you left off</h1>
        </div>
        {!empty && (
          <button type="button" className="lp2-btn" onClick={onNew}>+ New plan</button>
        )}
      </header>

      {error && <p className="lp-error" role="alert">{error}</p>}

      {loading && (
        <div className="lp-splash" role="status" aria-label="Loading plans">
          <div className="lp-spinner" />
        </div>
      )}

      {empty && (
        <div className="lp2-empty">
          <p className="lp2-empty-head">No plans yet</p>
          <button type="button" className="lp2-btn" onClick={onNew}>New plan</button>
        </div>
      )}

      {!loading && plans.length > 0 && (
        <ul className="lp2-grid">
          {plans.map((r) => (
            <PlanCard key={r.id} record={r} today={today} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </section>
  );
}
