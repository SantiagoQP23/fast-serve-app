import { Pressable } from "react-native";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { TaskValueType } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import Button from "@/presentation/theme/components/button";
import Icon from "@/presentation/theme/components/icon";
import Switch from "@/presentation/theme/components/switch";
import { useUsers } from "@/presentation/users/hooks/useUsers";
import { scheduleLabel, whoLabel } from "../../format";
import { ListFormStep, ListFormStepProps, VALUE_ICONS } from "./constants";

interface ReviewStepProps extends ListFormStepProps {
  isEdit: boolean;
  onEdit: (step: Exclude<ListFormStep, "review">) => void;
  onDelete?: () => void;
  deleting?: boolean;
}

/** One part of the list; tapping it opens that step. */
function ReviewRow({
  title,
  onPress,
  children,
}: {
  title: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation("tasks");
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={t("form.editPart", { part: title })}
      style={({ pressed }) => [
        tw`flex-row items-start gap-3 py-4 border-b border-divider`,
        pressed && tw`opacity-70`,
      ]}
    >
      <ThemedView style={tw`flex-1 gap-1`}>
        <ThemedText type="small" style={tw`text-gray-500`}>
          {title}
        </ThemedText>
        {children}
      </ThemedView>
      <Icon
        name="chevron-right"
        size={18}
        color={tw.color("icon")}
        style={tw`mt-5`}
      />
    </Pressable>
  );
}

/** Step 4: everything at a glance before saving. */
export default function ReviewStep({
  form,
  set,
  isEdit,
  onEdit,
  onDelete,
  deleting,
}: ReviewStepProps) {
  const { t } = useTranslation("tasks");
  const { users } = useUsers();
  const people = users
    .filter((u) => form.userIds.includes(u.id))
    .map((u) => ({
      name:
        [u.person?.firstName, u.person?.lastName].filter(Boolean).join(" ") ||
        u.username,
    }));
  const steps = form.items.filter((item) => item.text.trim());

  return (
    <ThemedView>
      <ReviewRow title={t("form.stepWhat")} onPress={() => onEdit("what")}>
        <ThemedText type="body1">{form.name.trim()}</ThemedText>
        <ThemedText type="body2" style={tw`text-gray-500`}>
          {t("lists.steps", { count: steps.length })}
        </ThemedText>
        <ThemedView style={tw`gap-1 mt-1`}>
          {steps.map((item, index) => (
            <ThemedView
              key={item.id ?? `new-${index}`}
              style={tw`flex-row items-center gap-2`}
            >
              <ThemedText type="body2" style={tw`text-gray-500 w-5`}>
                {index + 1}
              </ThemedText>
              <ThemedText type="body1" style={tw`flex-1`}>
                {item.text.trim()}
              </ThemedText>
              {item.valueType !== TaskValueType.NONE && (
                <Icon
                  name={VALUE_ICONS[item.valueType]}
                  size={16}
                  color={tw.color("icon")}
                  accessibilityLabel={t(`form.valueTypeSummary.${item.valueType}`)}
                />
              )}
            </ThemedView>
          ))}
        </ThemedView>
      </ReviewRow>

      <ReviewRow title={t("form.stepWho")} onPress={() => onEdit("who")}>
        <ThemedText type="body1">{whoLabel(t, form.roles, people)}</ThemedText>
      </ReviewRow>

      <ReviewRow title={t("form.stepWhen")} onPress={() => onEdit("when")}>
        <ThemedText type="body1">{scheduleLabel(t, form)}</ThemedText>
        {!!form.dueTime && form.remind && (
          <ThemedText type="body2" style={tw`text-gray-500`}>
            {t("form.remind")}
          </ThemedText>
        )}
      </ReviewRow>

      {isEdit && (
        <ThemedView style={tw`gap-1 py-4`}>
          <Switch
            label={t("form.active")}
            value={form.isActive ?? true}
            onValueChange={(isActive) => set({ isActive })}
          />
          <ThemedText type="small" style={tw`text-gray-500`}>
            {t("form.activeDescription")}
          </ThemedText>
        </ThemedView>
      )}

      {isEdit && onDelete && (
        <Button
          style={tw`mt-4`}
          variant="destructive"
          label={t("form.delete")}
          loading={deleting}
          onPress={onDelete}
        />
      )}
    </ThemedView>
  );
}
