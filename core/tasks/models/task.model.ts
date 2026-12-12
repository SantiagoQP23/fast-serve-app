import { Roles } from "@/core/auth/models/user.model";

/** Recurring checklists per role and one-off tasks (plans/tareas-por-rol.md). */
export enum TaskFrequency {
  DAILY = "DAILY",
  WEEKLY = "WEEKLY",
  MONTHLY = "MONTHLY",
}

/** What a step asks for besides the tick. */
export enum TaskValueType {
  NONE = "NONE",
  NUMBER = "NUMBER",
  TEXT = "TEXT",
}

export enum TaskStatus {
  PENDING = "PENDING",
  DONE = "DONE",
  CANCELLED = "CANCELLED",
}

export type TaskRunStatus =
  | "PENDING"
  | "IN_PROGRESS"
  | "LATE"
  | "COMPLETE"
  | "INCOMPLETE"
  | "MISSED";

export interface PersonRef {
  id: string;
  name: string;
}

export interface TaskListStep {
  id?: string;
  text: string;
  hint?: string | null;
  valueType: TaskValueType;
  order?: number;
}

export interface TaskListSchedule {
  frequency: TaskFrequency;
  /** DAILY: ISO weekdays (1 = Monday … 7 = Sunday). */
  weekdays?: number[] | null;
  /** WEEKLY: due weekday. */
  weekday?: number | null;
  /** MONTHLY: day of the month, -1 = last day. */
  monthDay?: number | null;
  /** Local "HH:mm". */
  dueTime?: string | null;
}

export interface TaskList extends TaskListSchedule {
  id: string;
  name: string;
  remind: boolean;
  isActive: boolean;
  order: number;
  roles: Roles[];
  users: PersonRef[];
  items: TaskListStep[];
}

export interface TaskListInput extends TaskListSchedule {
  name: string;
  remind?: boolean;
  isActive?: boolean;
  roles: Roles[];
  userIds: string[];
  items: TaskListStep[];
}

export interface TaskTemplate extends TaskListSchedule {
  key: string;
  name: string;
  roles: Roles[];
  items: TaskListStep[];
}

export interface TaskRunItem {
  id: string;
  text: string;
  hint: string | null;
  valueType: TaskValueType;
  order: number;
  checkedAt: string | null;
  checkedBy: PersonRef | null;
  value: string | null;
}

/** A list's copy for one period, shared by everyone assigned. */
export interface TaskRun {
  id: string;
  listId: string;
  name: string;
  frequency: TaskFrequency;
  dueTime: string | null;
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  dueAt: string | null;
  completedAt: string | null;
  status: TaskRunStatus;
  total: number;
  done: number;
  roles: Roles[];
  users: PersonRef[];
  canCheck: boolean;
  items: TaskRunItem[];
}

export interface Task {
  id: string;
  title: string;
  note: string | null;
  /** Business date, "YYYY-MM-DD". */
  dueDate: string;
  dueTime: string | null;
  dueAt: string;
  status: TaskStatus;
  isLate: boolean;
  assignee: PersonRef | null;
  createdBy: PersonRef | null;
  completedAt: string | null;
  completedBy: PersonRef | null;
  createdAt: string;
}

export interface TasksToday {
  businessDate: string;
  timeZone: string;
  dayStartHour: number;
  isAdmin: boolean;
  runs: TaskRun[];
  tasks: Task[];
}

export interface TasksHistory {
  date: string;
  runs: TaskRun[];
  tasks: Task[];
}

export interface CreateTaskInput {
  title: string;
  note?: string | null;
  assigneeIds: string[];
  dueDate: string;
  dueTime?: string | null;
}

export interface UpdateTaskInput {
  title?: string;
  note?: string | null;
  assigneeId?: string;
  dueDate?: string;
  dueTime?: string | null;
  status?: TaskStatus;
}

export interface CheckTaskItemInput {
  checked: boolean;
  value?: string | null;
  /** When it was ticked on the phone (offline ticks). */
  at?: string;
}

/** Recomputes a run's counts and status after local (offline) changes. */
export const refreshRun = (run: TaskRun, now = new Date()): TaskRun => {
  const done = run.items.filter((item) => item.checkedAt).length;
  const total = run.items.length;
  const completedAt =
    total > 0 && done === total
      ? (run.completedAt ??
        run.items.reduce<string | null>(
          (max, item) =>
            !max || (item.checkedAt && item.checkedAt > max)
              ? item.checkedAt
              : max,
          null,
        ))
      : null;
  const ended = now >= new Date(run.periodEnd);
  const status: TaskRunStatus = completedAt
    ? "COMPLETE"
    : ended
      ? done
        ? "INCOMPLETE"
        : "MISSED"
      : run.dueAt && now > new Date(run.dueAt)
        ? "LATE"
        : done
          ? "IN_PROGRESS"
          : "PENDING";
  return { ...run, done, total, completedAt, status };
};
