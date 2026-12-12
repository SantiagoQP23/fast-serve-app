import { useCallback, useContext, useEffect, useMemo, useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner-native";
import { queryClient } from "@/app/_layout";
import { getApiError } from "@/core/api/api-response";
import { getErrorMessage } from "@/core/api/get-error-message";
import { isAdminLevelRole } from "@/core/auth/models/user.model";
import { OrderSocketEvent } from "@/core/orders/enums/socket-events.enum";
import {
  CreateTaskInput,
  TaskListInput,
  TaskRun,
  TaskStatus,
  TasksToday,
  UpdateTaskInput,
  refreshRun,
} from "@/core/tasks/models/task.model";
import { TasksService } from "@/core/tasks/services/tasks.service";
import { useAuthStore } from "@/presentation/auth/store/useAuthStore";
import { SocketContext } from "@/presentation/shared/context/SocketContext";
import { useAppForeground } from "@/presentation/shared/hooks/useAppForeground";
import { PendingTick, useTaskOutboxStore } from "../store/useTaskOutboxStore";

export const TASKS_QUERY_KEY = "tasks";

export const todayKey = (restaurantId?: string) => [
  TASKS_QUERY_KEY,
  "today",
  restaurantId,
];

export const invalidateTasks = () =>
  queryClient.invalidateQueries({ queryKey: [TASKS_QUERY_KEY] });

/** Applies the ticks still waiting to be sent on top of a run. */
const applyPending = (run: TaskRun, pending: PendingTick[]): TaskRun => {
  const mine = pending.filter((tick) => tick.runId === run.id);
  if (!mine.length) return run;
  return refreshRun({
    ...run,
    items: run.items.map((item) => {
      const tick = mine.find((p) => p.itemId === item.id);
      if (!tick) return item;
      return tick.checked
        ? {
            ...item,
            checkedAt: item.checkedAt ?? tick.at,
            checkedBy: item.checkedAt ? item.checkedBy : tick.by,
            value: tick.value,
          }
        : { ...item, checkedAt: null, checkedBy: null, value: null };
    }),
  });
};

export const useTaskRoles = () => {
  const { user } = useAuthStore();
  return { userId: user?.id, isAdmin: isAdminLevelRole(user?.role?.name) };
};

/**
 * Lists of the current period that are mine and my open tasks. Falls back to
 * the last copy saved on the phone while offline, with pending ticks on top.
 */
export const useTasksToday = () => {
  const { currentRestaurant } = useAuthStore();
  const restaurantId = currentRestaurant?.id;
  const cached = useTaskOutboxStore((s) =>
    restaurantId ? s.today[restaurantId] : undefined,
  );
  const pending = useTaskOutboxStore((s) => s.pending);
  const setToday = useTaskOutboxStore((s) => s.setToday);

  const query = useQuery({
    queryKey: todayKey(restaurantId),
    queryFn: async () => {
      const today = await TasksService.getToday();
      if (restaurantId) setToday(restaurantId, today);
      return today;
    },
    enabled: !!restaurantId,
    staleTime: 30_000,
  });

  const data: TasksToday | undefined = useMemo(() => {
    const base = query.data ?? cached;
    if (!base) return undefined;
    return {
      ...base,
      runs: base.runs.map((run) => applyPending(run, pending)),
    };
  }, [query.data, cached, pending]);

  return {
    data,
    isLoading: query.isLoading && !cached,
    isError: query.isError && !cached,
    isRefetching: query.isRefetching,
    refetch: query.refetch,
  };
};

/** One run: from today's data when it's there, else from the server (history). */
export const useTaskRun = (runId?: string) => {
  const today = useTasksToday();
  const pending = useTaskOutboxStore((s) => s.pending);
  const fromToday = today.data?.runs.find((run) => run.id === runId);
  const query = useQuery({
    queryKey: [TASKS_QUERY_KEY, "run", runId],
    queryFn: () => TasksService.getRun(runId!),
    enabled: !!runId && !fromToday && !today.isLoading,
    retry: 1,
  });
  const run = fromToday ?? (query.data && applyPending(query.data, pending));
  return {
    run,
    isLoading: !run && (today.isLoading || query.isLoading),
    isError: !run && query.isError,
    refetch: fromToday ? today.refetch : query.refetch,
  };
};

/** Ticks or unticks a step right away on screen; sending happens in the runner. */
export const useCheckTaskItem = () => {
  const { user, currentRestaurant } = useAuthStore();
  const enqueue = useTaskOutboxStore((s) => s.enqueue);
  return useCallback(
    (
      runId: string,
      itemId: string,
      checked: boolean,
      value?: string | null,
    ) => {
      if (!currentRestaurant?.id || !user) return;
      enqueue({
        restaurantId: currentRestaurant.id,
        runId,
        itemId,
        checked,
        value: checked ? (value?.trim() ?? null) : null,
        at: new Date().toISOString(),
        by: {
          id: user.id,
          name: [user.person?.firstName, user.person?.lastName]
            .filter(Boolean)
            .join(" "),
        },
      });
    },
    [currentRestaurant?.id, user, enqueue],
  );
};

/**
 * Mounted once (tabs layout): sends pending ticks whenever the socket is
 * connected, and refetches tasks when someone else changes them.
 */
export const useTasksRunner = () => {
  const { socket, online } = useContext(SocketContext);
  const { currentRestaurant } = useAuthStore();
  const restaurantId = currentRestaurant?.id;
  const pending = useTaskOutboxStore((s) => s.pending);
  const sending = useRef(false);

  const flush = useCallback(async () => {
    if (sending.current || !socket?.connected) return;
    sending.current = true;
    try {
      let sentAny = false;
      while (true) {
        const next = useTaskOutboxStore
          .getState()
          .pending.find((tick) => tick.restaurantId === restaurantId);
        if (!next) break;
        try {
          const run = await TasksService.checkItem(next.runId, next.itemId, {
            checked: next.checked,
            value: next.value,
            at: next.at,
          });
          useTaskOutboxStore.getState().remove(next);
          queryClient.setQueryData([TASKS_QUERY_KEY, "run", run.id], run);
          sentAny = true;
        } catch (error) {
          const apiError = getApiError(error);
          if (!apiError.fromServer && !apiError.status) break; // offline: retry later
          // The server said no (period over, not yours, value missing):
          // drop it and show why; the screen goes back to the server's state.
          useTaskOutboxStore.getState().remove(next);
          toast.error(getErrorMessage(error));
          sentAny = true;
        }
      }
      if (sentAny) invalidateTasks();
    } finally {
      sending.current = false;
    }
  }, [socket, restaurantId]);

  useEffect(() => {
    if (online && pending.length) flush();
  }, [online, pending.length, flush]);

  useAppForeground(() => {
    flush();
    invalidateTasks();
  });

  useEffect(() => {
    if (!socket) return;
    const handler = () => invalidateTasks();
    socket.on(OrderSocketEvent.tasksChanged, handler);
    return () => {
      socket.off(OrderSocketEvent.tasksChanged, handler);
    };
  }, [socket]);
};

// ---------------------------------------------------------------------------
// One-off tasks
// ---------------------------------------------------------------------------

export const useTasksList = (
  scope: "mine" | "all",
  status: TaskStatus,
  enabled = true,
) => {
  const { currentRestaurant } = useAuthStore();
  return useQuery({
    queryKey: [TASKS_QUERY_KEY, "list", currentRestaurant?.id, scope, status],
    queryFn: () => TasksService.getTasks({ scope, status }),
    enabled: enabled && !!currentRestaurant?.id,
  });
};

export const useTaskMutations = () => {
  const onError = (error: unknown) => toast.error(getErrorMessage(error));
  const create = useMutation({
    mutationFn: (input: CreateTaskInput) => TasksService.createTasks(input),
    onSuccess: () => invalidateTasks(),
    onError,
  });
  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateTaskInput }) =>
      TasksService.updateTask(id, input),
    onSuccess: () => invalidateTasks(),
    onError,
  });
  return { create, update };
};

