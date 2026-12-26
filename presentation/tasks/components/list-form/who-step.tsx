import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import tw from "@/presentation/theme/lib/tailwind";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import Chip from "@/presentation/theme/components/chip";
import { useUsers } from "@/presentation/users/hooks/useUsers";
import { ListFormStepProps, ROLES, toggleIn } from "./constants";

/** Step 2: the roles and people who do the list. */
export default function WhoStep({ form, set }: ListFormStepProps) {
  const { t } = useTranslation("tasks");
  const { users } = useUsers();

  return (
    <ThemedView style={tw`gap-6`}>
      <ThemedView style={tw`gap-2`}>
        <ThemedText type="small" style={tw`text-gray-500`}>
          {t("form.roles")}
        </ThemedText>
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
      </ThemedView>

      {users.length > 0 && (
        <ThemedView style={tw`gap-2`}>
          <ThemedText type="small" style={tw`text-gray-500`}>
            {t("form.people")}
          </ThemedText>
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
                onPress={() => set({ userIds: toggleIn(form.userIds, u.id) })}
              />
            ))}
          </ThemedView>
        </ThemedView>
      )}
    </ThemedView>
  );
}
