import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { RefreshControl, ScrollView } from "react-native";
import { router, useNavigation } from "expo-router";
import dayjs from "dayjs";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { Task, TaskStatus } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import Button from "@/presentation/theme/components/button";
import Chip from "@/presentation/theme/components/chip";
import IconButton from "@/presentation/theme/components/icon-button";
import Skeleton from "@/presentation/theme/components/skeleton";
import DatePicker from "@/presentation/theme/components/date-picker";
import { DetailSectionTitle } from "@/presentation/theme/components/detail-card";
import {
  useTaskLists,
  useTaskRoles,
  useTaskToggle,
  useTasksHistory,
  useTasksList,
  useTasksToday,
} from "@/presentation/tasks/hooks/useTasks";
import TaskRow from "@/presentation/tasks/components/task-row";
import TaskFormSheet, {
  TaskFormSheetRef,
} from "@/presentation/tasks/components/task-form-sheet";
import {
  DayTabs,
  EmptyState,
  FAB_CLEARANCE,
  FloatingAction,
  LoadError,
} from "@/presentation/tasks/components/tasks-screen-parts";

type Scope = "all" | "mine";

/** How far back the date picker goes. */
const HISTORY_DAYS = 90;

/** Late first, then by day and time (no time goes last in its day). */
const byUrgency = (a: Task, b: Task) =>
  Number(b.isLate) - Number(a.isLate) ||
  a.dueDate.localeCompare(b.dueDate) ||
  (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99") ||
  a.createdAt.localeCompare(b.createdAt);

/**
 * Tareas: a day's lists and tasks. Owners and admins pick the day at the top
 * (past days are read-only) and open Listas from the header.
 */
export default function TasksScreen() {
  const { t } = useTranslation("tasks");
  const navigation = useNavigation();
  const { isAdmin } = useTaskRoles();
  const sheetRef = useRef<TaskFormSheetRef>(null);
  const today = useTasksToday();
  const { toggle, present } = useTaskToggle();

  const businessDate = today.data?.businessDate ?? dayjs().format("YYYY-MM-DD");
  /** The day picked at the top; unset means today. */
  const [pickedDate, setPickedDate] = useState<string>();
  const date = pickedDate ?? businessDate;
  const isToday = date >= businessDate;

  useLayoutEffect(() => {
    navigation.setOptions({
      title: isAdmin ? t("manageTitle") : t("title"),
      headerRight: isAdmin
        ? () => (
            <IconButton
              icon="clipboard-list"
              size={22}
              accessibilityLabel={t("tabs.lists")}
              onPress={() => router.push("/tasks/lists")}
            />
          )
        : undefined,
    });
  }, [navigation, isAdmin, t]);

  const openTask = (task?: Task) => sheetRef.current?.present(task);

  return (
    <ScreenLayout style={tw`flex-1`}>
      {isAdmin && (
        <ThemedView style={tw`px-4 pb-2`}>
          <DatePicker
            variant="outlined"
            value={dayjs(date).toDate()}
            maxDate={dayjs(businessDate).toDate()}
            minDate={dayjs(businessDate)
              .subtract(HISTORY_DAYS, "day")
              .toDate()}
            onChange={(next) => {
              const value = dayjs(next).format("YYYY-MM-DD");
              setPickedDate(value === businessDate ? undefined : value);
            }}
          />
        </ThemedView>
      )}

      {isToday ? (
        <TodayView
          onOpenTask={openTask}
          onToggle={toggle}
          present={present}
          onSetUpLists={() => router.push("/tasks/lists")}
        />
      ) : (
        <PastDayView key={date} date={date} businessDate={businessDate} />
      )}

      <TaskFormSheet
        ref={sheetRef}
        businessDate={today.data?.businessDate}
        onToggle={toggle}
      />
    </ScreenLayout>
  );
}

// ---------------------------------------------------------------------------
// Today: a tab per list of the period, then the tasks due now (late first)
// and what's coming.
// ---------------------------------------------------------------------------

function TodayView({
  onOpenTask,
  onToggle,
  present,
  onSetUpLists,
}: {
  onOpenTask: (task?: Task) => void;
  onToggle: (task: Task) => void;
  present: (tasks: Task[]) => Task[];
  onSetUpLists: () => void;
}) {
  const { t } = useTranslation("tasks");
  const { userId, isAdmin } = useTaskRoles();
  const [scope, setScope] = useState<Scope>("all");
  const today = useTasksToday();
  const team = useTasksList("all", TaskStatus.PENDING, isAdmin);
  const lists = useTaskLists(isAdmin);

  const businessDate = today.data?.businessDate;
  const showTeam = isAdmin && scope === "all";
  const source = showTeam ? team.data : today.data?.tasks;

  const { dueNow, upcoming } = useMemo(() => {
    const tasks = present(source ?? [])
      .filter((task) => showTeam || task.assignee?.id === userId)
      .sort(byUrgency);
    const isUpcoming = (task: Task) =>
      !!businessDate && task.dueDate > businessDate;
    return {
      dueNow: tasks.filter((task) => !isUpcoming(task)),
      upcoming: tasks.filter(isUpcoming),
    };
  }, [present, source, showTeam, userId, businessDate]);

  const runs = today.data?.runs ?? [];
  const tasksLoading = showTeam && team.isLoading;
  const tasksFailed = showTeam && team.isError && !team.data;
  const nothingAtAll =
    !!today.data &&
    !runs.length &&
    !today.data.tasks.length &&
    (!isAdmin || (!!team.data && !team.data.length));
  const noListsYet = isAdmin && lists.data?.length === 0;

  const refresh = () => {
    today.refetch();
    if (isAdmin) {
      team.refetch();
      lists.refetch();
    }
  };

  const refreshControl = (
    <RefreshControl refreshing={today.isRefetching} onRefresh={refresh} />
  );

  const row = (task: Task) => (
    <TaskRow
      key={task.id}
      task={task}
      businessDate={businessDate}
      showAssignee={showTeam}
      userId={userId}
      onToggle={onToggle}
      onPress={onOpenTask}
    />
  );

  const tasksScene = (
    <ScrollView
      contentContainerStyle={[tw`px-4 gap-6 pt-2`, FAB_CLEARANCE]}
      refreshControl={refreshControl}
    >
      <ThemedView>
        {isAdmin && (
          <ThemedView style={tw`flex-row gap-2 pb-2`}>
            <Chip
              label={t("today.scopeAll")}
              selected={scope === "all"}
              onPress={() => setScope("all")}
            />
            <Chip
              label={t("today.scopeMine")}
              selected={scope === "mine"}
              onPress={() => setScope("mine")}
            />
          </ThemedView>
        )}
        {tasksLoading && <Skeleton style={tw`h-14 rounded-md mt-2`} />}
        {tasksFailed && (
          <LoadError
            message={t("errors.tasks")}
            onRetry={() => team.refetch()}
          />
        )}
        {!tasksLoading && !tasksFailed && !dueNow.length && (
          <ThemedText type="body2" style={tw`text-gray-500 py-3`}>
            {scope === "mine" || !isAdmin
              ? t("today.noneMine")
              : t("today.noneTeam")}
          </ThemedText>
        )}
        {dueNow.map(row)}
      </ThemedView>

      {upcoming.length > 0 && (
        <ThemedView>
          <DetailSectionTitle
            title={t("today.upcoming", { count: upcoming.length })}
          />
          {upcoming.map(row)}
        </ThemedView>
      )}
    </ScrollView>
  );

  let content: React.ReactNode = null;
  if (today.isLoading) {
    content = <DaySkeleton />;
  } else if (today.isError) {
    content = (
      <ScrollView
        contentContainerStyle={tw`px-4`}
        refreshControl={refreshControl}
      >
        <LoadError message={t("today.loadError")} onRetry={refresh} />
      </ScrollView>
    );
  } else if (nothingAtAll) {
    content = (
      <ScrollView
        contentContainerStyle={tw`px-4`}
        refreshControl={refreshControl}
      >
        {noListsYet ? (
          <EmptyState
            title={t("today.noListsTitle")}
            description={t("today.noListsDescription")}
            action={
              <Button
                style={tw`mt-2`}
                variant="outline"
                rightIcon="arrow-right"
                label={t("today.setUpLists")}
                onPress={onSetUpLists}
              />
            }
          />
        ) : (
          <EmptyState
            title={isAdmin ? t("today.emptyAdmin") : t("today.empty")}
            description={
              isAdmin
                ? t("today.emptyAdminDescription")
                : t("today.emptyDescription")
            }
          />
        )}
      </ScrollView>
    );
  } else if (today.data) {
    content = (
      <DayTabs
        runs={runs}
        tasks={{
          label: isAdmin ? t("today.tasks") : t("today.myTasks"),
          count: dueNow.length,
          scene: tasksScene,
        }}
        refreshControl={refreshControl}
      />
    );
  }

  return (
    <>
      {content}

      {!today.isLoading && (
        <FloatingAction
          label={t("today.newTask")}
          onPress={() => onOpenTask()}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// A past day (owner/admin): the same tabs, read-only.
// ---------------------------------------------------------------------------

function PastDayView({
  date,
  businessDate,
}: {
  date: string;
  businessDate: string;
}) {
  const { t } = useTranslation("tasks");
  const { data, isLoading, isError, refetch, isRefetching } =
    useTasksHistory(date);

  const refreshControl = (
    <RefreshControl refreshing={isRefetching} onRefresh={refetch} />
  );

  if (isLoading) return <DaySkeleton />;

  if (!data || (!data.runs.length && !data.tasks.length))
    return (
      <ScrollView
        contentContainerStyle={tw`px-4`}
        refreshControl={refreshControl}
      >
        {isError && !data ? (
          <LoadError message={t("errors.history")} onRetry={() => refetch()} />
        ) : (
          <ThemedText type="body2" style={tw`text-gray-500 py-8 text-center`}>
            {t("history.empty")}
          </ThemedText>
        )}
      </ScrollView>
    );

  return (
    <DayTabs
      runs={data.runs}
      tasks={
        data.tasks.length
          ? {
              label: t("history.tasks"),
              count: 0,
              scene: (
                <ScrollView
                  contentContainerStyle={tw`px-4 pt-2 pb-12`}
                  refreshControl={refreshControl}
                >
                  {data.tasks.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      businessDate={businessDate}
                      showAssignee
                    />
                  ))}
                </ScrollView>
              ),
            }
          : null
      }
      refreshControl={refreshControl}
    />
  );
}

function DaySkeleton() {
  return (
    <ThemedView style={tw`px-4 gap-3 mt-4`}>
      <Skeleton style={tw`h-14 rounded-md`} />
      <Skeleton style={tw`h-14 rounded-md`} />
      <Skeleton style={tw`h-14 rounded-md`} />
    </ThemedView>
  );
}
