import React, { useEffect, useRef, useState } from 'react';
import { currentMilestone, localDate, searchUrl, todaySession, weekPosition } from './derive.ts';
import { MilestonePath } from './MilestonePath.tsx';
import { SessionCard } from './SessionCard.tsx';
import type { PatchOp, PlanContent, PlanKind, PlanRecord } from './types.ts';
import { useOptimisticPlan } from './useOptimisticPlan.ts';
import '../styling/learning-plan.css';

interface PlanViewProps {
  record: PlanRecord;
  onPatch: (ops: PatchOp[]) => Promise<PlanRecord>;
  onDelete: () => void;
  onBack: () => void;
  focusSession?: boolean;
}

function DeleteControl({ onDelete }: { onDelete: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);

  // Keeps keyboard focus on the control as it swaps between its two states.
  useEffect(() => {
    if (confirming) cancel.current?.focus();
    else if (wasConfirming.current) trigger.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  if (!confirming) {
    return (
      <button ref={trigger} type="button" className="lp2-btn lp2-btn--quiet" onClick={() => setConfirming(true)}>
        Delete
      </button>
    );
  }
  return (
    <div className="lp2-confirm" role="group" aria-labelledby="lp2-confirm-text">
      <p id="lp2-confirm-text">Delete this plan? This can&apos;t be undone.</p>
      <button type="button" className="lp2-btn lp2-btn--danger" onClick={onDelete}>Delete plan</button>
      <button ref={cancel} type="button" className="lp2-btn lp2-btn--quiet" onClick={() => setConfirming(false)}>
        Cancel
      </button>
    </div>
  );
}

function AboutPlan({ plan }: { plan: PlanContent }) {
  return (
    <details className="lp2-panel lp2-about">
      <summary>About this plan</summary>
      {plan.overview && (
        <>
          <h3>Overview</h3>
          <p>{plan.overview}</p>
        </>
      )}
      {plan.prerequisites.length > 0 && (
        <>
          <h3>Prerequisites</h3>
          <ul>{plan.prerequisites.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </>
      )}
      {plan.resources.length > 0 && (
        <>
          <h3>Resources</h3>
          <ul>
            {plan.resources.map((r, i) => {
              const url = searchUrl(r.source, r.search);
              return (
                <li key={i}>
                  {url ? (
                    <a className="lp2-link" href={url} target="_blank" rel="noopener noreferrer">{r.name}</a>
                  ) : r.name}
                  <span className="lp2-meta">{` ${r.type}`}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {plan.tips.length > 0 && (
        <>
          <h3>Tips</h3>
          <ul>{plan.tips.map((t, i) => <li key={i}>{t}</li>)}</ul>
        </>
      )}
    </details>
  );
}

export function PlanView({ record, onPatch, onDelete, onBack, focusSession = false }: PlanViewProps) {
  const { plan, pending, error, patch } = useOptimisticPlan(record, onPatch);
  const today = localDate();
  const { week, of } = weekPosition(plan, today);
  const complete = !currentMilestone(plan);
  const session = plan.kind === 'practice' ? todaySession(plan, today) : null;

  return (
    <article className="lp2-view">
      <button type="button" className="lp2-back" onClick={onBack}>
        <span aria-hidden="true">← </span>All plans
      </button>
      <header className="lp2-view-head">
        <div className="lp2-view-name">
          <h1 className="lp2-title">{plan.topic}</h1>
          <p className="lp2-date">{`Week ${week} of ${of}`}</p>
        </div>
        <div className="lp2-view-tools">
          <label className="lp2-kind">
            Plan type
            <select value={plan.kind} onChange={(e) => patch({ op: 'kind', value: e.target.value as PlanKind })}>
              <option value="practice">Daily practice</option>
              <option value="course">Course</option>
              <option value="reading">Reading</option>
            </select>
          </label>
          <DeleteControl onDelete={onDelete} />
        </div>
      </header>

      {complete && <p className="lp2-panel lp2-complete" role="status">Plan complete</p>}

      {session && session.blocks.length > 0 && (
        <SessionCard
          session={session}
          practice={plan.practice}
          today={today}
          focusSession={focusSession}
          onToggle={(id, done) => patch({ op: 'block', date: localDate(), id, done })}
        />
      )}

      <MilestonePath
        plan={plan}
        milestoneBusy={pending.some((op) => op.op === 'milestone')}
        onStep={(id, done) => patch({ op: 'step', id, done })}
        onMilestone={(id, done) => patch({ op: 'milestone', id, done, date: localDate() })}
      />

      <AboutPlan plan={plan.plan} />

      {error && <p className="lp-error" role="alert">{error}</p>}
    </article>
  );
}
