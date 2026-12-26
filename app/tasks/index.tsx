import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import dayjs from "dayjs";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { Task, TaskStatus } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import SegmentedControl from "@/presentation/theme/components/segmented-control";
import Button from "@/presentation/theme/components/button";
import Chip from "@/presentation/theme/components/chip";
import Icon from "@/presentation/theme/components/icon";
import IconButton from "@/presentation/theme/components/icon-button";
import Checkbox from "@/presentation/theme/components/checkbox";
import Label from "@/presentation/theme/components/label";
import Skeleton from "@/presentation/theme/components/skeleton";
import DatePicker from "@/presentation/theme/components/date-picker";
import { DetailSectionTitle } from "@/presentation/theme/components/detail-card";
import {
  useTaskListMutations,
  useTaskLists,
  useTaskRoles,
  useTaskTemplates,
  useTaskToggle,
  useTasksHistory,
  useTasksList,
  useTasksToday,
} from "@/presentation/tasks/hooks/useTasks";
import RunCard from "@/presentation/tasks/components/run-card";
import TaskRow from "@/presentation/tasks/components/task-row";
import TaskFormSheet, {
  TaskFormSheetRef,
} from "@/presentation/tasks/components/task-form-sheet";
import { scheduleLabel, whoLabel } from "@/presentation/tasks/format";

type Tab = "today" | "lists" | "history";
type Scope = "all" | "mine";

/** Old links may still say `?tab=tasks`: that's Hoy now. */
const toTab = (value?: string): Tab =>
  value === "lists" || value === "history" ? value : "today";

/** Late first, then by day and time (no time goes last in its day). */
const byUrgency = (a: Task, b: Task) =>
  Number(b.isLate) - Number(a.isLate) ||
  a.dueDate.localeCompare(b.dueDate) ||
  (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99") ||
  a.createdAt.localeCompare(b.createdAt);

/** Room under the last row so the floating button never covers it. */
const FAB_CLEARANCE = tw`pb-28`;

export default function TasksScreen() {
  const { t } = useTranslation("tasks");
  const params = useLocalSearchParams<{ tab?: string }>();
  const navigation = useNavigation();
  const { isAdmin } = useTaskRoles();
  const [tab, setTab] = useState<Tab>(isAdmin ? toTab(params.tab) : "today");
  const sheetRef = useRef<TaskFormSheetRef>(null);
  const today = useTasksToday();
  const { toggle, present } = useTaskToggle();

  useLayoutEffect(() => {
    navigation.setOptions({ title: isAdmin ? t("manageTitle") : t("title") });
  }, [navigation, isAdmin, t]);

  const openTask = (task?: Task) => sheetRef.current?.present(task);

  return (
    <ScreenLayout style={tw`flex-1`}>
      {isAdmin && (
        <ThemedView style={tw`px-4 pb-2`}>
          <SegmentedControl<Tab>
            value={tab}
            onChange={setTab}
            items={[
              { value: "today", label: t("tabs.today") },
              { value: "lists", label: t("tabs.lists") },
              { value: "history", label: t("tabs.history") },
            ]}
          />
        </ThemedView>
      )}

      {tab === "today" && (
        <TodayTab
          onOpenTask={openTask}
          onToggle={toggle}
          present={present}
          onSetUpLists={() => setTab("lists")}
        />
      )}
      {tab === "lists" && <ListsTab />}
      {tab === "history" && <HistoryTab />}

      <TaskFormSheet
        ref={sheetRef}
        businessDate={today.data?.businessDate}
        onToggle={toggle}
      />
    </ScreenLayout>
  );
}

/** The screen's one primary action, docked bottom-center like Menú and Inicio. */
function FloatingAction({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      style={[
        tw`absolute left-0 right-0 bottom-0 items-center px-4`,
        { paddingBottom: insets.bottom + 16 },
      ]}
    >
      <Button
        label={label}
        leftIcon="plus"
        shape="rounded"
        style={tw`shadow-lg`}
        onPress={onPress}
      />
    </View>
  );
}

function LoadError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  const { t } = useTranslation("tasks");
  return (
    <ThemedView style={tw`items-center py-10 gap-3`}>
      <Icon name="wifi-off" size={32} color={tw.color("icon")} />
      <ThemedText type="body1" style={tw`text-center`}>
        {message}
      </ThemedText>
      <ThemedText type="body2" style={tw`text-center text-gray-500`}>
        {t("errors.hint")}
      </ThemedText>
      <Button
        variant="outline"
        leftIcon="refresh-cw"
        label={t("today.retry")}
        onPress={onRetry}
      />
    </ThemedView>
  );
}

