export interface CreateRestaurantDto {
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  tablesQuantity: number;
  /** ISO country code; the backend derives currency and time zone. */
  country?: string;
}

/** GET /restaurant/creation-limit */
export interface RestaurantCreationLimit {
  /** Active restaurants the user owns (branches included). */
  owned: number;
  limit: number;
  /** One of the owned restaurants is on paid Premium. */
  hasPaidPremium: boolean;
  canCreate: boolean;
}
