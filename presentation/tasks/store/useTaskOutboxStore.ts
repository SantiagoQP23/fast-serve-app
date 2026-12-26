import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { AsyncStorageAdapter } from "@/helpers/adapters/async-storage.adapter";
import { TaskStatus, TasksToday } from "@/core/tasks/models/task.model";

/** A tick (or untick) made on the phone that the server hasn't confirmed. */
export interface PendingTick {
  restaurantId: string;
  runId: string;
  itemId: string;
  checked: boolean;
  value: string | null;
  /** When it was ticked on the phone; the server counts it at this time. */
  at: string;
  /** Who ticked it, to show while it waits. */
  by: { id: string; name: string };
}

/** A one-off task marked done (or back to pending) that the server hasn't confirmed. */
export interface PendingTaskToggle {
  restaurantId: string;
  taskId: string;
  status: TaskStatus.DONE | TaskStatus.PENDING;
  at: string;
  by: { id: string; name: string };
}

interface TaskOutboxState {
  /** Last /tasks/today per restaurant, so the lists open without signal. */
  today: Record<string, TasksToday>;
  pending: PendingTick[];
  setToday: (restaurantId: string, today: TasksToday) => void;
  /** Queues a tick, replacing an earlier one of the same step. */
  enqueue: (tick: PendingTick) => void;
  remove: (tick: PendingTick) => void;
  pendingTasks: PendingTaskToggle[];
  /** Queues a task toggle, replacing an earlier one of the same task. */
  enqueueTask: (toggle: PendingTaskToggle) => void;
  removeTask: (toggle: PendingTaskToggle) => void;
  /** Tasks whose last toggle the server turned down (not persisted). */
  rejectedTaskIds: string[];
  rejectTask: (toggle: PendingTaskToggle) => void;
  clear: () => void;
}

const sameStep = (a: PendingTick, b: PendingTick) =>
  a.runId === b.runId && a.itemId === b.itemId;

/**
 * Ticks on checklists and one-off tasks work offline: they wait here
 * (persisted) and are sent in order when the socket is back. Both are plain
 * "set" operations, so a resend after a lost answer changes nothing.
 */
export const useTaskOutboxStore = create<TaskOutboxState>()(
  persist(
    (set) => ({
      today: {},
      pending: [],
      setToday: (restaurantId, today) =>
        set((state) => ({ today: { ...state.today, [restaurantId]: today } })),
      enqueue: (tick) =>
        set((state) => ({
          pending: [...state.pending.filter((p) => !sameStep(p, tick)), tick],
        })),
      remove: (tick) =>
        set((state) => ({
          pending: state.pending.filter(
            (p) => !(sameStep(p, tick) && p.at === tick.at),
          ),
        })),
      pendingTasks: [],
      enqueueTask: (toggle) =>
        set((state) => ({
          rejectedTaskIds: state.rejectedTaskIds.filter(
            (id) => id !== toggle.taskId,
          ),
          pendingTasks: [
            ...state.pendingTasks.filter((p) => p.taskId !== toggle.taskId),
            toggle,
          ],
        })),
      removeTask: (toggle) =>
        set((state) => ({
          pendingTasks: state.pendingTasks.filter(
            (p) => !(p.taskId === toggle.taskId && p.at === toggle.at),
          ),
        })),
      rejectedTaskIds: [],
      rejectTask: (toggle) =>
        set((state) => ({
          pendingTasks: state.pendingTasks.filter(
            (p) => !(p.taskId === toggle.taskId && p.at === toggle.at),
          ),
          rejectedTaskIds: [...state.rejectedTaskIds, toggle.taskId],
        })),
      clear: () =>
        set({ today: {}, pending: [], pendingTasks: [], rejectedTaskIds: [] }),
    }),
    {
      name: "taskOutboxStore",
      storage: createJSONStorage(() => AsyncStorageAdapter),
      partialize: ({ rejectedTaskIds: _rejected, ...state }) => state,
    },
  ),
);
