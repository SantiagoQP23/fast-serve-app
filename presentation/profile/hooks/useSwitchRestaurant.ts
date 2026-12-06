import { LoginResponseDto } from "@/core/auth/dto/login.response.dto";
import { RestaurantService } from "@/core/restaurant/services/restaurant.service";
import { useMutation } from "@tanstack/react-query";
import { Alert } from "react-native";
import { getErrorMessage } from "@/core/api/get-error-message";
import i18n from "@/core/i18n/i18n.config";
import { useEnterRestaurant } from "./useEnterRestaurant";

export const switchRestaurantMutation = () => {
  const enterRestaurant = useEnterRestaurant();

  return useMutation<LoginResponseDto, unknown, string>({
    mutationFn: (restaurantId: string) =>
      RestaurantService.switchRestaurant(restaurantId),
    onSuccess: async (data) => {
      console.log(
        `[switchRestaurant] Switching to restaurant: ${data.currentRestaurant?.name} (${data.currentRestaurant?.id})`,
      );
      await enterRestaurant(data);
    },
    onError: (error) => {
      Alert.alert(
        i18n.t("errors:general.error"),
        getErrorMessage(error, {
          fallback: i18n.t("errors:restaurant.couldNotSwitch"),
        }),
      );
    },
  });
};
