import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ApiError } from './api.ts';
import { CreatePlan } from './CreatePlan.tsx';
import type { PlanContent, PlanRecord } from './types.ts';

const STARTING = 'What are you following, and where are you? (optional)';
const WAITING = 'Building your plan. This takes about half a minute.';

const plan: PlanContent = {
  kind: 'practice',
  overview: 'Play a little every day',
  prerequisites: [],
  resources: [],
  tips: [],
  milestones: [{
    id: 'm1',
    title: 'Foundations',
    done_when: 'You can play a C major scale',
    weeks: '1-4',
    steps: [{ id: 's1', text: 'Learn the keys', source: 'YouTube', search: 'piano keys' }],
    routine: { minutes: 20, blocks: [{ id: 'b1', title: 'Scales', minutes: 10, detail: 'Hands apart' }] },
  }],
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function setup() {
  const api = {
    generatePlan: jest.fn().mockResolvedValue(plan),
    savePlan: jest.fn().mockResolvedValue({ id: 'p1' } as PlanRecord),
  };
  const onSaved = jest.fn();
  const onCancel = jest.fn();
  render(<CreatePlan api={api} onSaved={onSaved} onCancel={onCancel} />);
  return { api, onSaved, onCancel };
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

async function generate(topic = 'Piano') {
  type('Topic', topic);
  click('Generate plan');
  await screen.findByRole('button', { name: 'Save plan' });
}

test('submitting generates with the default duration and depth', async () => {
  const { api } = setup();
  await generate('  Piano  ');
  expect(api.generatePlan).toHaveBeenCalledWith({
    topic: 'Piano', duration: '1 month', depth: 'beginner', starting_point: '',
  });
});

test('passes the chosen segments and the starting point through', async () => {
  const { api } = setup();
  type(STARTING, 'Khan Academy, finished unit 5');
  fireEvent.click(screen.getByRole('radio', { name: '3 months' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Advanced' }));
  await generate('Chemistry');
  expect(api.generatePlan).toHaveBeenCalledWith({
    topic: 'Chemistry', duration: '3 months', depth: 'advanced',
    starting_point: 'Khan Academy, finished unit 5',
  });
});

test('caps and counts both text fields, and treats a blank starting point as none', async () => {
  const { api } = setup();
  expect(screen.getByRole('button', { name: 'Generate plan' })).toBeDisabled();
  type('Topic', 'a'.repeat(250));
  type(STARTING, 'b'.repeat(400));
  expect(screen.getByLabelText('Topic')).toHaveValue('a'.repeat(200));
  expect(screen.getByLabelText(STARTING)).toHaveValue('b'.repeat(300));
  expect(screen.getByText('200 / 200')).toBeInTheDocument();
  expect(screen.getByText('300 / 300')).toBeInTheDocument();
  type(STARTING, '   ');
  await generate();
  expect(api.generatePlan).toHaveBeenCalledWith(expect.objectContaining({ starting_point: '' }));
});

test('says it is waiting while the plan is being built', async () => {
  const { api } = setup();
  const request = deferred<PlanContent>();
  api.generatePlan.mockReturnValue(request.promise);
  type('Topic', 'Piano');
  click('Generate plan');
  expect(screen.getByRole('status')).toHaveTextContent(WAITING);
  expect(screen.queryByRole('button', { name: 'Generate plan' })).not.toBeInTheDocument();
  await act(async () => request.resolve(plan));
  expect(screen.queryByText(WAITING)).not.toBeInTheDocument();
});

test('previews the kind, overview, milestones, steps and routine', async () => {
  setup();
  await generate();
  expect(screen.getByRole('heading', { name: 'Piano' })).toHaveFocus();
  expect(screen.getByText('Daily practice')).toBeInTheDocument();
  expect(screen.getByText('Play a little every day')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Foundations' })).toBeInTheDocument();
  expect(screen.getByText('Weeks 1-4')).toBeInTheDocument();
  expect(screen.getByText('You can play a C major scale')).toBeInTheDocument();
  expect(screen.getByText('Learn the keys')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Find it: Learn the keys' }))
    .toHaveAttribute('href', 'https://www.youtube.com/results?search_query=piano%20keys');
  expect(screen.getByText('Routine · 20 min')).toBeInTheDocument();
  expect(screen.getByText('Scales · 10 min')).toBeInTheDocument();
  expect(screen.getByText('Hands apart')).toBeInTheDocument();
});

test('saves the generated plan and hands back the record', async () => {
  const { api, onSaved } = setup();
  const request = deferred<PlanRecord>();
  api.savePlan.mockReturnValue(request.promise);
  await generate();
  click('Save plan');
  expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Regenerate' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Discard' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'All plans' })).toBeDisabled();
  expect(api.savePlan).toHaveBeenCalledWith({
    topic: 'Piano', duration: '1 month', depth: 'beginner', starting_point: '', plan,
  });
  const record = { id: 'p1' } as PlanRecord;
  await act(async () => request.resolve(record));
  expect(onSaved).toHaveBeenCalledWith(record);
});

test('a failed generate shows the message and keeps the form values', async () => {
  const { api } = setup();
  api.generatePlan.mockRejectedValue(new ApiError(502, 'The plan came out too large'));
  type('Topic', 'Piano');
  type(STARTING, 'Grade 2');
  fireEvent.click(screen.getByRole('radio', { name: '1 week' }));
  click('Generate plan');
  expect(await screen.findByRole('alert')).toHaveTextContent('The plan came out too large');
  expect(screen.getByLabelText('Topic')).toHaveValue('Piano');
  expect(screen.getByLabelText(STARTING)).toHaveValue('Grade 2');
  expect(screen.getByRole('radio', { name: '1 week' })).toBeChecked();
});

test('a network failure is explained in plain words', async () => {
  const { api } = setup();
  api.generatePlan.mockRejectedValue(new TypeError('Failed to fetch'));
  type('Topic', 'Piano');
  click('Generate plan');
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server');
});

test('a failed save keeps the preview so it can be retried', async () => {
  const { api, onSaved } = setup();
  api.savePlan.mockRejectedValueOnce(new ApiError(400, 'Topic is required'));
  await generate();
  click('Save plan');
  expect(await screen.findByRole('alert')).toHaveTextContent('Topic is required');
  expect(onSaved).not.toHaveBeenCalled();
  await act(async () => click('Save plan'));
  expect(onSaved).toHaveBeenCalledTimes(1);
});

test('regenerate asks again, and keeps the old preview if that fails', async () => {
  const { api } = setup();
  await generate();
  api.generatePlan.mockRejectedValueOnce(new ApiError(502, 'The model failed'));
  click('Regenerate');
  expect(screen.getByRole('status')).toHaveTextContent(WAITING);
  expect(await screen.findByRole('alert')).toHaveTextContent('The model failed');
  expect(screen.getByText('Play a little every day')).toBeInTheDocument();
  expect(api.generatePlan).toHaveBeenCalledTimes(2);
  expect(api.generatePlan.mock.calls[1]).toEqual(api.generatePlan.mock.calls[0]);
});

test('discard and the back button both cancel without saving', async () => {
  const { api, onCancel } = setup();
  click('All plans');
  await generate();
  click('Discard');
  expect(onCancel).toHaveBeenCalledTimes(2);
  expect(api.savePlan).not.toHaveBeenCalled();
});
