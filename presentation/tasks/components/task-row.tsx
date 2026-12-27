import { useContext } from "react";
import { Pressable } from "react-native";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { Task, TaskStatus } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import Checkbox from "@/presentation/theme/components/checkbox";
import Label from "@/presentation/theme/components/label";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import { SocketContext } from "@/presentation/shared/context/SocketContext";
import { useTaskOutboxStore } from "../store/useTaskOutboxStore";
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
  const { online } = useContext(SocketContext);
  const waiting = useTaskOutboxStore((s) =>
    s.pendingTasks.some((p) => p.taskId === task.id),
  );
  const done = task.status === TaskStatus.DONE;
  const late = task.isLate && !done;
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
  const status = done ? t("task.doneStatus") : late ? t("due.late") : null;

  return (
    <Pressable
      onPress={() => onPress?.(task)}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={[task.title, task.note, status, subtitle]
        .filter(Boolean)
        .join(", ")}
      accessibilityHint={onPress ? t("task.openHint") : undefined}
      style={({ pressed }) => [
        tw`flex-row items-center gap-3 py-3 min-h-14`,
        pressed && tw`opacity-70`,
      ]}
    >
      {onToggle && (
        <Checkbox
          value={done}
          onValueChange={() => onToggle(task)}
          accessibilityLabel={
            done
              ? t("task.markPendingLabel", { title: task.title })
              : t("task.markDoneLabel", { title: task.title })
          }
        />
      )}
      <ThemedView style={tw`flex-1`}>
        <ThemedText
          type="body1"
          style={done ? tw`line-through text-gray-500` : undefined}
        >
          {task.title}
        </ThemedText>
        {!!task.note && (
          <ThemedText
            type="small"
            numberOfLines={2}
            style={tw`text-gray-500`}
          >
            {task.note}
          </ThemedText>
        )}
        <ThemedText type="small" style={tw`text-gray-500`}>
          {subtitle}
        </ThemedText>
        {waiting && online === false && (
          <ThemedText type="small" style={tw`text-orange-700`}>
            {t("run.pending")}
          </ThemedText>
        )}
      </ThemedView>
      {late && <Label size="small" color="error" text={t("due.late")} />}
    </Pressable>
  );
}
