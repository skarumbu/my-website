import { useEffect, useRef, useState } from 'react';
import type { PatchOp, PlanRecord } from './types.ts';

const SAVE_ERROR = "Couldn't save. Check your connection and try again.";
const ERROR_MS = 5000;

const toggle = (ids: string[], id: string, on: boolean) => {
  const rest = ids.filter((x) => x !== id);
  return on ? [...rest, id] : rest;
};

function applyOp(r: PlanRecord, op: PatchOp): PlanRecord {
  switch (op.op) {
    case 'step':
      return { ...r, steps_done: toggle(r.steps_done, op.id, op.done) };
    case 'block':
      return { ...r, practice: { ...r.practice, [op.date]: toggle(r.practice[op.date] ?? [], op.id, op.done) } };
    case 'milestone': {
      const milestones_done = { ...r.milestones_done };
      if (op.done) milestones_done[op.id] = op.date;
      else delete milestones_done[op.id];
      return { ...r, milestones_done };
    }
    case 'kind':
      return { ...r, kind: op.value };
  }
}

/**
 * Shows the last saved record with the unsaved changes applied on top, so a
 * failed save undoes only its own change and leaves the others in place.
 */
export function useOptimisticPlan(record: PlanRecord, onPatch: (ops: PatchOp[]) => Promise<PlanRecord>) {
  const [saved, setSaved] = useState(record);
  const [prop, setProp] = useState(record);
  const [pending, setPending] = useState<PatchOp[]>([]);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number>();

  if (record !== prop) {
    setProp(record);
    setSaved(record);
    if (record.id !== prop.id) setPending([]);
  }

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const patch = (op: PatchOp) => {
    setPending((ops) => [...ops, op]);
    const settle = () => setPending((ops) => ops.filter((o) => o !== op));
    onPatch([op]).then(
      (next) => {
        // Responses can arrive out of order; never step back to an older record.
        setSaved((prev) => (next.id === prev.id && next.updated_at >= prev.updated_at ? next : prev));
        settle();
      },
      () => {
        settle();
        setError(SAVE_ERROR);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setError(null), ERROR_MS);
      },
    );
  };

  return { plan: pending.reduce(applyOp, saved), pending, error, patch };
}
