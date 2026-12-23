import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import LearningPlan from '../LearningPlan.tsx';
import { ApiError, createApi } from './api.ts';
import type { PlanRecord } from './types.ts';

jest.mock('../components/nav-bar.tsx', () => () => null);
jest.mock('./api.ts', () => ({ ...jest.requireActual('./api.ts'), createApi: jest.fn() }));

const jwt = (exp: number) => `header.${btoa(JSON.stringify({ sub: 'u1', exp }))}.sig`;
const validToken = () => jwt(Math.floor(Date.now() / 1000) + 3600);

function record(id: string, topic: string, over: Partial<PlanRecord> = {}): PlanRecord {
  return {
    id,
    topic,
    duration: '1 month',
    depth: 'beginner',
    starting_point: '',
    kind: 'practice',
    plan: {
      kind: 'practice',
      overview: '',
      prerequisites: [],
      resources: [],
      tips: [],
      milestones: [{
        id: 'm1',
        title: 'First milestone',
        done_when: 'it works',
        weeks: '1',
        steps: [{ id: 's1', text: 'Only step', source: null, search: null }],
        routine: { minutes: 10, blocks: [{ id: 'b1', title: 'Scales', minutes: 10, detail: '' }] },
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

const api = {
  listPlans: jest.fn(),
  getPlan: jest.fn(),
  generatePlan: jest.fn(),
  savePlan: jest.fn(),
  patchPlan: jest.fn(),
  deletePlan: jest.fn(),
};
let unauthorized: () => void;
let signIn: (response: { credential: string }) => void;
const scrollIntoView = jest.fn();
const scrollTo = jest.fn();

beforeEach(() => {
  sessionStorage.clear();
  sessionStorage.setItem('lp_google_token', validToken());
  (createApi as jest.Mock).mockImplementation((_token: string, onUnauthorized: () => void) => {
    unauthorized = onUnauthorized;
    return api;
  });
  api.listPlans.mockResolvedValue([record('p1', 'Piano')]);
  api.getPlan.mockResolvedValue(record('p1', 'Piano'));
  api.deletePlan.mockResolvedValue(undefined);
  Element.prototype.scrollIntoView = scrollIntoView;
  window.scrollTo = scrollTo;
  (window as any).google = {
    accounts: {
      id: {
        initialize: (config: { callback: typeof signIn }) => { signIn = config.callback; },
        renderButton: (el: HTMLElement) => { el.textContent = 'Sign in with Google'; },
      },
    },
  };
});

afterEach(() => {
  delete (window as any).google;
});

function Url() {
  const { pathname, search } = useLocation();
  return <div data-testid="url">{pathname + search}</div>;
}

function BrowserBack() {
  const navigate = useNavigate();
  return <button type="button" onClick={() => navigate(-1)}>browser back</button>;
}

function open(...history: string[]) {
  render(
    <MemoryRouter initialEntries={history}>
      <Routes>
        <Route path="/learning-plan" element={<LearningPlan />} />
        <Route path="/learning-plan/:planId" element={<LearningPlan />} />
      </Routes>
      <Url />
      <BrowserBack />
    </MemoryRouter>,
  );
}

const url = () => screen.getByTestId('url').textContent;

test('/learning-plan lists the plans', async () => {
  open('/learning-plan');
  expect(await screen.findByRole('button', { name: 'Piano' })).toBeInTheDocument();
  expect(api.listPlans).toHaveBeenCalled();
});

test('a failed list shows the error', async () => {
  api.listPlans.mockRejectedValue(new ApiError(500, 'Storage is down'));
  open('/learning-plan');
  expect(await screen.findByRole('alert')).toHaveTextContent('Storage is down');
});

test('/learning-plan/p1 loads that plan and shows its topic', async () => {
  open('/learning-plan/p1');
  expect(await screen.findByRole('heading', { name: 'Piano' })).toBeInTheDocument();
  expect(api.getPlan).toHaveBeenCalledWith('p1');
  expect(scrollIntoView).not.toHaveBeenCalled();
});

test('a plan that does not exist says so and links back', async () => {
  api.getPlan.mockRejectedValue(new ApiError(404, 'Plan not found'));
  open('/learning-plan/nope');
  expect(await screen.findByRole('alert')).toHaveTextContent('Plan not found');
  fireEvent.click(screen.getByRole('button', { name: /All plans/ }));
  expect(await screen.findByRole('button', { name: 'Piano' })).toBeInTheDocument();
});

test("Start session opens the plan at today's session", async () => {
  open('/learning-plan');
  fireEvent.click(await screen.findByRole('button', { name: 'Start session' }));
  expect(await screen.findByRole('checkbox', { name: /Scales/ })).toBeInTheDocument();
  expect(url()).toBe('/learning-plan/p1?session=1');
  expect(scrollIntoView).toHaveBeenCalled();
});

test('a practice plan with no routine opens at the top, not at a session', async () => {
  const bare = record('p1', 'Piano');
  bare.plan.milestones[0].routine = { minutes: 0, blocks: [] };
  api.listPlans.mockResolvedValue([bare]);
  api.getPlan.mockResolvedValue(bare);
  open('/learning-plan');
  fireEvent.click(await screen.findByRole('button', { name: 'Start session' }));
  await screen.findByRole('heading', { name: 'Piano' });
  expect(url()).toBe('/learning-plan/p1');
  expect(scrollTo).toHaveBeenCalledWith(0, 0);
});

test('a saved change shows on the home page even if the list is behind', async () => {
  api.patchPlan.mockResolvedValue(record('p1', 'Piano', { steps_done: ['s1'], updated_at: '2026-12-16T12:00:00' }));
  open('/learning-plan/p1');
  fireEvent.click(await screen.findByRole('checkbox', { name: /Only step/ }));
  await waitFor(() => expect(api.patchPlan).toHaveBeenCalledWith('p1', [{ op: 'step', id: 's1', done: true }]));
  await act(async () => {});
  fireEvent.click(screen.getByRole('button', { name: /All plans/ }));
  expect(await screen.findByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  await act(async () => {});
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
});

test('deleting a plan returns home without it', async () => {
  open('/learning-plan/p1');
  fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
  api.listPlans.mockResolvedValue([]);
  fireEvent.click(screen.getByRole('button', { name: 'Delete plan' }));
  expect(await screen.findByText('No plans yet')).toBeInTheDocument();
  expect(api.deletePlan).toHaveBeenCalledWith('p1');
  expect(url()).toBe('/learning-plan');
});

test('Back after deleting does not return to the deleted plan', async () => {
  open('/elsewhere', '/learning-plan', '/learning-plan/p1');
  fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
  api.listPlans.mockResolvedValue([]);
  fireEvent.click(screen.getByRole('button', { name: 'Delete plan' }));
  await screen.findByText('No plans yet');
  fireEvent.click(screen.getByRole('button', { name: 'browser back' }));
  await act(async () => {});
  expect(url()).toBe('/learning-plan');
});

test('a plan opened without a session scrolls to the top once', async () => {
  open('/learning-plan/p1');
  await screen.findByRole('heading', { name: 'Piano' });
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(scrollTo).toHaveBeenCalledWith(0, 0);
});

test('a plan opened at its session is left to scroll there', async () => {
  open('/learning-plan/p1?session=1');
  await screen.findByRole('heading', { name: 'Piano' });
  expect(scrollTo).not.toHaveBeenCalled();
  expect(scrollIntoView).toHaveBeenCalled();
});

test('a failed delete keeps the plan and shows the error', async () => {
  api.deletePlan.mockRejectedValue(new ApiError(500, 'Delete failed'));
  open('/learning-plan/p1');
  fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
  fireEvent.click(screen.getByRole('button', { name: 'Delete plan' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Delete failed');
  expect(screen.getByRole('heading', { name: 'Piano' })).toBeInTheDocument();
});

test('New plan opens the create form, and saving it opens the new plan', async () => {
  const chem = record('p2', 'Chemistry');
  api.generatePlan.mockResolvedValue(chem.plan);
  api.savePlan.mockResolvedValue(chem);
  api.getPlan.mockResolvedValue(chem);
  open('/learning-plan');
  fireEvent.click(await screen.findByRole('button', { name: '+ New plan' }));
  expect(url()).toBe('/learning-plan?new=1');
  fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'Chemistry' } });
  fireEvent.click(screen.getByRole('button', { name: 'Generate plan' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Save plan' }));
  await waitFor(() => expect(url()).toBe('/learning-plan/p2'));
  expect(await screen.findByRole('heading', { name: 'Chemistry' })).toBeInTheDocument();
});

test("the API's onUnauthorized returns to sign-in, and signing in again reloads", async () => {
  open('/learning-plan');
  await screen.findByRole('button', { name: 'Piano' });
  act(() => unauthorized());
  expect(screen.getByText('Sign in with Google')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Piano' })).not.toBeInTheDocument();
  expect(sessionStorage.getItem('lp_google_token')).toBeNull();

  api.listPlans.mockResolvedValue([record('p2', 'Chemistry')]);
  const next = jwt(Math.floor(Date.now() / 1000) + 7200);
  act(() => signIn({ credential: next }));
  expect(await screen.findByRole('button', { name: 'Chemistry' })).toBeInTheDocument();
  expect(sessionStorage.getItem('lp_google_token')).toBe(next);
});

test('an expired stored token shows sign-in without calling the API', () => {
  sessionStorage.setItem('lp_google_token', jwt(1));
  open('/learning-plan');
  expect(screen.getByText('Sign in with Google')).toBeInTheDocument();
  expect(api.listPlans).not.toHaveBeenCalled();
  expect(sessionStorage.getItem('lp_google_token')).toBeNull();
});
