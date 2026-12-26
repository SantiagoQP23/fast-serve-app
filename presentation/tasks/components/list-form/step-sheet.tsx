import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import {
  BottomSheetView,
  type BottomSheetMethods,
} from "@expo/ui/community/bottom-sheet";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { TaskListStep, TaskValueType } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import { ThemedBottomSheetModal } from "@/presentation/theme/components/themed-bottom-sheet-modal";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import TextInput from "@/presentation/theme/components/text-input";
import Chip from "@/presentation/theme/components/chip";
import Button from "@/presentation/theme/components/button";
import { VALUE_ICONS, VALUE_TYPES } from "./constants";

export interface StepSheetRef {
  /** Opens with the step at `index` to edit it, or empty to add a new one. */
  present: (step?: TaskListStep, index?: number) => void;
}

interface StepSheetProps {
  /** `index` is undefined for a new step. */
  onSubmit: (step: TaskListStep, index?: number) => void;
  onRemove: (index: number) => void;
}

const emptyStep = (): TaskListStep => ({
  text: "",
  valueType: TaskValueType.NONE,
});

/**
 * Adds or edits one step of a list: what to do and what it asks for when
 * ticked. Changes stay in the list form until it saves.
 */
const StepSheet = forwardRef<StepSheetRef, StepSheetProps>(
  ({ onSubmit, onRemove }, ref) => {
    const { t } = useTranslation(["tasks", "common"]);
    const sheetRef = useRef<BottomSheetMethods>(null);
    const [draft, setDraft] = useState<TaskListStep>(emptyStep);
    const [index, setIndex] = useState<number | undefined>();
    const [error, setError] = useState<string | undefined>();
    const isNew = index === undefined;

    useImperativeHandle(ref, () => ({
      present: (step, at) => {
        setDraft(step ? { ...step } : emptyStep());
        setIndex(step ? at : undefined);
        setError(undefined);
        sheetRef.current?.present();
      },
    }));

    const update = (changes: Partial<TaskListStep>) => {
      setError(undefined);
      setDraft((current) => ({ ...current, ...changes }));
    };

    const submit = () => {
      const text = draft.text.trim();
      if (!text) return setError(t("form.stepTextRequired"));
      onSubmit({ ...draft, text }, index);
      sheetRef.current?.dismiss();
    };

    const remove = () => {
      if (index === undefined) return;
      sheetRef.current?.dismiss();
      onRemove(index);
    };

    return (
      <ThemedBottomSheetModal ref={sheetRef} enablePanDownToClose>
        <BottomSheetView style={tw`px-4 pb-6 pt-2 gap-4`}>
          <ThemedText type="h3">
            {isNew ? t("form.newStep") : t("form.editStep")}
          </ThemedText>

          <TextInput
            bottomSheet
            variant="outlined"
            label={t("form.stepText")}
            placeholder={t("form.stepTextPlaceholder")}
            value={draft.text}
            onChangeText={(text) => update({ text })}
            error={error}
            maxLength={160}
            autoFocus={isNew}
            returnKeyType="done"
            submitBehavior="blurAndSubmit"
            onSubmitEditing={submit}
            importantForAutofill="no"
            autoComplete="off"
          />

          <ThemedView style={tw`gap-2`}>
            <ThemedText type="small" style={tw`text-gray-500`}>
              {t("form.stepAsks")}
            </ThemedText>
            <ThemedView style={tw`flex-row flex-wrap gap-2`}>
              {VALUE_TYPES.map((valueType) => (
                <Chip
                  key={valueType}
                  variant="filter"
                  icon={VALUE_ICONS[valueType]}
                  label={t(`form.valueType.${valueType}`)}
                  selected={draft.valueType === valueType}
                  onPress={() => update({ valueType })}
                />
              ))}
            </ThemedView>
          </ThemedView>

          <Button
            label={isNew ? t("form.addStep") : t("common:actions.done")}
            onPress={submit}
          />
          {!isNew && (
            <ThemedView style={tw`items-center`}>
              <Button
                label={t("form.removeStep")}
                leftIcon="trash-2"
                variant="text"
                size="small"
                onPress={remove}
              />
            </ThemedView>
          )}
        </BottomSheetView>
      </ThemedBottomSheetModal>
    );
  },
);

StepSheet.displayName = "StepSheet";
export default StepSheet;
