import {
  currentMilestone, localDate, nextStep, primaryAction, progressPct,
  searchUrl, streak, todaySession, weekDays, weekPosition,
} from './derive.ts';
import type { Milestone, PlanRecord } from './types.ts';

function makeMilestone(n: number): Milestone {
  const id = `m${n}`;
  return {
    id,
    title: `Milestone ${n}`,
    done_when: 'You can do it',
    weeks: `${n}`,
    steps: [1, 2, 3].map((s) => ({ id: `${id}s${s}`, text: `Step ${s}`, source: null, search: `topic ${n}.${s}` })),
    routine: {
      minutes: 30,
      blocks: [1, 2].map((b) => ({ id: `${id}b${b}`, title: `Block ${b}`, minutes: 15, detail: 'Do it' })),
    },
  };
}

function makeRecord(overrides: Partial<PlanRecord> = {}): PlanRecord {
  return {
    id: 'p1',
    topic: 'stoichiometry basics',
    duration: '3 months',
    depth: 'beginner',
    starting_point: '',
    kind: 'practice',
    plan: {
      kind: 'practice',
      overview: '',
      prerequisites: [],
      milestones: [1, 2, 3].map(makeMilestone),
      resources: [],
      tips: [],
    },
    steps_done: [],
    milestones_done: {},
    practice: {},
    created_at: '2026-12-01T12:00:00Z',
    updated_at: '2026-12-01T12:00:00Z',
    ...overrides,
  };
}

const ALL_DONE = { m1: '2026-12-05', m2: '2026-12-10', m3: '2026-12-15' };

/** A course whose first `khan` steps (of 9) cite Khan Academy. */
function makeCourse(khan: number, overrides: Partial<PlanRecord> = {}): PlanRecord {
  const record = makeRecord({ kind: 'course', ...overrides });
  record.plan.milestones.flatMap((m) => m.steps).slice(0, khan).forEach((step) => {
    step.source = 'Khan Academy';
  });
  return record;
}

describe('currentMilestone', () => {
  it('is the first milestone not marked done', () => {
    expect(currentMilestone(makeRecord())?.id).toBe('m1');
    expect(currentMilestone(makeRecord({ milestones_done: { m1: '2026-12-05' } }))?.id).toBe('m2');
    expect(currentMilestone(makeRecord({ milestones_done: ALL_DONE }))).toBeNull();
  });
});

describe('nextStep', () => {
  it('is the first unchecked step of the current milestone', () => {
    expect(nextStep(makeRecord({ steps_done: ['m1s1'] }))).toMatchObject({
      kind: 'step', step: { id: 'm1s2' }, milestone: { id: 'm1' },
    });
  });

  it('asks for the milestone check once every step is checked', () => {
    expect(nextStep(makeRecord({ steps_done: ['m1s1', 'm1s2', 'm1s3'] }))).toMatchObject({
      kind: 'check', milestone: { id: 'm1' },
    });
  });

  it('is complete when every milestone is done', () => {
    expect(nextStep(makeRecord({ milestones_done: ALL_DONE }))).toEqual({ kind: 'complete' });
  });
});

describe('todaySession', () => {
  it('marks the blocks practised today', () => {
    const session = todaySession(makeRecord({ practice: { '2026-12-23': ['m1b1'] } }), '2026-12-23');
    expect(session?.milestone.id).toBe('m1');
    expect(session?.doneCount).toBe(1);
    expect(session?.blocks.map((b) => b.done)).toEqual([true, false]);
  });

  it('is null for a complete plan', () => {
    expect(todaySession(makeRecord({ milestones_done: ALL_DONE }), '2026-12-23')).toBeNull();
  });
});

describe('streak', () => {
  const twoDays = { '2026-12-21': ['m1b1'], '2026-12-22': ['m1b1'] };

  it('counts back from yesterday when today has no practice yet', () => {
    expect(streak(twoDays, '2026-12-23')).toBe(2);
  });

  it('includes today once practised', () => {
    expect(streak({ ...twoDays, '2026-12-23': ['m1b2'] }, '2026-12-23')).toBe(3);
  });

  it('is zero after a missed day', () => {
    expect(streak({ '2026-12-21': ['m1b1'], '2026-12-22': [] }, '2026-12-23')).toBe(0);
  });

  it('crosses a year boundary', () => {
    expect(streak({ '2026-12-31': ['m1b1'] }, '2027-01-01')).toBe(1);
  });
});