// ---------------------------------------------------------------------------
// Lists (owner/admin)
// ---------------------------------------------------------------------------

export const useTaskLists = (enabled = true) => {
  const { currentRestaurant } = useAuthStore();
  return useQuery({
    queryKey: [TASKS_QUERY_KEY, "lists", currentRestaurant?.id],
    queryFn: () => TasksService.getLists(),
    enabled: enabled && !!currentRestaurant?.id,
  });
};

export const useTaskListMutations = () => {
  const onError = (error: unknown) => toast.error(getErrorMessage(error));
  const save = useMutation({
    mutationFn: ({ id, input }: { id?: string; input: TaskListInput }) =>
      id ? TasksService.updateList(id, input) : TasksService.createList(input),
    onSuccess: () => invalidateTasks(),
    onError,
  });
  const remove = useMutation({
    mutationFn: (id: string) => TasksService.deleteList(id),
    onSuccess: () => invalidateTasks(),
    onError,
  });
  const reorder = useMutation({
    mutationFn: (ids: string[]) => TasksService.reorderLists(ids),
    onSuccess: () => invalidateTasks(),
    onError,
  });
  const fromTemplates = useMutation({
    mutationFn: (keys: string[]) => TasksService.createFromTemplates(keys),
    onSuccess: () => invalidateTasks(),
    onError,
  });
  return { save, remove, reorder, fromTemplates };
};

export const useTaskTemplates = (enabled: boolean) =>
  useQuery({
    queryKey: [TASKS_QUERY_KEY, "templates"],
    queryFn: () => TasksService.getTemplates(),
    enabled,
    staleTime: Infinity,
  });

export const useTasksHistory = (date: string) => {
  const { currentRestaurant } = useAuthStore();
  return useQuery({
    queryKey: [TASKS_QUERY_KEY, "history", currentRestaurant?.id, date],
    queryFn: () => TasksService.getHistory(date),
    enabled: !!currentRestaurant?.id,
  });
};
