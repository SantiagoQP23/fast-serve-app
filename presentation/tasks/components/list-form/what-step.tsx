import { useEffect, useRef } from "react";
import type { TextInput as RNTextInput } from "react-native";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { TaskListStep, TaskValueType } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import TextInput from "@/presentation/theme/components/text-input";
import Chip from "@/presentation/theme/components/chip";
import Button from "@/presentation/theme/components/button";
import IconButton from "@/presentation/theme/components/icon-button";
import { ListFormStepProps, VALUE_ICONS, VALUE_TYPES } from "./constants";

/**
 * Step 1: what the list is called and the steps people tick, in order, with
 * what each one asks for.
 */
export default function WhatStep({
  form,
  set,
  isEdit,
  autoFocus,
}: ListFormStepProps & { isEdit?: boolean; autoFocus?: boolean }) {
  const { t } = useTranslation(["tasks", "common"]);
  const inputs = useRef<(RNTextInput | null)[]>([]);
  const focusLast = useRef(false);

  useEffect(() => {
    if (!focusLast.current) return;
    focusLast.current = false;
    inputs.current[form.items.length - 1]?.focus();
  }, [form.items.length]);

  const setStep = (index: number, changes: Partial<TaskListStep>) =>
    set({
      items: form.items.map((item, i) =>
        i === index ? { ...item, ...changes } : item,
      ),
    });

  const moveStep = (index: number, delta: number) => {
    const items = [...form.items];
    const [item] = items.splice(index, 1);
    items.splice(index + delta, 0, item);
    set({ items });
  };

  const addStep = () => {
    focusLast.current = true;
    set({
      items: [...form.items, { text: "", valueType: TaskValueType.NONE }],
    });
  };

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
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => inputs.current[0]?.focus()}
        importantForAutofill="no"
        autoComplete="off"
      />

      <ThemedView style={tw`gap-3`}>
        <ThemedText type="small" style={tw`text-gray-500`}>
          {t("form.steps")}
        </ThemedText>
        {isEdit && (
          <ThemedText type="small" style={tw`text-gray-500`}>
            {t("form.editNote")}
          </ThemedText>
        )}
        {form.items.map((item, index) => (
          <ThemedView
            key={item.id ?? `new-${index}`}
            style={tw`gap-2 pb-3 border-b border-divider`}
          >
            <ThemedView style={tw`flex-row items-center gap-1`}>
              <ThemedView style={tw`flex-1`}>
                <TextInput
                  ref={(input: RNTextInput | null) => {
                    inputs.current[index] = input;
                  }}
                  variant="outlined"
                  placeholder={t("form.stepPlaceholder", { n: index + 1 })}
                  value={item.text}
                  onChangeText={(text) => setStep(index, { text })}
                  maxLength={160}
                  returnKeyType="next"
                  importantForAutofill="no"
                  autoComplete="off"
                  onSubmitEditing={() =>
                    index === form.items.length - 1
                      ? item.text.trim() && addStep()
                      : inputs.current[index + 1]?.focus()
                  }
                  submitBehavior="submit"
                />
              </ThemedView>
              <IconButton
                icon="chevron-up"
                disabled={index === 0}
                accessibilityLabel={t("form.moveStepUp", { n: index + 1 })}
                onPress={() => moveStep(index, -1)}
              />
              <IconButton
                icon="chevron-down"
                disabled={index === form.items.length - 1}
                accessibilityLabel={t("form.moveStepDown", { n: index + 1 })}
                onPress={() => moveStep(index, 1)}
              />
              <IconButton
                icon="trash-2"
                disabled={form.items.length === 1}
                accessibilityLabel={t("common:actions.remove")}
                onPress={() =>
                  set({ items: form.items.filter((_, i) => i !== index) })
                }
              />
            </ThemedView>
            <ThemedView style={tw`flex-row flex-wrap gap-2`}>
              {VALUE_TYPES.map((valueType) => (
                <Chip
                  key={valueType}
                  variant="filter"
                  icon={VALUE_ICONS[valueType]}
                  label={t(`form.valueType.${valueType}`)}
                  selected={item.valueType === valueType}
                  onPress={() => setStep(index, { valueType })}
                />
              ))}
            </ThemedView>
          </ThemedView>
        ))}
        <Button
          variant="text"
          leftIcon="plus"
          label={t("form.addStep")}
          style={tw`self-start`}
          onPress={addStep}
        />
      </ThemedView>
    </ThemedView>
  );
}
