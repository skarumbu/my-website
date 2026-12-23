import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { PlansHome } from './PlansHome.tsx';
import type { PlanKind, PlanRecord } from './types.ts';

beforeEach(() => jest.useFakeTimers().setSystemTime(new Date(2026, 11, 23)));
afterEach(() => jest.useRealTimers());

function record(kind: PlanKind, over: Partial<PlanRecord> = {}): PlanRecord {
  return {
    id: `${kind}-1`,
    topic: `${kind} topic`,
    duration: '1 month',
    depth: 'Intermediate',
    starting_point: '',
    kind,
    plan: {
      kind,
      overview: '',
      prerequisites: [],
      resources: [],
      tips: [],
      milestones: [{
        id: 'm1',
        title: 'Foundations',
        done_when: 'You can explain it aloud',
        weeks: '1-4',
        steps: [
          { id: 's1', text: 'Watch the intro', source: null, search: null },
          { id: 's2', text: 'Solve ten problems', source: null, search: null },
        ],
        routine: {
          minutes: 25,
          blocks: [
            { id: 'b1', title: 'Scales', minutes: 10, detail: '' },
            { id: 'b2', title: 'Sight reading', minutes: 15, detail: '' },
          ],
        },
      }],
    },
    steps_done: [],
    milestones_done: {},
    practice: {},
    created_at: '2026-12-15T12:00:00',
    updated_at: '2026-12-15T12:00:00',
    ...over,
  };
}

function setup(plans: PlanRecord[], props: { loading?: boolean; error?: string | null } = {}) {
  const onOpen = jest.fn();
  const onNew = jest.fn();
  render(
    <PlansHome
      plans={plans}
      loading={props.loading ?? false}
      error={props.error ?? null}
      onOpen={onOpen}
      onNew={onNew}
    />,
  );
  return { onOpen, onNew };
}

test('shows the date, the heading and a new plan button', () => {
  const { onNew } = setup([record('practice')]);
  expect(screen.getByText('Wednesday, December 23')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Pick up where you left off' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '+ New plan' }));
  expect(onNew).toHaveBeenCalledTimes(1);
});

test("a practice plan shows today's session and starts it", () => {
  const { onOpen } = setup([record('practice', {
    practice: { '2026-12-21': ['b1'], '2026-12-22': ['b1'] },
  })]);
  expect(screen.getByText('Daily practice')).toBeInTheDocument();
  expect(screen.getByText('Week 2 of 4 · Foundations · 2-day streak')).toBeInTheDocument();
  expect(screen.getByText('Today · 25 min')).toBeInTheDocument();
  expect(screen.getByText('Scales, Sight reading')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Start session' }));
  expect(onOpen).toHaveBeenCalledWith('practice-1');
});

test('a practice milestone with no routine shows the next step, not an empty session', () => {
  const r = record('practice');
  r.plan.milestones[0].routine = { minutes: 0, blocks: [] };
  setup([r]);
  expect(screen.queryByText(/Today ·/)).not.toBeInTheDocument();
  expect(screen.getByText('Next up')).toBeInTheDocument();
  expect(screen.getByText('Watch the intro')).toBeInTheDocument();
});

test('a course plan shows the first unchecked step', () => {
  const { onOpen } = setup([record('course', { steps_done: ['s1'] })]);
  expect(screen.getByText('Course')).toBeInTheDocument();
  expect(screen.getByText('Week 2 of 4 · Foundations')).toBeInTheDocument();
  expect(screen.getByText('Next up')).toBeInTheDocument();
  expect(screen.getByText('Solve ten problems')).toBeInTheDocument();
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(onOpen).toHaveBeenCalledWith('course-1');
});

test('a milestone with every step checked asks the reader to check themselves', () => {
  setup([record('reading', { steps_done: ['s1', 's2'] })]);
  expect(screen.getByText('Reading')).toBeInTheDocument();
  expect(screen.getByText('Check yourself')).toBeInTheDocument();
  expect(screen.getByText('You can explain it aloud')).toBeInTheDocument();
});

test('a Khan Academy course links out, and its topic still opens the plan', () => {
  const khan = record('course');
  khan.plan.milestones[0].steps = [
    { id: 's1', text: 'Limits', source: 'Khan Academy', search: 'limits' },
  ];
  const { onOpen } = setup([khan]);
  const link = screen.getByRole('link', { name: 'Open on Khan Academy' });
  expect(link).toHaveAttribute('href', 'https://www.khanacademy.org/search?page_search_query=limits');
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  fireEvent.click(screen.getByRole('button', { name: 'course topic' }));
  expect(onOpen).toHaveBeenCalledWith('course-1');
});

test('a complete plan shows Complete and can be reviewed', () => {
  const { onOpen } = setup([record('practice', { milestones_done: { m1: '2026-12-20' } })]);
  expect(screen.getByText('Complete')).toBeInTheDocument();
  expect(screen.getByText('Week 2 of 4')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Review' }));
  expect(onOpen).toHaveBeenCalledWith('practice-1');
});

test('an empty list offers a new plan', () => {
  const { onNew } = setup([]);
  expect(screen.getByText('No plans yet')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /new plan/i }));
  expect(onNew).toHaveBeenCalledTimes(1);
});

test('shows the error instead of claiming there are no plans', () => {
  setup([], { error: 'Could not load your plans' });
  expect(screen.getByRole('alert')).toHaveTextContent('Could not load your plans');
  expect(screen.queryByText('No plans yet')).not.toBeInTheDocument();
});

test('shows a loading state instead of the empty state', () => {
  setup([], { loading: true });
  expect(screen.getByRole('status', { name: 'Loading plans' })).toBeInTheDocument();
  expect(screen.queryByText('No plans yet')).not.toBeInTheDocument();
});
