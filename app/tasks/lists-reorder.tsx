import { useEffect, useRef, useState } from "react";
import { Pressable } from "react-native";
import { router, useNavigation } from "expo-router";
import ReorderableList, {
  reorderItems,
  useReorderableDrag,
} from "react-native-reorderable-list";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { TaskList } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import { typography } from "@/constants/theme";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import Button from "@/presentation/theme/components/button";
import DialogModal from "@/presentation/theme/components/dialog-modal";
import Icon from "@/presentation/theme/components/icon";
import Label from "@/presentation/theme/components/label";
import {
  useTaskListMutations,
  useTaskLists,
} from "@/presentation/tasks/hooks/useTasks";

function DraggableRow({ list }: { list: TaskList }) {
  const { t } = useTranslation("tasks");
  const drag = useReorderableDrag();

  return (
    <Pressable
      onLongPress={drag}
      delayLongPress={200}
      accessibilityRole="button"
      style={({ pressed }) =>
        tw.style(
          "flex-row items-center gap-4 px-4 py-4 mb-2 rounded-2xl",
          pressed && "opacity-80",
        )
      }
    >
      <ThemedView style={tw`flex-1 flex-row items-center gap-2`}>
        <ThemedText
          type="body1"
          numberOfLines={2}
          style={[tw`shrink`, { fontFamily: typography.medium }]}
        >
          {list.name}
        </ThemedText>
        {!list.isActive && (
          <Label size="small" color="outline" text={t("lists.inactive")} />
        )}
      </ThemedView>
      <Icon
        name="grip-horizontal"
        size={24}
        color={tw.color("text-on-surface-variant")}
      />
    </Pressable>
  );
}

/**
 * Ordenar listas (same shape as tables/reorder): hold a list and drag it.
 * Listo saves the order, which is the one the whole team sees on Tareas.
 */
export default function TaskListsReorderScreen() {
  const { t } = useTranslation(["tasks", "common"]);
  const navigation = useNavigation();
  const { data: lists } = useTaskLists();
  const { reorder } = useTaskListMutations();
  /** Ids in the new order once something moved; null keeps the saved order. */
  const [draft, setDraft] = useState<string[] | null>(null);
  const [showDiscard, setShowDiscard] = useState(false);
  const pendingAction = useRef<any>(null);
  const done = useRef(false);

  const saved = lists ?? [];
  const byId = new Map(saved.map((list) => [list.id, list]));
  const ordered = draft
    ? draft.map((id) => byId.get(id)).filter((list) => !!list)
    : saved;
  const isDirty = !!draft && draft.some((id, i) => id !== saved[i]?.id);
  const isSaving = reorder.isPending;

  useEffect(() => {
    const unsubscribe = navigation.addListener("beforeRemove", (e: any) => {
      if (!isDirty || done.current || isSaving) return;
      e.preventDefault();
      pendingAction.current = e.data.action;
      setShowDiscard(true);
    });
    return unsubscribe;
  }, [navigation, isDirty, isSaving]);

  const handleDone = () => {
    if (!isDirty || !draft) {
      router.back();
      return;
    }
    // On error the hook shows a toast and the order stays on screen.
    reorder.mutate(draft, {
      onSuccess: () => {
        done.current = true;
        // No success toast: going back with the new order confirms it.
        router.back();
      },
    });
  };

  return (
    <ScreenLayout style={tw`px-4 pt-8 flex-1 gap-4`}>
      <ThemedView style={tw`items-center gap-2 flex-row justify-between`}>
        <ThemedView style={tw`items-center gap-4 flex-row flex-1`}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t("common:actions.goBack")}
            style={({ pressed }) => tw.style(pressed && "opacity-70")}
          >
            <Icon name="arrow-left" color={tw.color("on-surface")} size={24} />
          </Pressable>
          <ThemedText type="h3" style={{ fontFamily: typography.regular }}>
            {t("lists.reorderTitle")}
          </ThemedText>
        </ThemedView>
        <Button
          label={t("common:actions.done")}
          size="small"
          onPress={handleDone}
          loading={isSaving}
          disabled={isSaving}
        />
      </ThemedView>

      <ReorderableList
        data={ordered}
        keyExtractor={(list) => list.id}
        renderItem={({ item }) => <DraggableRow list={item} />}
        onReorder={({ from, to }) =>
          setDraft(
            reorderItems(
              ordered.map((list) => list.id),
              from,
              to,
            ),
          )
        }
        contentContainerStyle={tw`pb-8`}
        showsVerticalScrollIndicator={false}
      />

      <DialogModal
        visible={showDiscard}
        title={t("form.discardConfirm")}
        message={t("lists.reorderDiscardMessage")}
        confirmLabel={t("form.discard")}
        cancelLabel={t("form.keepEditing")}
        confirmVariant="destructive"
        onConfirm={() => {
          setShowDiscard(false);
          if (pendingAction.current) navigation.dispatch(pendingAction.current);
        }}
        onCancel={() => {
          pendingAction.current = null;
          setShowDiscard(false);
        }}
      />
    </ScreenLayout>
  );
}
