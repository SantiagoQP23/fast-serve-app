import { useRef, useState } from "react";
import { RefreshControl, ScrollView } from "react-native";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import dayjs from "dayjs";
import { useLayoutEffect } from "react";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { Task, TaskStatus } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import SegmentedControl from "@/presentation/theme/components/segmented-control";
import Button from "@/presentation/theme/components/button";
import Icon from "@/presentation/theme/components/icon";
import IconButton from "@/presentation/theme/components/icon-button";
import Checkbox from "@/presentation/theme/components/checkbox";
import Label from "@/presentation/theme/components/label";
import Skeleton from "@/presentation/theme/components/skeleton";
import DatePicker from "@/presentation/theme/components/date-picker";
import { Pressable } from "react-native";
import {
  useTaskListMutations,
  useTaskLists,
  useTaskMutations,
  useTaskRoles,
  useTaskTemplates,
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

type Tab = "today" | "lists" | "tasks" | "history";

const SectionTitle = ({ title }: { title: string }) => (
  <ThemedText type="small" style={tw`text-gray-500 mt-4 mb-1`}>
    {title}
  </ThemedText>
);

export default function TasksScreen() {
  const { t } = useTranslation("tasks");
  const params = useLocalSearchParams<{ tab?: Tab }>();
  const navigation = useNavigation();
  const { isAdmin } = useTaskRoles();
  const [tab, setTab] = useState<Tab>(
    isAdmin && params.tab ? params.tab : "today",
  );
  const sheetRef = useRef<TaskFormSheetRef>(null);
  const today = useTasksToday();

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
              { value: "tasks", label: t("tabs.tasks") },
              { value: "history", label: t("tabs.history") },
            ]}
          />
        </ThemedView>
      )}

      {tab === "today" && <TodayTab onOpenTask={openTask} />}
      {tab === "lists" && <ListsTab />}
      {tab === "tasks" && <AllTasksTab onOpenTask={openTask} />}
      {tab === "history" && <HistoryTab />}

      <TaskFormSheet ref={sheetRef} businessDate={today.data?.businessDate} />
    </ScreenLayout>
  );
}

function TodayTab({ onOpenTask }: { onOpenTask: (task?: Task) => void }) {
  const { t } = useTranslation("tasks");
  const { data, isLoading, isError, isRefetching, refetch } = useTasksToday();
  const { userId } = useTaskRoles();
  const { update } = useTaskMutations();

  const toggle = (task: Task) =>
    update.mutate({
      id: task.id,
      input: {
        status:
          task.status === TaskStatus.DONE
            ? TaskStatus.PENDING
            : TaskStatus.DONE,
      },
    });

  return (
    <ScrollView
      contentContainerStyle={tw`px-4 pb-24`}
      refreshControl={
        <RefreshControl refreshing={isRefetching} onRefresh={refetch} />
      }
    >
      {isLoading && (
        <ThemedView style={tw`gap-3 mt-4`}>
          <Skeleton style={tw`h-14 rounded-md`} />
          <Skeleton style={tw`h-14 rounded-md`} />
        </ThemedView>
      )}

      {isError && (
        <ThemedView style={tw`items-center py-8 gap-3`}>
          <ThemedText type="body1">{t("today.loadError")}</ThemedText>
          <Button
            variant="outline"
            label={t("today.retry")}
            onPress={() => refetch()}
          />
        </ThemedView>
      )}

      {data && !data.runs.length && !data.tasks.length && (
        <ThemedView style={tw`items-center py-12 gap-3`}>
          <Icon name="list-checks" size={56} color={tw.color("gray-400")} />
          <ThemedText type="h4">{t("today.empty")}</ThemedText>
          <ThemedText type="body2" style={tw`text-center text-gray-500`}>
            {t("today.emptyDescription")}
          </ThemedText>
        </ThemedView>
      )}

      {data && data.runs.length > 0 && (
        <>
          <SectionTitle title={t("today.lists")} />
          {data.runs.map((run) => (
            <RunCard key={run.id} run={run} showWho={data.isAdmin} />
          ))}
        </>
      )}

      {data && data.tasks.length > 0 && (
        <>
          <SectionTitle title={t("today.myTasks")} />
          {data.tasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              businessDate={data.businessDate}
              userId={userId}
              onToggle={toggle}
              onPress={onOpenTask}
            />
          ))}
        </>
      )}

      {data && (
        <Button
          style={tw`mt-6`}
          variant="outline"
          leftIcon="plus"
          label={t("today.newTask")}
          onPress={() => onOpenTask()}
        />
      )}
    </ScrollView>
  );
}

