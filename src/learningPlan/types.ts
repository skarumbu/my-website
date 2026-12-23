export type PlanKind = 'practice' | 'course' | 'reading';

export interface Step {
  id: string;
  text: string;
  source: string | null;
  search: string | null;
}

export interface Block {
  id: string;
  title: string;
  minutes: number;
  detail: string;
}

export interface Milestone {
  id: string;
  title: string;
  done_when: string;
  weeks: string;
  steps: Step[];
  routine: { minutes: number; blocks: Block[] };
}

export interface Resource {
  name: string;
  type: string;
  source: string | null;
  search: string | null;
}

export interface PlanContent {
  kind: PlanKind;
  overview: string;
  prerequisites: string[];
  milestones: Milestone[];
  resources: Resource[];
  tips: string[];
}

export interface PlanRecord {
  id: string;
  topic: string;
  duration: string;
  depth: string;
  starting_point: string;
  kind: PlanKind;
  plan: PlanContent;
  steps_done: string[];
  milestones_done: Record<string, string>;
  practice: Record<string, string[]>;
  created_at: string;
  updated_at: string;
}

export type PatchOp =
  | { op: 'step'; id: string; done: boolean }
  | { op: 'block'; date: string; id: string; done: boolean }
  | { op: 'milestone'; id: string; done: boolean; date: string }
  | { op: 'kind'; value: PlanKind };
