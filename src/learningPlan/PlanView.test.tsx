import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { PlanView } from './PlanView.tsx';
import type { Milestone, PatchOp, PlanKind, PlanRecord } from './types.ts';

beforeEach(() => jest.useFakeTimers().setSystemTime(new Date(2026, 11, 23)));
afterEach(() => jest.useRealTimers());

function milestone(n: number, over: Partial<Milestone> = {}): Milestone {
  return {
    id: `m${n}`,
    title: `Milestone ${n}`,
    done_when: `goal ${n} is met`,
    weeks: `${n}`,
    steps: [
      { id: `m${n}s1`, text: `Step one of ${n}`, source: 'YouTube', search: 'scales' },
      { id: `m${n}s2`, text: `Step two of ${n}`, source: null, search: null },
    ],
    routine: {
      minutes: 25,
      blocks: [
        { id: `m${n}b1`, title: `Scales ${n}`, minutes: 10, detail: 'Slowly' },
        { id: `m${n}b2`, title: `Reading ${n}`, minutes: 15, detail: '' },
      ],
    },
    ...over,
  };
}

function record(kind: PlanKind, over: Partial<PlanRecord> = {}): PlanRecord {
  return {
    id: 'p1',
    topic: 'Piano',
    duration: '1 month',
    depth: 'Intermediate',
    starting_point: '',
    kind,
    plan: {
      kind,
      overview: 'An overview',
      prerequisites: ['A keyboard'],
      resources: [{ name: 'Method book', type: 'Book', source: null, search: 'piano method' }],
      tips: ['Count aloud'],
      milestones: [milestone(1), milestone(2)],
    },
    steps_done: [],
    milestones_done: {},
    practice: {},
    created_at: '2026-12-15T12:00:00',
    updated_at: '2026-12-15T12:00:00',
    ...over,
  };
}

