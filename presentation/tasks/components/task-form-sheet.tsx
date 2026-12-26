import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Alert } from "react-native";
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
import IconButton from "@/presentation/theme/components/icon-button";
import DatePicker from "@/presentation/theme/components/date-picker";
import TimeWheelPicker from "@/presentation/theme/components/time-wheel-picker";
import { useUsers } from "@/presentation/users/hooks/useUsers";
import { useTaskMutations, useTaskRoles } from "../hooks/useTasks";
import { fromMinutes, toMinutes } from "../time";

export interface TaskFormSheetRef {
  /** No task: a new one. */
  present: (task?: Task) => void;
}

interface TaskFormSheetProps {
  businessDate?: string;
  /** Marks done / back to pending through the offline queue instead of a request. */
  onToggle?: (task: Task) => void;
}

/** "Nueva tarea" and editing one: title, note, who, day and optional time. */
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
     * The time wheel opens as its own view inside the sheet: its columns are
     * lists, and a list can't sit inside the form's scroll view.
     */
    const [pickingTime, setPickingTime] = useState(false);
    const [pendingTime, setPendingTime] = useState("12:00");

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
        setPickingTime(false);
        sheetRef.current?.present();
      },
    }));

    const isEdit = !!task;
    const canEdit = !task || isAdmin || task.createdBy?.id === userId;
    const people = isAdmin
      ? users.filter((u) => u.isActive !== false)
      : users.filter((u) => u.id === userId);

    const toggleAssignee = (id: string) => {
      if (isEdit) return setAssigneeIds([id]);
      setAssigneeIds((ids) =>
        ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
      );
    };

    const close = () => sheetRef.current?.dismiss();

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

    return (
      <ThemedBottomSheetModal ref={sheetRef} enablePanDownToClose>
        {pickingTime ? (
          <BottomSheetView style={tw`px-4 pb-6 pt-2 gap-4`}>
            <ThemedView style={tw`flex-row items-center gap-2`}>
              <IconButton
                icon="arrow-left"
                accessibilityLabel={t("common:actions.back")}
                onPress={() => setPickingTime(false)}
              />
              <ThemedText type="h3">{t("task.time")}</ThemedText>
            </ThemedView>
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
                setPickingTime(false);
              }}
            />
          </BottomSheetView>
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
              variant="outlined"
              label={t("task.titleLabel")}
              value={title}
              onChangeText={setTitle}
              maxLength={160}
              editable={canEdit}
            />
            <TextInput
              bottomSheet
              variant="outlined"
              label={t("task.noteLabel")}
              value={note}
              onChangeText={setNote}
              maxLength={500}
              multiline
              editable={canEdit}
            />

            <ThemedView style={tw`gap-2`}>
              <ThemedText type="small" style={tw`text-gray-500`}>
                {t("task.for")}
              </ThemedText>
              <ThemedView style={tw`flex-row flex-wrap gap-2`}>
                {people.map((u) => (
                  <Chip
                    key={u.id}
                    variant="filter"
                    label={personName(u)}
                    selected={assigneeIds.includes(u.id)}
                    disabled={!canEdit}
                    onPress={() => toggleAssignee(u.id)}
                  />
                ))}
              </ThemedView>
              {!isAdmin && (
                <ThemedText type="small" style={tw`text-gray-500`}>
                  {t("task.onlyYou")}
                </ThemedText>
              )}
            </ThemedView>

            <ThemedView style={tw`gap-2`}>
              <ThemedText type="small" style={tw`text-gray-500`}>
                {t("task.when")}
              </ThemedText>
              <ThemedView style={tw`flex-row flex-wrap gap-2`}>
                <Chip
                  variant="filter"
                  label={t("due.today")}
                  selected={dueDate === today}
                  disabled={!canEdit}
                  onPress={() => setDueDate(today)}
                />
                <Chip
                  variant="filter"
                  label={t("due.tomorrow")}
                  selected={dueDate === tomorrow}
                  disabled={!canEdit}
                  onPress={() => setDueDate(tomorrow)}
                />
              </ThemedView>
              {canEdit && (
                <DatePicker
                  variant="outlined"
                  label={t("task.pickDate")}
                  value={dayjs(dueDate).toDate()}
                  minDate={dayjs(today).toDate()}
                  onChange={(date) =>
                    setDueDate(dayjs(date).format("YYYY-MM-DD"))
                  }
                />
              )}
            </ThemedView>

            <ThemedView style={tw`gap-2`}>
              <ThemedText type="small" style={tw`text-gray-500`}>
                {t("task.time")}
              </ThemedText>
              <ThemedView style={tw`flex-row flex-wrap gap-2`}>
                <Chip
                  variant="filter"
                  label={t("task.noTime")}
                  selected={!dueTime}
                  disabled={!canEdit}
                  onPress={() => setDueTime(null)}
                />
                <Chip
                  variant="filter"
                  icon="clock"
                  label={dueTime ?? t("task.time")}
                  selected={!!dueTime}
                  disabled={!canEdit}
                  accessibilityHint={dueTime ? t("form.changeTime") : undefined}
                  onPress={() => {
                    setPendingTime(dueTime ?? "12:00");
                    setPickingTime(true);
                  }}
                />
              </ThemedView>
            </ThemedView>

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
