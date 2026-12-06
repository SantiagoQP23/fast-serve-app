export interface UpdateRestaurantDto {
  name?: string;
  address?: string;
  phone?: string;
  email?: string;
  identification?: string;
  capacity?: number | null;
  /** ISO country code; the backend sets currency and time zone from it. */
  country?: string;
}