function deferred() {
  let resolve!: (r: PlanRecord) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<PlanRecord>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function setup(r: PlanRecord, props: { focusSession?: boolean } = {}) {
  const calls: ReturnType<typeof deferred>[] = [];
  const onPatch = jest.fn((_ops: PatchOp[]) => {
    const d = deferred();
    calls.push(d);
    return d.promise;
  });
  const onDelete = jest.fn();
  const onBack = jest.fn();
  const view = render(
    <PlanView record={r} onPatch={onPatch} onDelete={onDelete} onBack={onBack} {...props} />,
  );
  return { onPatch, onDelete, onBack, calls, view };
}

const box = (name: RegExp) => screen.getByRole('checkbox', { name });

test("a practice plan shows today's session, its blocks, the week and the streak", () => {
  setup(record('practice', { practice: { '2026-12-22': ['m1b1'], '2026-12-23': ['m1b1'] } }));
  expect(screen.getByRole('heading', { name: "Today's session" })).toBeInTheDocument();
  expect(box(/Scales 1/)).toBeChecked();
  expect(box(/Reading 1/)).not.toBeChecked();
  expect(screen.getByText('1 of 2 done')).toBeInTheDocument();
  expect(screen.getByText('2-day streak')).toBeInTheDocument();
  expect(within(screen.getByRole('list', { name: 'This week' })).getAllByRole('listitem')).toHaveLength(7);
  expect(screen.getByText('Week 2 of 4')).toBeInTheDocument();
});

test('a course plan has no session card', () => {
  setup(record('course'));
  expect(screen.queryByText("Today's session")).not.toBeInTheDocument();
  expect(screen.queryByText('Scales 1')).not.toBeInTheDocument();
  expect(box(/Step one of 1/)).toBeInTheDocument();
});

test('a milestone without routine blocks has no session card', () => {
  const r = record('practice');
  r.plan.milestones[0] = milestone(1, { routine: { minutes: 0, blocks: [] } });
  setup(r);
  expect(screen.queryByText("Today's session")).not.toBeInTheDocument();
  expect(box(/Step one of 1/)).toBeInTheDocument();
});

test('checking a block sends the op and checks the box before it resolves', () => {
  const { onPatch } = setup(record('practice'));
  fireEvent.click(box(/Scales 1/));
  expect(onPatch).toHaveBeenCalledWith([{ op: 'block', date: '2026-12-23', id: 'm1b1', done: true }]);
  expect(box(/Scales 1/)).toBeChecked();
});

test.each([new Error('500'), new TypeError('offline'), new SyntaxError('bad json')])(
  'a rejected patch (%p) unchecks the box and shows an error for 5 seconds',
  async (failure) => {
    const { calls } = setup(record('practice'));
    fireEvent.click(box(/Scales 1/));
    await act(async () => calls[0].reject(failure));
    expect(box(/Scales 1/)).not.toBeChecked();
    expect(screen.getByRole('alert')).toHaveTextContent(
      "Couldn't save. Check your connection and try again.",
    );
    act(() => { jest.advanceTimersByTime(5000); });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  },
);

test('a failed save undoes only its own change, and queued changes are still sent', async () => {
  const { onPatch, calls } = setup(record('practice'));
  fireEvent.click(box(/Scales 1/));
  fireEvent.click(box(/Reading 1/));
  await act(async () => calls[0].reject(new TypeError('offline')));
  expect(box(/Scales 1/)).not.toBeChecked();
  expect(box(/Reading 1/)).toBeChecked();
  expect(onPatch).toHaveBeenLastCalledWith([
    { op: 'block', date: '2026-12-23', id: 'm1b2', done: true },
  ]);
  await act(async () => calls[1].resolve(record('practice', {
    practice: { '2026-12-23': ['m1b2'] },
    updated_at: '2026-12-23T12:00:00',
  })));
  expect(box(/Scales 1/)).not.toBeChecked();
  expect(box(/Reading 1/)).toBeChecked();
});

test('a quick check then uncheck is sent in order, one at a time', async () => {
  const { onPatch, calls } = setup(record('practice'));
  fireEvent.click(box(/Scales 1/));
  fireEvent.click(box(/Scales 1/));
  expect(box(/Scales 1/)).not.toBeChecked();
  expect(onPatch).toHaveBeenCalledTimes(1);
  await act(async () => calls[0].resolve(record('practice', {
    practice: { '2026-12-23': ['m1b1'] },
    updated_at: '2026-12-23T12:00:01',
  })));
  expect(onPatch).toHaveBeenCalledTimes(2);
  expect(onPatch).toHaveBeenLastCalledWith([
    { op: 'block', date: '2026-12-23', id: 'm1b1', done: false },
  ]);
  expect(box(/Scales 1/)).not.toBeChecked();
  await act(async () => calls[1].resolve(record('practice', {
    practice: { '2026-12-23': [] },
    updated_at: '2026-12-23T12:00:02',
  })));
  expect(box(/Scales 1/)).not.toBeChecked();
});

test('an older record prop or response does not replace a newer record', async () => {
  const { calls, view, onPatch } = setup(record('practice'));
  const show = (r: PlanRecord) => view.rerender(
    <PlanView record={r} onPatch={onPatch} onDelete={jest.fn()} onBack={jest.fn()} />,
  );
  fireEvent.click(box(/Scales 1/));
  show(record('practice', {
    practice: { '2026-12-23': ['m1b1', 'm1b2'] },
    updated_at: '2026-12-23T12:00:02',
  }));
  show(record('practice', { practice: {}, updated_at: '2026-12-23T12:00:01' }));
  expect(box(/Reading 1/)).toBeChecked();
  await act(async () => calls[0].resolve(record('practice', {
    practice: { '2026-12-23': ['m1b1'] },
    updated_at: '2026-12-23T12:00:01',
  })));
  expect(box(/Scales 1/)).toBeChecked();
  expect(box(/Reading 1/)).toBeChecked();
});

test('a record for another plan replaces the shown one, even if older', () => {
  const { view, onPatch } = setup(record('practice', { updated_at: '2026-12-23T12:00:00' }));
  fireEvent.click(box(/Scales 1/));
  view.rerender(
    <PlanView record={record('practice', { id: 'p2', topic: 'Chess' })} onPatch={onPatch} onDelete={jest.fn()} onBack={jest.fn()} />,
  );
  expect(screen.getByRole('heading', { name: 'Chess' })).toBeInTheDocument();
  expect(box(/Scales 1/)).not.toBeChecked();
});

test('checking a step sends a step op, and a searchable step has a Find it link', () => {
  const { onPatch } = setup(record('course'));
  const link = screen.getByRole('link', { name: 'Find it: Step one of 1' });
  expect(link).toHaveAttribute('href', 'https://www.youtube.com/results?search_query=scales');
  expect(link).toHaveAttribute('target', '_blank');
  expect(screen.queryByRole('link', { name: 'Find it: Step two of 1' })).not.toBeInTheDocument();
  fireEvent.click(box(/Step two of 1/));
  expect(onPatch).toHaveBeenCalledWith([{ op: 'step', id: 'm1s2', done: true }]);
  expect(box(/Step two of 1/)).toBeChecked();
});

test('hitting a milestone sends a milestone op and moves to the next one', async () => {
  const { onPatch, calls } = setup(record('course'));
  fireEvent.click(screen.getByRole('button', { name: "I've hit this milestone" }));
  expect(onPatch).toHaveBeenCalledWith([
    { op: 'milestone', id: 'm1', done: true, date: '2026-12-23' },
  ]);
  expect(screen.getByRole('button', { name: "I've hit this milestone" })).toBeDisabled();
  await act(async () => calls[0].resolve(record('course', {
    milestones_done: { m1: '2026-12-23' },
    updated_at: '2026-12-23T12:00:00',
  })));
  expect(screen.getByRole('heading', { name: 'Milestone 2' })).toBeInTheDocument();
  expect(screen.getByText('goal 2 is met', { exact: false })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: "I've hit this milestone" })).toBeEnabled();
});

