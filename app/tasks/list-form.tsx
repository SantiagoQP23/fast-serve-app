import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { Roles } from "@/core/auth/models/user.model";
import {
  TaskFrequency,
  TaskListInput,
  TaskListStep,
  TaskValueType,
} from "@/core/tasks/models/task.model";
import { TasksService } from "@/core/tasks/services/tasks.service";
import tw from "@/presentation/theme/lib/tailwind";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import TextInput from "@/presentation/theme/components/text-input";
import Chip from "@/presentation/theme/components/chip";
import Switch from "@/presentation/theme/components/switch";
import Button from "@/presentation/theme/components/button";
import IconButton from "@/presentation/theme/components/icon-button";
import Select from "@/presentation/theme/components/select";
import Skeleton from "@/presentation/theme/components/skeleton";
import TimeWheelPicker from "@/presentation/theme/components/time-wheel-picker";
import { useUsers } from "@/presentation/users/hooks/useUsers";
import {
  TASKS_QUERY_KEY,
  useTaskListMutations,
} from "@/presentation/tasks/hooks/useTasks";
import { weekdayName } from "@/presentation/tasks/format";
import { fromMinutes, toMinutes } from "@/presentation/tasks/time";

const ROLES = [
  Roles.WAITER,
  Roles.COOK,
  Roles.CASHIER,
  Roles.ADMIN,
  Roles.OWNER,
];
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];
const VALUE_TYPES = [
  TaskValueType.NONE,
  TaskValueType.NUMBER,
  TaskValueType.TEXT,
];
const VALUE_ICONS = { NONE: "check", NUMBER: "hash", TEXT: "type" } as const;

const Section = ({ title }: { title: string }) => (
  <ThemedText type="small" style={tw`text-gray-500 mt-2`}>
    {title}
  </ThemedText>
);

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
  items: [{ text: "", valueType: TaskValueType.NONE }],
});

