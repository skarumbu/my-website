import React, { useEffect, useRef } from 'react';
import { streak, weekDays } from './derive.ts';
import type { TodaySession, WeekDay } from './derive.ts';
import type { PlanRecord } from './types.ts';

// 'missed' also covers the days before the plan existed, so it is not called out as a failure.
const DAY_STATES: Record<WeekDay['state'], string> = {
  done: 'practised',
  today: 'today',
  future: 'upcoming',
  missed: 'no practice',
};

interface SessionCardProps {
  session: TodaySession;
  practice: PlanRecord['practice'];
  today: string;
  focusSession: boolean;
  onToggle: (id: string, done: boolean) => void;
}

export function SessionCard({ session, practice, today, focusSession, onToggle }: SessionCardProps) {
  const first = useRef<HTMLLIElement>(null);
  const days = streak(practice, today);
  const firstOpen = session.blocks.find((b) => !b.done)?.id;

  // Only on arrival: checking a block must not move the page.
  const focusOnMount = useRef(focusSession);
  useEffect(() => {
    if (focusOnMount.current) first.current?.scrollIntoView?.({ block: 'center' });
  }, []);

  return (
    <section className="lp2-panel" aria-labelledby="lp2-session-title">
      <div className="lp2-panel-head">
        <h2 id="lp2-session-title" className="lp2-panel-title">Today&apos;s session</h2>
        <p className="lp2-meta">{`${session.doneCount} of ${session.blocks.length} done`}</p>
      </div>
      <ul className="lp2-checks">
        {session.blocks.map((b) => (
          <li key={b.id} ref={b.id === firstOpen ? first : undefined} className="lp2-check-row">
            <label className="lp2-check">
              <input type="checkbox" checked={b.done} onChange={(e) => onToggle(b.id, e.target.checked)} />
              <span>
                <span className="lp2-check-title">{b.title}</span>
                <span className="lp2-meta">{` ${b.minutes} min`}</span>
                {b.detail && <span className="lp2-check-detail">{b.detail}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="lp2-week-row">
        <ol className="lp2-week" aria-label="This week">
          {weekDays(practice, today).map((d) => (
            <li
              key={d.date}
              className={`lp2-day lp2-day--${d.state}`}
              aria-label={`${d.label}: ${DAY_STATES[d.state]}`}
              aria-current={d.date === today ? 'date' : undefined}
            >
              {d.label}
            </li>
          ))}
        </ol>
        {days > 0 && <p className="lp2-streak">{`${days}-day streak`}</p>}
      </div>
    </section>
  );
}
