import { useMemo, useRef, useState } from "react";
import {
  BottomSheetView,
  type BottomSheetMethods,
} from "@expo/ui/community/bottom-sheet";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { TaskFrequency } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import Chip from "@/presentation/theme/components/chip";
import Switch from "@/presentation/theme/components/switch";
import Select from "@/presentation/theme/components/select";
import Button from "@/presentation/theme/components/button";
import { ThemedBottomSheetModal } from "@/presentation/theme/components/themed-bottom-sheet-modal";
import TimeWheelPicker from "@/presentation/theme/components/time-wheel-picker";
import { weekdayName } from "../../format";
import { fromMinutes, toMinutes } from "../../time";
import { ListFormStepProps, WEEKDAYS, toggleIn } from "./constants";

const Group = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <ThemedView style={tw`gap-2`}>
    <ThemedText type="small" style={tw`text-gray-500`}>
      {title}
    </ThemedText>
    {children}
  </ThemedView>
);

/** Step 2: how often, which days and by what time. */
export default function WhenStep({ form, set }: ListFormStepProps) {
  const { t } = useTranslation("tasks");
  // The wheel lives in a sheet: its columns are lists, and a list can't sit
  // inside the form's scroll view. It only commits on "Listo".
  const timeSheetRef = useRef<BottomSheetMethods>(null);
  const [pendingTime, setPendingTime] = useState(form.dueTime ?? "10:00");
  /** Bumped on every opening so the wheel starts from the saved time. */
  const [opened, setOpened] = useState(0);

  const pickTime = () => {
    setPendingTime(form.dueTime ?? "10:00");
    setOpened((n) => n + 1);
    timeSheetRef.current?.present();
  };

  const monthDays = useMemo(
    () => [
      { label: t("form.lastDay"), value: -1 },
      ...Array.from({ length: 31 }, (_, i) => ({
        label: t("form.day", { day: i + 1 }),
        value: i + 1,
      })),
    ],
    [t],
  );

  return (
    <ThemedView style={tw`gap-6`}>
      <Group title={t("form.frequency")}>
        <ThemedView style={tw`flex-row flex-wrap gap-2`}>
          {Object.values(TaskFrequency).map((frequency) => (
            <Chip
              key={frequency}
              variant="filter"
              label={t(`frequency.${frequency}`)}
              selected={form.frequency === frequency}
              onPress={() => set({ frequency })}
            />
          ))}
        </ThemedView>
      </Group>

      {form.frequency === TaskFrequency.DAILY && (
        <Group title={t("form.days")}>
          <ThemedView style={tw`flex-row flex-wrap gap-2`}>
            {WEEKDAYS.map((day) => (
              <Chip
                key={day}
                variant="filter"
                label={weekdayName(t, day, "abbr")}
                selected={!!form.weekdays?.includes(day)}
                onPress={() =>
                  set({
                    weekdays: toggleIn(form.weekdays ?? [], day).sort(),
                  })
                }
              />
            ))}
          </ThemedView>
        </Group>
      )}

      {form.frequency === TaskFrequency.WEEKLY && (
        <Group title={t("form.dueDay")}>
          <ThemedView style={tw`flex-row flex-wrap gap-2`}>
            {WEEKDAYS.map((day) => (
              <Chip
                key={day}
                variant="filter"
                label={weekdayName(t, day, "abbr")}
                selected={form.weekday === day}
                onPress={() => set({ weekday: day })}
              />
            ))}
          </ThemedView>
        </Group>
      )}

      {form.frequency === TaskFrequency.MONTHLY && (
        <Select
          variant="outlined"
          label={t("form.monthDay")}
          options={monthDays}
          value={form.monthDay ?? -1}
          onChange={(value) => set({ monthDay: Number(value) })}
        />
      )}

      <Group title={t("form.dueTime")}>
        <ThemedView style={tw`flex-row flex-wrap gap-2`}>
          <Chip
            variant="filter"
            label={t("form.noDueTime")}
            selected={!form.dueTime}
            onPress={() => set({ dueTime: null })}
          />
          <Chip
            variant="filter"
            icon="clock"
            label={form.dueTime ?? t("form.setDueTime")}
            selected={!!form.dueTime}
            onPress={pickTime}
            accessibilityHint={form.dueTime ? t("form.changeTime") : undefined}
          />
        </ThemedView>
      </Group>

      {form.dueTime && (
        <ThemedView style={tw`gap-1`}>
          <Switch
            label={t("form.remind")}
            value={form.remind ?? true}
            onValueChange={(remind) => set({ remind })}
          />
          <ThemedText type="small" style={tw`text-gray-500`}>
            {t("form.remindDescription")}
          </ThemedText>
        </ThemedView>
      )}

      <ThemedBottomSheetModal ref={timeSheetRef} enablePanDownToClose>
        <BottomSheetView style={tw`px-4 pb-6`}>
          <ThemedText type="h3" style={tw`mb-4`}>
            {t("form.pickTime")}
          </ThemedText>
          <TimeWheelPicker
            key={opened}
            value={toMinutes(pendingTime)}
            onChange={(minutes) => setPendingTime(fromMinutes(minutes))}
            minMinutes={0}
            maxMinutes={23 * 60 + 59}
            hoursUnit="h"
            minutesUnit="min"
          />
          <Button
            style={tw`mt-6`}
            label={t("form.done")}
            onPress={() => {
              set({ dueTime: pendingTime });
              timeSheetRef.current?.dismiss();
            }}
          />
        </BottomSheetView>
      </ThemedBottomSheetModal>
    </ThemedView>
  );
}
