import { useLayoutEffect } from "react";
import { RefreshControl, ScrollView } from "react-native";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import tw from "@/presentation/theme/lib/tailwind";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import Skeleton from "@/presentation/theme/components/skeleton";
import Button from "@/presentation/theme/components/button";
import { useTaskRun } from "@/presentation/tasks/hooks/useTasks";
import RunSteps from "@/presentation/tasks/components/run-steps";

export default function TaskRunScreen() {
  const { t } = useTranslation("tasks");
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const { run, isLoading, isError, refetch } = useTaskRun(id);

  useLayoutEffect(() => {
    navigation.setOptions({ title: run?.name ?? "" });
  }, [navigation, run?.name]);

  if (isLoading)
    return (
      <ScreenLayout style={tw`px-4 gap-3`}>
        <Skeleton style={tw`h-12 rounded-md`} />
        <Skeleton style={tw`h-12 rounded-md`} />
      </ScreenLayout>
    );

  if (!run || isError)
    return (
      <ScreenLayout style={tw`px-4 items-center py-12 gap-3`}>
        <ThemedText type="body1">{t("run.notFound")}</ThemedText>
        <Button
          variant="outline"
          label={t("today.retry")}
          onPress={() => refetch()}
        />
      </ScreenLayout>
    );

  return (
    <ScreenLayout style={tw`flex-1`}>
      <ScrollView
        contentContainerStyle={tw`px-4 pb-24`}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={false} onRefresh={() => refetch()} />
        }
      >
        <RunSteps run={run} />
      </ScrollView>
    </ScreenLayout>
  );
}
