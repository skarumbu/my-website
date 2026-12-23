import type { Block, Milestone, PlanRecord, Step } from './types.ts';

export type NextStep =
  | { kind: 'step'; step: Step; milestone: Milestone }
  | { kind: 'check'; milestone: Milestone }
  | { kind: 'complete' };

export interface TodaySession {
  milestone: Milestone;
  blocks: (Block & { done: boolean })[];
  doneCount: number;
}

export interface WeekDay {
  date: string;
  label: string;
  state: 'done' | 'today' | 'future' | 'missed';
}

export interface PrimaryAction {
  label: 'Start session' | 'Open on Khan Academy' | 'Continue' | 'Review';
  href: string | null;
}

type Practice = PlanRecord['practice'];

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DURATION_WEEKS: Record<string, number> = { '1 week': 1, '1 month': 4, '3 months': 12 };

export function localDate(d: Date = new Date()): string {
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

function parseDate(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function addDays(date: string, days: number): string {
  const d = parseDate(date);
  d.setDate(d.getDate() + days);
  return localDate(d);
}

const practised = (practice: Practice, date: string) => (practice[date]?.length ?? 0) > 0;

export function currentMilestone(r: PlanRecord): Milestone | null {
  return r.plan.milestones.find((m) => !(m.id in r.milestones_done)) ?? null;
}

export function nextStep(r: PlanRecord): NextStep {
  const milestone = currentMilestone(r);
  if (!milestone) return { kind: 'complete' };
  const step = milestone.steps.find((s) => !r.steps_done.includes(s.id));
  return step ? { kind: 'step', step, milestone } : { kind: 'check', milestone };
}

export function todaySession(r: PlanRecord, today: string): TodaySession | null {
  const milestone = currentMilestone(r);
  if (!milestone) return null;
  const done = r.practice[today] ?? [];
  const blocks = milestone.routine.blocks.map((b) => ({ ...b, done: done.includes(b.id) }));
  return { milestone, blocks, doneCount: blocks.filter((b) => b.done).length };
}

export function streak(practice: Practice, today: string): number {
  let date = practised(practice, today) ? today : addDays(today, -1);
  let count = 0;
  while (practised(practice, date)) {
    count += 1;
    date = addDays(date, -1);
  }
  return count;
}

export function weekDays(practice: Practice, today: string): WeekDay[] {
  // getDay() counts from Sunday; shift so the week starts on Monday.
  const monday = addDays(today, -((parseDate(today).getDay() + 6) % 7));
  return DAY_LABELS.map((label, i) => {
    const date = addDays(monday, i);
    let state: WeekDay['state'] = 'missed';
    if (practised(practice, date)) state = 'done';
    else if (date === today) state = 'today';
    else if (date > today) state = 'future';
    return { date, label, state };
  });
}

export function progressPct(r: PlanRecord): number {
  const { milestones } = r.plan;
  if (milestones.length === 0) return 0;
  const done = milestones.filter((m) => m.id in r.milestones_done).length;
  const current = currentMilestone(r);
  const fraction = current && current.steps.length > 0
    ? current.steps.filter((s) => r.steps_done.includes(s.id)).length / current.steps.length
    : 0;
  return Math.round(((done + fraction) / milestones.length) * 100);
}

export function weekPosition(r: PlanRecord, today: string): { week: number; of: number } {
  const of = DURATION_WEEKS[r.duration] ?? 1;
  const created = parseDate(localDate(new Date(r.created_at)));
  // Rounding absorbs the 23 and 25 hour days at daylight saving changes.
  const days = Math.round((parseDate(today).getTime() - created.getTime()) / 86_400_000);
  if (Number.isNaN(days)) return { week: 1, of };
  return { week: Math.max(1, Math.min(of, Math.floor(days / 7) + 1)), of };
}

// The model often adds a course name to the source, e.g. "Khan Academy High School Chemistry".
function sourceIs(source: string | null, name: string): boolean {
  return source !== null && source.trim().toLowerCase().startsWith(name.toLowerCase());
}

export function searchUrl(source: string | null, search: string | null): string | null {
  if (search === null) return null;
  if (sourceIs(source, 'Khan Academy')) {
    return `https://www.khanacademy.org/search?page_search_query=${encodeURIComponent(search)}`;
  }
  if (sourceIs(source, 'YouTube')) {
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(search)}`;
  }
  const query = source === null ? search : `${source} ${search}`;
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

// No action depends on the date yet; callers pass it like the other selectors.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function primaryAction(r: PlanRecord, today: string): PrimaryAction {
  if (!currentMilestone(r)) return { label: 'Review', href: null };
  if (r.kind === 'practice') return { label: 'Start session', href: null };

  const steps = r.plan.milestones.flatMap((m) => m.steps);
  const khanSteps = steps.filter((s) => sourceIs(s.source, 'Khan Academy')).length;
  if (r.kind === 'course' && khanSteps * 2 > steps.length) {
    const next = nextStep(r);
    // The label names Khan Academy, so another source's step must not supply the link.
    const href = next.kind === 'step' && sourceIs(next.step.source, 'Khan Academy')
      ? searchUrl(next.step.source, next.step.search)
      : null;
    return { label: 'Open on Khan Academy', href: href ?? searchUrl('Khan Academy', r.topic) };
  }
  return { label: 'Continue', href: null };
}
