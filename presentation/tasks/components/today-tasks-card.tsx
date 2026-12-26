import { Pressable, type StyleProp, type ViewStyle } from "react-native";
import { router } from "expo-router";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { Task, TaskStatus } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import Card from "@/presentation/theme/components/card";
import Icon from "@/presentation/theme/components/icon";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import {
  useTaskMutations,
  useTaskRoles,
  useTasksToday,
} from "../hooks/useTasks";
import RunCard from "./run-card";
import TaskRow from "./task-row";

const MAX_TASKS = 3;

/**
 * "Tareas de hoy" on Inicio: the current lists of the user's role and their
 * open tasks. Hidden when there's nothing.
 */
export default function TodayTasksCard({
  style,
}: {
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useTranslation("tasks");
  const { data } = useTasksToday();
  const { userId } = useTaskRoles();
  const { update } = useTaskMutations();

  if (!data || (!data.runs.length && !data.tasks.length)) return null;

  const tasks = data.tasks.slice(0, MAX_TASKS);
  const moreTasks = data.tasks.length - tasks.length;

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
    <Card variant="outline" style={[tw`p-4 gap-1`, style]}>
      <Pressable
        onPress={() => router.push("/tasks")}
        style={tw`flex-row items-center`}
        accessibilityRole="button"
      >
        <ThemedText type="h4" style={tw`flex-1`}>
          {t("card.title")}
        </ThemedText>
        <ThemedText type="small" style={tw`text-gray-500`}>
          {t("card.seeAll")}
        </ThemedText>
        <Icon name="chevron-right" size={16} color={tw.color("gray-500")} />
      </Pressable>

      {data.runs.map((run) => (
        <RunCard key={run.id} run={run} compact />
      ))}

      {tasks.length > 0 && (
        <ThemedView
          style={tw.style(
            data.runs.length > 0 && `border-t border-divider mt-1`,
          )}
        >
          {tasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              businessDate={data.businessDate}
              userId={userId}
              onToggle={toggle}
              onPress={() => router.push("/tasks")}
            />
          ))}
          {moreTasks > 0 && (
            <ThemedText type="small" style={tw`text-gray-500`}>
              {t("card.moreTasks", { count: moreTasks })}
            </ThemedText>
          )}
        </ThemedView>
      )}
    </Card>
  );
}
