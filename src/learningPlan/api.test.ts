import { createApi } from './api.ts';

afterEach(() => jest.useRealTimers());

// A server that never answers, but honours abort the way fetch does.
function hang() {
  global.fetch = jest.fn((_url: unknown, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
  })) as typeof fetch;
}

test('a PATCH that hangs is abandoned after 20 seconds', async () => {
  jest.useFakeTimers();
  hang();
  const failed = jest.fn();
  const job = createApi('t', jest.fn()).patchPlan('p1', []).catch(failed);

  jest.advanceTimersByTime(19_999);
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  expect(failed).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  await job;
  expect(failed).toHaveBeenCalled();
});

test('generating has no client timeout', () => {
  hang();
  createApi('t', jest.fn()).generatePlan({ topic: 'x', duration: '1 week', depth: 'beginner', starting_point: '' });
  expect((global.fetch as jest.Mock).mock.calls[0][1].signal).toBeUndefined();
});
