import { useLayoutEffect, useRef } from "react";
import { Pressable, RefreshControl, ScrollView } from "react-native";
import { router, useNavigation } from "expo-router";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import tw from "@/presentation/theme/lib/tailwind";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import Button from "@/presentation/theme/components/button";
import Label from "@/presentation/theme/components/label";
import Skeleton from "@/presentation/theme/components/skeleton";
import { useTaskLists } from "@/presentation/tasks/hooks/useTasks";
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
  const suggestedRef = useRef<SuggestedListsSheetRef>(null);

  const canReorder = (lists?.length ?? 0) > 1;

  useLayoutEffect(() => {
    navigation.setOptions({
      title: t("tabs.lists"),
      headerRight: canReorder
        ? () => (
            <Button
              variant="text"
              size="small"
              leftIcon="arrow-up-down"
              label={t("lists.order")}
              onPress={() => router.push("/tasks/lists-reorder")}
            />
          )
        : undefined,
    });
  }, [navigation, t, canReorder]);

  return (
    <ScreenLayout style={tw`flex-1`}>
      <ScrollView
        contentContainerStyle={[tw`px-4 pt-2`, FAB_CLEARANCE]}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={refetch} />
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

        {!!lists?.length && (
          <ThemedView>
            {lists.map((list) => {
              const who = whoLabel(t, list.roles, list.users);
              const steps = t("lists.steps", { count: list.items.length });
              const schedule = scheduleLabel(t, list);
              return (
                <Pressable
                  key={list.id}
                  onPress={() =>
                    router.push({
                      pathname: "/tasks/list-form",
                      params: { id: list.id },
                    })
                  }
                  accessibilityRole="button"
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
                    tw`flex-row items-center gap-3 py-3 min-h-16`,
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
                    <ThemedView style={tw`flex-row flex-wrap gap-1.5 mt-1.5`}>
                      <Label
                        size="small"
                        variant="outline"
                        leftIcon="repeat"
                        text={schedule}
                      />
                      {!!who && (
                        <Label
                          size="small"
                          variant="outline"
                          leftIcon="users"
                          text={who}
                        />
                      )}
                      <Label
                        size="small"
                        variant="outline"
                        leftIcon="list-checks"
                        text={steps}
                      />
                    </ThemedView>
                  </ThemedView>
                </Pressable>
              );
            })}
          </ThemedView>
        )}
      </ScrollView>

      {!empty && !isLoading && (
        <FloatingAction
          label={t("lists.new")}
          onPress={() => router.push("/tasks/list-form")}
        />
      )}

      <SuggestedListsSheet ref={suggestedRef} />
    </ScreenLayout>
  );
}