function ListsTab() {
  const { t } = useTranslation("tasks");
  const { data: lists, isLoading, refetch, isRefetching } = useTaskLists();
  const empty = !isLoading && lists?.length === 0;
  const templates = useTaskTemplates(empty);
  const { fromTemplates, reorder } = useTaskListMutations();
  const [picked, setPicked] = useState<string[] | null>(null);
  const selected = picked ?? templates.data?.map((tpl) => tpl.key) ?? [];

  const move = (index: number, delta: number) => {
    if (!lists) return;
    const ids = lists.map((list) => list.id);
    const [id] = ids.splice(index, 1);
    ids.splice(index + delta, 0, id);
    reorder.mutate(ids);
  };

  return (
    <ScrollView
      contentContainerStyle={tw`px-4 pb-24`}
      refreshControl={
        <RefreshControl refreshing={isRefetching} onRefresh={refetch} />
      }
    >
      {isLoading && <Skeleton style={tw`h-14 rounded-md mt-4`} />}

      {empty && (
        <ThemedView style={tw`gap-3 mt-4`}>
          <ThemedText type="h4">{t("lists.empty")}</ThemedText>
          <ThemedText type="body2" style={tw`text-gray-500`}>
            {t("lists.emptyDescription")}
          </ThemedText>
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
                <ThemedText type="small" style={tw`text-gray-500`}>
                  {whoLabel(t, tpl.roles, [])}
                </ThemedText>
              }
            />
          ))}
          <Button
            label={t("lists.createSelected")}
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

      {lists?.map((list, index) => (
        <Pressable
          key={list.id}
          onPress={() =>
            router.push({
              pathname: "/tasks/list-form",
              params: { id: list.id },
            })
          }
          style={({ pressed }) => [
            tw`flex-row items-center gap-2 py-3 border-b border-divider`,
            pressed && tw`opacity-70`,
          ]}
        >
          <ThemedView style={tw`flex-1`}>
            <ThemedView style={tw`flex-row items-center gap-2`}>
              <ThemedText type="body1">{list.name}</ThemedText>
              {!list.isActive && (
                <Label size="small" text={t("lists.inactive")} />
              )}
            </ThemedView>
            <ThemedText type="small" style={tw`text-gray-500`}>
              {whoLabel(t, list.roles, list.users)} · {scheduleLabel(t, list)}
            </ThemedText>
            <ThemedText type="small" style={tw`text-gray-500`}>
              {t("lists.steps", { count: list.items.length })}
            </ThemedText>
          </ThemedView>
          <IconButton
            icon="chevron-up"
            size={18}
            variant="text"
            disabled={index === 0 || reorder.isPending}
            onPress={() => move(index, -1)}
          />
          <IconButton
            icon="chevron-down"
            size={18}
            variant="text"
            disabled={index === lists.length - 1 || reorder.isPending}
            onPress={() => move(index, 1)}
          />
        </Pressable>
      ))}

      {!!lists?.length && (
        <Button
          style={tw`mt-6`}
          variant="outline"
          leftIcon="plus"
          label={t("lists.new")}
          onPress={() => router.push("/tasks/list-form")}
        />
      )}
    </ScrollView>
  );
}

function AllTasksTab({ onOpenTask }: { onOpenTask: (task?: Task) => void }) {
  const { t } = useTranslation("tasks");
  const [status, setStatus] = useState<TaskStatus>(TaskStatus.PENDING);
  const { data, isLoading, refetch, isRefetching } = useTasksList(
    "all",
    status,
  );
  const today = useTasksToday();
  const { update } = useTaskMutations();

  const toggle = (task: Task) =>
    update.mutate({
      id: task.id,
      input: {
        status:
          task.status === TaskStatus.DONE
            ? TaskStatus.PENDING
            : TaskStatus.DONE,
      },
    });

  return (
    <ScrollView
      contentContainerStyle={tw`px-4 pb-24`}
      refreshControl={
        <RefreshControl refreshing={isRefetching} onRefresh={refetch} />
      }
    >
      <ThemedView style={tw`flex-row mt-2`}>
        <SegmentedControl<TaskStatus>
          variant="text"
          value={status}
          onChange={setStatus}
          items={[
            { value: TaskStatus.PENDING, label: t("task.pending") },
            { value: TaskStatus.DONE, label: t("task.done") },
          ]}
        />
      </ThemedView>
      {isLoading && <Skeleton style={tw`h-14 rounded-md mt-4`} />}
      {data?.length === 0 && (
        <ThemedText type="body2" style={tw`text-gray-500 py-8 text-center`}>
          {t("task.empty")}
        </ThemedText>
      )}
      {data?.map((task) => (
        <TaskRow
          key={task.id}
          task={task}
          businessDate={today.data?.businessDate}
          showAssignee
          onToggle={toggle}
          onPress={onOpenTask}
        />
      ))}
      <Button
        style={tw`mt-6`}
        variant="outline"
        leftIcon="plus"
        label={t("today.newTask")}
        onPress={() => onOpenTask()}
      />
    </ScrollView>
  );
}

function HistoryTab() {
  const { t } = useTranslation("tasks");
  const today = useTasksToday();
  const businessDate = today.data?.businessDate ?? dayjs().format("YYYY-MM-DD");
  const [date, setDate] = useState(businessDate);
  const { data, isLoading, refetch, isRefetching } = useTasksHistory(date);

  return (
    <ScrollView
      contentContainerStyle={tw`px-4 pb-24`}
      refreshControl={
        <RefreshControl refreshing={isRefetching} onRefresh={refetch} />
      }
    >
      <ThemedView style={tw`flex-row items-center gap-2 mt-2`}>
        <IconButton
          icon="chevron-left"
          variant="outlined"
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
          disabled={date >= businessDate}
          onPress={() =>
            setDate(dayjs(date).add(1, "day").format("YYYY-MM-DD"))
          }
        />
      </ThemedView>

      {isLoading && <Skeleton style={tw`h-14 rounded-md mt-4`} />}
      {data && !data.runs.length && !data.tasks.length && (
        <ThemedText type="body2" style={tw`text-gray-500 py-8 text-center`}>
          {t("history.empty")}
        </ThemedText>
      )}
      {data && data.runs.length > 0 && (
        <>
          <SectionTitle title={t("history.lists")} />
          {data.runs.map((run) => (
            <RunCard key={run.id} run={run} showWho />
          ))}
        </>
      )}
      {data && data.tasks.length > 0 && (
        <>
          <SectionTitle title={t("history.tasks")} />
          {data.tasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              businessDate={businessDate}
              showAssignee
            />
          ))}
        </>
      )}
    </ScrollView>
  );
}