/** Create or edit a recurring list (owner/admin). */
export default function TaskListFormScreen() {
  const { t } = useTranslation(["tasks", "common"]);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const navigation = useNavigation();
  const { users } = useUsers();
  const { save, remove } = useTaskListMutations();
  const [form, setForm] = useState<TaskListInput>(emptyForm);
  const [error, setError] = useState<string | undefined>();

  const listQuery = useQuery({
    queryKey: [TASKS_QUERY_KEY, "list-detail", id],
    queryFn: () => TasksService.getList(id!),
    enabled: !!id,
  });

  useEffect(() => {
    const list = listQuery.data;
    if (!list) return;
    setForm({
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
    });
  }, [listQuery.data]);

  useLayoutEffect(() => {
    navigation.setOptions({ title: id ? t("lists.edit") : t("lists.new") });
  }, [navigation, id, t]);

  const set = (changes: Partial<TaskListInput>) =>
    setForm((current) => ({ ...current, ...changes }));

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

  const toggleIn = <T,>(list: T[], value: T) =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value];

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

  const submit = () => {
    const items = form.items
      .map((item) => ({ ...item, text: item.text.trim() }))
      .filter((item) => item.text);
    if (!form.name.trim()) return setError(t("form.nameRequired"));
    if (!form.roles.length && !form.userIds.length)
      return setError(t("form.whoRequired"));
    if (form.frequency === TaskFrequency.DAILY && !form.weekdays?.length)
      return setError(t("form.daysRequired"));
    if (!items.length) return setError(t("form.stepsRequired"));
    setError(undefined);
    save.mutate(
      { id, input: { ...form, name: form.name.trim(), items } },
      { onSuccess: () => router.back() },
    );
  };

  const confirmDelete = () =>
    id &&
    Alert.alert(t("form.deleteConfirm"), undefined, [
      { text: t("common:actions.cancel"), style: "cancel" },
      {
        text: t("form.delete"),
        style: "destructive",
        onPress: () => remove.mutate(id, { onSuccess: () => router.back() }),
      },
    ]);

  if (id && listQuery.isLoading)
    return (
      <ScreenLayout style={tw`px-4 gap-3`}>
        <Skeleton style={tw`h-14 rounded-md`} />
        <Skeleton style={tw`h-14 rounded-md`} />
      </ScreenLayout>
    );

  return (
    <KeyboardAvoidingView
      style={tw`flex-1`}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScreenLayout width="form" style={tw`flex-1`}>
        <ScrollView
          contentContainerStyle={tw`px-4 pb-24 gap-3`}
          keyboardShouldPersistTaps="handled"
        >
          <TextInput
            variant="outlined"
            label={t("form.name")}
            placeholder={t("form.namePlaceholder")}
            value={form.name}
            onChangeText={(name) => set({ name })}
            maxLength={80}
          />

          <Section title={t("form.frequency")} />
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

          {form.frequency === TaskFrequency.DAILY && (
            <>
              <Section title={t("form.days")} />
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
            </>
          )}

          {form.frequency === TaskFrequency.WEEKLY && (
            <>
              <Section title={t("form.dueDay")} />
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
            </>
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

          <Section title={t("form.dueTime")} />
          <ThemedView style={tw`flex-row flex-wrap gap-2`}>
            <Chip
              variant="filter"
              label={t("form.noDueTime")}
              selected={!form.dueTime}
              onPress={() => set({ dueTime: null })}
            />
            <Chip
              variant="filter"
              label={form.dueTime ?? t("form.setDueTime")}
              selected={!!form.dueTime}
              onPress={() => set({ dueTime: form.dueTime ?? "10:00" })}
            />
          </ThemedView>
          {form.dueTime && (
            <>
              <TimeWheelPicker
                value={toMinutes(form.dueTime)}
                onChange={(minutes) => set({ dueTime: fromMinutes(minutes) })}
                minMinutes={0}
                maxMinutes={23 * 60 + 59}
                hoursUnit="h"
                minutesUnit="min"
              />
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
            </>
          )}

          <Section title={t("form.who")} />
          <ThemedView style={tw`flex-row flex-wrap gap-2`}>
            {ROLES.map((role) => (
              <Chip
                key={role}
                variant="filter"
                label={t(`roles.${role}`)}
                selected={form.roles.includes(role)}
                onPress={() => set({ roles: toggleIn(form.roles, role) })}
              />
            ))}
          </ThemedView>
          {users.length > 0 && (
            <>
              <Section title={t("form.people")} />
              <ThemedView style={tw`flex-row flex-wrap gap-2`}>
                {users.map((u) => (
                  <Chip
                    key={u.id}
                    variant="filter"
                    label={
                      [u.person?.firstName, u.person?.lastName]
                        .filter(Boolean)
                        .join(" ") || u.username
                    }
                    selected={form.userIds.includes(u.id)}
                    onPress={() =>
                      set({ userIds: toggleIn(form.userIds, u.id) })
                    }
                  />
                ))}
              </ThemedView>
            </>
          )}

          <Section title={t("form.steps")} />
          {id && (
            <ThemedText type="small" style={tw`text-gray-500`}>
              {t("form.editNote")}
            </ThemedText>
          )}
          {form.items.map((item, index) => (
            <ThemedView
              key={item.id ?? `new-${index}`}
              style={tw`gap-1 pb-2 border-b border-divider`}
            >
              <ThemedView style={tw`flex-row items-center gap-1`}>
                <ThemedView style={tw`flex-1`}>
                  <TextInput
                    variant="outlined"
                    placeholder={t("form.stepPlaceholder", { n: index + 1 })}
                    value={item.text}
                    onChangeText={(text) => setStep(index, { text })}
                    maxLength={160}
                  />
                </ThemedView>
                <IconButton
                  icon="chevron-up"
                  size={18}
                  variant="text"
                  disabled={index === 0}
                  onPress={() => moveStep(index, -1)}
                />
                <IconButton
                  icon="chevron-down"
                  size={18}
                  variant="text"
                  disabled={index === form.items.length - 1}
                  onPress={() => moveStep(index, 1)}
                />
                <IconButton
                  icon="trash-2"
                  size={18}
                  variant="text"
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
            onPress={() =>
              set({
                items: [
                  ...form.items,
                  { text: "", valueType: TaskValueType.NONE },
                ],
              })
            }
          />

          {id && (
            <Switch
              label={t("form.active")}
              value={form.isActive ?? true}
              onValueChange={(isActive) => set({ isActive })}
            />
          )}

          {error && (
            <ThemedText type="small" style={tw`text-red-500`}>
              {error}
            </ThemedText>
          )}

          <Button
            label={t("form.save")}
            loading={save.isPending}
            onPress={submit}
          />
          {id && (
            <Button
              variant="destructive"
              label={t("form.delete")}
              loading={remove.isPending}
              onPress={confirmDelete}
            />
          )}
        </ScrollView>
      </ScreenLayout>
    </KeyboardAvoidingView>
  );
}
