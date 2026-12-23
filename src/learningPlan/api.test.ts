import { ApiError, createApi } from './api.ts';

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
  const ops = [{ op: 'step' as const, id: 's1', done: true }];
  const job = createApi('t', jest.fn()).patchPlan('p1', ops).catch(failed);
  const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
  expect(url).toMatch(/\/api\/v2\/plans\/p1$/);
  expect(init.method).toBe('PATCH');
  expect(init.body).toBe('{"ops":[{"op":"step","id":"s1","done":true}]}');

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

function answer(status: number, json: () => Promise<unknown>) {
  const body = jest.fn(json);
  global.fetch = jest.fn(async () => ({ status, ok: status < 300, json: body }) as unknown as Response);
  return body;
}

test('a 401 calls onUnauthorized and rejects', async () => {
  answer(401, async () => ({ error: 'Token expired' }));
  const onUnauthorized = jest.fn();
  await expect(createApi('t', onUnauthorized).listPlans()).rejects.toMatchObject({ status: 401 });
  expect(onUnauthorized).toHaveBeenCalledTimes(1);
});

test.each([400, 500])("a %i rejects with the server's message and status", async (status) => {
  answer(status, async () => ({ error: 'x' }));
  const onUnauthorized = jest.fn();
  const error = await createApi('t', onUnauthorized).getPlan('p1').catch((e) => e);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ message: 'x', status });
  expect(onUnauthorized).not.toHaveBeenCalled();
});

test('an error body that is not JSON falls back to the status', async () => {
  answer(502, async () => { throw new SyntaxError('Unexpected token <'); });
  await expect(createApi('t', jest.fn()).listPlans()).rejects.toMatchObject({
    message: 'Request failed (502)',
    status: 502,
  });
});

test('a 204 from DELETE resolves without reading a body', async () => {
  const body = answer(204, async () => { throw new SyntaxError('Unexpected end of JSON input'); });
  await expect(createApi('t', jest.fn()).deletePlan('p1')).resolves.toBeUndefined();
  expect(body).not.toHaveBeenCalled();
});
