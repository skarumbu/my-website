import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import NavBar from './components/nav-bar.tsx';
import { ApiError, createApi } from './learningPlan/api.ts';
import { CreatePlan } from './learningPlan/CreatePlan.tsx';
import { localDate, primaryAction, todaySession } from './learningPlan/derive.ts';
import { PlansHome } from './learningPlan/PlansHome.tsx';
import { PlanView } from './learningPlan/PlanView.tsx';
import type { PatchOp, PlanRecord } from './learningPlan/types.ts';
import './styling/learning-plan.css';

const TOKEN_KEY = 'lp_google_token';
const GIS_SRC = 'https://accounts.google.com/gsi/client';

type Api = ReturnType<typeof createApi>;

// ── JWT payload decode (client-side only, no verification) ────────────────────

function decodeJwtPayload(token: string): Record<string, unknown> {
  try {
    const payload = token.split('.')[1];
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
  } catch {
    return {};
  }
}

function isTokenExpired(token: string): boolean {
  const exp = decodeJwtPayload(token)['exp'] as number | undefined;
  if (!exp) return false;
  return Date.now() / 1000 > exp;
}

function storedToken(): string | null {
  const stored = sessionStorage.getItem(TOKEN_KEY);
  if (stored && !isTokenExpired(stored)) return stored;
  sessionStorage.removeItem(TOKEN_KEY);
  return null;
}

// ── Sign-in ───────────────────────────────────────────────────────────────────

function SignIn({ onToken }: { onToken: (token: string) => void }) {
  const button = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const init = () => {
      const g = (window as any).google;
      if (!g?.accounts) return;
      g.accounts.id.initialize({
        client_id: process.env.REACT_APP_GOOGLE_CLIENT_ID,
        callback: (response: { credential: string }) => onToken(response.credential),
      });
      if (button.current) {
        g.accounts.id.renderButton(button.current, {
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'pill',
          width: 280,
        });
      }
    };

    if ((window as any).google?.accounts) {
      init();
      return;
    }

    let script = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = GIS_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', init);
    return () => script?.removeEventListener('load', init);
  }, [onToken]);

  return (
    <div className="lp-login-view">
      <div className="lp-eyebrow">Learning Plan Builder</div>
      <h1 className="lp-heading">What do you want<br />to understand?</h1>
      <p className="lp-login-sub">Sign in with Google to generate and save personalised study plans.</p>
      <div className="lp-google-signin-wrap">
        <div ref={button} />
      </div>
    </div>
  );
}

// ── Plans ─────────────────────────────────────────────────────────────────────

/** Responses can arrive out of order, so an older copy never replaces a newer one. */
function newer(held: PlanRecord | undefined, incoming: PlanRecord): PlanRecord {
  return held && held.updated_at > incoming.updated_at ? held : incoming;
}

function usePlans() {
  const [plans, setPlans] = useState<PlanRecord[]>([]);
  // A save still in flight when its plan is deleted must not bring the plan back.
  const removed = useRef(new Set<string>());

  const store = useCallback((record: PlanRecord) => {
    if (removed.current.has(record.id)) return;
    setPlans((held) => (held.some((p) => p.id === record.id)
      ? held.map((p) => (p.id === record.id ? newer(p, record) : p))
      : [record, ...held]));
  }, []);

  const replaceAll = useCallback((listed: PlanRecord[]) => {
    setPlans((held) => listed
      .filter((r) => !removed.current.has(r.id))
      .map((r) => newer(held.find((p) => p.id === r.id), r)));
  }, []);

  const remove = useCallback((id: string) => {
    removed.current.add(id);
    setPlans((held) => held.filter((p) => p.id !== id));
  }, []);

  return { plans, store, replaceAll, remove };
}

type Plans = ReturnType<typeof usePlans>;

function errorMessage(e: unknown): string {
  return e instanceof ApiError ? e.message : 'Could not reach the server. Check your connection and try again.';
}

