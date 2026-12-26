import { Pressable } from "react-native";
import { router } from "expo-router";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { TaskRun } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import Label from "@/presentation/theme/components/label";
import ProgressBar from "@/presentation/theme/components/progress-bar";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import { RUN_STATUS_COLOR, runDueLabel, whoLabel } from "../format";

interface RunCardProps {
  run: TaskRun;
  /** Also show who does it, before the deadline (owner views). */
  showWho?: boolean;
  compact?: boolean;
}

/** One list of the period: name, deadline, x of y and its status. */
export default function RunCard({ run, showWho, compact }: RunCardProps) {
  const { t } = useTranslation("tasks");
  const subtitle = [
    showWho ? whoLabel(t, run.roles, run.users) : null,
    runDueLabel(t, run),
    t("card.progress", { done: run.done, total: run.total }),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Pressable
      onPress={() => router.push(`/tasks/run/${run.id}`)}
      style={({ pressed }) => [
        tw.style(compact ? `py-2 gap-2` : `py-3 gap-2`),
        pressed && tw`opacity-70`,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${run.name}, ${subtitle}, ${t(`status.${run.status}`)}`}
    >
      <ThemedView style={tw`flex-row items-center gap-3`}>
        <ThemedView style={tw`flex-1`}>
          <ThemedText type="body1">{run.name}</ThemedText>
          <ThemedText type="small" style={tw`text-gray-500`}>
            {subtitle}
          </ThemedText>
        </ThemedView>
        <Label
          size="small"
          color={RUN_STATUS_COLOR[run.status]}
          text={t(`status.${run.status}`)}
        />
      </ThemedView>
      <ProgressBar progress={run.total ? run.done / run.total : 0} height={1} />
    </Pressable>
  );
}
