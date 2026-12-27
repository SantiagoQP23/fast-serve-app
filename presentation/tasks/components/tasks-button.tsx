import { View } from "react-native";
import { useRouter } from "expo-router";

import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { TaskStatus } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import IconButton from "@/presentation/theme/components/icon-button";
import { useTasksToday } from "../hooks/useTasks";

/**
 * Home header icon button that opens Tareas (/tasks), next to the "Caja"
 * button. A dot marks open tasks or lists not yet complete for today.
 */
export default function TasksButton() {
  const { t } = useTranslation("tasks");
  const router = useRouter();
  const { data } = useTasksToday();

  const hasPending =
    !!data &&
    (data.tasks.some((task) => task.status === TaskStatus.PENDING) ||
      data.runs.some((run) => run.status !== "COMPLETE"));

  return (
    <View>
      <IconButton
        icon="list-checks"
        variant="surface"
        size={20}
        style={tw`p-2.5 rounded-xl`}
        accessibilityLabel={t("title")}
        onPress={() => router.push("/tasks")}
      />
      {hasPending && (
        <View
          pointerEvents="none"
          style={tw`absolute top-0 right-0 w-3 h-3 rounded-full bg-primary border-2 border-background`}
        />
      )}
    </View>
  );
}
