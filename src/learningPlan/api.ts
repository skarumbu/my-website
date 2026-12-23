import type { PatchOp, PlanContent, PlanRecord } from './types.ts';

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// Saves queue behind each other, so a hung one must give up.
const PATCH_TIMEOUT_MS = 20_000;

export interface PlanInput {
  topic: string;
  duration: string;
  depth: string;
  starting_point: string;
}

async function errorText(res: Response): Promise<string> {
  const fallback = `Request failed (${res.status})`;
  try {
    const body = await res.json();
    return typeof body?.error === 'string' ? body.error : fallback;
  } catch {
    return fallback;
  }
}

export function createApi(token: string, onUnauthorized: () => void) {
  async function send(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<Response> {
    const res = await fetch(`${process.env.REACT_APP_LEARNING_PLAN_API_BASE_URL}/api/v2${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
    if (res.status === 401) onUnauthorized();
    if (!res.ok) throw new ApiError(res.status, await errorText(res));
    return res;
  }

  async function json<T>(path: string, method?: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    return (await send(path, method, body, signal)).json();
  }

  const planPath = (id: string) => `/plans/${encodeURIComponent(id)}`;

  return {
    async listPlans(): Promise<PlanRecord[]> {
      return (await json<{ plans: PlanRecord[] }>('/plans')).plans;
    },
    getPlan(id: string): Promise<PlanRecord> {
      return json(planPath(id));
    },
    async generatePlan(input: PlanInput): Promise<PlanContent> {
      return (await json<{ plan: PlanContent }>('/plans/generate', 'POST', input)).plan;
    },
    savePlan(input: PlanInput & { plan: PlanContent }): Promise<PlanRecord> {
      return json('/plans', 'POST', input);
    },
    async patchPlan(id: string, ops: PatchOp[]): Promise<PlanRecord> {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), PATCH_TIMEOUT_MS);
      try {
        return await json<PlanRecord>(planPath(id), 'PATCH', { ops }, abort.signal);
      } finally {
        clearTimeout(timer);
      }
    },
    async deletePlan(id: string): Promise<void> {
      await send(planPath(id), 'DELETE');
    },
  };
}