describe('weekDays', () => {
  it('returns Monday to Sunday of the week containing today', () => {
    const days = weekDays({ '2026-12-22': ['m1b1'] }, '2026-12-23');
    expect(days.map((d) => d.date)).toEqual([
      '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27',
    ]);
    expect(days.map((d) => d.label)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(days.map((d) => d.state)).toEqual([
      'missed', 'done', 'today', 'future', 'future', 'future', 'future',
    ]);
  });

  it('treats Sunday as the end of the week, and shows today as done once practised', () => {
    const days = weekDays({ '2026-12-27': ['m1b1'] }, '2026-12-27');
    expect(days[0].date).toBe('2026-12-21');
    expect(days[6].state).toBe('done');
  });
});

describe('progressPct', () => {
  it('adds the current milestone\'s step fraction to the milestones done', () => {
    expect(progressPct(makeRecord({
      milestones_done: { m1: '2026-12-05' }, steps_done: ['m1s1', 'm2s1'],
    }))).toBe(44);
  });

  it('runs from 0 to 100', () => {
    expect(progressPct(makeRecord())).toBe(0);
    expect(progressPct(makeRecord({ milestones_done: ALL_DONE }))).toBe(100);
  });
});

describe('weekPosition', () => {
  it('counts weeks since the plan was created', () => {
    expect(weekPosition(makeRecord(), '2026-12-23')).toEqual({ week: 4, of: 12 });
  });

  it('reads the server timestamp format', () => {
    const fromServer = makeRecord({ created_at: '2026-12-01T10:00:00.123456+00:00' });
    expect(weekPosition(fromServer, '2026-12-23')).toEqual({ week: 4, of: 12 });
  });

  it('is week 1 when the creation date cannot be read', () => {
    expect(weekPosition(makeRecord({ created_at: 'not a date' }), '2026-12-23')).toEqual({ week: 1, of: 12 });
    expect(weekPosition(makeRecord({ created_at: '' }), '2026-12-23')).toEqual({ week: 1, of: 12 });
  });

  it('is capped at the plan length', () => {
    expect(weekPosition(makeRecord(), '2027-09-01')).toEqual({ week: 12, of: 12 });
    expect(weekPosition(makeRecord({ duration: '1 month' }), '2026-12-31')).toEqual({ week: 4, of: 4 });
    expect(weekPosition(makeRecord({ duration: '1 week' }), '2026-12-23')).toEqual({ week: 1, of: 1 });
  });
});

describe('searchUrl', () => {
  it('builds a search link per source', () => {
    expect(searchUrl('Khan Academy', 'limiting reagent'))
      .toBe('https://www.khanacademy.org/search?page_search_query=limiting%20reagent');
    expect(searchUrl('YouTube', 'a&b')).toBe('https://www.youtube.com/results?search_query=a%26b');
    expect(searchUrl('MIT OCW', 'moles')).toBe('https://www.google.com/search?q=MIT%20OCW%20moles');
    expect(searchUrl(null, 'x')).toBe('https://www.google.com/search?q=x');
  });

  it('recognises longer and differently cased source names', () => {
    for (const source of ['Khan Academy High School Chemistry', 'khan academy', ' Khan Academy – Chemistry ']) {
      expect(searchUrl(source, 'moles')).toBe('https://www.khanacademy.org/search?page_search_query=moles');
    }
    expect(searchUrl('youtube channel', 'moles')).toBe('https://www.youtube.com/results?search_query=moles');
  });

  it('is null without a search term', () => {
    expect(searchUrl('YouTube', null)).toBeNull();
  });
});

describe('primaryAction', () => {
  it('starts a session for a practice plan', () => {
    expect(primaryAction(makeRecord(), '2026-12-23')).toEqual({ label: 'Start session', href: null });
  });

  it('continues a course unless more than half its steps cite Khan Academy', () => {
    expect(primaryAction(makeCourse(4), '2026-12-23')).toEqual({ label: 'Continue', href: null });
    expect(primaryAction(makeCourse(5), '2026-12-23')).toEqual({
      label: 'Open on Khan Academy',
      href: 'https://www.khanacademy.org/search?page_search_query=topic%201.1',
    });
  });

  it.each(['Khan Academy High School Chemistry', 'khan academy'])('counts "%s" as Khan Academy', (source) => {
    const course = makeCourse(5);
    course.plan.milestones.flatMap((m) => m.steps).slice(0, 5).forEach((step) => {
      step.source = source;
    });
    expect(primaryAction(course, '2026-12-23')).toEqual({
      label: 'Open on Khan Academy',
      href: 'https://www.khanacademy.org/search?page_search_query=topic%201.1',
    });
  });

  it('searches Khan Academy for the topic when there is no next step', () => {
    const course = makeCourse(5, { steps_done: ['m1s1', 'm1s2', 'm1s3'] });
    expect(primaryAction(course, '2026-12-23').href)
      .toBe('https://www.khanacademy.org/search?page_search_query=stoichiometry%20basics');
  });

  it('searches Khan Academy for the topic when the next step cites another source', () => {
    const course = makeCourse(5);
    course.plan.milestones[0].steps[0].source = 'YouTube';
    course.plan.milestones[2].steps[0].source = 'Khan Academy';
    expect(primaryAction(course, '2026-12-23')).toEqual({
      label: 'Open on Khan Academy',
      href: 'https://www.khanacademy.org/search?page_search_query=stoichiometry%20basics',
    });
  });

  it('reviews a complete plan', () => {
    expect(primaryAction(makeRecord({ milestones_done: ALL_DONE }), '2026-12-23'))
      .toEqual({ label: 'Review', href: null });
  });
});

describe('localDate', () => {
  it('uses the local calendar day', () => {
    expect(localDate(new Date(2026, 11, 23, 23, 30))).toBe('2026-12-23');
    expect(localDate(new Date(2027, 0, 5, 0, 5))).toBe('2027-01-05');
  });
});
