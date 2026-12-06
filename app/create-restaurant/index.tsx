import { KeyboardAvoidingView, ScrollView, Platform } from "react-native";
import { router } from "expo-router";
import { z } from "zod";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner-native";
import Icon from "@/presentation/theme/components/icon";

import tw from "@/presentation/theme/lib/tailwind";
import { useAuthStore } from "@/presentation/auth/store/useAuthStore";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { RestaurantService } from "@/core/restaurant/services/restaurant.service";
import { getErrorMessage } from "@/core/api/get-error-message";
import {
  countryOptions,
  guessRestaurantCountry,
} from "@/core/restaurant/utils/countries";
import { useEnterRestaurant } from "@/presentation/profile/hooks/useEnterRestaurant";
import Select from "@/presentation/theme/components/select";

import Button from "@/presentation/theme/components/button";
import TextInput from "@/presentation/theme/components/text-input";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";

type CreateRestaurantFormData = {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  tablesQuantity: number;
  country: string;
};

export default function CreateRestaurantScreen() {
  const { t, language } = useTranslation("auth");
  const enterRestaurant = useEnterRestaurant();
  // Opened from the Restaurantes list by someone already in a restaurant:
  // the new one is separate from it.
  const fromAnotherRestaurant = useAuthStore(
    (state) => !!state.currentRestaurant,
  );

  const createRestaurantMutation = useMutation({
    mutationFn: (data: CreateRestaurantFormData) =>
      RestaurantService.create(data),
  });

  const createRestaurantSchema = z.object({
    name: z.string().min(1, t("createRestaurant.validations.nameRequired")),
    phone: z.string().optional(),
    email: z
      .string()
      .optional()
      .or(z.literal(""))
      .refine(
        (val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
        t("createRestaurant.validations.invalidEmail"),
      ),
    address: z.string().optional(),
    tablesQuantity: z
      .number({
        message: t("createRestaurant.validations.tablesQuantityRequired"),
      })
      .min(1, t("createRestaurant.validations.tablesQuantityMin"))
      .max(50, t("createRestaurant.validations.tablesQuantityMax")),
    country: z.string().length(2),
  });

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateRestaurantFormData>({
    resolver: zodResolver(createRestaurantSchema),
    defaultValues: {
      name: "",
      phone: "",
      email: "",
      address: "",
      tablesQuantity: 4,
      country: guessRestaurantCountry(),
    },
  });

  const onSubmit = (data: CreateRestaurantFormData) => {
    createRestaurantMutation
      .mutateAsync(data)
      .then(async (response) => {
        console.log("Create restaurant response:", response);

        if (response?.token && response?.user) {
          await enterRestaurant(response);

          if (useAuthStore.getState().bootstrapStatus === "error") {
            toast.error(t("validations.bootstrapError"));
            return;
          }

          // toast.success(t("createRestaurant.successMessage"));
          // Coming from the Restaurantes list: drop the profile screens so
          // back doesn't return to the previous restaurant's screens.
          if (router.canDismiss()) router.dismissAll();
          // Owners of a new restaurant start with the onboarding; an old
          // backend doesn't send the flag, so they go straight to Inicio.
          router.replace(
            response.currentRestaurant?.onboardingCompleted === false
              ? "/onboarding"
              : "/(app)/(tabs)/(orders-module)/my-orders",
          );
        } else {
          toast.error(t("createRestaurant.errorMessage"));
        }
      })
      .catch((e) => {
        console.error("Error creating restaurant:", e);
        toast.error(
          getErrorMessage(e, { fallback: t("createRestaurant.errorMessage") }),
        );
      });
  };

  return (
    <KeyboardAvoidingView
      style={tw`flex-1`}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScreenLayout style={tw`flex-1 px-4`}>
        <ScrollView
          style={tw`flex-1`}
          contentContainerStyle={tw`flex-grow justify-center gap-6`}
          keyboardShouldPersistTaps="handled"
        >
          <ThemedView style={tw`items-center gap-2`}>
            <Icon name="building" size={64} color={tw.color("primary")} />
            <ThemedText type="h2" style={tw`text-center`}>
              {t("createRestaurant.title")}
            </ThemedText>
            <ThemedText type="body2" style={tw`text-center text-gray-600`}>
              {t(
                fromAnotherRestaurant
                  ? "createRestaurant.independentNote"
                  : "createRestaurant.subtitle",
              )}
            </ThemedText>
          </ThemedView>

          <ThemedView style={tw`w-full gap-4`}>
            <Controller
              control={control}
              name="name"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextInput
                  label={t("createRestaurant.name")}
                  placeholder={t("createRestaurant.namePlaceholder")}
                  icon="building"
                  autoCapitalize="words"
                  onBlur={onBlur}
                  value={value}
                  onChangeText={onChange}
                  error={errors.name?.message}
                />
              )}
            />

            {/* <Controller */}
            {/*   control={control} */}
            {/*   name="phone" */}
            {/*   render={({ field: { onChange, onBlur, value } }) => ( */}
            {/*     <TextInput */}
            {/*       label={t("createRestaurant.phone")} */}
            {/*       placeholder={t("createRestaurant.phonePlaceholder")} */}
            {/*       icon="call-outline" */}
            {/*       keyboardType="phone-pad" */}
            {/*       onBlur={onBlur} */}
            {/*       value={value} */}
            {/*       onChangeText={onChange} */}
            {/*       error={errors.phone?.message} */}
            {/*     /> */}
            {/*   )} */}
            {/* /> */}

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

            <Controller
              control={control}
              name="email"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextInput
                  label={t("createRestaurant.email")}
                  placeholder={t("createRestaurant.emailPlaceholder")}
                  icon="mail"
                  keyboardType="email-address"
                  autoCapitalize="none"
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
                  label={t("createRestaurant.address")}
                  placeholder={t("createRestaurant.addressPlaceholder")}
                  icon="map-pin"
                  onBlur={onBlur}
                  value={value}
                  onChangeText={onChange}
                  error={errors.address?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="tablesQuantity"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextInput
                  label={t("createRestaurant.tablesQuantity")}
                  placeholder={t("createRestaurant.tablesQuantityPlaceholder")}
                  icon="layout-grid"
                  keyboardType="number-pad"
                  onBlur={onBlur}
                  value={value?.toString()}
                  onChangeText={(text) => {
                    const parsed = parseInt(text, 10);
                    onChange(isNaN(parsed) ? "" : parsed);
                  }}
                  error={errors.tablesQuantity?.message}
                />
              )}
            />
          </ThemedView>
        </ScrollView>

        <ThemedView
          style={tw`w-full gap-3 flex-row items-center justify-between mb-8`}
        >
          <Button
            label={t("createRestaurant.backButton")}
            onPress={() => router.back()}
            variant="text"
          />
          <Button
            label={t("createRestaurant.submitButton")}
            onPress={handleSubmit(onSubmit)}
            loading={createRestaurantMutation.isPending}
            disabled={createRestaurantMutation.isPending}
          />
        </ThemedView>
      </ScreenLayout>
    </KeyboardAvoidingView>
  );
}
