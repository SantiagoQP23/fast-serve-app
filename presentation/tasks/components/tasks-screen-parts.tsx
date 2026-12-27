import { useState, type ReactElement, type ReactNode } from "react";
import { RefreshControlProps, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { TaskRun } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import Button from "@/presentation/theme/components/button";
import Icon from "@/presentation/theme/components/icon";
import TabBar, { type TabItem } from "@/presentation/theme/components/tab-bar";
import TabPager from "@/presentation/theme/components/tab-pager";
import RunSteps from "./run-steps";

/** Room under the last row so the floating button never covers it. */
export const FAB_CLEARANCE = tw`pb-28`;

/** The screen's one primary action, docked bottom-center like Menú and Inicio. */
export function FloatingAction({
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

export function LoadError({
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

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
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

/** Tab value of the one-off tasks; the other tabs are list (run) ids. */
const TASKS_TAB = "tasks";

/**
 * A day on Tareas: one tab per list of the period, with its steps, and a last
 * tab for the one-off tasks (left out when `tasks` is null). Drag left or
 * right to change tab. A count shows what's left in each.
 */
export function DayTabs({
  runs,
  tasks,
  refreshControl,
}: {
  runs: TaskRun[];
  tasks: { label: string; count: number; scene: ReactNode } | null;
  refreshControl: ReactElement<RefreshControlProps>;
}) {
  const [activeTab, setActiveTab] = useState<string>();

  const tabs: TabItem<string>[] = [
    ...runs.map((run) => ({
      value: run.id,
      label: run.name,
      count: run.total - run.done || undefined,
    })),
    ...(tasks
      ? [
          {
            value: TASKS_TAB,
            label: tasks.label,
            count: tasks.count || undefined,
          },
        ]
      : []),
  ];
  if (!tabs.length) return null;

  // The list on screen may be gone after a refresh: fall back to the first.
  const currentTab = tabs.some((tab) => tab.value === activeTab)
    ? activeTab!
    : tabs[0].value;

  const renderScene = (value: string) => {
    const run = runs.find((item) => item.id === value);
    if (!run) return tasks?.scene;
    return (
      <ScrollView
        contentContainerStyle={[tw`px-4 pt-3`, FAB_CLEARANCE]}
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl}
      >
        <RunSteps run={run} />
      </ScrollView>
    );
  };

  return (
    <>
      <ThemedView style={tw`px-4`}>
        <TabBar
          scrollable
          textType="h4"
          tabs={tabs}
          activeTab={currentTab}
          onChange={setActiveTab}
        />
      </ThemedView>
      <TabPager
        tabs={tabs}
        activeTab={currentTab}
        onChange={setActiveTab}
        renderScene={renderScene}
      />
    </>
  );
}
