import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import {
  BottomSheetScrollView,
  type BottomSheetMethods,
} from "@expo/ui/community/bottom-sheet";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import tw from "@/presentation/theme/lib/tailwind";
import { ThemedBottomSheetModal } from "@/presentation/theme/components/themed-bottom-sheet-modal";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import Button from "@/presentation/theme/components/button";
import Checkbox from "@/presentation/theme/components/checkbox";
import Skeleton from "@/presentation/theme/components/skeleton";
import { useTaskListMutations, useTaskTemplates } from "../hooks/useTasks";
import { whoLabel } from "../format";

export interface SuggestedListsSheetRef {
  present: () => void;
}

/**
 * "Listas sugeridas": ready-made opening, closing and cleaning lists per
 * role. All start ticked; one tap creates the ones left ticked.
 */
const SuggestedListsSheet = forwardRef<SuggestedListsSheetRef>((_, ref) => {
  const { t } = useTranslation("tasks");
  const sheetRef = useRef<BottomSheetMethods>(null);
  const [opened, setOpened] = useState(false);
  const templates = useTaskTemplates(opened);
  const { fromTemplates } = useTaskListMutations();
  /** Null until the user changes something: then everything counts as ticked. */
  const [picked, setPicked] = useState<string[] | null>(null);
  const selected = picked ?? templates.data?.map((tpl) => tpl.key) ?? [];

  useImperativeHandle(ref, () => ({
    present: () => {
      setOpened(true);
      setPicked(null);
      sheetRef.current?.present();
    },
  }));

  const create = () =>
    fromTemplates.mutate(selected, {
      onSuccess: () => sheetRef.current?.dismiss(),
    });

  return (
    <ThemedBottomSheetModal ref={sheetRef} enablePanDownToClose>
      <BottomSheetScrollView contentContainerStyle={tw`px-4 pb-6 pt-2 gap-3`}>
        <ThemedText type="h3">{t("lists.suggested")}</ThemedText>
        <ThemedText type="body2" style={tw`text-gray-500`}>
          {t("lists.suggestedDescription")}
        </ThemedText>

        {templates.isLoading && <Skeleton style={tw`h-48 rounded-md`} />}
        {templates.isError && (
          <ThemedText type="body2" style={tw`text-red-700`}>
            {t("lists.suggestedError")}
          </ThemedText>
        )}

        {templates.data?.map((tpl) => (
          <Checkbox
            key={tpl.key}
            value={selected.includes(tpl.key)}
            onValueChange={(on) =>
              setPicked(
                on
                  ? [...selected, tpl.key]
                  : selected.filter((key) => key !== tpl.key),
              )
            }
            label={tpl.name}
            trailing={
              <ThemedText
                type="small"
                style={tw`text-gray-500 text-right shrink`}
              >
                {whoLabel(t, tpl.roles, [])} ·{" "}
                {t("lists.steps", { count: tpl.items.length })}
              </ThemedText>
            }
          />
        ))}

        {!!templates.data?.length && (
          <ThemedText type="small" style={tw`text-gray-500`}>
            {t("lists.editLater")}
          </ThemedText>
        )}

        <Button
          style={tw`mt-2`}
          label={
            selected.length
              ? t("lists.createSelected", { count: selected.length })
              : t("lists.pickOne")
          }
          disabled={!selected.length || !templates.data}
          loading={fromTemplates.isPending}
          onPress={create}
        />
      </BottomSheetScrollView>
    </ThemedBottomSheetModal>
  );
});

SuggestedListsSheet.displayName = "SuggestedListsSheet";
export default SuggestedListsSheet;
