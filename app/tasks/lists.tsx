import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView } from "react-native";
import { router, useNavigation } from "expo-router";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import tw from "@/presentation/theme/lib/tailwind";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import Button from "@/presentation/theme/components/button";
import Icon from "@/presentation/theme/components/icon";
import IconButton from "@/presentation/theme/components/icon-button";
import Label from "@/presentation/theme/components/label";
import Skeleton from "@/presentation/theme/components/skeleton";
import { DetailSectionTitle } from "@/presentation/theme/components/detail-card";
import {
  useTaskListMutations,
  useTaskLists,
} from "@/presentation/tasks/hooks/useTasks";
import SuggestedListsSheet, {
  SuggestedListsSheetRef,
} from "@/presentation/tasks/components/suggested-lists-sheet";
import {
  EmptyState,
  FAB_CLEARANCE,
  FloatingAction,
  LoadError,
} from "@/presentation/tasks/components/tasks-screen-parts";
import { scheduleLabel, whoLabel } from "@/presentation/tasks/format";

/** Listas: the recurring checklists (owner/admin). */
export default function TaskListsScreen() {
  const { t } = useTranslation("tasks");
  const navigation = useNavigation();
  const {
    data: lists,
    isLoading,
    isError,
    refetch,
    isRefetching,
  } = useTaskLists();
  const empty = !isLoading && lists?.length === 0;
  const { reorder } = useTaskListMutations();
  const suggestedRef = useRef<SuggestedListsSheetRef>(null);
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

  useLayoutEffect(() => {
    navigation.setOptions({ title: t("tabs.lists") });
  }, [navigation, t]);

  const finishOrdering = () => {
    if (!lists || !draft) return;
    const changed = draft.some((id, i) => id !== lists[i]?.id);
    if (!changed) return setDraft(null);
    reorder.mutate(draft, { onSuccess: () => setDraft(null) });
  };

  return (
    <ScreenLayout style={tw`flex-1`}>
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
          <EmptyState
            title={t("lists.empty")}
            description={t("lists.emptyDescription")}
            action={
              <ThemedView style={tw`self-stretch gap-3 mt-2`}>
                <Button
                  leftIcon="sparkles"
                  label={t("lists.suggested")}
                  onPress={() => suggestedRef.current?.present()}
                />
                <Button
                  variant="outline"
                  label={t("lists.fromScratch")}
                  onPress={() => router.push("/tasks/list-form")}
                />
              </ThemedView>
            }
          />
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

      <SuggestedListsSheet ref={suggestedRef} />
    </ScreenLayout>
  );
}
