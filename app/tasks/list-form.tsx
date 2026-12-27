import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  ScrollView,
} from "react-native";
import { ScrollViewContainer } from "react-native-reorderable-list";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import type { BottomSheetMethods } from "@expo/ui/community/bottom-sheet";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import {
  TaskFrequency,
  TaskListInput,
  TaskListStep,
} from "@/core/tasks/models/task.model";
import { TasksService } from "@/core/tasks/services/tasks.service";
import tw from "@/presentation/theme/lib/tailwind";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import Button from "@/presentation/theme/components/button";
import IconButtonGroup from "@/presentation/theme/components/icon-button-group";
import ActionsBottomSheet from "@/presentation/theme/components/actions-bottom-sheet";
import TextFieldBottomSheet, {
  type TextFieldBottomSheetRef,
} from "@/presentation/theme/components/text-field-bottom-sheet";
import { ThemedBottomSheetModal } from "@/presentation/theme/components/themed-bottom-sheet-modal";
import ProgressBar from "@/presentation/theme/components/progress-bar";
import Skeleton from "@/presentation/theme/components/skeleton";
import DialogModal from "@/presentation/theme/components/dialog-modal";
import {
  TASKS_QUERY_KEY,
  useTaskListMutations,
} from "@/presentation/tasks/hooks/useTasks";
import {
  LIST_FORM_STEPS,
  ListFormStep,
  WEEKDAYS,
} from "@/presentation/tasks/components/list-form/constants";
import WhoStep from "@/presentation/tasks/components/list-form/who-step";
import WhenStep from "@/presentation/tasks/components/list-form/when-step";
import WhatStep, {
  ReorderableSteps,
  withStep,
} from "@/presentation/tasks/components/list-form/what-step";
import StepSheet, {
  StepSheetRef,
} from "@/presentation/tasks/components/list-form/step-sheet";
import ReviewStep from "@/presentation/tasks/components/list-form/review-step";

const emptyForm = (): TaskListInput => ({
  name: "",
  frequency: TaskFrequency.DAILY,
  weekdays: WEEKDAYS,
  weekday: 7,
  monthDay: -1,
  dueTime: null,
  remind: true,
  isActive: true,
  roles: [],
  userIds: [],
  items: [],
});

const animateLayout = () =>
  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

const STEP_TITLE: Record<ListFormStep, string> = {
  what: "form.stepWhat",
  who: "form.stepWho",
  when: "form.stepWhen",
  review: "form.stepReview",
};

/**
 * Create or edit a recurring list (owner/admin), one step at a time:
 * name and steps → who → when → review. Editing opens on the review, titled
 * with the list's name: steps are added from the header and opened one by
 * one, who and when open just their step, and the ⋮ menu reorders the steps,
 * renames, pauses or deletes the list. Everything but deleting waits for
 * Guardar cambios.
 */
