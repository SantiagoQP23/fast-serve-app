export type RestaurantSettingValue = string | number | boolean;

/**
 * Flat key/value map returned by `GET /settings`. Keys come from the
 * backend's SETTINGS_DEFINITIONS; unknown keys are kept as-is.
 */
export interface RestaurantSettings {
  ORDER_PREP_TIME?: number;
  SOUND_ENABLED?: boolean;
  DEFAULT_PRINTER?: string;
  LOW_STOCK_EMAIL_HOUR?: number;
  ALLOW_ORDERS_WITHOUT_STOCK?: boolean;
  REQUIRE_CODE_TO_REMOVE_ITEMS?: boolean;
  TASKS_DAY_START_HOUR?: number;
  [key: string]: RestaurantSettingValue | undefined;
}

export const DEFAULT_ORDER_PREP_TIME = 15;

/** Hour of the day (0-23, Ecuador time) of the daily low-stock email. */
export const DEFAULT_LOW_STOCK_EMAIL_HOUR = 22;

/**
 * Whether orders and sales may take more units than the ingredients cover.
 * Also what the app assumes while settings haven't loaded (e.g. offline).
 */
export const DEFAULT_ALLOW_ORDERS_WITHOUT_STOCK = true;

/**
 * Whether someone who isn't owner/admin needs an owner/admin code to remove
 * units from an order, and can't change prices.
 */
export const DEFAULT_REQUIRE_CODE_TO_REMOVE_ITEMS = false;

/**
 * Local hour the work day starts (0-23). Task lists ticked before it count
 * for the previous day.
 */
export const DEFAULT_TASKS_DAY_START_HOUR = 5;