function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <ThemedView style={tw`items-center py-12 gap-3`}>
      <Icon name="list-checks" size={48} color={tw.color("icon")} />
      <ThemedText type="h4" style={tw`text-center`}>
        {title}
      </ThemedText>
      <ThemedText type="body2" style={tw`text-center text-gray-500`}>
        {description}
      </ThemedText>
      {action}
    </ThemedView>
  );
}

// ---------------------------------------------------------------------------
// Hoy: today's lists, the tasks due now (late first) and what's coming.
// ---------------------------------------------------------------------------

function TodayTab({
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

  return (
    <>
      <ScrollView
        contentContainerStyle={[tw`px-4 gap-6 pt-2`, FAB_CLEARANCE]}
        refreshControl={
          <RefreshControl refreshing={today.isRefetching} onRefresh={refresh} />
        }
      >
        {today.isLoading && (
          <ThemedView style={tw`gap-3 mt-2`}>
            <Skeleton style={tw`h-14 rounded-md`} />
            <Skeleton style={tw`h-14 rounded-md`} />
            <Skeleton style={tw`h-14 rounded-md`} />
          </ThemedView>
        )}

        {today.isError && (
          <LoadError message={t("today.loadError")} onRetry={refresh} />
        )}

        {nothingAtAll &&
          (noListsYet ? (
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
          ))}

        {runs.length > 0 && (
          <ThemedView>
            <DetailSectionTitle title={t("today.lists")} />
            {runs.map((run) => (
              <RunCard key={run.id} run={run} showWho={today.data?.isAdmin} />
            ))}
          </ThemedView>
        )}

        {today.data && !nothingAtAll && (
          <ThemedView>
            <DetailSectionTitle
              title={isAdmin ? t("today.tasks") : t("today.myTasks")}
              action={
                isAdmin ? (
                  <ThemedView style={tw`flex-row gap-2`}>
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
                ) : undefined
              }
            />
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
        )}

        {upcoming.length > 0 && (
          <ThemedView>
            <DetailSectionTitle
              title={t("today.upcoming", { count: upcoming.length })}
            />
            {upcoming.map(row)}
          </ThemedView>
        )}
      </ScrollView>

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
// Listas: the recurring checklists (owner/admin).
// ---------------------------------------------------------------------------

function ListsTab() {
  const { t } = useTranslation("tasks");
  const {
    data: lists,
    isLoading,
    isError,
    refetch,
    isRefetching,
  } = useTaskLists();
  const empty = !isLoading && lists?.length === 0;
  const templates = useTaskTemplates(empty);
  const { fromTemplates, reorder } = useTaskListMutations();
  const [picked, setPicked] = useState<string[] | null>(null);
  const selected = picked ?? templates.data?.map((tpl) => tpl.key) ?? [];
  /** Ids in the new order while "Ordenar" is on; null when it's off. */
  const [draft, setDraft] = useState<string[] | null>(null);
  const ordering = draft !== null;

  const ordered = useMemo(() => {
    if (!lists || !draft) return lists;
    const byId = new Map(lists.map((list) => [list.id, list]));
    return draft.map((id) => byId.get(id)).filter((list) => !!list);
  }, [lists, draft]);

  const move = (index: number, delta: number) =>
    setDraft((ids) => {
      if (!ids) return ids;
      const next = [...ids];
      const [id] = next.splice(index, 1);
      next.splice(index + delta, 0, id);
      return next;
    });

  const finishOrdering = () => {
    if (!lists || !draft) return;
    const changed = draft.some((id, i) => id !== lists[i]?.id);
    if (!changed) return setDraft(null);
    reorder.mutate(draft, { onSuccess: () => setDraft(null) });
  };

  return (
    <>
      <ScrollView
        contentContainerStyle={[tw`px-4 pt-2`, FAB_CLEARANCE]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            enabled={!ordering}
          />
        }
      >
        {isLoading && (
          <ThemedView style={tw`gap-3 mt-2`}>
            <Skeleton style={tw`h-16 rounded-md`} />
            <Skeleton style={tw`h-16 rounded-md`} />
          </ThemedView>
        )}

        {isError && !lists && (
          <LoadError message={t("errors.lists")} onRetry={() => refetch()} />
        )}

        {empty && (
          <ThemedView style={tw`gap-3 mt-2`}>
            <ThemedText type="h4">{t("lists.empty")}</ThemedText>
            <ThemedText type="body2" style={tw`text-gray-500`}>
              {t("lists.emptyDescription")}
            </ThemedText>
            {templates.isLoading && <Skeleton style={tw`h-40 rounded-md`} />}
            {templates.data?.map((tpl) => (
              <Checkbox
                key={tpl.key}
                value={selected.includes(tpl.key)}
                onValueChange={(on) =>
                  setPicked(
                    on
                      ? [...selected, tpl.key]
                      : selected.filter((key) => key !== tpl.key),
                  )
                }
                label={tpl.name}
                trailing={
                  <ThemedText
                    type="small"
                    style={tw`text-gray-500 text-right shrink`}
                  >
                    {whoLabel(t, tpl.roles, [])} ·{" "}
                    {t("lists.steps", { count: tpl.items.length })}
                  </ThemedText>
                }
              />
            ))}
            {!!templates.data?.length && (
              <ThemedText type="small" style={tw`text-gray-500`}>
                {t("lists.editLater")}
              </ThemedText>
            )}
            <Button
              label={
                selected.length
                  ? t("lists.createSelected", { count: selected.length })
                  : t("lists.pickOne")
              }
              disabled={!selected.length}
              loading={fromTemplates.isPending}
              onPress={() => fromTemplates.mutate(selected)}
            />
            <Button
              variant="outline"
              label={t("lists.fromScratch")}
              onPress={() => router.push("/tasks/list-form")}
            />
          </ThemedView>
        )}

        {!!ordered?.length && (
          <ThemedView>
            <DetailSectionTitle
              title={t("lists.count", { count: ordered.length })}
              action={
                ordering ? (
                  <ThemedView style={tw`flex-row`}>
                    <Button
                      variant="text"
                      size="small"
                      label={t("lists.cancelOrder")}
                      disabled={reorder.isPending}
                      onPress={() => setDraft(null)}
                    />
                    <Button
                      variant="text"
                      size="small"
                      label={t("lists.doneOrder")}
                      loading={reorder.isPending}
                      onPress={finishOrdering}
                    />
                  </ThemedView>
                ) : ordered.length > 1 ? (
                  <Button
                    variant="text"
                    size="small"
                    leftIcon="arrow-up-down"
                    label={t("lists.order")}
                    onPress={() => setDraft(ordered.map((list) => list.id))}
                  />
                ) : undefined
              }
            />
            {ordering && (
              <ThemedText type="small" style={tw`text-gray-500 mb-1`}>
                {t("lists.orderHint")}
              </ThemedText>
            )}
            {ordered.map((list, index) => {
              const who = whoLabel(t, list.roles, list.users);
              const steps = t("lists.steps", { count: list.items.length });
              const schedule = scheduleLabel(t, list);
              return (
                <Pressable
                  key={list.id}
                  disabled={ordering}
                  onPress={() =>
                    router.push({
                      pathname: "/tasks/list-form",
                      params: { id: list.id },
                    })
                  }
                  accessibilityRole={ordering ? undefined : "button"}
                  accessibilityLabel={[
                    list.name,
                    !list.isActive && t("lists.inactive"),
                    schedule,
                    who,
                    steps,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  style={({ pressed }) => [
                    tw`flex-row items-center gap-3 py-3 min-h-16 border-b border-divider`,
                    pressed && tw`opacity-70`,
                  ]}
                >
                  <ThemedView style={tw`flex-1`}>
                    <ThemedView style={tw`flex-row items-center gap-2`}>
                      <ThemedText type="body1" style={tw`shrink`}>
                        {list.name}
                      </ThemedText>
                      {!list.isActive && (
                        <Label
                          size="small"
                          color="outline"
                          text={t("lists.inactive")}
                        />
                      )}
                    </ThemedView>
                    <ThemedText type="small" style={tw`text-gray-500`}>
                      {schedule}
                    </ThemedText>
                    <ThemedText type="small" style={tw`text-gray-500`}>
                      {who ? `${who} · ${steps}` : steps}
                    </ThemedText>
                  </ThemedView>
                  {ordering ? (
                    <ThemedView style={tw`flex-row`}>
                      <IconButton
                        icon="arrow-up"
                        disabled={index === 0 || reorder.isPending}
                        onPress={() => move(index, -1)}
                        accessibilityLabel={t("lists.moveUp", {
                          name: list.name,
                        })}
                      />
                      <IconButton
                        icon="arrow-down"
                        disabled={
                          index === ordered.length - 1 || reorder.isPending
                        }
                        onPress={() => move(index, 1)}
                        accessibilityLabel={t("lists.moveDown", {
                          name: list.name,
                        })}
                      />
                    </ThemedView>
                  ) : (
                    <Icon
                      name="chevron-right"
                      size={18}
                      color={tw.color("icon")}
                    />
                  )}
                </Pressable>
              );
            })}
          </ThemedView>
        )}
      </ScrollView>

      {!ordering && !empty && !isLoading && (
        <FloatingAction
          label={t("lists.new")}
          onPress={() => router.push("/tasks/list-form")}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Historial: what was done (or not) on a past day.
// ---------------------------------------------------------------------------

function HistoryTab() {
  const { t } = useTranslation("tasks");
  const today = useTasksToday();
  const businessDate = today.data?.businessDate ?? dayjs().format("YYYY-MM-DD");
  const [date, setDate] = useState(businessDate);
  const { data, isLoading, isError, refetch, isRefetching } =
    useTasksHistory(date);

  return (
    <ScrollView
      contentContainerStyle={tw`px-4 pt-2 pb-12 gap-6`}
      refreshControl={
        <RefreshControl refreshing={isRefetching} onRefresh={refetch} />
      }
    >
      <ThemedView style={tw`flex-row items-center gap-2`}>
        <IconButton
          icon="chevron-left"
          variant="outlined"
          accessibilityLabel={t("history.previousDay")}
          onPress={() =>
            setDate(dayjs(date).subtract(1, "day").format("YYYY-MM-DD"))
          }
        />
        <ThemedView style={tw`flex-1`}>
          <DatePicker
            variant="outlined"
            value={dayjs(date).toDate()}
            maxDate={dayjs(businessDate).toDate()}
            minDate={dayjs(businessDate).subtract(90, "day").toDate()}
            onChange={(next) => setDate(dayjs(next).format("YYYY-MM-DD"))}
          />
        </ThemedView>
        <IconButton
          icon="chevron-right"
          variant="outlined"
          accessibilityLabel={t("history.nextDay")}
          disabled={date >= businessDate}
          onPress={() =>
            setDate(dayjs(date).add(1, "day").format("YYYY-MM-DD"))
          }
        />
      </ThemedView>

      {isLoading && <Skeleton style={tw`h-14 rounded-md`} />}
      {isError && !data && (
        <LoadError message={t("errors.history")} onRetry={() => refetch()} />
      )}
      {data && !data.runs.length && !data.tasks.length && (
        <ThemedText type="body2" style={tw`text-gray-500 py-8 text-center`}>
          {t("history.empty")}
        </ThemedText>
      )}
      {data && data.runs.length > 0 && (
        <ThemedView>
          <DetailSectionTitle title={t("history.lists")} />
          {data.runs.map((run) => (
            <RunCard key={run.id} run={run} showWho />
          ))}
        </ThemedView>
      )}
      {data && data.tasks.length > 0 && (
        <ThemedView>
          <DetailSectionTitle title={t("history.tasks")} />
          {data.tasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              businessDate={businessDate}
              showAssignee
            />
          ))}
        </ThemedView>
      )}
    </ScrollView>
  );
}
