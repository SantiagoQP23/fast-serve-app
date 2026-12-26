import { Roles } from "@/core/auth/models/user.model";
import { TaskListInput, TaskValueType } from "@/core/tasks/models/task.model";

export const ROLES = [
  Roles.WAITER,
  Roles.COOK,
  Roles.CASHIER,
  Roles.ADMIN,
  Roles.OWNER,
];

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

export const VALUE_TYPES = [
  TaskValueType.NONE,
  TaskValueType.NUMBER,
  TaskValueType.TEXT,
];

export const VALUE_ICONS = {
  NONE: "check",
  NUMBER: "hash",
  TEXT: "type",
} as const;

/** The list form's steps, in order. */
export type ListFormStep = "what" | "who" | "when" | "review";
export const LIST_FORM_STEPS: ListFormStep[] = [
  "what",
  "who",
  "when",
  "review",
];

export interface ListFormStepProps {
  form: TaskListInput;
  set: (changes: Partial<TaskListInput>) => void;
}

export const toggleIn = <T>(list: T[], value: T) =>
  list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
