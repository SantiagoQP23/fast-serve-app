import type { OnboardingStep } from "@/core/restaurant/models/onboarding.model";
export enum PlanLimitResource {
  TABLES = "TABLES",
  PRODUCTS = "PRODUCTS",
  USERS = "USERS",
  ORDERS_PER_MONTH = "ORDERS_PER_MONTH",
}

export interface PlanLimit {
  id: string;
  planId: number;
  resource: PlanLimitResource;
  limit: number; // -1 means unlimited
}

export interface Plan {
  id: number;
  code: string; // stable identifier, e.g. 'FREE' | 'PREMIUM'
  name: string;
  description: string;
  price: number;
  isActive: boolean;
  limits?: PlanLimit[];
}

export interface Subscription {
  id: string;
  status:
    | "TRIAL"
    | "ACTIVE"
    | "GRACE_PERIOD"
    | "ON_HOLD"
    | "PAUSED"
    | "EXPIRED"
    | "CANCELLED";
  startDate: string;
  trialEndsAt?: string | null;
  currentPeriodStart?: string | null;
  currentPeriodEnd?: string | null;
  cancelledAt?: string | null;
  provider?: "GOOGLE_PLAY" | "APP_STORE" | "STRIPE" | null;
  plan?: Plan;
}

export interface Restaurant {
  id: string;
  name: string;
  logo: string;
  address: string;
  capacity: number;
  identification: string;
  phone: string;
  email: string;
  subscription?: Subscription;
  /** ISO country code (EC, CO, MX…). Missing on old backends. */
  country?: string | null;
  /** ISO currency code. Saved, not used for display yet. */
  currency?: string | null;
  /** IANA time zone. Saved, not used yet. */
  timezone?: string | null;
  /** Restaurante principal, solo en sucursales. */
  parentRestaurantId?: string | null;
  parentRestaurant?: Pick<Restaurant, "id" | "name"> | null;
  /** Número de la sucursal (la primera es 2). */
  branchNumber?: number | null;
  /**
   * The owner's "Primeros pasos" checklist is done or hidden. Missing on old
   * backends, which means there is no checklist to show.
   */
  onboardingCompleted?: boolean;
  /** Checklist steps the app reported as done. */
  onboardingSteps?: OnboardingStep[] | null;
}

const INACTIVE_SUBSCRIPTION_STATUSES: Subscription["status"][] = [
  "EXPIRED",
  "CANCELLED",
  "PAUSED",
  "ON_HOLD",
];

export function hasActiveSubscription(subscription?: Subscription): boolean {
  if (!subscription) return false;
  return !INACTIVE_SUBSCRIPTION_STATUSES.includes(subscription.status);
}