test('a done milestone expands to read-only steps and can be undone', () => {
  const { onPatch } = setup(record('course', {
    milestones_done: { m1: '2026-12-20' },
    steps_done: ['m1s1'],
  }));
  expect(screen.queryByRole('checkbox', { name: /Step one of 1/ })).not.toBeInTheDocument();
  const toggle = screen.getByRole('button', { name: /Milestone 1/ });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(toggle);
  expect(box(/Step one of 1/)).toBeChecked();
  expect(box(/Step one of 1/)).toBeDisabled();
  expect(box(/Step one of 1/).closest('label')).toHaveClass('lp2-check--readonly');
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(onPatch).toHaveBeenCalledWith([
    { op: 'milestone', id: 'm1', done: false, date: '2026-12-23' },
  ]);
  expect(screen.getByRole('heading', { name: 'Milestone 1' })).toBeInTheDocument();
});

test('changing the kind to Course sends a kind op', () => {
  const { onPatch } = setup(record('practice'));
  fireEvent.change(screen.getByRole('combobox', { name: 'Plan type' }), {
    target: { value: 'course' },
  });
  expect(onPatch).toHaveBeenCalledWith([{ op: 'kind', value: 'course' }]);
  expect(screen.queryByText("Today's session")).not.toBeInTheDocument();
});

test('a complete plan shows a banner and no session', () => {
  setup(record('practice', { milestones_done: { m1: '2026-12-20', m2: '2026-12-22' } }));
  expect(screen.getByText('Plan complete')).toBeInTheDocument();
  expect(screen.queryByText("Today's session")).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: "I've hit this milestone" })).not.toBeInTheDocument();
});

test('the rest of the plan is collapsed below', () => {
  setup(record('course'));
  const about = screen.getByText('About this plan').closest('details') as HTMLDetailsElement;
  expect(about.open).toBe(false);
  expect(within(about).getByText('An overview')).toBeInTheDocument();
  expect(within(about).getByText('A keyboard')).toBeInTheDocument();
  expect(within(about).getByText('Count aloud')).toBeInTheDocument();
  expect(within(about).getByRole('link', { name: 'Method book' })).toHaveAttribute(
    'href', 'https://www.google.com/search?q=piano%20method',
  );
});

test('goes back, and deletes only after confirming in the page', () => {
  const { onBack, onDelete } = setup(record('course'));
  fireEvent.click(screen.getByRole('button', { name: /All plans/ }));
  expect(onBack).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus();
  expect(onDelete).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  fireEvent.click(screen.getByRole('button', { name: 'Delete plan' }));
  expect(onDelete).toHaveBeenCalledTimes(1);
});

test('focusSession scrolls the first unchecked block into view on mount', () => {
  const scrolled: Element[] = [];
  Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
    scrolled.push(this);
  };
  setup(record('practice', { practice: { '2026-12-23': ['m1b1'] } }), { focusSession: true });
  expect(scrolled).toHaveLength(1);
  expect(scrolled[0]).toHaveTextContent('Reading 1');
  delete (Element.prototype as Partial<Element>).scrollIntoView;
});