export default function TaskListFormScreen() {
  const { t } = useTranslation(["tasks", "common"]);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEdit = !!id;
  const navigation = useNavigation();
  const { save, remove } = useTaskListMutations();
  const [form, setForm] = useState<TaskListInput>(emptyForm);
  const [step, setStep] = useState<ListFormStep>(isEdit ? "review" : "what");
  /** A step opened from the review goes back to it instead of moving on. */
  const [returnToReview, setReturnToReview] = useState(false);
  const [error, setError] = useState<string | undefined>();
  /** The form as loaded (or empty), to tell whether anything changed. */
  const [initial, setInitial] = useState(() => JSON.stringify(emptyForm()));
  const leaving = useRef(false);
  /** The navigation held back while the discard dialog is open. */
  const pendingLeave = useRef<any>(null);
  const [showDiscard, setShowDiscard] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  /** The steps as they were when Ordenar pasos opened; set while reordering. */
  const [reorderFrom, setReorderFrom] = useState<TaskListStep[] | null>(null);
  const reordering = !!reorderFrom;
  const scrollRef = useRef<ScrollView>(null);
  const moreSheetRef = useRef<BottomSheetMethods>(null);
  const renameSheetRef = useRef<TextFieldBottomSheetRef>(null);
  const stepSheetRef = useRef<StepSheetRef>(null);
  const insets = useSafeAreaInsets();

  const listQuery = useQuery({
    queryKey: [TASKS_QUERY_KEY, "list-detail", id],
    queryFn: () => TasksService.getList(id!),
    enabled: isEdit,
  });

  useEffect(() => {
    const list = listQuery.data;
    if (!list) return;
    const loaded: TaskListInput = {
      name: list.name,
      frequency: list.frequency,
      weekdays: list.weekdays ?? WEEKDAYS,
      weekday: list.weekday ?? 7,
      monthDay: list.monthDay ?? -1,
      dueTime: list.dueTime,
      remind: list.remind,
      isActive: list.isActive,
      roles: list.roles,
      userIds: list.users.map((u) => u.id),
      items: list.items.map((item) => ({
        id: item.id,
        text: item.text,
        hint: item.hint,
        valueType: item.valueType,
      })),
    };
    setInitial(JSON.stringify(loaded));
    setForm(loaded);
  }, [listQuery.data]);

  const editingReview = isEdit && step === "review" && !reordering;
  const listName = form.name.trim();

  useLayoutEffect(() => {
    navigation.setOptions({
      title: reordering
        ? t("form.reorderSteps")
        : isEdit
          ? listName
          : t("lists.new"),
      headerRight: reordering
        ? () => (
            <Button
              size="small"
              label={t("form.done")}
              onPress={() => {
                animateLayout();
                setReorderFrom(null);
              }}
            />
          )
        : editingReview && listQuery.data
          ? () => (
              <IconButtonGroup
                items={[
                  {
                    icon: "plus",
                    accessibilityLabel: t("form.addStep"),
                    onPress: () => stepSheetRef.current?.present(),
                  },
                  {
                    icon: "ellipsis-vertical",
                    accessibilityLabel: t("common:actions.more"),
                    onPress: () => moreSheetRef.current?.present(),
                  },
                ]}
              />
            )
          : undefined,
    });
  }, [
    navigation,
    isEdit,
    t,
    reordering,
    editingReview,
    listName,
    listQuery.data,
  ]);

  const set = (changes: Partial<TaskListInput>) => {
    setError(undefined);
    setForm((current) => ({ ...current, ...changes }));
  };

  const goTo = (next: ListFormStep) => {
    // Let go of the field first: a focused input that unmounts with the step
    // leaves Android's Back key stuck on it.
    Keyboard.dismiss();
    animateLayout();
    setError(undefined);
    setStep(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  /** The message for what's missing in a step, if anything. */
  const problemIn = (part: ListFormStep): string | undefined => {
    if (part === "what") {
      if (!form.name.trim()) return t("form.nameRequired");
      if (!form.items.some((item) => item.text.trim()))
        return t("form.stepsRequired");
    }
    if (part === "who" && !form.roles.length && !form.userIds.length)
      return t("form.whoRequired");
    if (
      part === "when" &&
      form.frequency === TaskFrequency.DAILY &&
      !form.weekdays?.length
    )
      return t("form.daysRequired");
    return undefined;
  };

  const next = () => {
    const problem = problemIn(step);
    if (problem) return setError(problem);
    if (returnToReview) {
      setReturnToReview(false);
      return goTo("review");
    }
    goTo(LIST_FORM_STEPS[LIST_FORM_STEPS.indexOf(step) + 1]);
  };

  const editPart = (part: Exclude<ListFormStep, "review">) => {
    setReturnToReview(true);
    goTo(part);
  };

  const submit = () => {
    const missing = (["what", "who", "when"] as const).find((part) =>
      problemIn(part),
    );
    // Editing, the name and steps are fixed right here on the review.
    if (missing === "what" && isEdit) return setError(problemIn(missing));
    if (missing) {
      setReturnToReview(true);
      goTo(missing);
      return setError(problemIn(missing));
    }
    const items = form.items
      .map((item) => ({ ...item, text: item.text.trim() }))
      .filter((item) => item.text);
    save.mutate(
      { id, input: { ...form, name: form.name.trim(), items } },
      {
        onSuccess: () => {
          leaving.current = true;
          router.back();
        },
      },
    );
  };

  /** The dialog stays open (loading) until the list is gone. */
  const deleteList = () =>
    id &&
    remove.mutate(id, {
      onSuccess: () => {
        setShowDelete(false);
        leaving.current = true;
        router.back();
      },
    });

  const startReorder = () => {
    moreSheetRef.current?.dismiss();
    animateLayout();
    setError(undefined);
    setReorderFrom(form.items);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  /** Goes one step back inside the form; false when there's nowhere to go. */
  const stepBack = () => {
    // Leaving Ordenar pasos without Listo puts the steps back.
    if (reorderFrom) {
      animateLayout();
      set({ items: reorderFrom });
      setReorderFrom(null);
      return true;
    }
    if (step !== "review" && returnToReview) {
      setReturnToReview(false);
      goTo("review");
      return true;
    }
    const index = LIST_FORM_STEPS.indexOf(step);
    if (!isEdit && index > 0) {
      goTo(LIST_FORM_STEPS[index - 1]);
      return true;
    }
    return false;
  };
  const stepBackRef = useRef(stepBack);
  stepBackRef.current = stepBack;

  // Android Back walks the steps back first (like onboarding).
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () =>
      stepBackRef.current(),
    );
    return () => sub.remove();
  }, []);

  // The header arrow walks the steps back too, and leaving asks before
  // throwing away changes.
  useEffect(() => {
    const unsubscribe = navigation.addListener("beforeRemove", (e) => {
      if (leaving.current) return;
      if (stepBackRef.current()) return e.preventDefault();
      if (JSON.stringify(form) === initial) return;
      e.preventDefault();
      pendingLeave.current = e.data.action;
      setShowDiscard(true);
    });
    return unsubscribe;
  }, [navigation, form, initial]);

  const discard = () => {
    setShowDiscard(false);
    leaving.current = true;
    if (pendingLeave.current) navigation.dispatch(pendingLeave.current);
  };

  if (isEdit && listQuery.isLoading)
    return (
      <ScreenLayout style={tw`px-4 gap-3`}>
        <Skeleton style={tw`h-20 rounded-md`} />
        <Skeleton style={tw`h-20 rounded-md`} />
        <Skeleton style={tw`h-32 rounded-md`} />
      </ScreenLayout>
    );

  if (isEdit && listQuery.isError && !listQuery.data)
    return (
      <ScreenLayout style={tw`px-4 py-10 items-center gap-3`}>
        <ThemedText type="body1" style={tw`text-center`}>
          {t("errors.list")}
        </ThemedText>
        <Button
          variant="outline"
          leftIcon="refresh-cw"
          label={t("today.retry")}
          onPress={() => listQuery.refetch()}
        />
      </ScreenLayout>
    );

  const index = LIST_FORM_STEPS.indexOf(step);
  const total = LIST_FORM_STEPS.length;
  const onReview = step === "review";
  const showBack = !isEdit && !returnToReview && index > 0;
  const dirty = JSON.stringify(form) !== initial;
  // Editing, Guardar cambios shows up once something changed.
  const showFooter = !reordering && (!editingReview || dirty || !!error);

  return (
    <KeyboardAvoidingView
      style={tw`flex-1`}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScreenLayout width="form" style={tw`flex-1`}>
        {!isEdit && (
          <ThemedView style={tw`px-4 pt-1 gap-2`}>
            <ThemedText
              type="small"
              style={tw`text-gray-500`}
              accessibilityLiveRegion="polite"
            >
              {t("form.progress", { n: index + 1, total })}
            </ThemedText>
            <ProgressBar progress={(index + 1) / total} height={1} />
          </ThemedView>
        )}

        <ScrollViewContainer
          ref={scrollRef}
          contentContainerStyle={tw`px-4 pt-4 pb-8 gap-6`}
          keyboardShouldPersistTaps="handled"
        >
          {!editingReview && !reordering && (
            <ThemedText type="h3" accessibilityRole="header">
              {t(STEP_TITLE[step])}
            </ThemedText>
          )}

          {reordering ? (
            <ReorderableSteps
              steps={form.items}
              onChange={(items) => set({ items })}
            />
          ) : (
            <>
              {step === "what" && (
                <WhatStep form={form} set={set} autoFocus={!form.name} />
              )}
              {step === "who" && <WhoStep form={form} set={set} />}
              {step === "when" && <WhenStep form={form} set={set} />}
              {onReview && (
                <ReviewStep
                  form={form}
                  set={set}
                  isEdit={isEdit}
                  onEdit={editPart}
                  onPressStep={(item, at) =>
                    stepSheetRef.current?.present(item, at)
                  }
                />
              )}
            </>
          )}
        </ScrollViewContainer>

        {showFooter && (
          <ThemedView
            style={[
              tw`px-4 pt-3 gap-2 border-t border-divider`,
              { paddingBottom: insets.bottom + 12 },
            ]}
          >
            {error && (
              <ThemedText
                type="small"
                style={tw`text-red-700`}
                accessibilityLiveRegion="assertive"
              >
                {error}
              </ThemedText>
            )}
            <ThemedView style={tw`flex-row items-center gap-3`}>
              {showBack && (
                <Button
                  variant="text"
                  label={t("common:actions.back")}
                  onPress={() => goTo(LIST_FORM_STEPS[index - 1])}
                />
              )}
              <ThemedView style={tw`flex-1`}>
                {onReview ? (
                  <Button
                    label={isEdit ? t("form.saveChanges") : t("form.create")}
                    loading={save.isPending}
                    onPress={submit}
                  />
                ) : (
                  <Button
                    label={
                      returnToReview
                        ? t("form.backToReview")
                        : t("common:actions.next")
                    }
                    onPress={next}
                  />
                )}
              </ThemedView>
            </ThemedView>
          </ThemedView>
        )}
      </ScreenLayout>

      {isEdit && (
        <>
          <StepSheet
            ref={stepSheetRef}
            onSubmit={(item, at) =>
              set({ items: withStep(form.items, item, at) })
            }
            onRemove={(at) =>
              set({ items: form.items.filter((_, i) => i !== at) })
            }
          />

          <ThemedBottomSheetModal ref={moreSheetRef} enablePanDownToClose>
            <ActionsBottomSheet
              title={listName}
              items={[
                ...(form.items.length > 1
                  ? [
                      {
                        icon: "arrow-up-down" as const,
                        label: t("form.reorderSteps"),
                        onPress: startReorder,
                      },
                    ]
                  : []),
                {
                  icon: "pencil",
                  label: t("form.rename"),
                  onPress: () => {
                    moreSheetRef.current?.dismiss();
                    renameSheetRef.current?.present();
                  },
                },
                {
                  icon: form.isActive ? "pause" : "play",
                  label: form.isActive ? t("form.pause") : t("form.resume"),
                  onPress: () => {
                    moreSheetRef.current?.dismiss();
                    set({ isActive: !form.isActive });
                  },
                },
                {
                  icon: "trash",
                  label: t("form.delete"),
                  color: "text-red-600",
                  onPress: () => {
                    moreSheetRef.current?.dismiss();
                    setShowDelete(true);
                  },
                },
              ]}
            />
          </ThemedBottomSheetModal>

          <TextFieldBottomSheet
            ref={renameSheetRef}
            title={t("form.rename")}
            value={form.name}
            placeholder={t("form.namePlaceholder")}
            maxLength={80}
            requiredMessage={t("form.nameRequired")}
            submitLabel={t("form.done")}
            onSubmit={async (name) => set({ name: name.trim() })}
          />
        </>
      )}

      <DialogModal
        visible={showDelete}
        title={t("form.deleteTitle")}
        message={t("form.deleteMessage")}
        confirmLabel={t("form.delete")}
        confirmVariant="destructive"
        loading={remove.isPending}
        onConfirm={deleteList}
        onCancel={() => setShowDelete(false)}
      />

      <DialogModal
        visible={showDiscard}
        title={t("form.discardConfirm")}
        message={t("form.discardMessage")}
        confirmLabel={t("form.discard")}
        cancelLabel={t("form.keepEditing")}
        confirmVariant="destructive"
        onConfirm={discard}
        onCancel={() => {
          setShowDiscard(false);
          pendingLeave.current = null;
        }}
      />
    </KeyboardAvoidingView>
  );
}
