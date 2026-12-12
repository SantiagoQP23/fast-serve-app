import dayjs from "dayjs";
import type { TFunction } from "i18next";
import {
  Task,
  TaskFrequency,
  TaskListSchedule,
  TaskRun,
  TaskRunStatus,
} from "@/core/tasks/models/task.model";

export type StatusColor = "success" | "warning" | "error" | "info" | "default";

export const RUN_STATUS_COLOR: Record<TaskRunStatus, StatusColor> = {
  PENDING: "default",
  IN_PROGRESS: "info",
  LATE: "error",
  COMPLETE: "success",
  INCOMPLETE: "warning",
  MISSED: "error",
};

/** ISO weekday (1 = Monday) of a "YYYY-MM-DD" date. */
export const isoWeekday = (date: string) => {
  const day = dayjs(date).day();
  return day === 0 ? 7 : day;
};

export const weekdayName = (t: TFunction, weekday: number, form = "long") =>
  t(`tasks:weekdays.${form}.${weekday - 1}`);

export const timeOf = (iso: string | null | undefined) =>
  iso ? dayjs(iso).format("HH:mm") : "";

/** "Antes de las 10:00" / "Vence el domingo" / "Vence el 31/12". */
export const runDueLabel = (t: TFunction, run: TaskRun): string => {
  if (run.frequency === TaskFrequency.DAILY)
    return run.dueTime ? t("tasks:due.before", { time: run.dueTime }) : "";
  if (!run.dueAt) return "";
  // dueAt with no time is the start of the next business day: show the day before.
  const due = run.dueTime
    ? dayjs(run.dueAt)
    : dayjs(run.dueAt).subtract(1, "minute");
  const time = run.dueTime ? ` ${run.dueTime}` : "";
  if (run.frequency === TaskFrequency.WEEKLY)
    return t("tasks:due.thisWeek", {
      day: weekdayName(t, isoWeekday(due.format("YYYY-MM-DD"))) + time,
    });
  return t("tasks:due.thisMonth", { date: due.format("DD/MM") + time });
};

/** "Lun a sáb · antes de las 10:00", "Cada semana · vence el domingo". */
export const scheduleLabel = (t: TFunction, schedule: TaskListSchedule) => {
  let base = "";
  if (schedule.frequency === TaskFrequency.DAILY) {
    const days = schedule.weekdays?.length
      ? schedule.weekdays
      : [1, 2, 3, 4, 5, 6, 7];
    base =
      days.length === 7
        ? t("tasks:schedule.everyDay")
        : days.map((d) => weekdayName(t, d, "abbr")).join(", ");
  } else if (schedule.frequency === TaskFrequency.WEEKLY) {
    base = t("tasks:schedule.weekly", {
      day: weekdayName(t, schedule.weekday ?? 7),
    });
  } else {
    base =
      (schedule.monthDay ?? -1) === -1
        ? t("tasks:schedule.monthlyLast")
        : t("tasks:schedule.monthly", { day: schedule.monthDay });
  }
  return schedule.dueTime
    ? `${base} · ${t("tasks:schedule.before", { time: schedule.dueTime })}`
    : base;
};

export const whoLabel = (
  t: TFunction,
  roles: string[],
  users: { name: string }[],
) =>
  [
    ...roles.map((role) => t(`tasks:roles.${role}`)),
    ...users.map((u) => u.name),
  ]
    .filter(Boolean)
    .join(", ");

/** "Hoy 12:00", "Mañana", "28/12 09:00", relative to the business date. */
export const taskDueLabel = (
  t: TFunction,
  task: Task,
  businessDate?: string,
) => {
  const today = businessDate ?? dayjs().format("YYYY-MM-DD");
  const diff = dayjs(task.dueDate).diff(dayjs(today), "day");
  const date =
    diff === 0
      ? t("tasks:due.today")
      : diff === 1
        ? t("tasks:due.tomorrow")
        : diff === -1
          ? t("tasks:due.yesterday")
          : dayjs(task.dueDate).format("DD/MM");
  return task.dueTime ? `${date} ${task.dueTime}` : date;
};
