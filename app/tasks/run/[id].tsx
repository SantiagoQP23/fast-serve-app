import { useLayoutEffect, useState } from "react";
import { RefreshControl, ScrollView } from "react-native";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { toast } from "sonner-native";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import {
  TaskRun,
  TaskRunItem,
  TaskValueType,
} from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import Checkbox from "@/presentation/theme/components/checkbox";
import Label from "@/presentation/theme/components/label";
import ProgressBar from "@/presentation/theme/components/progress-bar";
import Skeleton from "@/presentation/theme/components/skeleton";
import TextInput from "@/presentation/theme/components/text-input";
import Button from "@/presentation/theme/components/button";
import {
  useCheckTaskItem,
  useTaskRun,
} from "@/presentation/tasks/hooks/useTasks";
import { useTaskOutboxStore } from "@/presentation/tasks/store/useTaskOutboxStore";
import {
  RUN_STATUS_COLOR,
  runDueLabel,
  scheduleLabel,
  timeOf,
  whoLabel,
} from "@/presentation/tasks/format";

export default function TaskRunScreen() {
  const { t } = useTranslation("tasks");
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const { run, isLoading, isError, refetch } = useTaskRun(id);

  useLayoutEffect(() => {
    navigation.setOptions({ title: run?.name ?? "" });
  }, [navigation, run?.name]);

  if (isLoading)
    return (
      <ScreenLayout style={tw`px-4 gap-3`}>
        <Skeleton style={tw`h-12 rounded-md`} />
        <Skeleton style={tw`h-12 rounded-md`} />
      </ScreenLayout>
    );

  if (!run || isError)
    return (
      <ScreenLayout style={tw`px-4 items-center py-12 gap-3`}>
        <ThemedText type="body1">{t("run.notFound")}</ThemedText>
        <Button
          variant="outline"
          label={t("today.retry")}
          onPress={() => refetch()}
        />
      </ScreenLayout>
    );

  const ended = new Date() >= new Date(run.periodEnd);
  const subtitle = [
    whoLabel(t, run.roles, run.users),
    runDueLabel(t, run) ||
      scheduleLabel(t, { frequency: run.frequency, dueTime: run.dueTime }),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <ScreenLayout style={tw`flex-1`}>
      <ScrollView
        contentContainerStyle={tw`px-4 pb-24`}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={false} onRefresh={() => refetch()} />
        }
      >
        <ThemedView style={tw`gap-2 pb-2`}>
          <ThemedView style={tw`flex-row items-center gap-2`}>
            <ThemedText type="small" style={tw`flex-1 text-gray-500`}>
              {subtitle}
            </ThemedText>
            <Label
              size="small"
              color={RUN_STATUS_COLOR[run.status]}
              text={`${t(`status.${run.status}`)} · ${t("card.progress", { done: run.done, total: run.total })}`}
            />
          </ThemedView>
          <ProgressBar
            progress={run.total ? run.done / run.total : 0}
            height={1}
          />
          {ended && (
            <ThemedText type="small" style={tw`text-gray-500`}>
              {t("run.closed")}
            </ThemedText>
          )}
          {!ended && !run.canCheck && (
            <ThemedText type="small" style={tw`text-gray-500`}>
              {t("run.readOnly")}
            </ThemedText>
          )}
        </ThemedView>

        {run.items.map((item) => (
          <StepRow key={item.id} run={run} item={item} />
        ))}
      </ScrollView>
    </ScreenLayout>
  );
}

function StepRow({ run, item }: { run: TaskRun; item: TaskRunItem }) {
  const { t } = useTranslation("tasks");
  const check = useCheckTaskItem();
  const isPending = useTaskOutboxStore((s) =>
    s.pending.some((p) => p.runId === run.id && p.itemId === item.id),
  );
  const [value, setValue] = useState(item.value ?? "");
  const checked = !!item.checkedAt;
  const needsValue = item.valueType !== TaskValueType.NONE;
  const editable = run.canCheck && new Date() < new Date(run.periodEnd);

  const toggle = () => {
    if (!editable) return;
    if (!checked && needsValue && !value.trim()) {
      toast.error(t("run.valueRequired"));
      return;
    }
    check(run.id, item.id, !checked, value);
  };

  const meta = [
    checked && item.checkedBy
      ? t("run.byAt", {
          name: item.checkedBy.name,
          time: timeOf(item.checkedAt),
        })
      : item.hint,
  ].filter(Boolean);

  return (
    <ThemedView
      style={tw`flex-row items-center gap-3 py-3 border-b border-divider`}
    >
      <Checkbox
        value={checked}
        onValueChange={toggle}
        disabled={!editable}
        accessibilityLabel={item.text}
      />
      <ThemedView style={tw`flex-1`}>
        <ThemedText
          type="body1"
          style={checked ? tw`line-through text-gray-500` : undefined}
        >
          {item.text}
        </ThemedText>
        {meta.map((line) => (
          <ThemedText key={line} type="small" style={tw`text-gray-500`}>
            {line}
          </ThemedText>
        ))}
        {checked && item.hint && (
          <ThemedText type="small" style={tw`text-gray-500`}>
            {item.hint}
          </ThemedText>
        )}
        {isPending && (
          <ThemedText type="small" style={tw`text-orange-700`}>
            {t("run.pending")}
          </ThemedText>
        )}
      </ThemedView>
      {needsValue && (
        <TextInput
          variant="outlined"
          containerStyle={tw`w-24`}
          placeholder={t("run.valuePlaceholder")}
          value={checked ? (item.value ?? "") : value}
          onChangeText={setValue}
          editable={editable && !checked}
          keyboardType={
            item.valueType === TaskValueType.NUMBER ? "numeric" : "default"
          }
          returnKeyType="done"
          onSubmitEditing={() => !checked && value.trim() && toggle()}
          maxLength={120}
        />
      )}
    </ThemedView>
  );
}
