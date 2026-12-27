import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Alert, Platform, ScrollView } from "react-native";
import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import dayjs from "dayjs";
import {
  BottomSheetScrollView,
  BottomSheetView,
  type BottomSheetMethods,
} from "@expo/ui/community/bottom-sheet";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { Task, TaskStatus } from "@/core/tasks/models/task.model";
import tw from "@/presentation/theme/lib/tailwind";
import { ThemedBottomSheetModal } from "@/presentation/theme/components/themed-bottom-sheet-modal";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import TextInput from "@/presentation/theme/components/text-input";
import Button from "@/presentation/theme/components/button";
import Chip from "@/presentation/theme/components/chip";
import Avatar from "@/presentation/theme/components/avatar";
import Checkbox from "@/presentation/theme/components/checkbox";
import RadioButton from "@/presentation/theme/components/radio-button";
import TimeWheelPicker from "@/presentation/theme/components/time-wheel-picker";
import { useUsers } from "@/presentation/users/hooks/useUsers";
import { useTaskMutations, useTaskRoles } from "../hooks/useTasks";
import { fromMinutes, toMinutes } from "../time";
import { isoWeekday, weekdayName } from "../format";
import { isDarkTheme } from "@/constants/theme";
import { useThemeStore } from "@/presentation/theme/store/useThemeStore";

/** Avatars shown in the people chip; the label gives the full count. */
const MAX_AVATARS = 3;

export interface TaskFormSheetRef {
  /** No task: a new one. */
  present: (task?: Task) => void;
}

interface TaskFormSheetProps {
  businessDate?: string;
  /** Marks done / back to pending through the offline queue instead of a request. */
  onToggle?: (task: Task) => void;
}

