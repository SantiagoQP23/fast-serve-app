import { Pressable } from "react-native";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { TaskListStep, TaskValueType } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import Icon from "@/presentation/theme/components/icon";
import Label from "@/presentation/theme/components/label";
import Chip from "@/presentation/theme/components/chip";
import { useUsers } from "@/presentation/users/hooks/useUsers";
import { scheduleLabel, whoLabel } from "../../format";
import { ListFormStep, ListFormStepProps, VALUE_ICONS } from "./constants";

interface ReviewStepProps extends ListFormStepProps {
  isEdit: boolean;
  onEdit: (step: Exclude<ListFormStep, "review">) => void;
  /** Editing: tapping a step opens it in the step sheet. */
  onPressStep?: (step: TaskListStep, index: number) => void;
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

/** The steps, numbered, with what each asks for when ticked. */
function StepLines({
  steps,
  onPress,
}: {
  steps: TaskListStep[];
  onPress?: (step: TaskListStep, index: number) => void;
}) {
  const { t } = useTranslation("tasks");
  return (
    <ThemedView style={tw`gap-1 mt-1`}>
      {steps.map((item, index) => (
        <Pressable
          key={item.id ?? `new-${index}`}
          disabled={!onPress}
          onPress={() => onPress?.(item, index)}
          accessibilityRole={onPress ? "button" : undefined}
          accessibilityHint={onPress ? t("form.editStep") : undefined}
          style={({ pressed }) => [
            tw`flex-row items-center gap-2`,
            onPress && tw`py-2 min-h-11`,
            pressed && tw`opacity-70`,
          ]}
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
        </Pressable>
      ))}
    </ThemedView>
  );
}

/**
 * Step 4: everything at a glance before saving. Editing, it's the list's own
 * screen: the name lives in the header, when and who are chips under it that
 * open their step, and the steps open one by one.
 */
export default function ReviewStep({
  form,
  isEdit,
  onEdit,
  onPressStep,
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

  const who = whoLabel(t, form.roles, people);
  const schedule = scheduleLabel(t, form);

  if (isEdit)
    return (
      <ThemedView style={tw`gap-6`}>
        <ThemedView style={tw`flex-row flex-wrap items-center gap-2`}>
          {!form.isActive && (
            <Label size="small" color="outline" text={t("lists.inactive")} />
          )}
          <Chip
            variant="assist"
            icon="repeat"
            label={schedule}
            accessibilityHint={t("form.editPart", { part: t("form.stepWhen") })}
            onPress={() => onEdit("when")}
          />
          <Chip
            variant="assist"
            icon="users"
            label={who || t("form.stepWho")}
            accessibilityHint={t("form.editPart", { part: t("form.stepWho") })}
            onPress={() => onEdit("who")}
          />
        </ThemedView>

        <ThemedView>
          <ThemedText type="small" style={tw`text-gray-500`}>
            {t("lists.steps", { count: steps.length })}
          </ThemedText>
          {steps.length ? (
            <StepLines steps={steps} onPress={onPressStep} />
          ) : (
            <ThemedText type="body2" style={tw`text-gray-500 mt-1`}>
              {t("form.noSteps")}
            </ThemedText>
          )}
        </ThemedView>
      </ThemedView>
    );

  return (
    <ThemedView>
      <ReviewRow title={t("form.stepWhat")} onPress={() => onEdit("what")}>
        <ThemedText type="body1">{form.name.trim()}</ThemedText>
        <ThemedText type="body2" style={tw`text-gray-500`}>
          {t("lists.steps", { count: steps.length })}
        </ThemedText>
        <StepLines steps={steps} />
      </ReviewRow>

      <ReviewRow title={t("form.stepWho")} onPress={() => onEdit("who")}>
        <ThemedText type="body1">{who}</ThemedText>
      </ReviewRow>

      <ReviewRow title={t("form.stepWhen")} onPress={() => onEdit("when")}>
        <ThemedText type="body1">{schedule}</ThemedText>
        {!!form.dueTime && form.remind && (
          <ThemedText type="body2" style={tw`text-gray-500`}>
            {t("form.remind")}
          </ThemedText>
        )}
      </ReviewRow>
    </ThemedView>
  );
}
