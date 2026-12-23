import React, { useState } from 'react';
import { currentMilestone, searchUrl } from './derive.ts';
import type { Milestone, PlanRecord } from './types.ts';

interface MilestonePathProps {
  plan: PlanRecord;
  milestoneBusy: boolean;
  onStep: (id: string, done: boolean) => void;
  onMilestone: (id: string, done: boolean) => void;
}

export const weeksLabel = (weeks: string) => (/^\d+$/.test(weeks) ? `Week ${weeks}` : `Weeks ${weeks}`);

function DoneSteps({ milestone, stepsDone }: { milestone: Milestone; stepsDone: string[] }) {
  return (
    <ul className="lp2-checks">
      {milestone.steps.map((s) => (
        <li key={s.id} className="lp2-check-row">
          <label className="lp2-check lp2-check--readonly">
            <input type="checkbox" checked={stepsDone.includes(s.id)} disabled readOnly />
            <span>{s.text}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}

export function MilestonePath({ plan, milestoneBusy, onStep, onMilestone }: MilestonePathProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const current = currentMilestone(plan);

  return (
    <div className={current ? 'lp2-journey' : 'lp2-journey lp2-journey--complete'}>
      <ol className="lp2-panel lp2-path" aria-label="Milestones">
        {plan.plan.milestones.map((m) => {
          const done = m.id in plan.milestones_done;
          const state = done ? 'done' : m.id === current?.id ? 'current' : 'later';
          const open = done && openId === m.id;
          const text = (
            <>
              <span className="lp2-mile-title">{m.title}</span>
              <span className="lp2-mile-weeks">
                {`${weeksLabel(m.weeks)} · ${done ? 'Done' : state === 'current' ? 'Current' : 'Later'}`}
              </span>
            </>
          );
          return (
            <li key={m.id} className={`lp2-mile lp2-mile--${state}`} aria-current={state === 'current' ? 'step' : undefined}>
              {done ? (
                <button
                  type="button"
                  className="lp2-mile-body lp2-mile-toggle"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : m.id)}
                >
                  {text}
                </button>
              ) : (
                <div className="lp2-mile-body">{text}</div>
              )}
              {open && (
                <div className="lp2-mile-detail">
                  <DoneSteps milestone={m} stepsDone={plan.steps_done} />
                  <button
                    type="button"
                    className="lp2-btn lp2-btn--quiet"
                    disabled={milestoneBusy}
                    onClick={() => onMilestone(m.id, false)}
                  >
                    Undo
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {current && (
        <section className="lp2-panel" aria-labelledby="lp2-current-title">
          <h2 id="lp2-current-title" className="lp2-panel-title">{current.title}</h2>
          <p className="lp2-goal"><strong>You&apos;re done when</strong> {current.done_when}</p>
          <ul className="lp2-checks">
            {current.steps.map((s) => {
              const url = searchUrl(s.source, s.search);
              return (
                <li key={s.id} className="lp2-check-row">
                  <label className="lp2-check">
                    <input
                      type="checkbox"
                      checked={plan.steps_done.includes(s.id)}
                      onChange={(e) => onStep(s.id, e.target.checked)}
                    />
                    <span>{s.text}</span>
                  </label>
                  {url && (
                    <a className="lp2-link" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Find it: ${s.text}`}>
                      Find it
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className="lp2-btn"
            disabled={milestoneBusy}
            onClick={() => onMilestone(current.id, true)}
          >
            I&apos;ve hit this milestone
          </button>
        </section>
      )}
    </div>
  );
}
