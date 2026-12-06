import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { z } from "zod";
import { useForm, Controller } from "react-hook-form";
import {
  countryOptions,
  DEFAULT_RESTAURANT_COUNTRY,
} from "@/core/restaurant/utils/countries";
import Select from "@/presentation/theme/components/select";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner-native";

import tw from "@/presentation/theme/lib/tailwind";
import { useAuthStore } from "@/presentation/auth/store/useAuthStore";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { isAdminLevelRole } from "@/core/auth/models/user.model";
import { RestaurantService } from "@/core/restaurant/services/restaurant.service";
import { UpdateRestaurantDto } from "@/core/restaurant/dto/update-restaurant.dto";
import { getErrorMessage } from "@/core/api/get-error-message";

import Button from "@/presentation/theme/components/button";
import TextInput from "@/presentation/theme/components/text-input";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import { OnboardingStep } from "@/core/restaurant/models/onboarding.model";
import { reportOnboardingStep } from "@/presentation/onboarding/report-onboarding-step";

type EditRestaurantFormData = {
  name: string;
  phone: string;
  email: string;
  address: string;
  identification: string;
  capacity: string;
  country: string;
};

export default function EditRestaurantScreen() {
  const { t, language } = useTranslation("auth");
  const { user, currentRestaurant, updateCurrentRestaurantInfo } =
    useAuthStore();
  // Old backends don't send a country; then the field isn't shown.
  const hasCountry = currentRestaurant?.country !== undefined;
  const canEdit = isAdminLevelRole(user?.role?.name);
  // Set by the info screen's "Add" links to open on the empty field.
  const { focus } = useLocalSearchParams<{ focus?: string }>();

  const updateMutation = useMutation({
    mutationFn: (data: UpdateRestaurantDto) =>
      RestaurantService.update(currentRestaurant!.id, data),
  });

  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t("createRestaurant.validations.nameRequired"))
      .max(100, t("editRestaurant.validations.nameTooLong")),
    phone: z.string(),
    email: z
      .string()
      .trim()
      .refine(
        (val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
        t("createRestaurant.validations.invalidEmail"),
      ),
    address: z
      .string()
      .max(200, t("editRestaurant.validations.addressTooLong")),
    identification: z.string(),
    capacity: z
      .string()
      .trim()
      .refine(
        (val) => !val || /^\d+$/.test(val),
        t("editRestaurant.validations.invalidCapacity"),
      ),
    country: z.string(),
  });

  const {
    control,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<EditRestaurantFormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: currentRestaurant?.name ?? "",
      phone: currentRestaurant?.phone ?? "",
      email: currentRestaurant?.email ?? "",
      address: currentRestaurant?.address ?? "",
      identification: currentRestaurant?.identification ?? "",
      capacity:
        currentRestaurant?.capacity != null
          ? String(currentRestaurant.capacity)
          : "",
      country: currentRestaurant?.country ?? DEFAULT_RESTAURANT_COUNTRY,
    },
  });

  const onSubmit = async (data: EditRestaurantFormData) => {
    const capacity = data.capacity.trim();
    const payload: UpdateRestaurantDto = {
      name: data.name.trim(),
      phone: data.phone.trim(),
      email: data.email.trim(),
      address: data.address.trim(),
      identification: data.identification.trim(),
      capacity: capacity ? Number(capacity) : null,
      // The backend sets the new country's currency and time zone.
      ...(hasCountry && data.country !== currentRestaurant?.country
        ? { country: data.country }
        : {}),
    };

    try {
      const updated = await updateMutation.mutateAsync(payload);
      reportOnboardingStep(OnboardingStep.RESTAURANT_INFO);
      // No success toast: the info screen already shows the new info.
      updateCurrentRestaurantInfo({
        ...payload,
        capacity: payload.capacity ?? undefined,
        ...(payload.country
          ? {
              country: updated?.country ?? payload.country,
              currency: updated?.currency,
              timezone: updated?.timezone,
            }
          : {}),
      });
      router.back();
    } catch (error) {
      toast.error(
        getErrorMessage(error, { fallback: t("editRestaurant.errorMessage") }),
      );
    }
  };

  return (
    <KeyboardAvoidingView
      style={tw`flex-1`}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScreenLayout style={tw`flex-1 px-4 pt-4`}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={tw`gap-4 pb-8`}
          keyboardShouldPersistTaps="handled"
        >
          {!canEdit && (
            <ThemedText type="body2" style={tw`text-gray-500`}>
              {t("editRestaurant.readOnly")}
            </ThemedText>
          )}

          <Controller
            control={control}
            name="name"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                label={t("createRestaurant.name")}
                icon="store"
                autoCapitalize="words"
                maxLength={100}
                editable={canEdit}
                onBlur={onBlur}
                value={value}
                onChangeText={onChange}
                error={errors.name?.message}
              />
            )}
          />

          <Controller
            control={control}
            name="phone"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                autoFocus={canEdit && focus === "phone"}
                label={t("createRestaurant.phone")}
                placeholder={t("createRestaurant.phonePlaceholder")}
                icon="phone"
                keyboardType="phone-pad"
                editable={canEdit}
                onBlur={onBlur}
                value={value}
                onChangeText={onChange}
                error={errors.phone?.message}
              />
            )}
          />

          <Controller
            control={control}
            name="email"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                autoFocus={canEdit && focus === "email"}
                label={t("createRestaurant.email")}
                placeholder={t("createRestaurant.emailPlaceholder")}
                icon="mail"
                keyboardType="email-address"
                autoCapitalize="none"
                editable={canEdit}
                onBlur={onBlur}
                value={value}
                onChangeText={onChange}
                error={errors.email?.message}
              />
            )}
          />

          <Controller
            control={control}
            name="address"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                autoFocus={canEdit && focus === "address"}
                label={t("createRestaurant.address")}
                placeholder={t("createRestaurant.addressPlaceholder")}
                icon="map-pin"
                maxLength={200}
                editable={canEdit}
                onBlur={onBlur}
                value={value}
                onChangeText={onChange}
                error={errors.address?.message}
              />
            )}
          />

          <Controller
            control={control}
            name="identification"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                autoFocus={canEdit && focus === "identification"}
                label={t("editRestaurant.identification")}
                icon="id-card"
                editable={canEdit}
                onBlur={onBlur}
                value={value}
                onChangeText={onChange}
                error={errors.identification?.message}
              />
            )}
          />

          <Controller
            control={control}
            name="capacity"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                autoFocus={canEdit && focus === "capacity"}
                label={t("editRestaurant.capacity")}
                icon="users"
                keyboardType="number-pad"
                editable={canEdit}
                onBlur={onBlur}
                value={value}
                onChangeText={onChange}
                error={errors.capacity?.message}
              />
            )}
          />

          {hasCountry && canEdit && (
            <Controller
              control={control}
              name="country"
              render={({ field: { onChange, value } }) => (
                <ThemedView style={tw`gap-1`}>
                  <Select
                    label={t("createRestaurant.country")}
                    options={countryOptions(language)}
                    value={value}
                    onChange={(code: string | number) => onChange(String(code))}
                    searchable
                  />
                  <ThemedText type="small" style={tw`text-gray-500 px-1`}>
                    {t("createRestaurant.countryHint")}
                  </ThemedText>
                </ThemedView>
              )}
            />
          )}

          {canEdit && (
            <ThemedView style={tw`mt-4`}>
              <Button
                label={t("editRestaurant.save")}
                onPress={handleSubmit(onSubmit)}
                disabled={!isDirty || updateMutation.isPending}
                loading={updateMutation.isPending}
              />
            </ThemedView>
          )}
        </ScrollView>
      </ScreenLayout>
    </KeyboardAvoidingView>
  );
}
