import { Pressable } from "react-native";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { Task, TaskStatus } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import Checkbox from "@/presentation/theme/components/checkbox";
import Label from "@/presentation/theme/components/label";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import { taskDueLabel } from "../format";

interface TaskRowProps {
  task: Task;
  businessDate?: string;
  /** Show who it's for (owner views) instead of who sent it. */
  showAssignee?: boolean;
  /** Who's looking, to hide "de <me>". */
  userId?: string;
  onToggle?: (task: Task) => void;
  onPress?: (task: Task) => void;
}

export default function TaskRow({
  task,
  businessDate,
  showAssignee,
  userId,
  onToggle,
  onPress,
}: TaskRowProps) {
  const { t } = useTranslation("tasks");
  const done = task.status === TaskStatus.DONE;
  const who = showAssignee
    ? task.assignee && t("task.to", { name: task.assignee.name })
    : task.createdBy &&
      task.createdBy.id !== userId &&
      t("task.from", { name: task.createdBy.name });
  const subtitle = [
    taskDueLabel(t, task, businessDate),
    who,
    done && task.completedBy
      ? t("task.doneBy", { name: task.completedBy.name })
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Pressable
      onPress={() => onPress?.(task)}
      disabled={!onPress}
      style={({ pressed }) => [
        tw`flex-row items-center gap-3 py-3`,
        pressed && tw`opacity-70`,
      ]}
    >
      {onToggle && (
        <Checkbox
          value={done}
          onValueChange={() => onToggle(task)}
          accessibilityLabel={task.title}
        />
      )}
      <ThemedView style={tw`flex-1`}>
        <ThemedText
          type="body1"
          style={done ? tw`line-through text-gray-500` : undefined}
        >
          {task.title}
        </ThemedText>
        <ThemedText type="small" style={tw`text-gray-500`}>
          {subtitle}
        </ThemedText>
      </ThemedView>
      {task.isLate && <Label size="small" color="error" text={t("due.late")} />}
    </Pressable>
  );
}