function HomePage({ api, plans, replaceAll, listed, onListed }: {
  api: Api;
  plans: PlanRecord[];
  replaceAll: Plans['replaceAll'];
  listed: boolean;
  onListed: () => void;
}) {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    api.listPlans().then(
      (records) => {
        if (!current) return;
        replaceAll(records);
        onListed();
      },
      (e) => {
        if (current) setError(errorMessage(e));
      },
    );
    return () => { current = false; };
  }, [api, replaceAll, onListed]);

  const openPlan = (id: string) => {
    const record = plans.find((p) => p.id === id);
    // "Start session" lands on today's first unchecked block, if there is one.
    const today = localDate();
    const session = record
      && primaryAction(record, today).label === 'Start session'
      && (todaySession(record, today)?.blocks.length ?? 0) > 0;
    navigate(`/learning-plan/${encodeURIComponent(id)}${session ? '?session=1' : ''}`);
  };

  return (
    <PlansHome
      plans={plans}
      loading={!listed && !error}
      error={error}
      onOpen={openPlan}
      onNew={() => navigate('/learning-plan?new=1')}
    />
  );
}

function PlanPage({ api, id, record, store, remove }: {
  api: Api;
  id: string;
  record: PlanRecord | undefined;
  store: Plans['store'];
  remove: Plans['remove'];
}) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // The page keeps the home list's scroll position, so start at the top. With
  // ?session=1 the session card does its own scrolling.
  const atSession = searchParams.get('session') === '1';
  const scrollToTop = useRef(!atSession);
  useEffect(() => {
    if (scrollToTop.current) window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    api.getPlan(id).then(store, (e) => {
      if (e instanceof ApiError && e.status === 404) remove(id);
      if (mounted.current) setError(errorMessage(e));
    });
  }, [api, id, store, remove]);

  const onPatch = useCallback(async (ops: PatchOp[]) => {
    const saved = await api.patchPlan(id, ops);
    store(saved);
    return saved;
  }, [api, id, store]);

  const back = (options?: { replace: boolean }) => navigate('/learning-plan', options);

  async function onDelete() {
    setError(null);
    try {
      await api.deletePlan(id);
    } catch (e) {
      // Already gone is as good as deleted.
      if (!(e instanceof ApiError && e.status === 404)) {
        if (mounted.current) setError(errorMessage(e));
        return;
      }
    }
    remove(id);
    // Don't pull the reader away if they have already moved on.
    // Replace, so Back doesn't return to the plan that is gone.
    if (mounted.current) back({ replace: true });
  }

  return (
    <div className="lp2-view">
      {!record && (
        <button type="button" className="lp2-back" onClick={() => back()}>
          <span aria-hidden="true">← </span>All plans
        </button>
      )}
      {error && <p className="lp-error" role="alert">{error}</p>}
      {!record && !error && (
        <div className="lp-splash" role="status" aria-label="Loading plan">
          <div className="lp-spinner" />
        </div>
      )}
      {record && (
        <PlanView
          key={record.id}
          record={record}
          onPatch={onPatch}
          onDelete={onDelete}
          onBack={() => back()}
          focusSession={atSession}
        />
      )}
    </div>
  );
}

function SignedIn({ token, onSignOut }: { token: string; onSignOut: (token: string) => void }) {
  const api = useMemo(() => createApi(token, () => onSignOut(token)), [token, onSignOut]);
  const { plans, store, replaceAll, remove } = usePlans();
  const [listed, setListed] = useState(false);
  const onListed = useCallback(() => setListed(true), []);
  const { planId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  if (planId) {
    return (
      <PlanPage
        key={planId}
        api={api}
        id={planId}
        record={plans.find((p) => p.id === planId)}
        store={store}
        remove={remove}
      />
    );
  }

  if (searchParams.get('new') === '1') {
    return (
      <CreatePlan
        api={api}
        onSaved={(record) => {
          store(record);
          navigate(`/learning-plan/${encodeURIComponent(record.id)}`, { replace: true });
        }}
        onCancel={() => navigate('/learning-plan')}
      />
    );
  }

  return <HomePage api={api} plans={plans} replaceAll={replaceAll} listed={listed} onListed={onListed} />;
}

// ── Shell ─────────────────────────────────────────────────────────────────────

function LearningPlan() {
  const [token, setToken] = useState(storedToken);

  const signIn = useCallback((next: string) => {
    sessionStorage.setItem(TOKEN_KEY, next);
    setToken(next);
  }, []);

  // A late 401 for an old token must not end a newer session.
  const signOut = useCallback((rejected: string) => {
    if (sessionStorage.getItem(TOKEN_KEY) !== rejected) return;
    sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
  }, []);

  return (
    <div className="lp-page">
      <NavBar />
      <div className="lp-content">
        {token
          ? <SignedIn key={token} token={token} onSignOut={signOut} />
          : <SignIn onToken={signIn} />}
      </div>
    </div>
  );
}

export default LearningPlan;
