import { Stack, useRouter } from "expo-router";
import { typography } from "@/constants/theme";
import IconButton from "@/presentation/theme/components/icon-button";
import { usePalette } from "@/presentation/theme/store/useThemeStore";

export default function TasksLayout() {
  const palette = usePalette();
  const router = useRouter();
  const options = {
    headerShown: true,
    title: "",
    headerShadowVisible: false,
    headerLeft: () => (
      <IconButton
        icon="arrow-left"
        onPress={() => router.back()}
        style={{ marginRight: 10 }}
      />
    ),
  };

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerStyle: { backgroundColor: palette.background },
        headerTintColor: palette.text,
        headerTitleStyle: { fontFamily: typography.medium },
      }}
    >
      <Stack.Screen name="index" options={options} />
      <Stack.Screen name="run/[id]" options={options} />
      <Stack.Screen name="lists" options={options} />
      <Stack.Screen name="lists-reorder" options={{ headerShown: false }} />
      <Stack.Screen name="list-form" options={options} />
    </Stack>
  );
}
