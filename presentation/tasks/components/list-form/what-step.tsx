import { useRef } from "react";
import { Pressable } from "react-native";
import {
  NestedReorderableList,
  reorderItems,
  useReorderableDrag,
} from "react-native-reorderable-list";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { TaskListStep } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import { typography } from "@/constants/theme";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import TextInput from "@/presentation/theme/components/text-input";
import Button from "@/presentation/theme/components/button";
import Icon from "@/presentation/theme/components/icon";
import { DetailCard } from "@/presentation/theme/components/detail-card";
import StepSheet, { StepSheetRef } from "./step-sheet";
import { ListFormStepProps, VALUE_ICONS } from "./constants";

/**
 * Row keys for steps that aren't saved yet (no id). Kept off the step itself
 * because the API rejects unknown fields; an edited step inherits its key.
 */
const draftKeys = new WeakMap<TaskListStep, string>();
let nextDraftKey = 0;
export const stepKey = (step: TaskListStep) => {
  if (step.id) return step.id;
  let key = draftKeys.get(step);
  if (!key) {
    key = `new-${++nextDraftKey}`;
    draftKeys.set(step, key);
  }
  return key;
};

/** The steps with `step` added (no index) or put in place of the one at `index`. */
export const withStep = (
  steps: TaskListStep[],
  step: TaskListStep,
  index?: number,
) => {
  if (index === undefined) return [...steps, step];
  draftKeys.set(step, stepKey(steps[index]));
  return steps.map((item, i) => (i === index ? step : item));
};

/** One step of the list; tapping opens it in the sheet, holding drags it. */
function StepRow({
  step,
  index,
  isLast,
  onPress,
  onMove,
}: {
  step: TaskListStep;
  index: number;
  isLast: boolean;
  onPress?: () => void;
  onMove: (delta: number) => void;
}) {
  const { t } = useTranslation("tasks");
  const drag = useReorderableDrag();
  const asks = t(`form.valueTypeSummary.${step.valueType}`);

  return (
    <Pressable
      onPress={onPress}
      onLongPress={drag}
      delayLongPress={200}
      accessibilityRole="button"
      accessibilityLabel={`${index + 1}. ${step.text}, ${asks}`}
      accessibilityActions={[
        ...(index === 0
          ? []
          : [
              { name: "moveUp", label: t("form.moveStepUp", { n: index + 1 }) },
            ]),
        ...(isLast
          ? []
          : [
              {
                name: "moveDown",
                label: t("form.moveStepDown", { n: index + 1 }),
              },
            ]),
      ]}
      onAccessibilityAction={(event) =>
        onMove(event.nativeEvent.actionName === "moveUp" ? -1 : 1)
      }
      style={({ pressed }) =>
        tw.style(
          "flex-row items-center gap-3 py-3 min-h-14",
          !isLast && "border-b border-divider",
          pressed && "opacity-70",
        )
      }
    >
      <ThemedText
        type="small"
        style={[
          tw`w-5 text-gray-500 text-right`,
          { fontVariant: ["tabular-nums"] },
        ]}
      >
        {index + 1}
      </ThemedText>
      <ThemedView style={tw`flex-1 gap-0.5 bg-transparent`}>
        <ThemedText style={{ fontFamily: typography.medium }} numberOfLines={2}>
          {step.text}
        </ThemedText>
        <ThemedView style={tw`flex-row items-center gap-1 bg-transparent`}>
          <Icon
            name={VALUE_ICONS[step.valueType]}
            size={14}
            color={tw.color("gray-500")}
          />
          <ThemedText type="small" style={tw`text-gray-500`}>
            {asks}
          </ThemedText>
        </ThemedView>
      </ThemedView>
      <Icon name="grip-vertical" size={20} color={tw.color("gray-400")} />
    </Pressable>
  );
}

/**
 * The steps in a card, in order: tapping one opens it (when `onPressStep` is
 * given), holding one drags it. Needs a ScrollViewContainer around it.
 */
export function ReorderableSteps({
  steps,
  onChange,
  onPressStep,
}: {
  steps: TaskListStep[];
  onChange: (steps: TaskListStep[]) => void;
  onPressStep?: (step: TaskListStep, index: number) => void;
}) {
  const moveStep = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    onChange(reorderItems(steps, index, target));
  };

  return (
    <DetailCard style={tw`py-1`}>
      <NestedReorderableList
        data={steps}
        keyExtractor={stepKey}
        scrollEnabled={false}
        onReorder={({ from, to }) => onChange(reorderItems(steps, from, to))}
        renderItem={({ item: step, index }) => (
          <StepRow
            step={step}
            index={index}
            isLast={index === steps.length - 1}
            onPress={onPressStep && (() => onPressStep(step, index))}
            onMove={(delta) => moveStep(index, delta)}
          />
        )}
      />
    </DetailCard>
  );
}

/**
 * Step 1: what the list is called and the steps people tick, in order. Each
 * step is added and edited in its own sheet; holding a row reorders it.
 */
export default function WhatStep({
  form,
  set,
  autoFocus,
}: ListFormStepProps & { autoFocus?: boolean }) {
  const { t } = useTranslation(["tasks", "common"]);
  const sheetRef = useRef<StepSheetRef>(null);
  const steps = form.items;

  return (
    <ThemedView style={tw`gap-6`}>
      <TextInput
        variant="outlined"
        label={t("form.name")}
        placeholder={t("form.namePlaceholder")}
        value={form.name}
        onChangeText={(name) => set({ name })}
        maxLength={80}
        autoFocus={autoFocus}
        returnKeyType="done"
        importantForAutofill="no"
        autoComplete="off"
      />

      <ThemedView style={tw`gap-3`}>
        <ThemedText type="small" style={tw`text-gray-500`}>
          {t("form.steps")}
        </ThemedText>
        {steps.length > 0 ? (
          <ReorderableSteps
            steps={steps}
            onChange={(items) => set({ items })}
            onPressStep={(step, index) =>
              sheetRef.current?.present(step, index)
            }
          />
        ) : (
          <ThemedText type="body2" style={tw`text-gray-500`}>
            {t("form.noSteps")}
          </ThemedText>
        )}
        {steps.length > 1 && (
          <ThemedText type="small" style={tw`text-gray-500`}>
            {t("form.reorderHint")}
          </ThemedText>
        )}
        <Button
          variant="outline"
          leftIcon="plus"
          label={t("form.addStep")}
          onPress={() => sheetRef.current?.present()}
        />
      </ThemedView>

      <StepSheet
        ref={sheetRef}
        onSubmit={(step, index) => set({ items: withStep(steps, step, index) })}
        onRemove={(index) =>
          set({ items: steps.filter((_, i) => i !== index) })
        }
      />
    </ThemedView>
  );
}