/** "Nueva tarea" and editing one: title, description, who, day and optional time. */
const TaskFormSheet = forwardRef<TaskFormSheetRef, TaskFormSheetProps>(
  ({ businessDate, onToggle }, ref) => {
    const { t } = useTranslation(["tasks", "common"]);
    const sheetRef = useRef<BottomSheetMethods>(null);
    const { userId, isAdmin } = useTaskRoles();
    const { users } = useUsers();
    const { create, update } = useTaskMutations();

    const today = businessDate ?? dayjs().format("YYYY-MM-DD");
    const tomorrow = dayjs(today).add(1, "day").format("YYYY-MM-DD");

    const [task, setTask] = useState<Task | undefined>();
    const [title, setTitle] = useState("");
    const [note, setNote] = useState("");
    const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
    const [dueDate, setDueDate] = useState(today);
    const [dueTime, setDueTime] = useState<string | null>(null);
    const [error, setError] = useState<string | undefined>();
    /**
     * The time wheel and the people list open as their own views inside the
     * sheet (one sheet, never stacked). The wheel's columns are lists, so it
     * can't sit inside the form's scroll view either. Both commit on "Listo".
     */
    const [view, setView] = useState<"form" | "date" | "time" | "people">(
      "form",
    );
    const [pendingTime, setPendingTime] = useState("12:00");
    const [pendingDate, setPendingDate] = useState(today);
    const theme = useThemeStore((s) => s.theme);
    const [pendingIds, setPendingIds] = useState<string[]>([]);
    const [search, setSearch] = useState("");

    useImperativeHandle(ref, () => ({
      present: (next) => {
        setTask(next);
        setTitle(next?.title ?? "");
        setNote(next?.note ?? "");
        setAssigneeIds(
          next?.assignee
            ? [next.assignee.id]
            : userId && !isAdmin
              ? [userId]
              : [],
        );
        setDueDate(next?.dueDate ?? today);
        setDueTime(next?.dueTime ?? null);
        setError(undefined);
        setView("form");
        sheetRef.current?.present();
      },
    }));

    const isEdit = !!task;
    const canEdit = !task || isAdmin || task.createdBy?.id === userId;
    const people = isAdmin
      ? users.filter((u) => u.isActive !== false)
      : users.filter((u) => u.id === userId);

    /** Editing keeps one person per task; a new one can go to several. */
    const togglePending = (id: string) => {
      if (isEdit) return setPendingIds([id]);
      setPendingIds((ids) =>
        ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
      );
    };

    const openPeople = () => {
      setPendingIds(assigneeIds);
      setSearch("");
      setView("people");
    };

    const close = () => sheetRef.current?.dismiss();

    const dateLabel =
      dueDate === today
        ? t("due.today")
        : dueDate === tomorrow
          ? t("due.tomorrow")
          : `${weekdayName(t, isoWeekday(dueDate), "abbr")} ${dayjs(dueDate).format("DD/MM")}`;

    /** Android shows its own dialog; iOS gets a calendar view in the sheet. */
    const openDate = () => {
      if (Platform.OS === "android") {
        DateTimePickerAndroid.open({
          value: dayjs(dueDate).toDate(),
          mode: "date",
          minimumDate: dayjs(today).toDate(),
          onChange: (event, date) => {
            if (event.type === "set" && date)
              setDueDate(dayjs(date).format("YYYY-MM-DD"));
          },
        });
        return;
      }
      setPendingDate(dueDate);
      setView("date");
    };

    const submit = () => {
      if (!title.trim()) return setError(t("task.titleRequired"));
      if (!assigneeIds.length) return setError(t("task.assigneeRequired"));
      setError(undefined);
      if (task) {
        update.mutate(
          {
            id: task.id,
            input: {
              title: title.trim(),
              note: note.trim() || null,
              assigneeId: assigneeIds[0],
              dueDate,
              dueTime,
            },
          },
          { onSuccess: close },
        );
      } else {
        create.mutate(
          {
            title: title.trim(),
            note: note.trim() || null,
            assigneeIds,
            dueDate,
            dueTime,
          },
          { onSuccess: close },
        );
      }
    };

    const setStatus = (status: TaskStatus) =>
      task &&
      update.mutate({ id: task.id, input: { status } }, { onSuccess: close });

    const cancelTask = () =>
      Alert.alert(t("task.cancelConfirm"), undefined, [
        { text: t("common:actions.cancel"), style: "cancel" },
        {
          text: t("task.cancelTask"),
          style: "destructive",
          onPress: () => setStatus(TaskStatus.CANCELLED),
        },
      ]);

    const personName = (u: (typeof users)[number]) =>
      u.id === userId
        ? t("task.me")
        : [u.person?.firstName, u.person?.lastName].filter(Boolean).join(" ") ||
          u.username;

    const nameOf = (id: string) => {
      const user = users.find((u) => u.id === id);
      if (user) return personName(user);
      return task?.assignee?.id === id ? task.assignee.name : "";
    };

    /** Real name (not "Yo") so the avatar shows the person's initial. */
    const avatarNameOf = (id: string) => {
      const user = users.find((u) => u.id === id);
      if (user) return user.person?.firstName || user.username;
      return task?.assignee?.id === id ? task.assignee.name : "";
    };

    const assigneeNames = assigneeIds.map(nameOf).filter(Boolean);

    // "Yo" first, then everyone else; the search ignores accents and case.
    const plain = (text: string) =>
      text
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    const query = plain(search.trim());
    const shownPeople = [...people]
      .sort((a, b) => Number(b.id === userId) - Number(a.id === userId))
      .filter((u) => !query || plain(personName(u)).includes(query));

    return (
      <ThemedBottomSheetModal ref={sheetRef} enablePanDownToClose>
        {view === "date" ? (
          <BottomSheetView style={tw`px-4 pb-6 pt-2 gap-4`}>
            <ThemedText type="h3">{t("task.when")}</ThemedText>
            <DateTimePicker
              value={dayjs(pendingDate).toDate()}
              mode="date"
              display="inline"
              minimumDate={dayjs(today).toDate()}
              onChange={(_event, date) =>
                date && setPendingDate(dayjs(date).format("YYYY-MM-DD"))
              }
              themeVariant={isDarkTheme(theme) ? "dark" : "light"}
              accentColor={tw.color("primary")}
            />
            <Button
              label={t("form.done")}
              onPress={() => {
                setDueDate(pendingDate);
                setView("form");
              }}
            />
            <ThemedView style={tw`items-center`}>
              <Button
                label={t("common:actions.cancel")}
                variant="text"
                size="small"
                onPress={() => setView("form")}
              />
            </ThemedView>
          </BottomSheetView>
        ) : view === "time" ? (
          <BottomSheetView style={tw`px-4 pb-6 pt-2 gap-4`}>
            <ThemedText type="h3">{t("task.time")}</ThemedText>
            <TimeWheelPicker
              value={toMinutes(pendingTime)}
              onChange={(minutes) => setPendingTime(fromMinutes(minutes))}
              minMinutes={0}
              maxMinutes={23 * 60 + 59}
              hoursUnit="h"
              minutesUnit="min"
            />
            <Button
              label={t("form.done")}
              onPress={() => {
                setDueTime(pendingTime);
                setView("form");
              }}
            />
            <ThemedView style={tw`items-center`}>
              <Button
                label={t("common:actions.cancel")}
                variant="text"
                size="small"
                onPress={() => setView("form")}
              />
            </ThemedView>
          </BottomSheetView>
        ) : view === "people" ? (
          <BottomSheetScrollView
            contentContainerStyle={tw`px-4 pb-6 pt-2 gap-3`}
            keyboardShouldPersistTaps="handled"
          >
            <ThemedText type="h3">{t("task.for")}</ThemedText>
            {people.length > 6 && (
              <TextInput
                bottomSheet
                variant="outlined"
                placeholder={t("common:actions.search")}
                value={search}
                onChangeText={setSearch}
                importantForAutofill="no"
                autoComplete="off"
              />
            )}
            <ThemedView>
              {shownPeople.map((u) =>
                isEdit ? (
                  <RadioButton
                    key={u.id}
                    label={personName(u)}
                    selected={pendingIds.includes(u.id)}
                    onPress={() => togglePending(u.id)}
                  />
                ) : (
                  <Checkbox
                    key={u.id}
                    label={personName(u)}
                    value={pendingIds.includes(u.id)}
                    onValueChange={() => togglePending(u.id)}
                  />
                ),
              )}
              {!shownPeople.length && (
                <ThemedText type="body2" style={tw`text-gray-500 py-4`}>
                  {t("task.noPeopleMatch")}
                </ThemedText>
              )}
            </ThemedView>
            <Button
              label={
                !isEdit && pendingIds.length > 1
                  ? t("task.pickCount", { count: pendingIds.length })
                  : t("form.done")
              }
              disabled={!pendingIds.length}
              onPress={() => {
                setAssigneeIds(pendingIds);
                setError(undefined);
                setView("form");
              }}
            />
            <ThemedView style={tw`items-center`}>
              <Button
                label={t("common:actions.cancel")}
                variant="text"
                size="small"
                onPress={() => setView("form")}
              />
            </ThemedView>
          </BottomSheetScrollView>
        ) : (
          <BottomSheetScrollView
            contentContainerStyle={tw`px-4 pb-8 pt-2 gap-4`}
            keyboardShouldPersistTaps="handled"
          >
            <ThemedText type="h3">
              {isEdit ? t("task.edit") : t("task.new")}
            </ThemedText>

            <TextInput
              bottomSheet
              variant="filled"
              containerStyle={tw`bg-transparent px-0`}
              placeholder={t("task.titlePlaceholder")}
              accessibilityLabel={t("task.titlePlaceholder")}
              value={title}
              onChangeText={setTitle}
              maxLength={160}
              editable={canEdit}
            />
            <TextInput
              bottomSheet
              variant="filled"
              containerStyle={tw`bg-transparent px-0`}
              placeholder={t("task.descriptionPlaceholder")}
              accessibilityLabel={t("task.descriptionPlaceholder")}
              value={note}
              onChangeText={setNote}
              maxLength={500}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              editable={canEdit}
            />

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={tw`-mx-4`}
              contentContainerStyle={tw`px-4 gap-2`}
            >
              {assigneeIds.length > 1 ? (
                <Chip
                  variant="assist"
                  label={t("task.peopleCount", { count: assigneeIds.length })}
                  disabled={!canEdit || people.length <= 1}
                  accessibilityHint={assigneeNames.join(", ")}
                  onPress={openPeople}
                  leftContent={
                    <ThemedView style={tw`flex-row bg-transparent`}>
                      {assigneeIds.slice(0, MAX_AVATARS).map((id, i) => (
                        <Avatar
                          key={id}
                          name={avatarNameOf(id)}
                          size={22}
                          style={{
                            marginLeft: i ? -7 : 0,
                            borderWidth: 1.5,
                            borderColor: tw.color("surface-container-lowest"),
                          }}
                        />
                      ))}
                    </ThemedView>
                  }
                />
              ) : (
                <Chip
                  variant="assist"
                  icon="user"
                  label={assigneeNames[0] ?? t("task.pickPeople")}
                  disabled={!canEdit || people.length <= 1}
                  accessibilityHint={t("task.for")}
                  onPress={openPeople}
                />
              )}
              <Chip
                variant="assist"
                icon="calendar"
                label={dateLabel}
                disabled={!canEdit}
                accessibilityHint={t("task.changeDate")}
                onPress={openDate}
              />
              <Chip
                variant={dueTime ? "input" : "assist"}
                icon="clock"
                label={dueTime ?? t("task.noTime")}
                disabled={!canEdit}
                accessibilityHint={t("form.changeTime")}
                onPress={() => {
                  setPendingTime(dueTime ?? "12:00");
                  setView("time");
                }}
                onRemove={() => setDueTime(null)}
              />
            </ScrollView>
            {!isAdmin && (
              <ThemedText type="small" style={tw`text-gray-500`}>
                {t("task.onlyYou")}
              </ThemedText>
            )}

            {error && (
              <ThemedText type="small" style={tw`text-red-500`}>
                {error}
              </ThemedText>
            )}

            {canEdit && (
              <Button
                label={isEdit ? t("task.save") : t("task.assign")}
                onPress={submit}
                loading={create.isPending || update.isPending}
              />
            )}
            {isEdit && task && task.status !== TaskStatus.CANCELLED && (
              <Button
                variant="outline"
                label={
                  task.status === TaskStatus.DONE
                    ? t("task.markPending")
                    : t("task.markDone")
                }
                onPress={() => {
                  if (onToggle) {
                    onToggle(task);
                    close();
                    return;
                  }
                  setStatus(
                    task.status === TaskStatus.DONE
                      ? TaskStatus.PENDING
                      : TaskStatus.DONE,
                  );
                }}
              />
            )}
            {isEdit && canEdit && task?.status === TaskStatus.PENDING && (
              <Button
                variant="destructive"
                label={t("task.cancelTask")}
                onPress={cancelTask}
              />
            )}
          </BottomSheetScrollView>
        )}
      </ThemedBottomSheetModal>
    );
  },
);

TaskFormSheet.displayName = "TaskFormSheet";
export default TaskFormSheet;
